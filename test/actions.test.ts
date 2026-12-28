import { afterEach, describe, expect, it } from "vitest";

import { getRowState } from "../src/dom/actions.js";
import type { FormFields } from "../src/path.js";
import { $ } from "./helpers.js";
import { rowMarkup } from "./rows.js";

const all = { canMoveDown: true, canMoveUp: true, canRemove: true };
const none = { canMoveDown: false, canMoveUp: false, canRemove: false };
const list = (path: string, count: number): FormFields => ({
  [path]: { rows: Array.from({ length: count }, () => ({})) },
});

describe.each(["blocks", "array"] as const)("getRowState (%s)", (kind) => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  const state = (
    options: Parameters<typeof rowMarkup>[2] = {},
    { index = 1, count = 3, disabled = false } = {}
  ) => {
    document.body.innerHTML = rowMarkup(`layout-row-${index}`, kind, options);
    return getRowState({
      disabled,
      fields: list("layout", count),
      row: $(`#layout-row-${index}`),
      rowPath: `layout.${index}`,
    });
  };

  it("allows everything on a middle row", () => {
    expect(state()).toEqual(all);
  });

  it("knows the first, last and only row", () => {
    expect(state({}, { index: 0 })).toEqual({ ...all, canMoveUp: false });
    expect(state({}, { index: 2 })).toEqual({ ...all, canMoveDown: false });
    expect(state({}, { count: 1, index: 0 })).toEqual({
      ...none,
      canRemove: true,
    });
  });

  it("allows nothing on a read-only row or a disabled form", () => {
    expect(state({ readOnly: true })).toEqual(none);
    expect(state({}, { disabled: true })).toEqual(none);
    expect(state({}, { count: 1 })).toEqual(none);
  });

  it("allows no moves when the list isn't sortable", () => {
    expect(state({ sortable: false })).toEqual({ ...none, canRemove: true });
  });

  it("is not confused by the headers of nested rows", () => {
    const nested = rowMarkup("layout-1-items-row-0", kind);
    expect(state({ content: nested, readOnly: true })).toEqual(none);
    expect(state({ content: nested, sortable: false })).toEqual({
      ...none,
      canRemove: true,
    });
  });

  it("allows nothing without a row element", () => {
    expect(
      getRowState({
        fields: list("layout", 2),
        row: null,
        rowPath: "layout.0",
      })
    ).toEqual(none);
  });

  it("counts the row ids when the list has no row state", () => {
    document.body.innerHTML = rowMarkup("layout-row-0", kind);
    expect(
      getRowState({
        fields: {
          "layout.0.id": { value: "a" },
          "layout.0.items.0.id": { value: "x" },
          "layout.1.id": { value: "b" },
        },
        row: $("#layout-row-0"),
        rowPath: "layout.0",
      })
    ).toEqual({ ...all, canMoveUp: false });
  });
});
