import { toPath } from "./path.js";
import type { FormPath } from "./path.js";

/** `postMessage` type the preview sends to the admin. */
export const MESSAGE_TYPE = "payload-click-to-edit:select";

/** Attribute that marks an element as editable and names its form path. */
export const PATH_ATTRIBUTE = "data-payload-path";

/** Attribute with a human label, shown on the hover outline. */
export const LABEL_ATTRIBUTE = "data-payload-label";

export interface ClickToEditMessage {
  type: typeof MESSAGE_TYPE;
  /** Form path of the clicked element: a field (`title`) or a row (`layout.1`). */
  path: string;
  /** Visible text (or image alt) of the clicked element, used to find a field in a row. */
  text: string;
}

/**
 * Attributes that make an element clickable in the Live Preview.
 * Spread them onto any element; works in server components.
 *
 * ```tsx
 * <section {...editable(["layout", index], "hero")}>
 * <h1 {...editable("title")}>
 * ```
 */
export const editable = (
  path: FormPath,
  label?: string
): Record<string, string> => ({
  [PATH_ATTRIBUTE]: toPath(path),
  ...(label ? { [LABEL_ATTRIBUTE]: label } : {}),
});
