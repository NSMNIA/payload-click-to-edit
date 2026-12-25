import { LABEL_ATTRIBUTE, MESSAGE_TYPE, PATH_ATTRIBUTE } from "../shared.js";
import type { ClickToEditMessage } from "../shared.js";

export interface OverlayOptions {
  /** Origin of the admin that frames this page; messages are only sent there. */
  adminOrigin: string;
  /** Text of the hover label. Default: `Edit: <label>`. */
  formatLabel?: (label: string) => string;
  /**
   * Highlight colour: any CSS colour (`#e11d48`, `rgb(…)`, `tomato`,
   * `var(--brand)`). Default `#2563eb`.
   */
  color?: string;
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
  return (target.textContent ?? "")
    .replaceAll(/\s+/gu, " ")
    .trim()
    .slice(0, MAX_TEXT);
};

/** Innermost editable element: a field wins over the block around it. */
const findEditable = (target: EventTarget | null) =>
  target instanceof Element ? target.closest(`[${PATH_ATTRIBUTE}]`) : null;

/** Default hover label. */
export const defaultFormatLabel = (label: string): string => `Edit: ${label}`;

/**
 * Outline the editable element under the cursor and report clicks to the
 * admin. Returns a function that removes everything again.
 */
export const mountOverlay = ({
  adminOrigin,
  formatLabel = defaultFormatLabel,
  color = "#2563eb",
}: OverlayOptions): (() => void) => {
  const box = document.createElement("div");
  const tag = document.createElement("span");
  box.style.cssText =
    "position:fixed;pointer-events:none;z-index:2147483647;display:none;" +
    `outline:2px solid ${color};outline-offset:-2px;background:color-mix(in srgb, ${color} 8%, transparent);` +
    "transition:top .06s,left .06s,width .06s,height .06s";
  tag.style.cssText =
    `position:absolute;top:0;left:0;background:${color};color:#fff;` +
    "font:600 11px/1 system-ui,sans-serif;padding:4px 6px;white-space:nowrap";
  box.append(tag);
  document.body.append(box);

  let current: Element | null = null;

  const place = () => {
    const rect = current ? getRect(current) : null;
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
      current.getAttribute(LABEL_ATTRIBUTE) ??
        current.getAttribute(PATH_ATTRIBUTE) ??
        ""
    );
  };

  const onOver = (event: MouseEvent) => {
    current = findEditable(event.target);
    place();
  };

  const onClick = (event: MouseEvent) => {
    // Cmd/Ctrl-click keeps working as a normal click, e.g. to follow a link.
    if (event.metaKey || event.ctrlKey) {
      return;
    }
    const editable = findEditable(event.target);
    if (!editable || !(event.target instanceof Element)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const message: ClickToEditMessage = {
      path: editable.getAttribute(PATH_ATTRIBUTE) ?? "",
      text: getClickedText(event.target),
      type: MESSAGE_TYPE,
    };
    window.parent.postMessage(message, adminOrigin);
  };

  const onLeave = () => {
    current = null;
    place();
  };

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
    box.remove();
  };
};
