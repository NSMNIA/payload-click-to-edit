import { isRowPath } from "../path.js";
import {
  CONFIG_TYPE,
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

export interface OverlayOptions {
  /** Origin of the admin that frames this page; messages are only sent there. */
  adminOrigin: string;
  /**
   * Text of the hover label, from the block's label and what is highlighted
   * (`"button"`, `"heading"`, …). Default: `Edit: hero · button`.
   */
  formatLabel?: (label: string, kind: TargetKind) => string;
  /**
   * Colours of this page. They win over the plugin's `colors` and over the
   * `--click-to-edit-outline|background|foreground` CSS variables.
   */
  colors?: PreviewColors;
}

const MAX_TEXT = 300;

/** `display: contents` elements have no box, so use the union of their children. */
const getRect = (el: Element): DOMRect | null => {
  if (getComputedStyle(el).display !== "contents") {
    return el.getBoundingClientRect();
  }
  const rects = [...el.children].map((child) => child.getBoundingClientRect());
  if (rects.length === 0) {
    return null;
  }
  const left = Math.min(...rects.map((r) => r.left));
  const top = Math.min(...rects.map((r) => r.top));
  const right = Math.max(...rects.map((r) => r.right));
  const bottom = Math.max(...rects.map((r) => r.bottom));
  return new DOMRect(left, top, right - left, bottom - top);
};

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
  /** The marked element the path comes from. */
  editable: Element;
  /** The element to outline: the thing under the cursor. */
  highlight: Element;
  kind: TargetKind;
}

/**
 * What a hover or click means. A field marker (`layout.0.heading`) names
 * exactly one thing. Inside a block marker (`layout.0`) the outline goes to
 * the content element under the cursor (button, link, heading, paragraph,
 * image…), or the bare element holding text, and only to the whole block when
 * the cursor is on padding or empty space.
 */
export const resolveTarget = (
  target: EventTarget | null
): ResolvedTarget | null => {
  if (!(target instanceof Element)) {
    return null;
  }
  const editable = target.closest(`[${PATH_ATTRIBUTE}]`);
  if (!editable) {
    return null;
  }
  if (!isRowPath(editable.getAttribute(PATH_ATTRIBUTE) ?? "")) {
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
export const defaultFormatLabel = (label: string, kind: TargetKind): string =>
  kind === "block" || kind === "field"
    ? `Edit: ${label}`
    : `Edit: ${label} · ${kind}`;

/**
 * Outline the editable element under the cursor and report clicks to the
 * admin. Returns a function that removes everything again.
 */
export const mountOverlay = ({
  adminOrigin,
  formatLabel = defaultFormatLabel,
  colors = {},
}: OverlayOptions): (() => void) => {
  const box = document.createElement("div");
  const tag = document.createElement("span");
  // Colours are custom properties, so the site can set them in its own CSS
  // (`:root { --click-to-edit-outline: var(--brand) }`) and an option or the
  // admin's config can override them on the box.
  const COLOR = "var(--click-to-edit-outline, #2563eb)";
  const BACKGROUND = `var(--click-to-edit-background, ${COLOR})`;
  const FOREGROUND = "var(--click-to-edit-foreground, #fff)";
  box.style.cssText =
    "position:fixed;pointer-events:none;z-index:2147483647;display:none;" +
    `outline:2px solid ${COLOR};outline-offset:-2px;background:color-mix(in srgb, ${COLOR} 8%, transparent);` +
    "transition:top .06s,left .06s,width .06s,height .06s";
  tag.style.cssText =
    `position:absolute;top:-22px;left:0;background:${BACKGROUND};color:${FOREGROUND};` +
    "font:600 11px/1 system-ui,sans-serif;padding:4px 6px;white-space:nowrap";
  for (const key of PREVIEW_COLOR_KEYS) {
    const value = colors[key];
    if (value !== undefined) {
      box.style.setProperty(colorVariable(key), value);
    }
  }
  box.append(tag);
  document.body.append(box);

  let current: ResolvedTarget | null = null;

  const place = () => {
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
      current.editable.getAttribute(LABEL_ATTRIBUTE) ??
        current.editable.getAttribute(PATH_ATTRIBUTE) ??
        "",
      current.kind
    );
    // Above the box so small targets (a button) stay visible; below near the top edge.
    tag.style.top = rect.top < 26 ? "100%" : "-22px";
  };

  const onOver = (event: MouseEvent) => {
    current = resolveTarget(event.target);
    place();
  };

  const onClick = (event: MouseEvent) => {
    // Cmd/Ctrl-click keeps working as a normal click, e.g. to follow a link.
    if (event.metaKey || event.ctrlKey) {
      return;
    }
    const resolved = resolveTarget(event.target);
    if (!resolved || !(event.target instanceof Element)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const message: ClickToEditMessage = {
      path: resolved.editable.getAttribute(PATH_ATTRIBUTE) ?? "",
      // On padding the whole block's text is meaningless, so use what was hit.
      text: getClickedText(
        resolved.kind === "block" ? event.target : resolved.highlight
      ),
      type: MESSAGE_TYPE,
    };
    window.parent.postMessage(message, adminOrigin);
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
        box.style.setProperty(colorVariable(key), value);
      }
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
    box.remove();
  };
};
