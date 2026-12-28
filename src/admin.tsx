"use client";

import { useForm } from "@payloadcms/ui";
import type { ReactNode } from "react";
import { useEffect, useRef } from "react";

import { NO_ACTIONS, getRowState, isAllowed } from "./dom/actions.js";
import { findRowElement, openRows, poll, revealTarget } from "./dom/reveal.js";
import {
  findRowPath,
  hasTopField,
  isSafePath,
  rowIds,
  splitRowPath,
} from "./path.js";
import type { FormFields } from "./path.js";
import {
  ACTION_TYPE,
  CHECK_TYPE,
  CONFIG_TYPE,
  MESSAGE_TYPE,
  READY_TYPE,
  ROW_TYPE,
  UNKNOWN_TYPE,
  isRowAction,
  isSafeColor,
} from "./shared.js";
import type {
  ClickToEditColors,
  ClickToEditConfigMessage,
  ClickToEditMarkers,
  ClickToEditRowMessage,
  ClickToEditUnknownMessage,
  RowAction,
  RowState,
} from "./shared.js";

export interface ClickToEditAdminProps {
  children?: ReactNode;
  /**
   * Extra origins the preview may be served from. The admin's own origin is
   * always accepted.
   */
  allowedOrigins?: string[];
  /** Set through the plugin's `colors` option. */
  colors?: ClickToEditColors;
  /** Set through the plugin's `actions` option. Default `true`. */
  actions?: boolean;
}

/** Payload 4's brand blue. Payload 3's primary is the preview's own default. */
const PAYLOAD_4_PRIMARY = "#0d99ff";

/** Only Payload 4's admin styles define this. */
const isPayload4 = () =>
  getComputedStyle(document.documentElement)
    .getPropertyValue("--color-bg-brand")
    .trim() !== "";

/** What a mounted document form offers. */
interface DocumentForm {
  findRow: (id: string) => string | null;
  getFields: () => FormFields;
  /** Where the form is rendered, as other forms repeat its element ids. */
  root: () => ParentNode;
  getState: (rowPath: string) => RowState;
  moveRow: (rowPath: string, toIndex: number) => void;
  removeRow: (rowPath: string) => void;
}

/**
 * One entry per mounted document form (the page, plus any document drawers).
 * Shared by the two components below, so both must stay in this module.
 */
const forms = new Set<DocumentForm>();

const findRowInForms = (
  id: string
): { form: DocumentForm; rowPath: string } | null => {
  for (const form of forms) {
    const rowPath = form.findRow(id);
    if (rowPath) {
      return { form, rowPath };
    }
  }
  return null;
};

/**
 * Registered by the plugin inside every document form, which the provider below
 * can't reach. Shows nothing and uses the form only when asked.
 */
export const ClickToEditForm = () => {
  const form = useForm();
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const root = () => marker.current?.closest("form") ?? document;
    const entry: DocumentForm = {
      findRow: (id) => findRowPath(form.getFields(), id),
      getFields: () => form.getFields(),
      getState: (rowPath) =>
        getRowState({
          disabled: form.disabled,
          fields: form.getFields(),
          row: findRowElement(rowPath, root()),
          rowPath,
        }),
      moveRow: (rowPath, toIndex) => {
        const { listPath, index } = splitRowPath(rowPath);
        form.moveFieldRow({
          moveFromIndex: index,
          moveToIndex: toIndex,
          path: listPath,
        });
      },
      removeRow: (rowPath) => {
        const { listPath, index } = splitRowPath(rowPath);
        form.removeFieldRow({ path: listPath, rowIndex: index });
      },
      root,
    };
    forms.add(entry);
    return () => {
      forms.delete(entry);
    };
  }, [form]);
  return <span hidden ref={marker} />;
};

const warn = (message: string) => {
  // oxlint-disable-next-line no-console
  console.warn(`[payload-click-to-edit] ${message}`);
};

const warnUnknownId = (id: string) => {
  warn(
    `No block or row with id "${id}" in the open form. For a field on the document itself use \`editable("title")\`, without the document. Otherwise the row may belong to another document, or the import map wasn't regenerated.`
  );
};

/** What a click message points at, or `null` when it isn't safe to use. */
const toTarget = ({
  path,
  id,
  field,
}: {
  path?: unknown;
  id?: unknown;
  field?: unknown;
}): {
  path: string;
  row?: { id: string; rowPath: string; form: DocumentForm };
} | null => {
  if (id === undefined) {
    return isSafePath(path) ? { path } : null;
  }
  if (!isSafePath(id) || (field !== undefined && !isSafePath(field))) {
    return null;
  }
  const found = findRowInForms(id);
  if (!found) {
    warnUnknownId(id);
    return null;
  }
  const { rowPath, form } = found;
  const joined = field === undefined ? rowPath : `${rowPath}.${field}`;
  return isSafePath(joined)
    ? { path: joined, row: { form, id, rowPath } }
    : null;
};

/** More markers than any page has; keeps a huge message from stalling the admin. */
const MAX_MARKERS = 2000;

const toKeys = (value: unknown): string[] =>
  Array.isArray(value) ? value.slice(0, MAX_MARKERS).filter(isSafePath) : [];

/**
 * Tell the preview which of its markers aren't in any open form: those are of
 * other documents. Without a form to compare with, say nothing, so that
 * everything stays clickable.
 */
const answerCheck = async (
  { ids, paths }: ClickToEditMarkers,
  { source, origin }: MessageEvent
) => {
  // The preview may ask before the form has its state.
  const ready = await poll(
    () =>
      [...forms].some((form) => Object.keys(form.getFields()).length > 0) ||
      null,
    5000
  );
  if (!ready) {
    return;
  }
  const message: ClickToEditUnknownMessage = {
    ids: ids.filter((id) => !findRowInForms(id)),
    paths: paths.filter(
      (path) => ![...forms].some((form) => hasTopField(form.getFields(), path))
    ),
    type: UNKNOWN_TYPE,
  };
  (source as Window).postMessage(message, origin);
};

type Reply = (id: string, state: RowState, done?: RowAction) => void;

/** How to answer the window a message came from. */
const replyTo =
  ({ source, origin }: MessageEvent): Reply =>
  (id, state, done) => {
    const message: ClickToEditRowMessage = {
      ...state,
      ...(done && { done }),
      id,
      type: ROW_TYPE,
    };
    (source as Window).postMessage(message, origin);
  };

/**
 * Move or remove a row on request of the preview. Nothing the preview was told
 * earlier counts: the row is looked up and checked again now.
 */
const runAction = async (id: string, action: RowAction, reply: Reply) => {
  let found = findRowInForms(id);
  if (found && !findRowElement(found.rowPath, found.form.root())) {
    await openRows(found.rowPath, found.form.root());
    // The form may have changed while the row was rendering.
    found = findRowInForms(id);
  }
  if (!found || !isSafePath(found.rowPath)) {
    warnUnknownId(id);
    reply(id, NO_ACTIONS);
    return;
  }
  const { form, rowPath } = found;
  const state = form.getState(rowPath);
  if (!isAllowed(state, action)) {
    warn(`Refused to ${action} "${rowPath}": the form doesn't allow it now.`);
    reply(id, state);
    return;
  }

  const { listPath, index } = splitRowPath(rowPath);
  if (action === "remove") {
    form.removeRow(rowPath);
    await poll(() => form.findRow(id) === null || null, 2000);
    reply(id, NO_ACTIONS, action);
    return;
  }
  const toIndex = action === "move-up" ? index - 1 : index + 1;
  const newPath = `${listPath}.${toIndex}`;
  form.moveRow(rowPath, toIndex);
  // First and last change with the move, so wait for the form to have it.
  await poll(() => form.findRow(id) === newPath || null, 2000);
  reply(id, form.getState(newPath), action);
  findRowElement(newPath, form.root())?.scrollIntoView({
    behavior: "smooth",
    block: "nearest",
  });
};

/** Actions run one at a time: each must see the result of the one before. */
const runAfter = async (
  previous: Promise<void>,
  id: string,
  action: RowAction,
  reply: Reply
) => {
  await previous;
  try {
    await runAction(id, action, reply);
  } catch (error) {
    warn(`Couldn't ${action}: ${error}`);
    // The preview is waiting for an answer.
    reply(id, NO_ACTIONS);
  }
};

/**
 * Admin side of click-to-edit. Registered as an admin provider by the plugin:
 * listens for clicks reported by the Live Preview iframe and opens the block
 * and field they belong to.
 */
export const ClickToEditAdmin = ({
  children,
  allowedOrigins,
  colors,
  actions = true,
}: ClickToEditAdminProps) => {
  // A stable key, so a new array with the same origins doesn't re-subscribe.
  const originsKey = (allowedOrigins ?? []).join(",");
  const colorsKey = JSON.stringify(colors ?? {});

  useEffect(() => {
    const extraOrigins = originsKey ? originsKey.split(",") : [];
    const { admin, ...preview } = JSON.parse(colorsKey) as ClickToEditColors;
    const adminColor = isSafeColor(admin) ? admin : undefined;
    const isAllowedOrigin = (origin: string) =>
      origin === window.location.origin || extraOrigins.includes(origin);
    // Only the Live Preview iframe of this very page may talk to the form.
    const isFromFrame = (event: MessageEvent) =>
      [...document.querySelectorAll("iframe")].some(
        (frame) => frame.contentWindow === event.source
      );
    let queue = Promise.resolve();

    const onMessage = (
      event: MessageEvent<{
        type?: string;
        path?: unknown;
        id?: unknown;
        field?: unknown;
        text?: unknown;
        action?: unknown;
        ids?: unknown;
        paths?: unknown;
      }>
    ) => {
      const data = event.data;
      if (data?.type === READY_TYPE) {
        const defaultOutline = isPayload4() ? PAYLOAD_4_PRIMARY : undefined;
        if (
          (Object.keys(preview).length > 0 || defaultOutline) &&
          isAllowedOrigin(event.origin) &&
          isFromFrame(event)
        ) {
          const config: ClickToEditConfigMessage = {
            colors: preview,
            ...(defaultOutline && { defaultOutline }),
            type: CONFIG_TYPE,
          };
          (event.source as Window).postMessage(config, event.origin);
        }
        return;
      }
      if (
        (data?.type !== MESSAGE_TYPE &&
          data?.type !== ACTION_TYPE &&
          data?.type !== CHECK_TYPE) ||
        !isFromFrame(event)
      ) {
        return;
      }
      if (!isAllowedOrigin(event.origin)) {
        warn(
          `Ignored a message from "${event.origin}". If that is your preview, add exactly this origin to the plugin's \`allowedOrigins\`.`
        );
        return;
      }
      if (data.type === CHECK_TYPE) {
        const ids = toKeys(data.ids);
        void answerCheck({ ids, paths: toKeys(data.paths) }, event);
        return;
      }
      if (data.type === ACTION_TYPE) {
        const { id, action } = data;
        if (actions && isSafePath(id) && isRowAction(action)) {
          queue = runAfter(queue, id, action, replyTo(event));
        }
        return;
      }
      const target = toTarget(data);
      if (target === null) {
        return;
      }
      const { path, row } = target;
      const rowElementId = row && rowIds(row.rowPath).at(-1);
      void revealTarget({
        path,
        text: typeof data.text === "string" ? data.text : "",
        color: adminColor,
        root: row?.form.root(),
        // As soon as the row is there, without waiting for the field in it.
        onRow: (element) => {
          if (actions && row && element.id === rowElementId) {
            replyTo(event)(row.id, row.form.getState(row.rowPath));
          }
        },
        onNotFound: () => {
          warn(
            `Couldn't find "${path}" in the form. Check the field name; fields in another tab aren't rendered.`
          );
        },
      });
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [originsKey, colorsKey, actions]);

  return children;
};
