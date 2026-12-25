import { afterEach, describe, expect, it, vi } from "vitest";

import { mountOverlay, resolveTarget } from "../src/dom/overlay.js";
import { editable } from "../src/shared.js";
import { $ } from "./helpers.js";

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

/** The outline element the overlay appends to the body. */
const box = () => $("body > div:last-child");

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
    $("h1").click();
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
    $("#plain").click();
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ path: "layout.0", text: "Unmarked text" }),
      "https://admin.example.com"
    );
  });

  it("ignores clicks outside editable elements", () => {
    const post = setup();
    $("#outside").click();
    expect(post).not.toHaveBeenCalled();
  });

  it("blocks the default action, except with Cmd/Ctrl held", () => {
    setup();
    const link = $("#link");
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
    $("h1").dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    expect(document.body.textContent).toContain("Edit: heading");
    unmount?.();
    unmount = undefined;
    expect(document.body.textContent).not.toContain("Edit: heading");
  });

  const block = () => {
    document.body.innerHTML = `
      <section ${attrs(editable("layout.0", "hero"))}>
        <div id="pad">
          <h1 id="title">Welcome</h1>
          <a id="cta" href="/go"><span id="inner">Get started</span></a>
          <img id="pic" alt="A horse" src="x.png" />
          <div id="bare">Loose text</div>
        </div>
      </section>`;
    const post = vi.spyOn(window.parent, "postMessage");
    unmount = mountOverlay({ adminOrigin: "https://admin.example.com" });
    return post;
  };

  describe("colour", () => {
    it("uses the default colour", () => {
      setup();
      expect(box().style.cssText).toContain("rgb(37, 99, 235)");
    });

    it("accepts any CSS colour, not just hex", () => {
      document.body.innerHTML = "<p>x</p>";
      unmount = mountOverlay({
        adminOrigin: "https://admin.example.com",
        color: "rgb(220, 38, 38)",
      });
      expect(box().style.cssText).toContain("rgb(220, 38, 38)");
      unmount();

      unmount = mountOverlay({
        adminOrigin: "https://admin.example.com",
        color: "tomato",
      });
      expect(box().style.cssText).toContain("tomato");
    });
  });

  describe("exact element", () => {
    it("targets the button inside a block, not the block", () => {
      block();
      const hit = resolveTarget($("#inner"));
      expect(hit?.highlight).toBe($("#cta"));
      expect(hit?.kind).toBe("link");
      expect(hit?.editable).toBe($("section"));
    });

    it("labels the hovered element", () => {
      block();
      $("#inner").dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      expect(document.body.textContent).toContain("Edit: hero · link");
    });

    it("sends the block path with the text of the clicked element", () => {
      const post = block();
      $("#inner").click();
      expect(post).toHaveBeenCalledWith(
        expect.objectContaining({ path: "layout.0", text: "Get started" }),
        "https://admin.example.com"
      );
    });

    it("uses the alt text for images", () => {
      const post = block();
      $("#pic").click();
      expect(post).toHaveBeenCalledWith(
        expect.objectContaining({ path: "layout.0", text: "A horse" }),
        "https://admin.example.com"
      );
      expect(resolveTarget($("#pic"))?.kind).toBe("image");
    });

    it("targets a bare element that holds text", () => {
      block();
      expect(resolveTarget($("#bare"))?.highlight).toBe($("#bare"));
    });

    it("falls back to the whole block on padding", () => {
      block();
      const hit = resolveTarget($("#pad"));
      expect(hit?.highlight).toBe($("section"));
      expect(hit?.kind).toBe("block");
    });

    it("keeps a field marker as the target", () => {
      setup();
      const hit = resolveTarget($("h1"));
      expect(hit?.highlight).toBe($("h1"));
      expect(hit?.kind).toBe("field");
    });
  });
});
