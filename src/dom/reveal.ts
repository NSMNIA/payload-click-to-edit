import { fieldId, isRowPath, rowIds } from "../path.js";
import { FIELD_SELECTOR, findBestField } from "./match.js";

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** Poll `find` until it returns something or `timeout` ms have passed. */
export const poll = async <T>(
  find: () => T | null,
  timeout: number,
  onMiss?: () => void
): Promise<T | null> => {
  const end = Date.now() + timeout;
  do {
    const found = find();
    if (found) {
      return found;
    }
    onMiss?.();
    await sleep(150);
  } while (Date.now() < end);
  return null;
};

const byId = (id: string, root: ParentNode) =>
  root.querySelector<HTMLElement>(`[id="${id}"]`);

/** The element of the row a row path names, if it is rendered. */
export const findRowElement = (
  rowPath: string,
  root: ParentNode = document
): HTMLElement | null => byId(rowIds(rowPath).at(-1) ?? "", root);

const openRow = async (row: HTMLElement) => {
  const toggle = row.querySelector<HTMLElement>(".collapsible__toggle");
  if (toggle?.classList.contains("collapsible__toggle--collapsed")) {
    toggle.click();
    await sleep(250);
  }
};

/** Payload only renders a row's fields once they scroll into view. */
const renderLazyFields = (scope: ParentNode) => {
  for (const empty of scope.querySelectorAll(".render-fields:empty")) {
    empty.scrollIntoView({ behavior: "instant", block: "nearest" });
  }
};

/**
 * The rich text editor's container: it has `data-field-path`, and before
 * Payload 3.85 only its label names the path (`for="field-a__b-<form uuid>"`).
 */
const findRichText = (path: string, root: ParentNode): HTMLElement | null => {
  const id = fieldId(path);
  return (
    root.querySelector<HTMLElement>(`[data-field-path="${path}"]`) ??
    root.querySelector(
      `.rich-text-lexical > label[for="${id}"], .rich-text-lexical > label[for^="${id}-"]`
    )?.parentElement ??
    null
  );
};

/**
 * The input behind a field path: Payload puts the id on it or a wrapper class on
 * its container. The rich text editor has neither.
 */
const findFieldByPath = (
  path: string,
  root: ParentNode
): HTMLElement | null => {
  const id = fieldId(path);
  // Paths are checked with `isSafePath`, so they need no escaping.
  const el =
    byId(id, root) ??
    root.querySelector<HTMLElement>(`[class~="${id}"]`) ??
    findRichText(path, root);
  if (!el) {
    return null;
  }
  if (el.matches(FIELD_SELECTOR)) {
    return el;
  }
  const input = el.querySelector<HTMLElement>(FIELD_SELECTOR);
  if (input) {
    return input;
  }
  // The editor mounts after its container. A read-only one is there, but has
  // `contenteditable="false"`.
  const isLoading =
    el.matches(".rich-text-lexical") && !el.querySelector("[contenteditable]");
  return isLoading ? null : el;
};

/**
 * The admin keeps to Payload's own look: the colour of its focus ring, so it
 * follows the admin's theme. Payload 3 names it `--theme-success-500`, Payload 4
 * `--color-border-selected-strong`. The site's colour only applies to the
 * outline in the preview.
 */
const DEFAULT_FLASH_COLOR =
  "var(--theme-success-500, var(--color-border-selected-strong, #2563eb))";

const flash = (el: HTMLElement, color = DEFAULT_FLASH_COLOR) => {
  el.animate?.(
    [
      { outline: `2px solid ${color}`, outlineOffset: "2px" },
      { outline: "2px solid transparent", outlineOffset: "2px" },
    ],
    { duration: 1600, easing: "ease-out" }
  );
};

/**
 * Render and open the rows a path runs through. Resolves with the innermost
 * one, `undefined` when the path has none, or `null` when a row isn't there.
 */
export const openRows = async (
  path: string,
  root: ParentNode = document,
  onRow?: (row: HTMLElement) => void
): Promise<HTMLElement | null | undefined> => {
  let row: HTMLElement | undefined;
  for (const id of rowIds(path)) {
    // A nested row only exists once the row around it has rendered its fields.
    const parent: ParentNode = row ?? root;
    const found = await poll(
      () => byId(id, root),
      2000,
      () => renderLazyFields(parent)
    );
    if (!found) {
      return null;
    }
    await openRow(found);
    onRow?.(found);
    row = found;
  }
  return row;
};

/** Counts the clicks, so that a newer one can take over from an older one. */
let latest = 0;

/**
 * Open the rows a path runs through, find the field (by path, or by the text
 * that was clicked when the path names a row), scroll to it and focus it.
 * Resolves with the element it ended on, or `null` when nothing was found.
 * `onNotFound` is called when a row or the field the path names isn't there.
 * A later call takes over: the earlier one no longer scrolls or focuses, and
 * resolves with `null`.
 */
export const revealTarget = async ({
  path,
  text,
  color,
  onNotFound,
  onRow,
  root = document,
}: {
  path: string;
  /** Clicked text, to find a field when the path names a row. */
  text: string;
  /** Colour of the flash. Default: Payload's own focus colour. */
  color?: string;
  onNotFound?: () => void;
  /** Called for each row on the path once it is open, outermost first. */
  onRow?: (row: HTMLElement) => void;
  /** Where to look, when more than one form is open. */
  root?: ParentNode;
}): Promise<HTMLElement | null> => {
  latest += 1;
  const turn = latest;
  const isSuperseded = () => turn !== latest;
  const row = await openRows(path, root, onRow);
  if (row === null) {
    onNotFound?.();
    return null;
  }

  const scope: ParentNode = row ?? root;
  let field: HTMLElement | null;

  if (isRowPath(path)) {
    field = await poll(
      () => findBestField(scope, text),
      600,
      () => renderLazyFields(scope)
    );
    // The text may sit in a collapsed array item inside this block.
    for (let round = 0; !field && round < 3; round += 1) {
      const collapsed = row?.querySelectorAll<HTMLElement>(
        ".collapsible__toggle--collapsed"
      );
      if (!collapsed || collapsed.length === 0) {
        break;
      }
      for (const toggle of collapsed) {
        toggle.click();
      }
      field = await poll(
        () => findBestField(scope, text),
        1500,
        () => renderLazyFields(scope)
      );
    }
  } else {
    field = await poll(
      () => findFieldByPath(path, root),
      2000,
      () => renderLazyFields(scope)
    );
    if (!field) {
      onNotFound?.();
    }
  }

  const target = field ?? row;
  if (!target || isSuperseded()) {
    return null;
  }
  target.scrollIntoView({ behavior: "smooth", block: "center" });
  flash(target, color);
  if (field) {
    // Inputs in a row that is still animating open ignore focus(), so retry.
    for (let i = 0; i < 10 && !isSuperseded(); i += 1) {
      field.focus({ preventScroll: true });
      // Stop once it has worked: focus that moves afterwards is meant to.
      if (document.activeElement === field) {
        break;
      }
      await sleep(100);
    }
  }
  return target;
};
