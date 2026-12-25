import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { revealTarget } from "../src/dom/reveal.js";
import { $ } from "./helpers.js";

/**
 * A stand-in for Payload's form: rows are `<div id="a-b-row-n">` with a
 * collapsible toggle, and a row's fields only render once its
 * `.render-fields` container is scrolled into view (as Payload does).
 */
const row = (
  id: string,
  content: (Node | string)[],
  { collapsed = false }: { collapsed?: boolean } = {}
) => {
  const el = document.createElement("div");
  el.id = id;
  el.innerHTML = `<div class="collapsible"><button type="button" class="collapsible__toggle collapsible__toggle--${
    collapsed ? "collapsed" : "open"
  }"></button><div class="collapsible__content"><div class="render-fields"></div></div></div>`;
  const toggle = $<HTMLButtonElement>("button", el);
  const fields = $(".render-fields", el);
  toggle.addEventListener("click", () => {
    const open = toggle.classList.contains("collapsible__toggle--collapsed");
    toggle.className = `collapsible__toggle collapsible__toggle--${open ? "open" : "collapsed"}`;
  });
  fields.addEventListener("rendered", () => {
    if (fields.childElementCount === 0) {
      fields.append(
        ...content.map((c) =>
          typeof c === "string"
            ? Object.assign(document.createElement("div"), { innerHTML: c })
            : c
        )
      );
    }
  });
  return el;
};

const input = (path: string, value: string) =>
  `<input id="field-${path.replaceAll(".", "__")}" value="${value}">`;

/** jsdom has no layout; scrolling an element in is what triggers lazy rendering. */
function scrollIntoViewStub(this: Element) {
  this.dispatchEvent(new Event("rendered"));
}

describe("revealTarget", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = scrollIntoViewStub;
  });
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("flashes in Payload's own colour unless one is given", async () => {
    const animate = vi.fn();
    Element.prototype.animate = animate;
    const section = row("layout-row-0", [input("layout.0.heading", "Hi")]);
    document.body.append(section);

    await revealTarget({ path: "layout.0.heading", text: "" });
    expect(JSON.stringify(animate.mock.calls[0]?.[0])).toContain(
      "var(--theme-success-500"
    );

    await revealTarget({
      color: "var(--brand)",
      path: "layout.0.heading",
      text: "",
    });
    expect(JSON.stringify(animate.mock.calls[1]?.[0])).toContain(
      "var(--brand)"
    );
  });

  it("focuses a field by its path inside a collapsed, lazily rendered row", async () => {
    const section = row(
      "layout-row-0",
      [input("layout.0.heading", "Welcome")],
      {
        collapsed: true,
      }
    );
    document.body.append(section);

    const target = await revealTarget({ path: "layout.0.heading", text: "" });

    expect(
      section.querySelector(".collapsible__toggle--open"),
      "ancestor row is opened"
    ).not.toBeNull();
    expect(target?.id).toBe("field-layout__0__heading");
    expect(document.activeElement).toBe(target);
  });

  it("focuses a top-level field", async () => {
    document.body.innerHTML = input("title", "Home");
    const target = await revealTarget({ path: "title", text: "" });
    expect(document.activeElement).toBe(target);
    expect(target?.id).toBe("field-title");
  });

  it("finds a field by clicked text, through nested collapsed rows", async () => {
    const item = row(
      "layout-0-fields-blocks-0-quotes-row-0",
      [
        input("layout.0.fields.blocks.0.quotes.0.title", "A title"),
        input("layout.0.fields.blocks.0.quotes.0.quote", "The quick brown fox"),
      ],
      { collapsed: true }
    );
    const block = row("layout-0-fields-blocks-row-0", [item], {
      collapsed: true,
    });
    const section = row("layout-row-0", [block]);
    document.body.append(section);

    const target = await revealTarget({
      path: "layout.0.fields.blocks.0",
      text: "The quick brown fox",
    });

    expect(target?.id).toBe(
      "field-layout__0__fields__blocks__0__quotes__0__quote"
    );
    expect(document.activeElement).toBe(target);
  });

  it("falls back to the row when no field matches", async () => {
    const section = row("layout-row-0", [input("layout.0.heading", "Welcome")]);
    document.body.append(section);

    const target = await revealTarget({
      path: "layout.0",
      text: "something else",
    });

    expect(target).toBe(section);
    expect(document.activeElement).toBe(document.body);
  });

  it("gives up when a row does not exist", async () => {
    expect(
      await revealTarget({ path: "layout.9.heading", text: "" })
    ).toBeNull();
  });
}, 15_000);
