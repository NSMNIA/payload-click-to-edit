import { splitRowPath } from "../path.js";
import type { FormFields } from "../path.js";
import type { RowAction, RowState } from "../shared.js";

export const NO_ACTIONS: RowState = {
  canMoveDown: false,
  canMoveUp: false,
  canRemove: false,
};

export const isAllowed = (state: RowState, action: RowAction): boolean =>
  ({
    "move-down": state.canMoveDown,
    "move-up": state.canMoveUp,
    remove: state.canRemove,
  })[action];

/** Rows in a list: the list's own row state, else the row ids in the form. */
const countRows = (fields: FormFields, listPath: string): number =>
  fields[listPath]?.rows?.length ??
  Object.keys(fields).filter(
    (key) =>
      key.startsWith(`${listPath}.`) &&
      /^\d+\.id$/u.test(key.slice(listPath.length + 1))
  ).length;

/**
 * What Payload's own UI offers for this row. Payload has no API for it, so it is
 * read from the row's header: no actions menu means read-only, no drag handle
 * means not sortable. Block and array rows share this markup.
 */
export const getRowState = ({
  row,
  rowPath,
  fields,
  disabled,
}: {
  row: Element | null;
  rowPath: string;
  fields: FormFields;
  /** The whole form is disabled. */
  disabled?: boolean;
}): RowState => {
  // Rows contain rows, but a row's own header comes first.
  const header = row?.querySelector(".collapsible__toggle-wrap");
  const { listPath, index } = splitRowPath(rowPath);
  const count = countRows(fields, listPath);
  if (disabled || !header?.querySelector(".array-actions") || index >= count) {
    return NO_ACTIONS;
  }
  const sortable = header.querySelector(".collapsible__drag") !== null;
  return {
    canMoveDown: sortable && index < count - 1,
    canMoveUp: sortable && index > 0,
    canRemove: true,
  };
};
