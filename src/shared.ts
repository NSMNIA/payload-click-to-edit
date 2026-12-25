import { toPath } from "./path.js";
import type { FormPath } from "./path.js";

/** `postMessage` type the preview sends to the admin. */
export const MESSAGE_TYPE = "payload-click-to-edit:select";

/** The preview tells the admin it is listening, so the admin can send its config. */
export const READY_TYPE = "payload-click-to-edit:ready";

/** The admin sends the plugin options the preview needs (the colour). */
export const CONFIG_TYPE = "payload-click-to-edit:config";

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

/**
 * Colours. Each is any CSS colour or an expression like `var(--brand)`, which
 * the website resolves with its own CSS variables.
 */
export interface ClickToEditColors {
  /** Website: the outline and its faint fill. Default `#2563eb`. */
  outline?: string;
  /** Website: background of the hover label. Default: `outline`. */
  background?: string;
  /** Website: text of the hover label. Default `#fff`. */
  foreground?: string;
  /**
   * Admin: the flash on the field you land on. Default: Payload's own focus
   * colour (`--theme-success-500`), so it follows the admin theme.
   */
  admin?: string;
}

/** The colours that apply on the website, which is where the CSS variables live. */
export type PreviewColors = Omit<ClickToEditColors, "admin">;

export const PREVIEW_COLOR_KEYS = [
  "outline",
  "background",
  "foreground",
] as const;

/** CSS custom property a site can set for each website colour. */
export const colorVariable = (key: keyof PreviewColors): string =>
  `--click-to-edit-${key}`;

export interface ClickToEditConfigMessage {
  type: typeof CONFIG_TYPE;
  colors?: PreviewColors;
}

/**
 * A value that is safe to use as the highlight colour: a plain CSS colour or
 * `var(--x)` expression, with nothing that could close the declaration or load
 * a resource. The preview applies it as a custom property, so a hostile string
 * must never get through.
 */
export const isSafeColor = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= 200 &&
  /^[\w\s#%.,()/+-]+$/u.test(value) &&
  !/url\(|expression\(|image/iu.test(value) &&
  (typeof CSS === "undefined" ||
    typeof CSS.supports !== "function" ||
    CSS.supports("color", value));
