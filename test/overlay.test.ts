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

    const fallback = "var(--click-to-edit-default-outline, #2f2f2f)";

    it("defaults to Payload 3's primary colour", () => {
      setup();
      expect(box().style.cssText).toContain(fallback);
    });

    it("ignores an unsafe default colour from the admin", () => {
      document.body.innerHTML = "<p>x</p>";
      unmount = mountOverlay({ adminOrigin: ADMIN });
      fromAdmin({
        defaultOutline: "url(https://evil.example.com)",
        type: CONFIG,
      });
      expect(variable("default-outline")).toBe("");
      fromAdmin({ defaultOutline: "#0d99ff", type: CONFIG });
      expect(variable("default-outline")).toBe("#0d99ff");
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

const hover = (selector: string) => {
  $(selector).dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  return $("body > div:last-child > span").textContent;
};

describe("row id markers", () => {
  const ADMIN = "https://admin.example.com";
  const hero = { blockType: "hero", id: "b1" };
  const quote = { blockType: "quote", id: "b2" };
  const item = { id: "r1" };

  let unmount: (() => void) | undefined;
  afterEach(() => {
    unmount?.();
    unmount = undefined;
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  const setup = (options: Partial<Parameters<typeof mountOverlay>[0]> = {}) => {
    document.body.innerHTML = `
      <section id="hero" ${attrs(editable(hero))}>
        <h1 id="heading" ${attrs(editable(hero, "heading"))}><span id="span">Big title</span></h1>
        <p id="text">Some text</p>
        <div ${attrs(editable(quote))}><p id="nested">Nested text</p></div>
        <ul><li id="row" ${attrs(editable(item))}></li></ul>
        <div id="bare" ${attrs(editable(item, "cta.label"))}>Go</div>
        <p ${attrs(editable("layout.0.link"))} id="path">Path</p>
      </section>`;
    const post = vi.spyOn(window.parent, "postMessage");
    unmount = mountOverlay({ adminOrigin: ADMIN, ...options });
    return post;
  };

  const sent = (post: ReturnType<typeof setup>, selector: string) => {
    post.mockClear();
    $(selector).click();
    return post.mock.calls[0]?.[0];
  };

  const type = "payload-click-to-edit:select";

  it("sends id and field for a field marker", () => {
    const post = setup();
    expect(sent(post, "#span")).toEqual({
      field: "heading",
      id: "b1",
      text: "Big title",
      type,
    });
    expect(resolveTarget($("#span"))?.highlight).toBe($("#heading"));
    expect(resolveTarget($("#span"))?.kind).toBe("field");
  });

  it("treats an id without a field as a row", () => {
    const post = setup();
    expect(sent(post, "#text")).toEqual({ id: "b1", text: "Some text", type });
    expect(resolveTarget($("#text"))?.highlight).toBe($("#text"));
    expect(resolveTarget($("#hero"))?.kind).toBe("block");
  });

  it("uses the innermost marker, whether it has an id or a path", () => {
    const post = setup();
    expect(sent(post, "#nested")).toEqual({
      id: "b2",
      text: "Nested text",
      type,
    });
    expect(sent(post, "#path")).toEqual({
      path: "layout.0.link",
      text: "Path",
      type,
    });
  });

  it("never labels an element with a raw id", () => {
    setup();
    expect(hover("#text")).toBe("Edit: hero · text");
    expect(hover("#row")).toBe("Edit: item");
    expect(hover("#bare")).toBe("Edit: cta.label");
  });

  it("translates the default label through `labels`", () => {
    setup({ labels: { edit: "Bewerk", heading: "kop", item: "onderdeel" } });
    expect(hover("#row")).toBe("Bewerk: onderdeel");
    expect(hover("#text")).toBe("Bewerk: hero · text");
    document.body.querySelector("#text")?.replaceWith(
      Object.assign(document.createElement("h2"), {
        id: "h2",
        textContent: "Sub",
      })
    );
    expect(hover("#h2")).toBe("Bewerk: hero · kop");
  });

  it("lets formatLabel win over labels", () => {
    setup({
      formatLabel: (name) => `custom ${name}`,
      labels: { edit: "Bewerk" },
    });
    expect(hover("#text")).toBe("custom hero");
  });
});
