import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ClickToEditAdmin, ClickToEditForm } from "../src/admin.js";
import { $ } from "./helpers.js";
import { rowMarkup } from "./rows.js";

/** A form with a nested list, `layout.0.items`, of three rows. */
const form = vi.hoisted(() => {
  const state = {
    disabled: false,
    ids: [] as string[],
    api: null as unknown,
    moveFieldRow: vi.fn(),
    removeFieldRow: vi.fn(),
  };
  state.api = {
    get disabled() {
      return state.disabled;
    },
    getFields: () => ({
      "layout.0.id": { value: "block" },
      "layout.0.items": { rows: state.ids.map((id) => ({ id })) },
      ...Object.fromEntries(
        state.ids.map((id, i) => [`layout.0.items.${i}.id`, { value: id }])
      ),
    }),
    moveFieldRow: state.moveFieldRow,
    removeFieldRow: state.removeFieldRow,
  };
  return state;
});
vi.mock("@payloadcms/ui", () => ({ useForm: () => form.api }));

const PREVIEW = "https://www.example.com";
const SELECT = "payload-click-to-edit:select";
const ACTION = "payload-click-to-edit:action";
const ROW = "payload-click-to-edit:row";

const settle = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 50);
  });

const ignore = () => {
  // silence
};

const items = (options: Parameters<typeof rowMarkup>[2] = {}) =>
  rowMarkup("layout-row-0", "blocks", {
    content: [0, 1, 2]
      .map((i) => rowMarkup(`layout-0-items-row-${i}`, "array", options))
      .join(""),
  });

const rows = (options: Parameters<typeof rowMarkup>[2] = {}) => {
  $("#rows").innerHTML = items(options);
};

const reply = (id: string, up: boolean, down: boolean, remove = true) => ({
  canMoveDown: down,
  canMoveUp: up,
  canRemove: remove,
  id,
  type: ROW,
});

const untouched = () => {
  expect(form.moveFieldRow).not.toHaveBeenCalled();
  expect(form.removeFieldRow).not.toHaveBeenCalled();
};

describe("admin actions", () => {
  let root: Root;
  let frame: HTMLIFrameElement;
  let warn: ReturnType<typeof vi.spyOn>;
  let post: ReturnType<typeof vi.spyOn>;
  let scroll: ReturnType<typeof vi.spyOn>;

  const render = async (props: Record<string, unknown> = {}) => {
    await act(async () => {
      root.render(
        createElement(
          ClickToEditAdmin,
          { allowedOrigins: [PREVIEW], ...props },
          createElement(ClickToEditForm)
        )
      );
    });
  };

  beforeEach(async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    // jsdom has none.
    Element.prototype.scrollIntoView = ignore;
    scroll = vi.spyOn(Element.prototype, "scrollIntoView");
    warn = vi.spyOn(console, "warn").mockImplementation(ignore);
    form.disabled = false;
    form.ids = ["a", "b", "c"];
    form.moveFieldRow.mockReset().mockImplementation((args) => {
      const [moved] = form.ids.splice(args.moveFromIndex, 1);
      form.ids.splice(args.moveToIndex, 0, moved as string);
    });
    form.removeFieldRow.mockReset().mockImplementation((args) => {
      form.ids.splice(args.rowIndex, 1);
    });
    document.body.innerHTML = `<div id="app"></div><div id="rows"></div><iframe></iframe>`;
    rows();
    frame = $<HTMLIFrameElement>("iframe");
    post = vi
      .spyOn(frame.contentWindow as Window, "postMessage")
      .mockImplementation(ignore);
    root = createRoot($("#app"));
    await render();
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
    window.dispatchEvent(new MessageEvent("message", { data, origin, source }));

  const run = async (action: string, id = "b") => {
    send({ action, id, type: ACTION });
    await settle();
  };

  it("replies to a click with what the row allows", async () => {
    send({ id: "a", text: "", type: SELECT });
    await vi.waitFor(() =>
      expect(post).toHaveBeenCalledWith(reply("a", false, true), PREVIEW)
    );
  });

  it("replies before the field in the row is found", async () => {
    send({ field: "missing", id: "b", text: "", type: SELECT });
    await settle();
    expect(post).toHaveBeenCalledWith(reply("b", true, true), PREVIEW);
    expect(warn).not.toHaveBeenCalled();
    // Let the search for the field give up before the next test.
    await vi.waitFor(() => expect(warn).toHaveBeenCalled(), 5000);
  });

  it("doesn't reply to path messages", async () => {
    send({ path: "layout.0.items.1", text: "", type: SELECT });
    await settle();
    expect(post).not.toHaveBeenCalled();
  });

  it.each([
    ["move-up", 0, false, true],
    ["move-down", 2, true, false],
  ])("runs %s on the nested list", async (action, to, up, down) => {
    await run(action);
    expect(form.moveFieldRow).toHaveBeenCalledExactlyOnceWith({
      moveFromIndex: 1,
      moveToIndex: to,
      path: "layout.0.items",
    });
    expect(post).toHaveBeenCalledWith(
      { ...reply("b", up, down), done: action },
      PREVIEW
    );
    expect(scroll.mock.contexts).toContain($(`#layout-0-items-row-${to}`));
  });

  it("removes a row and says so", async () => {
    await run("remove");
    expect(form.removeFieldRow).toHaveBeenCalledExactlyOnceWith({
      path: "layout.0.items",
      rowIndex: 1,
    });
    expect(post).toHaveBeenCalledWith(
      { ...reply("b", false, false, false), done: "remove" },
      PREVIEW
    );
  });

  it("runs actions one after another", async () => {
    send({ action: "move-down", id: "a", type: ACTION });
    send({ action: "move-down", id: "a", type: ACTION });
    await settle();
    expect(form.ids).toEqual(["b", "c", "a"]);
  });

  it("still answers when the form throws", async () => {
    form.moveFieldRow.mockImplementation(() => {
      throw new Error("boom");
    });
    await run("move-up");
    expect(post).toHaveBeenCalledWith(reply("b", false, false, false), PREVIEW);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("boom"));
  });

  it("warns about a stale id and changes nothing", async () => {
    await run("remove", "gone");
    untouched();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('id "gone"'));
  });

  it("refuses to move the first row up", async () => {
    await run("move-up", "a");
    untouched();
    expect(post).toHaveBeenCalledWith(reply("a", false, true), PREVIEW);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Refused"));
  });

  it.each(["move-down", "remove"])(
    "refuses %s when read-only or disabled",
    async (action) => {
      rows({ readOnly: true });
      await run(action);
      rows();
      form.disabled = true;
      await run(action);
      untouched();
      expect(warn).toHaveBeenCalledTimes(2);
    }
  );

  it("opens a row that isn't rendered before checking it", async () => {
    const content = $("#layout-row-0 .render-fields");
    const nested = content.innerHTML;
    content.innerHTML = "";
    Element.prototype.scrollIntoView = () => {
      content.innerHTML = nested;
    };
    send({ action: "remove", id: "b", type: ACTION });
    await vi.waitFor(() => expect(form.removeFieldRow).toHaveBeenCalled());
  });

  it("refuses when the row can't be rendered", async () => {
    $("#rows").innerHTML = "";
    send({ action: "remove", id: "b", type: ACTION });
    await vi.waitFor(
      () =>
        expect(warn).toHaveBeenCalledWith(expect.stringContaining("Refused")),
      5000
    );
    untouched();
  });

  it("neither offers nor runs actions with `actions: false`", async () => {
    await render({ actions: false });
    send({ id: "b", text: "", type: SELECT });
    await run("remove");
    untouched();
    expect(post).not.toHaveBeenCalled();
  });

  it.each([
    ["an untrusted origin", {}, { origin: "https://evil.example.com" }],
    ["a source that isn't an iframe", {}, { source: window }],
    ["an unknown action", { action: "duplicate" }, {}],
    ["an unsafe id", { id: 'b"]' }, {}],
    ["a numeric id", { id: 1 }, {}],
  ])("refuses %s", async (_name, data, from) => {
    send({ action: "remove", id: "b", type: ACTION, ...data }, from);
    await settle();
    untouched();
    expect(post).not.toHaveBeenCalled();
  });

  it("uses the rows of its own <form>, not another with the same ids", async () => {
    await act(async () => root.unmount());
    const page = document.createElement("form");
    page.innerHTML = items();
    $("#rows").innerHTML = items({ readOnly: true });
    const app = document.createElement("div");
    page.append(app);
    document.body.append(page);
    root = createRoot(app);
    await render();
    await run("remove");
    expect(form.removeFieldRow).toHaveBeenCalled();
  });
});
