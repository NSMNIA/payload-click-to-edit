import { isRowPath } from "../path.js";
import {
  BACKGROUND,
  COLOR,
  CONFIG_TYPE,
  DEFAULT_OUTLINE_VARIABLE,
  FOREGROUND,
  HALO,
  FIELD_ATTRIBUTE,
  ID_ATTRIBUTE,
  LABEL_ATTRIBUTE,
  MESSAGE_TYPE,
  PATH_ATTRIBUTE,
  READY_TYPE,
  PREVIEW_COLOR_KEYS,
  colorVariable,
  isSafeColor,
} from "../shared.js";
import type {
  PreviewColors,
  ClickToEditConfigMessage,
  ClickToEditMessage,
} from "../shared.js";
import { getRect } from "./rect.js";
import { watchScope } from "./scope.js";
import { createToolbar } from "./toolbar.js";
import type { ToolbarLabel } from "./toolbar.js";

/** What the highlighted element is, shown in the hover label. */
export type TargetKind =
  | "block"
  | "field"
  | "heading"
  | "text"
  | "link"
  | "button"
  | "image"
  | "video"
  | "item"
  | "input";

/** Translations for the default hover label and the toolbar. */
export type ClickToEditLabels = Partial<
  Record<TargetKind | ToolbarLabel | "edit", string>
>;

export interface OverlayOptions {
  /** Origin of the admin that frames this page; messages are only sent there. */
  adminOrigin: string;
  /**
   * Text of the hover label, from the block's label and what is highlighted
   * (`"button"`, `"heading"`, …). Default: `Edit: hero · button`.
   * Wins over `labels`.
   */
  formatLabel?: (label: string, kind: TargetKind) => string;
  /** Words of the default hover label and the toolbar, e.g. `{ edit: "Bewerk" }`. */
  labels?: ClickToEditLabels;
  /**
   * Colours of this page. They win over the plugin's `colors` and over the
   * `--click-to-edit-outline|background|foreground` CSS variables.
   */
  colors?: PreviewColors;
}

const MAX_TEXT = 300;

const getClickedText = (target: Element): string => {
  if (target instanceof HTMLImageElement) {
    return target.alt.trim();
  }
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement
  ) {
    return target.value.trim() || target.placeholder.trim();
  }
  return (target.textContent ?? "")
    .replaceAll(/\s+/gu, " ")
    .trim()
    .slice(0, MAX_TEXT);
};

/** Elements that carry content of their own: what you point at is one of these. */
const CONTENT_SELECTOR =
  "a, button, h1, h2, h3, h4, h5, h6, p, li, img, picture, video, blockquote, figcaption, label, summary, dt, dd, th, td, input, textarea, select";

const kindOf = (el: Element): TargetKind => {
  const tag = el.tagName.toLowerCase();
  if (/^h[1-6]$/u.test(tag)) {
    return "heading";
  }
  switch (tag) {
    case "a": {
      return "link";
    }
    case "button": {
      return "button";
    }
    case "img":
    case "picture": {
      return "image";
    }
    case "video": {
      return "video";
    }
    case "li":
    case "th":
    case "td": {
      return "item";
    }
    case "input":
    case "textarea":
    case "select": {
      return "input";
    }
    default: {
      return "text";
    }
  }
};

const hasOwnText = (el: Element): boolean =>
  [...el.childNodes].some(
    (node) =>
      node.nodeType === Node.TEXT_NODE && Boolean(node.textContent?.trim())
  );

export interface ResolvedTarget {
  /** The marked element the path or id comes from. */
  editable: Element;
  /** The element to outline: the thing under the cursor. */
  highlight: Element;
  kind: TargetKind;
}

/**
 * What a hover or click means. A field marker (`layout.0.heading`) names
 * exactly one thing, as does a row id with a field. Inside a block marker
 * (`layout.0`, or a row id without a field) the outline goes to
 * the content element under the cursor (button, link, heading, paragraph,
 * image…), or the bare element holding text, and only to the whole block when
 * the cursor is on padding or empty space.
 */
export const resolveTarget = (
  target: EventTarget | null,
  isIgnored: (marker: Element) => boolean = () => false
): ResolvedTarget | null => {
  if (!(target instanceof Element)) {
    return null;
  }
  const marker = `[${PATH_ATTRIBUTE}], [${ID_ATTRIBUTE}]`;
  let editable = target.closest(marker);
  while (editable && isIgnored(editable)) {
    editable = editable.parentElement?.closest(marker) ?? null;
  }
  if (!editable) {
    return null;
  }
  const isRow = editable.hasAttribute(ID_ATTRIBUTE)
    ? !editable.getAttribute(FIELD_ATTRIBUTE)
    : isRowPath(editable.getAttribute(PATH_ATTRIBUTE) ?? "");
  if (!isRow) {
    return { editable, highlight: editable, kind: "field" };
  }
  const content = target.closest(CONTENT_SELECTOR);
  if (content && content !== editable && editable.contains(content)) {
    return { editable, highlight: content, kind: kindOf(content) };
  }
  if (target !== editable && hasOwnText(target)) {
    return { editable, highlight: target, kind: "text" };
  }
  return { editable, highlight: editable, kind: "block" };
};

/** Default hover label. */
export const defaultFormatLabel = (
  label: string,
  kind: TargetKind,
  labels: ClickToEditLabels = {}
): string => {
  const prefix = `${labels.edit ?? "Edit"}: ${label}`;
  return kind === "block" || kind === "field"
    ? prefix
    : `${prefix} · ${labels[kind] ?? kind}`;
};

/** Name of a marked element. A row id means nothing to a reader, so never that. */
const nameOf = (el: Element, labels: ClickToEditLabels): string =>
  el.getAttribute(LABEL_ATTRIBUTE) ??
  (el.hasAttribute(ID_ATTRIBUTE)
    ? (el.getAttribute(FIELD_ATTRIBUTE) ?? labels.item ?? "item")
    : (el.getAttribute(PATH_ATTRIBUTE) ?? ""));

/** How the message names the marked element: by row id, or by path. */
const addressOf = (el: Element) => {
  const id = el.getAttribute(ID_ATTRIBUTE);
  if (id === null) {
    return { path: el.getAttribute(PATH_ATTRIBUTE) ?? "" };
  }
  const field = el.getAttribute(FIELD_ATTRIBUTE);
  return field ? { field, id } : { id };
};

/**
 * Outline the editable element under the cursor and report clicks to the
 * admin. Returns a function that removes everything again.
 */
export const mountOverlay = ({
  adminOrigin,
  labels = {},
  formatLabel = (label, kind) => defaultFormatLabel(label, kind, labels),
  colors = {},
}: OverlayOptions): (() => void) => {
  const box = document.createElement("div");
  const tag = document.createElement("span");
  // Colours are custom properties, so the site can set them in its own CSS
  // (`:root { --click-to-edit-outline: var(--brand) }`) and an option or the
  // admin's config can override them on the box.
  box.style.cssText =
    "position:fixed;pointer-events:none;z-index:2147483647;display:none;" +
    `outline:2px solid ${COLOR};outline-offset:-2px;box-shadow:${HALO};background:color-mix(in srgb, ${COLOR} 8%, transparent);` +
    "transition:top .06s,left .06s,width .06s,height .06s";
  tag.style.cssText =
    `position:absolute;top:-22px;left:0;background:${BACKGROUND};color:${FOREGROUND};` +
    `font:600 11px/1 system-ui,sans-serif;padding:4px 6px;white-space:nowrap;box-shadow:${HALO}`;
  box.append(tag);
  document.body.append(box);

  const toolbar = createToolbar({
    adminOrigin,
    labels,
    ignore: box,
    onRender: () => place(),
  });
  const setColor = (variable: string, value: string) => {
    box.style.setProperty(variable, value);
    toolbar.element.style.setProperty(variable, value);
  };
  for (const key of PREVIEW_COLOR_KEYS) {
    const value = colors[key];
    if (value !== undefined) {
      setColor(colorVariable(key), value);
    }
  }

  let current: ResolvedTarget | null = null;

  // Markers of other documents than the one being edited are left alone.
  const scope = watchScope({
    adminOrigin,
    onChange: () => {
      if (current && scope.isIgnored(current.editable)) {
        current = null;
        place();
      }
    },
  });
  const resolve = (target: EventTarget | null) =>
    resolveTarget(target, scope.isIgnored);

  // A declaration, so the toolbar can call it.
  function place() {
    const rect = current ? getRect(current.highlight) : null;
    if (!current || !rect) {
      box.style.display = "none";
      return;
    }
    box.style.display = "block";
    box.style.top = `${rect.top}px`;
    box.style.left = `${rect.left}px`;
    box.style.width = `${rect.width}px`;
    box.style.height = `${rect.height}px`;
    tag.textContent = formatLabel(
      nameOf(current.editable, labels),
      current.kind
    );
    placeTag(rect);
  }

  /**
   * Above the box so small targets (a button) stay visible, below near the top
   * edge, and never under the toolbar. Worked out from where the box is going:
   * it slides there, so measuring the label now would give the old place.
   */
  function placeTag(rect: DOMRect) {
    const isNearTop = rect.top < 26;
    tag.style.top = isNearTop ? "100%" : "-22px";
    const coveredAt = (top: number) =>
      toolbar.coveredUntil({
        bottom: top + tag.offsetHeight,
        left: rect.left,
        right: rect.left + tag.offsetWidth,
        top,
      });
    const above = rect.top - 22;
    const covered = coveredAt(isNearTop ? rect.bottom : above);
    if (covered === null) {
      return;
    }
    const other = isNearTop ? above : rect.bottom;
    if (other >= 0 && coveredAt(other) === null) {
      tag.style.top = isNearTop ? "-22px" : "100%";
    } else {
      tag.style.top = `${covered - rect.top + 2}px`;
    }
  }

  const onOver = (event: MouseEvent) => {
    current = event.target === toolbar.element ? null : resolve(event.target);
    place();
  };

  const onClick = (event: MouseEvent) => {
    // Cmd/Ctrl-click keeps working as a normal click, e.g. to follow a link.
    // Clicks inside the toolbar's shadow root arrive as clicks on its host.
    if (event.metaKey || event.ctrlKey || event.target === toolbar.element) {
      return;
    }
    const resolved = resolve(event.target);
    if (!resolved || !(event.target instanceof Element)) {
      toolbar.select(null);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const message: ClickToEditMessage = {
      ...addressOf(resolved.editable),
      // On padding the whole block's text is meaningless, so use what was hit.
      text: getClickedText(
        resolved.kind === "block" ? event.target : resolved.highlight
      ),
      type: MESSAGE_TYPE,
    };
    window.parent.postMessage(message, adminOrigin);
    // Only rows found by id get a toolbar: an index in a path can be stale.
    toolbar.select(message.id ?? null);
  };

  const onLeave = () => {
    current = null;
    place();
  };

  // For each colour without an option, take the ones set in the plugin config: the admin
  // sends it once we say we are listening. Only the admin frame is believed.
  const onConfig = (event: MessageEvent<Partial<ClickToEditConfigMessage>>) => {
    if (
      event.source !== window.parent ||
      event.origin !== adminOrigin ||
      event.data?.type !== CONFIG_TYPE
    ) {
      return;
    }
    for (const key of PREVIEW_COLOR_KEYS) {
      const value = event.data.colors?.[key];
      // An option on the component wins over the plugin config.
      if (colors[key] === undefined && isSafeColor(value)) {
        setColor(colorVariable(key), value);
      }
    }
    const { defaultOutline } = event.data;
    if (isSafeColor(defaultOutline)) {
      setColor(DEFAULT_OUTLINE_VARIABLE, defaultOutline);
    }
  };
  if (PREVIEW_COLOR_KEYS.some((key) => colors[key] === undefined)) {
    window.addEventListener("message", onConfig);
    window.parent.postMessage({ type: READY_TYPE }, adminOrigin);
  }

  document.addEventListener("mouseover", onOver);
  document.addEventListener("click", onClick, true);
  document.documentElement.addEventListener("mouseleave", onLeave);
  window.addEventListener("scroll", place, true);
  window.addEventListener("resize", place);

  return () => {
    document.removeEventListener("mouseover", onOver);
    document.removeEventListener("click", onClick, true);
    document.documentElement.removeEventListener("mouseleave", onLeave);
    window.removeEventListener("scroll", place, true);
    window.removeEventListener("resize", place);
    window.removeEventListener("message", onConfig);
    toolbar.destroy();
    scope.destroy();
    box.remove();
  };
};
