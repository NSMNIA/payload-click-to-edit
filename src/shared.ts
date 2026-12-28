import { toPath } from "./path.js";
import type { FormPath } from "./path.js";

/** `postMessage` type the preview sends to the admin. */
export const MESSAGE_TYPE = "payload-click-to-edit:select";

/** The preview tells the admin it is listening, so the admin can send its config. */
export const READY_TYPE = "payload-click-to-edit:ready";

/** The admin sends the plugin options the preview needs (the colour). */
export const CONFIG_TYPE = "payload-click-to-edit:config";

/** The admin tells the preview what may be done with the clicked row. */
export const ROW_TYPE = "payload-click-to-edit:row";

/** The preview asks the admin to move or remove a row. */
export const ACTION_TYPE = "payload-click-to-edit:action";

export const ROW_ACTIONS = ["move-up", "move-down", "remove"] as const;

export type RowAction = (typeof ROW_ACTIONS)[number];

/** What may be done with a block or array row right now. */
export interface RowState {
  canMoveUp: boolean;
  canMoveDown: boolean;
  canRemove: boolean;
}

export interface ClickToEditRowMessage extends RowState {
  type: typeof ROW_TYPE;
  id: string;
  /** Set when this follows an action that was carried out. */
  done?: RowAction;
}

export interface ClickToEditActionMessage {
  type: typeof ACTION_TYPE;
  id: string;
  action: RowAction;
}

export const isRowAction = (value: unknown): value is RowAction =>
  (ROW_ACTIONS as readonly unknown[]).includes(value);

/** The preview asks which of its markers aren't in the form open in the admin. */
export const CHECK_TYPE = "payload-click-to-edit:check";

/** The admin's answer: the markers of other documents. */
export const UNKNOWN_TYPE = "payload-click-to-edit:unknown";

/** Attribute that marks an element as editable and names its form path. */
export const PATH_ATTRIBUTE = "data-payload-path";

/** Attribute that names a block or array row by its id, instead of a path. */
export const ID_ATTRIBUTE = "data-payload-id";

/** Attribute that names a field inside the row of `data-payload-id`. */
export const FIELD_ATTRIBUTE = "data-payload-field";

/** Attribute with a human label, shown on the hover outline. */
export const LABEL_ATTRIBUTE = "data-payload-label";

/**
 * A click in the preview. It names either a form path (`title`, `layout.1`) or
 * a row id, optionally with a field inside that row.
 */
export type ClickToEditMessage = {
  type: typeof MESSAGE_TYPE;
  /** Visible text (or image alt) of the clicked element, used to find a field in a row. */
  text: string;
} & (
  | { path: string; id?: never; field?: never }
  | { id: string; field?: string; path?: never }
);

/** Row ids and form paths marked in the preview. */
export interface ClickToEditMarkers {
  ids: string[];
  paths: string[];
}

export type ClickToEditCheckMessage = ClickToEditMarkers & {
  type: typeof CHECK_TYPE;
};

export type ClickToEditUnknownMessage = ClickToEditMarkers & {
  type: typeof UNKNOWN_TYPE;
};

/**
 * A block or array row from Payload's data: anything with an `id` property,
 * such as the generated block types.
 */
export interface EditableBlock {
  id?: string | number | null;
  blockType?: string | null;
}

/** `never` for types that have no `id` property at all, so they are rejected. */
export type BlockWithId<T> = "id" extends keyof T ? T : never;

/** Attributes for a block or row (or a field in it). Empty without an id. */
export const blockAttributes = (
  block: EditableBlock | null | undefined,
  field?: string
): Record<string, string> => {
  const id = String(block?.id ?? "");
  if (!id) {
    return {};
  }
  return {
    [ID_ATTRIBUTE]: id,
    ...(field ? { [FIELD_ATTRIBUTE]: field } : {}),
    ...(block?.blockType ? { [LABEL_ATTRIBUTE]: block.blockType } : {}),
  };
};

/**
 * Attributes that make an element clickable in the Live Preview.
 * Spread them onto any element; works in server components.
 *
 * ```tsx
 * <section {...editable(block)}>          // a block or array row
 * <h1 {...editable(block, "heading")}>    // a field in it
 * <h1 {...editable("title")}>             // a field on the document
 * ```
 */
export function editable<T extends EditableBlock>(
  block: T & BlockWithId<T>,
  field?: string
): Record<string, string>;
export function editable(
  path: FormPath,
  label?: string
): Record<string, string>;
export function editable(
  target: FormPath | EditableBlock,
  extra?: string
): Record<string, string> {
  // An array is a path, not a block.
  if (typeof target === "string" || Array.isArray(target)) {
    return {
      [PATH_ATTRIBUTE]: toPath(target as FormPath),
      ...(extra ? { [LABEL_ATTRIBUTE]: extra } : {}),
    };
  }
  return blockAttributes(target as EditableBlock, extra);
}

/**
 * Colours. Each is any CSS colour or an expression like `var(--brand)`, which
 * the website resolves with its own CSS variables.
 */
export interface ClickToEditColors {
  /**
   * Website: the outline and its faint fill. Default: the primary colour of the
   * admin, `#2f2f2f` in Payload 3 and `#0d99ff` in Payload 4.
   */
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

/** Set by the admin, so a site's own CSS variable still wins over it. */
export const DEFAULT_OUTLINE_VARIABLE = "--click-to-edit-default-outline";

/** How the preview's own elements use the colours. */
export const COLOR = `var(--click-to-edit-outline, var(${DEFAULT_OUTLINE_VARIABLE}, #2f2f2f))`;
export const BACKGROUND = `var(--click-to-edit-background, ${COLOR})`;
export const FOREGROUND = "var(--click-to-edit-foreground, #fff)";
/** A light rim, so the dark default still shows on a dark website. */
export const HALO = "0 0 0 1px rgb(255 255 255/.6)";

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
  /** The outline when nothing else sets one. */
  defaultOutline?: string;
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
