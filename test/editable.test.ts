import { createElement } from "react";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import * as react from "../src/react.js";
import { editable } from "../src/shared.js";

/** Shaped like Payload's generated types: no index signature, optional id. */
interface HeroBlock {
  heading: string;
  id?: string | null;
  blockName?: string | null;
  blockType: "hero";
}
interface QuoteBlock {
  quote?: string | null;
  id?: string | null;
  blockType: "quote";
}
interface Row {
  label?: string | null;
  id?: string | null;
}

const hero: HeroBlock = { blockType: "hero", heading: "Hi", id: "abc" };

describe("editable(block)", () => {
  it("marks a block by id, labelled with its type", () => {
    expect(editable(hero)).toEqual({
      "data-payload-id": "abc",
      "data-payload-label": "hero",
    });
  });

  it("marks a field in a block, dotted paths included", () => {
    expect(editable(hero, "cta.label")).toEqual({
      "data-payload-field": "cta.label",
      "data-payload-id": "abc",
      "data-payload-label": "hero",
    });
  });

  it("marks an array row, with a string or numeric id", () => {
    const row: Row = { id: "r1" };
    expect(editable(row)).toEqual({ "data-payload-id": "r1" });
    expect(editable({ id: 0 })).toEqual({ "data-payload-id": "0" });
  });

  it("accepts a union of blocks", () => {
    const blocks: (HeroBlock | QuoteBlock)[] = [hero];
    expect(blocks.map((block) => editable(block))).toHaveLength(1);
  });

  it("returns no marker without an id", () => {
    expect(editable({ ...hero, id: null }, "heading")).toEqual({});
    expect(editable({ ...hero, id: undefined })).toEqual({});
    expect(editable({ id: "" })).toEqual({});
  });

  it("treats a string or array as a path", () => {
    expect(editable(["layout", 0])).toEqual({
      "data-payload-path": "layout.0",
    });
    expect(editable("title", "Title")).toEqual({
      "data-payload-label": "Title",
      "data-payload-path": "title",
    });
  });

  it("can be gated on a preview flag, and rejects objects without id", () => {
    const isPreview = false as boolean;
    expect({ ...(isPreview && editable(hero)) }).toEqual({});
    const noId = { blockType: "hero", heading: "x" };
    // @ts-expect-error no `id` property
    editable(noId);
    // @ts-expect-error no `id` property
    editable({ heading: "x" });
  });
});

const render = <T extends react.EditableBlock>(props: react.EditableProps<T>) =>
  renderToStaticMarkup(createElement(react.Editable<T>, props));

describe("<Editable>", () => {
  const children: ReactNode = "x";

  it("supports block, block field, document field and path", () => {
    expect(render({ block: hero, children })).toBe(
      '<div style="display:contents" data-payload-id="abc" data-payload-label="hero">x</div>'
    );
    expect(render({ block: hero, children, field: "heading" })).toContain(
      'data-payload-field="heading"'
    );
    expect(render({ children, field: "title" })).toContain(
      'data-payload-path="title"'
    );
    expect(render({ children, label: "hero", path: ["layout", 1] })).toContain(
      'data-payload-path="layout.1" data-payload-label="hero"'
    );
  });

  it("renders only the children when disabled or without an id", () => {
    expect(render({ block: hero, children, enabled: false })).toBe("x");
    expect(
      render({ block: { ...hero, id: null }, children, field: "heading" })
    ).toBe("x");
  });
});

describe("/react entry", () => {
  it("is the one frontend import", () => {
    expect(react.editable).toBe(editable);
    expect(react.ClickToEdit).toBeTypeOf("function");
  });
});
