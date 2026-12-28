import { describe, expect, it } from "vitest";

import {
  fieldId,
  findRowPath,
  isRowPath,
  isSafePath,
  rowIds,
  toPath,
} from "../src/path.js";

describe("toPath", () => {
  it("joins segments", () => {
    expect(toPath(["layout", 1, "fields", "blocks", 0])).toBe(
      "layout.1.fields.blocks.0"
    );
  });
  it("keeps strings", () => {
    expect(toPath("title")).toBe("title");
  });
});

describe("rowIds", () => {
  it("returns the Payload row id of every index, outermost first", () => {
    expect(rowIds("layout.1.fields.blocks.0")).toEqual([
      "layout-row-1",
      "layout-1-fields-blocks-row-0",
    ]);
  });
  it("includes the rows above a field", () => {
    expect(rowIds("layout.2.heading")).toEqual(["layout-row-2"]);
  });
  it("is empty for a top-level field", () => {
    expect(rowIds("title")).toEqual([]);
  });
});

describe("isRowPath", () => {
  it("is true when the path ends in an index", () => {
    expect(isRowPath("layout.3")).toBe(true);
    expect(isRowPath("layout.3.fields.blocks.0")).toBe(true);
  });
  it("is false for a field", () => {
    expect(isRowPath("layout.3.heading")).toBe(false);
    expect(isRowPath("title")).toBe(false);
  });
});

describe("fieldId", () => {
  it("replaces dots with double underscores", () => {
    expect(fieldId("layout.0.heading")).toBe("field-layout__0__heading");
  });
});

describe("isSafePath", () => {
  it("accepts form paths", () => {
    expect(isSafePath("layout.0.fields.blocks.1")).toBe(true);
    expect(isSafePath("my-group.title")).toBe(true);
  });
  it("rejects anything that could break out of a selector", () => {
    expect(isSafePath('a"] , body')).toBe(false);
    expect(isSafePath("")).toBe(false);
    expect(isSafePath(42)).toBe(false);
    expect(isSafePath(undefined)).toBe(false);
  });
});

describe("findRowPath", () => {
  const fields = {
    id: { value: "doc" },
    "layout.0.id": { value: "b1" },
    "layout.0.meta.id": { value: "custom" },
    "layout.1.id": { value: "b2" },
    "layout.1.fields.blocks.0.id": { value: "nested" },
    "layout.1.fields.blocks.0.quotes.1.id": { value: "item" },
    "rows.0.id": { value: 7 },
    "rows.1.id": {},
    title: { value: "b1" },
  };

  it("finds blocks, nested blocks and array rows", () => {
    expect(findRowPath(fields, "b2")).toBe("layout.1");
    expect(findRowPath(fields, "nested")).toBe("layout.1.fields.blocks.0");
    expect(findRowPath(fields, "item")).toBe(
      "layout.1.fields.blocks.0.quotes.1"
    );
  });
  it("compares numeric ids as strings", () => {
    expect(findRowPath(fields, "7")).toBe("rows.0");
  });
  it("only matches row ids", () => {
    expect(findRowPath(fields, "doc")).toBeNull();
    expect(findRowPath(fields, "custom")).toBeNull();
    expect(findRowPath(fields, "missing")).toBeNull();
    expect(findRowPath(fields, "undefined")).toBeNull();
  });
});
