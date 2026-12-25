import { afterEach, describe, expect, it, vi } from "vitest";

import { mountOverlay } from "../src/dom/overlay.js";
import { editable } from "../src/shared.js";

const attrs = (props: Record<string, string>) =>
  Object.entries(props)
    .map(([key, value]) => `${key}="${value}"`)
    .join(" ");

describe("editable", () => {
  it("builds the attributes from a path array", () => {
    expect(editable(["layout", 2], "hero")).toEqual({
      "data-payload-label": "hero",
      "data-payload-path": "layout.2",
    });
  });
  it("omits the label when there is none", () => {
    expect(editable("title")).toEqual({ "data-payload-path": "title" });
  });
});

describe("mountOverlay", () => {
  let unmount: (() => void) | undefined;
  afterEach(() => {
    unmount?.();
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  const setup = () => {
    document.body.innerHTML = `
      <section ${attrs(editable("layout.0", "section"))}>
        <h1 ${attrs(editable("layout.0.heading", "heading"))}>Big   title</h1>
        <p id="plain">Unmarked text</p>
        <a id="link" href="/x" ${attrs(editable("layout.0.link"))}>Go</a>
      </section>
      <p id="outside">Outside</p>`;
    const post = vi.spyOn(window.parent, "postMessage");
    unmount = mountOverlay({ adminOrigin: "https://admin.example.com" });
    return post;
  };

  it("reports the innermost editable element, with clean text", () => {
    const post = setup();
    document.querySelector("h1")!.click();
    expect(post).toHaveBeenCalledWith(
      {
        path: "layout.0.heading",
        text: "Big title",
        type: "payload-click-to-edit:select",
      },
      "https://admin.example.com"
    );
  });

  it("falls back to the enclosing block for unmarked elements", () => {
    const post = setup();
    document.getElementById("plain")!.click();
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ path: "layout.0", text: "Unmarked text" }),
      "https://admin.example.com"
    );
  });

  it("ignores clicks outside editable elements", () => {
    const post = setup();
    document.getElementById("outside")!.click();
    expect(post).not.toHaveBeenCalled();
  });

  it("blocks the default action, except with Cmd/Ctrl held", () => {
    setup();
    const link = document.getElementById("link")!;
    const plain = new MouseEvent("click", { bubbles: true, cancelable: true });
    link.dispatchEvent(plain);
    expect(plain.defaultPrevented).toBe(true);

    const modified = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
    });
    link.dispatchEvent(modified);
    expect(modified.defaultPrevented).toBe(false);
  });

  it("shows a label on hover and cleans up on unmount", () => {
    setup();
    document
      .querySelector("h1")!
      .dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    expect(document.body.textContent).toContain("Edit: heading");
    unmount?.();
    unmount = undefined;
    expect(document.body.textContent).not.toContain("Edit: heading");
  });
});
