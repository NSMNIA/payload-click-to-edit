/**
 * The parts of Payload 3.94's `BlockRow` and `ArrayRow` that matter here: the
 * id on a wrapper around the collapsible, and the row's own header holding the
 * drag handle (sortable lists) and the actions menu (unless read-only). Array
 * rows also have a second id on their header.
 */
export const rowMarkup = (
  id: string,
  kind: "blocks" | "array" = "blocks",
  {
    readOnly = false,
    sortable = true,
    collapsed = false,
    content = "",
  }: {
    readOnly?: boolean;
    sortable?: boolean;
    collapsed?: boolean;
    content?: string;
  } = {}
) => {
  const header =
    kind === "blocks"
      ? `<div class="blocks-field__block-header">Hero</div>`
      : `<div class="array-field__row-header" id="scroll-1-row-0">Item</div>`;
  const drag = sortable ? `<div class="collapsible__drag"></div>` : "";
  const actions = readOnly
    ? ""
    : `<div class="collapsible__actions"><div class="popup array-actions"><button type="button" class="array-actions__button"></button></div></div>`;
  return `<div id="${id}"><div class="collapsible ${kind}-field__row">
    <div class="collapsible__toggle-wrap">
      <button type="button" class="collapsible__toggle collapsible__toggle--${collapsed ? "collapsed" : "open"}"></button>
      ${drag}<div class="collapsible__header-wrap">${header}</div>
      <div class="collapsible__actions-wrap">${actions}</div>
    </div>
    <div class="collapsible__content"><div class="render-fields">${content}</div></div>
  </div></div>`;
};
