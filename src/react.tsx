import type { ReactNode } from "react";

import type { FormPath } from "./path.js";
import { blockAttributes, editable } from "./shared.js";
import type { BlockWithId, EditableBlock } from "./shared.js";

export { ClickToEdit } from "./preview.js";
export type { ClickToEditLabels, ClickToEditProps } from "./preview.js";
export { editable } from "./shared.js";
export type { EditableBlock } from "./shared.js";

export type EditableProps<T extends EditableBlock = EditableBlock> = {
  /** Pass `false` outside preview mode to render the children untouched. */
  enabled?: boolean;
  children: ReactNode;
} & (
  | {
      /** A block or array row. */
      block: T & BlockWithId<T>;
      /** A field in it. */
      field?: string;
      path?: never;
      label?: never;
    }
  | {
      /** A field on the document itself. */
      field: string;
      block?: never;
      path?: never;
      label?: never;
    }
  | {
      /** Form path of the thing inside, e.g. `["layout", 2]` or `"title"`. */
      path: FormPath;
      /** Label shown on the hover outline. */
      label?: string;
      block?: never;
      field?: never;
    }
);

const attributesOf = <T extends EditableBlock>(
  props: EditableProps<T>
): Record<string, string> => {
  if (props.path !== undefined) {
    return editable(props.path, props.label);
  }
  // A `block` prop that turns out empty must not fall back to a document field.
  if ("block" in props) {
    return blockAttributes(props.block, props.field);
  }
  return editable(props.field);
};

/**
 * Wraps children in a box-less element carrying the click-to-edit attributes,
 * without changing the layout. Server-component safe.
 */
export const Editable = <T extends EditableBlock>(props: EditableProps<T>) => {
  const { enabled = true, children } = props;
  const attributes = enabled ? attributesOf(props) : {};
  // Nothing to mark (disabled, or a block without an id): no wrapper either.
  return Object.keys(attributes).length > 0 ? (
    <div style={{ display: "contents" }} {...attributes}>
      {children}
    </div>
  ) : (
    children
  );
};
