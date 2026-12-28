import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ClickToEditAdmin, ClickToEditForm } from "../src/admin.js";
import { $ } from "./helpers.js";

const form = vi.hoisted(() => {
  const state = {
    fields: {} as Record<string, { value?: unknown }>,
    getFields: vi.fn(() => state.fields),
  };
  return state;
});
vi.mock("@payloadcms/ui", () => ({
  useForm: () => ({ getFields: form.getFields }),
}));

const PREVIEW = "https://www.example.com";

const focused = (id: string) =>
  vi.waitFor(() => expect(document.activeElement?.id).toBe(id), 5000);

const settle = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 50);
  });

const ignore = () => {
  // silence
};

const configFor = (source: Window) => {
  const post = vi.spyOn(source, "postMessage").mockImplementation(ignore);
  window.dispatchEvent(
    new MessageEvent("message", {
      data: { type: "payload-click-to-edit:ready" },
      origin: PREVIEW,
      source,
    })
  );
  return post;
};

describe("admin", () => {
  let root: Root;
  let frame: HTMLIFrameElement;
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    Element.prototype.scrollIntoView = ignore;
    warn = vi.spyOn(console, "warn").mockImplementation(ignore);
    form.fields = {
      "layout.0.id": { value: "b1" },
      id: { value: "doc" },
    };
    document.body.innerHTML = `
      <div id="app"></div>
      <div id="layout-row-0">
        <input id="field-layout__0__heading" value="Hello">
        <input id="field-layout__0__cta__label" value="Go">
      </div>
      <input id="field-title" value="Home">
      <iframe></iframe>`;
    frame = $<HTMLIFrameElement>("iframe");
    root = createRoot($("#app"));
    await act(async () => {
      root.render(
        createElement(
          ClickToEditAdmin,
          { allowedOrigins: [PREVIEW] },
          createElement(ClickToEditForm)
        )
      );
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    document.body.innerHTML = "";
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const send = (
    data: Record<string, unknown>,
    { origin = PREVIEW, source = frame.contentWindow } = {}
  ) =>
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { text: "", type: "payload-click-to-edit:select", ...data },
        origin,
        source,
      })
    );

  it("focuses the field named by id and field", async () => {
    send({ field: "heading", id: "b1" });
    await focused("field-layout__0__heading");
    send({ field: "cta.label", id: "b1" });
    await focused("field-layout__0__cta__label");
    expect(warn).not.toHaveBeenCalled();
  });

  it("finds a field by text in the row named by id", async () => {
    send({ id: "b1", text: "Hello" });
    await focused("field-layout__0__heading");
  });

  it("still accepts paths", async () => {
    send({ path: "title" });
    await focused("field-title");
  });

  it("warns about an untrusted origin and does nothing", async () => {
    send(
      { field: "heading", id: "b1" },
      { origin: "https://evil.example.com" }
    );
    await settle();
    expect(document.activeElement).toBe(document.body);
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(
        /^\[payload-click-to-edit\].*https:\/\/evil\.example\.com.*allowedOrigins/u
      )
    );
  });

  it("silently ignores a source that is not an iframe of the page", async () => {
    send({ path: "title" }, { source: window });
    send({ path: "title" }, { origin: "https://evil.test", source: window });
    await settle();
    expect(document.activeElement).toBe(document.body);
    expect(warn).not.toHaveBeenCalled();
  });

  it("stays quiet about unrelated messages", async () => {
    send({ type: "something-else" }, { origin: "https://evil.example.com" });
    await settle();
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    { id: 'b1"] , body' },
    { id: 42 },
    { field: 'heading"], [id="field-title', id: "b1" },
    { field: "", id: "b1" },
    { field: 1, id: "b1" },
    { path: 'title"], body' },
  ])("rejects unsafe input %o", async (data) => {
    send(data);
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it("rejects a row path from the form that is unsafe", async () => {
    form.fields = { 'a"b.0.id': { value: "bad" } };
    send({ id: "bad" });
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it("warns when the id is not in the form", async () => {
    send({ id: "nope" });
    await settle();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('id "nope"'));
  });

  it("warns when the field or row is not there", async () => {
    send({ field: "missing", id: "b1" });
    send({ path: "layout.9" });
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(2), 5000);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('"layout.0.missing"')
    );
  }, 10_000);

  it("asks every mounted form", async () => {
    await act(async () =>
      root.render(
        createElement(
          ClickToEditAdmin,
          { allowedOrigins: [PREVIEW] },
          createElement(ClickToEditForm, { key: "page" }),
          createElement(ClickToEditForm, { key: "drawer" })
        )
      )
    );
    // The first form asked doesn't know the row, the second does.
    form.getFields.mockReturnValueOnce({});
    send({ field: "heading", id: "b1" });
    await focused("field-layout__0__heading");
    expect(warn).not.toHaveBeenCalled();
  });

  it("forgets unmounted forms", async () => {
    await act(async () => root.render(createElement(ClickToEditAdmin)));
    send({ id: "b1" }, { origin: window.location.origin });
    await settle();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('id "b1"'));
  });

  it("sends Payload 4's primary colour as the default", () => {
    document.documentElement.style.setProperty("--color-bg-brand", "#0d99ff");
    const post = configFor(frame.contentWindow as Window);
    document.documentElement.style.removeProperty("--color-bg-brand");
    expect(post).toHaveBeenCalledWith(
      {
        colors: {},
        defaultOutline: "#0d99ff",
        type: "payload-click-to-edit:config",
      },
      PREVIEW
    );
  });

  it("sends no config in Payload 3 without colours", () => {
    expect(configFor(frame.contentWindow as Window)).not.toHaveBeenCalled();
  });

  const check = (data: Record<string, unknown>, origin = PREVIEW) => {
    const source = frame.contentWindow as Window;
    const post = vi.spyOn(source, "postMessage").mockImplementation(ignore);
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { ...data, type: "payload-click-to-edit:check" },
        origin,
        source,
      })
    );
    return post;
  };

  it("names the markers that aren't in the open form", async () => {
    const post = check({
      ids: ["b1", "elsewhere", "doc"],
      paths: ["layout.0.heading", "id", "title", "navItems.0"],
    });
    await settle();
    expect(post).toHaveBeenCalledWith(
      {
        // The document's own id is not a row.
        ids: ["elsewhere", "doc"],
        paths: ["title", "navItems.0"],
        type: "payload-click-to-edit:unknown",
      },
      PREVIEW
    );
  });

  it("waits for the form to have its state before answering", async () => {
    const { fields } = form;
    form.fields = {};
    const post = check({ ids: ["b1"], paths: [] });
    await settle();
    expect(post).not.toHaveBeenCalled();
    form.fields = fields;
    await vi.waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        { ids: [], paths: [], type: "payload-click-to-edit:unknown" },
        PREVIEW
      )
    );
  });

  it("ignores checks from an origin that isn't allowed", async () => {
    const post = check({ ids: ["b1"], paths: [] }, "https://evil.example.com");
    await settle();
    expect(post).not.toHaveBeenCalled();
  });
});
