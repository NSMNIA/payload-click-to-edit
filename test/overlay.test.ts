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

const variable = (name: string) =>
  box().style.getPropertyValue(`--click-to-edit-${name}`);
const colour = () => variable("outline");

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
    expect(post).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "payload-click-to-edit:select" }),
      expect.anything()
    );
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

  describe("colours", () => {
    const ADMIN = "https://admin.example.com";
    const CONFIG = "payload-click-to-edit:config";
    const fromAdmin = (data: unknown, origin = ADMIN) =>
      window.dispatchEvent(
        new MessageEvent("message", { data, origin, source: window })
      );

    it("leaves the colours to the site's CSS variables by default", () => {
      setup();
      expect(colour()).toBe("");
      expect(box().style.cssText).toContain("var(--click-to-edit-outline");
    });

    it("accepts any CSS colour or site variable through the option", () => {
      document.body.innerHTML = "<p>x</p>";
      unmount = mountOverlay({
        adminOrigin: ADMIN,
        colors: { outline: "tomato" },
      });
      expect(colour()).toBe("tomato");
      unmount();

      unmount = mountOverlay({
        adminOrigin: ADMIN,
        colors: { outline: "var(--brand)" },
      });
      expect(colour()).toBe("var(--brand)");
    });

    it("asks the admin for its config and applies the colours it sends", () => {
      const post = vi.spyOn(window.parent, "postMessage");
      document.body.innerHTML = "<p>x</p>";
      unmount = mountOverlay({ adminOrigin: ADMIN });
      expect(post).toHaveBeenCalledWith(
        { type: "payload-click-to-edit:ready" },
        ADMIN
      );
      fromAdmin({ colors: { outline: "var(--brand)" }, type: CONFIG });
      expect(colour()).toBe("var(--brand)");
    });

    it("ignores config from another origin and unsafe values", () => {
      document.body.innerHTML = "<p>x</p>";
      unmount = mountOverlay({ adminOrigin: ADMIN });
      fromAdmin(
        { colors: { outline: "red" }, type: CONFIG },
        "https://evil.example.com"
      );
      fromAdmin({
        colors: { outline: "red;}body{display:none" },
        type: CONFIG,
      });
      fromAdmin({
        colors: { outline: "url(https://evil.example.com/x)" },
        type: CONFIG,
      });
      expect(colour()).toBe("");
    });

    it("sets the label background and foreground separately", () => {
      document.body.innerHTML = "<p>x</p>";
      unmount = mountOverlay({
        adminOrigin: ADMIN,
        colors: {
          background: "var(--navy)",
          foreground: "#fff8e7",
          outline: "tomato",
        },
      });
      expect(colour()).toBe("tomato");
      expect(variable("background")).toBe("var(--navy)");
      expect(variable("foreground")).toBe("#fff8e7");
    });

    it("decides per colour: an option wins, the rest comes from the admin", () => {
      document.body.innerHTML = "<p>x</p>";
      unmount = mountOverlay({
        adminOrigin: ADMIN,
        colors: { outline: "tomato" },
      });
      fromAdmin({
        colors: {
          background: "var(--navy)",
          foreground: "red;}x{",
          outline: "blue",
        },
        type: CONFIG,
      });
      expect(colour()).toBe("tomato");
      expect(variable("background")).toBe("var(--navy)");
      expect(variable("foreground")).toBe("");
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
