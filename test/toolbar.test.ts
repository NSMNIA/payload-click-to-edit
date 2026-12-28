import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mountOverlay } from "../src/dom/overlay.js";
import {
  ACTION_TIMEOUT,
  CONFIRM_DELAY,
  UPDATE_DELAY,
} from "../src/dom/toolbar.js";
import { editable } from "../src/shared.js";
import { $ } from "./helpers.js";

const ADMIN = "https://admin.example.com";
const ACTION = "payload-click-to-edit:action";

const attrs = (props: Record<string, string>) =>
  Object.entries(props)
    .map(([key, value]) => `${key}="${value}"`)
    .join(" ");

const block = (id: string) =>
  `<section id="${id}" ${attrs(editable({ id }))}><h2 ${attrs(editable({ id }, "title"))}>Title ${id}</h2></section>`;

const host = () =>
  [...document.body.children].find((el) => el.shadowRoot) as
    | HTMLElement
    | undefined;
const inside = (selector: string) =>
  $(selector, host()?.shadowRoot as ShadowRoot);
const button = (label: string) => inside(`[aria-label="${label}"]`);
const visible = () =>
  [...(host()?.shadowRoot?.querySelectorAll("button") ?? [])]
    .filter((el) => !el.hidden)
    .map((el) => el.getAttribute("aria-label"));
const status = () => inside('[role="status"]').textContent;
const divider = () => inside('[role="separator"]');
const loading = () =>
  Boolean(host()?.isConnected) && !inside('[role="progressbar"]').hidden;

const reply = (
  id: string,
  state: Record<string, unknown> = {},
  {
    origin = ADMIN,
    source = window as MessageEventSource,
  }: { origin?: string; source?: MessageEventSource | null } = {}
) =>
  window.dispatchEvent(
    new MessageEvent("message", {
      data: {
        canMoveDown: true,
        canMoveUp: true,
        canRemove: true,
        id,
        type: "payload-click-to-edit:row",
        ...state,
      },
      origin,
      source,
    })
  );

const removed = {
  canMoveDown: false,
  canMoveUp: false,
  canRemove: false,
  done: "remove",
};

/** Click a block and answer as the admin would. */
const open = (id = "a", state: Record<string, unknown> = {}) => {
  $(`#${id}`).click();
  reply(id, state);
};

const variable = (name: string) =>
  host()?.style.getPropertyValue(`--click-to-edit-${name}`);

/** MutationObserver callbacks are microtasks. */
const observed = () => vi.advanceTimersByTimeAsync(0);

/** A 200 wide rectangle. */
const rectAt = (y: number, height: number) =>
  ({
    bottom: y + height,
    height,
    left: 0,
    right: 200,
    top: y,
    width: 200,
  }) as DOMRect;

describe("toolbar", () => {
  let unmount: (() => void) | undefined;
  let post: ReturnType<typeof vi.spyOn>;

  const setup = (options: Partial<Parameters<typeof mountOverlay>[0]> = {}) => {
    document.body.innerHTML = `<main>${block("a")}${block("b")}</main>
      <p id="outside">Outside</p>
      <p id="path" ${attrs(editable("layout.0"))}>Path</p>`;
    post = vi.spyOn(window.parent, "postMessage").mockImplementation(() => {
      // nobody there
    });
    unmount = mountOverlay({ adminOrigin: ADMIN, ...options });
  };

  const actions = () =>
    post.mock.calls.filter(
      ([message]) => (message as { type: string }).type === ACTION
    );

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    unmount?.();
    unmount = undefined;
    document.body.innerHTML = "";
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("appears only on a reply for the clicked block", () => {
    setup();
    expect(host()).toBeUndefined();
    $("#a").click();
    expect(host()).toBeUndefined();
    reply("b");
    expect(host()).toBeUndefined();
    reply("a");
    expect(visible()).toEqual(["Move up", "Move down", "Remove"]);
    expect(inside('[role="toolbar"]').getAttribute("aria-label")).toBeTruthy();
    for (const el of host()?.shadowRoot?.querySelectorAll("button") ?? []) {
      expect(el.type).toBe("button");
    }
  });

  it("divides the moves from remove, only when both are there", () => {
    setup();
    open();
    expect(divider().hidden).toBe(false);
    expect(divider().nextElementSibling).toBe(button("Remove"));
    reply("a", { canMoveDown: false, canMoveUp: false });
    expect(divider().hidden).toBe(true);
    reply("a", { canRemove: false });
    expect(divider().hidden).toBe(true);
  });

  it("takes the admin's default colour without overriding the site's", () => {
    setup();
    window.dispatchEvent(
      new MessageEvent("message", {
        data: {
          defaultOutline: "#0d99ff",
          type: "payload-click-to-edit:config",
        },
        origin: ADMIN,
        source: window,
      })
    );
    open();
    expect(variable("default-outline")).toBe("#0d99ff");
    // Its own variable, so `--click-to-edit-outline` in the site's CSS wins.
    expect(variable("outline")).toBe("");
  });

  it("follows the last click when replies arrive late", () => {
    setup();
    $("#a").click();
    $("#b").click();
    reply("a");
    expect(host()).toBeUndefined();
    reply("b", { canMoveDown: false });
    expect(visible()).toEqual(["Move up", "Remove"]);
  });

  it("ignores forged and malformed row messages", () => {
    setup();
    $("#a").click();
    reply("a", {}, { origin: "https://evil.example.com" });
    reply("a", {}, { source: null });
    reply("a", { canRemove: "yes" });
    reply("a", { done: "explode" });
    reply("a", { type: "other" });
    expect(host()).toBeUndefined();
  });

  it("shows nothing when nothing is allowed", () => {
    setup();
    open("a", { canMoveDown: false, canMoveUp: false, canRemove: false });
    expect(host()).toBeUndefined();
  });

  it("is never shown for path markers, and a path click dismisses it", () => {
    setup();
    $("#path").click();
    reply("layout.0");
    expect(host()).toBeUndefined();
    open();
    $("#path").click();
    expect(host()).toBeUndefined();
  });

  it("posts moves to the admin origin, once until answered", () => {
    setup();
    open();
    button("Move down").click();
    button("Move down").click();
    button("Move up").click();
    expect(actions()).toEqual([
      [{ action: "move-down", id: "a", type: ACTION }, ADMIN],
    ]);
    reply("a", { done: "move-down" });
    button("Move up").click();
    expect(actions()).toHaveLength(2);
  });

  it("asks twice before removing", () => {
    setup();
    open();
    const remove = button("Remove");
    remove.click();
    expect(remove.textContent).toBe("Sure?");
    expect(actions()).toEqual([]);
    for (const reset of [
      () => remove.dispatchEvent(new Event("blur")),
      () => remove.dispatchEvent(new Event("pointerleave")),
      () => vi.advanceTimersByTime(CONFIRM_DELAY),
    ]) {
      reset();
      expect(remove.textContent).toBe("Remove");
      remove.click();
    }
    // The second click of a double click doesn't count.
    remove.dispatchEvent(new MouseEvent("click", { detail: 2 }));
    expect(actions()).toEqual([]);
    remove.click();
    expect(actions()).toEqual([
      [{ action: "remove", id: "a", type: ACTION }, ADMIN],
    ]);
  });

  it("doesn't treat its own clicks or hover as the block's", () => {
    // A marker around everything must not catch the toolbar.
    setup();
    Object.assign(document.body.dataset, { payloadId: "page" });
    open();
    post.mockClear();
    const move = button("Move up");
    move.dispatchEvent(
      new MouseEvent("mouseover", { bubbles: true, composed: true })
    );
    expect(document.body.textContent).not.toContain("Edit: item");
    move.dispatchEvent(
      new MouseEvent("click", { bubbles: true, composed: true })
    );
    expect(post).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ type: ACTION }),
      ADMIN
    );
    expect(host()).toBeDefined();
    delete document.body.dataset.payloadId;
  });

  it("is dismissed by Escape and by clicking elsewhere", () => {
    setup();
    open();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(host()).toBeUndefined();
    reply("a");
    expect(host()).toBeUndefined();
    open();
    $("#outside").click();
    expect(host()).toBeUndefined();
  });

  it("finds the block again after the preview replaced it", async () => {
    setup();
    open();
    $("main").innerHTML = "";
    await observed();
    expect(host()).toBeUndefined();
    $("main").innerHTML = block("a");
    await observed();
    expect(visible()).toHaveLength(3);
  });

  it("anchors to the block's own element, not a field in it", () => {
    setup();
    const rect = vi
      .spyOn($("#a"), "getBoundingClientRect")
      .mockReturnValue(new DOMRect(10, 100, 200, 300));
    open();
    expect(rect).toHaveBeenCalled();
    expect(host()?.style.top).toBe("104px");
  });

  it("does not react to its own mutations", async () => {
    setup();
    const rect = vi.spyOn($("#a"), "getBoundingClientRect");
    open();
    await observed();
    rect.mockClear();
    await observed();
    $("#b").dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    await observed();
    expect(rect).not.toHaveBeenCalled();
  });

  it("shows a loader from the click until the preview updates", async () => {
    setup();
    open();
    expect(loading()).toBe(false);
    button("Move down").click();
    expect(loading()).toBe(true);
    expect(visible()).toEqual([]);
    expect(divider().hidden).toBe(true);
    reply("a", { canMoveUp: false, done: "move-down" });
    expect(loading()).toBe(true);
    expect(visible()).toEqual([]);
    // Clicking the block again must not end the wait.
    open();
    expect(loading()).toBe(true);
    $("main").append($("#a"));
    await observed();
    expect(loading()).toBe(false);
    expect(visible()).toContain("Remove");
  });

  it("hands the focus back to the button once the preview updates", async () => {
    setup();
    open();
    button("Move down").focus();
    button("Move down").click();
    reply("a", { done: "move-down" });
    expect(host()?.shadowRoot?.activeElement).toBe(inside('[role="toolbar"]'));
    $("main").append($("#a"));
    await observed();
    expect(host()?.shadowRoot?.activeElement).toBe(button("Move down"));
  });

  it("gives the buttons back when the admin never says how it went", async () => {
    setup();
    open();
    button("Move down").click();
    await vi.advanceTimersByTimeAsync(ACTION_TIMEOUT);
    expect(loading()).toBe(false);
    expect(visible()).toContain("Move down");
  });

  it("swaps the loader for the save message when nothing comes", async () => {
    setup();
    open();
    button("Move down").click();
    reply("a", { done: "move-down" });
    await vi.advanceTimersByTimeAsync(UPDATE_DELAY);
    expect(loading()).toBe(false);
    expect(status()).toBe("Save to update the preview");
  });

  it("stops the loader when the admin refuses", () => {
    setup();
    open();
    button("Move down").click();
    reply("a");
    expect(loading()).toBe(false);
  });

  it("keeps the loader on a removed block until it is gone", async () => {
    setup();
    open();
    button("Remove").click();
    button("Sure?").click();
    reply("a", removed);
    expect(visible()).toEqual([]);
    expect(loading()).toBe(true);
    $("#a").remove();
    await observed();
    expect(host()?.isConnected ?? false).toBe(false);
  });

  it("says when the preview needs a save, until it updates", async () => {
    setup();
    open();
    button("Move down").click();
    reply("a", { done: "move-down" });
    expect(status()).toBe("");
    await vi.advanceTimersByTimeAsync(UPDATE_DELAY);
    expect(status()).toBe("Save to update the preview");
    expect(visible()).toHaveLength(3);
    $("main").append($("#a"));
    await observed();
    expect(status()).toBe("");
  });

  it("says nothing when the preview updates by itself", async () => {
    setup();
    open();
    button("Move down").click();
    $("main").append($("#a"));
    await observed();
    reply("a", { done: "move-down" });
    await vi.advanceTimersByTimeAsync(UPDATE_DELAY);
    expect(status()).toBe("");
  });

  it("doesn't ask for a save after moving there and back", async () => {
    setup();
    open();
    // Autosave stores only the end result, so the preview never changes.
    button("Move down").click();
    reply("a", { done: "move-down" });
    // The buttons only come back when the preview has had its time.
    await vi.advanceTimersByTimeAsync(UPDATE_DELAY);
    button("Move up").click();
    reply("a", { done: "move-up" });
    expect(loading()).toBe(false);
    await vi.advanceTimersByTimeAsync(UPDATE_DELAY);
    expect(status()).toBe("");

    button("Move up").click();
    reply("a", { done: "move-up" });
    await vi.advanceTimersByTimeAsync(UPDATE_DELAY);
    expect(status()).toBe("Save to update the preview");
  });

  it("shows only the status on a removed block still in the preview", async () => {
    setup();
    open();
    const remove = button("Remove");
    remove.click();
    remove.click();
    // Something else changing doesn't mean the block is gone.
    $("#outside").textContent = "Tick";
    await observed();
    reply("a", removed);
    expect(visible()).toEqual([]);
    expect(loading()).toBe(true);
    await vi.advanceTimersByTimeAsync(UPDATE_DELAY);
    expect(loading()).toBe(false);
    expect(status()).toBe("Save to update the preview");
    $("#a").remove();
    await observed();
    expect(host()).toBeUndefined();
  });

  it("uses the given labels", async () => {
    setup({
      labels: {
        confirmRemove: "Zeker?",
        moveDown: "Omlaag",
        moveUp: "Omhoog",
        remove: "Verwijder",
        saveToUpdate: "Sla op",
        updating: "Bezig",
      },
    });
    open();
    expect(visible()).toEqual(["Omhoog", "Omlaag", "Verwijder"]);
    expect(inside('[role="progressbar"]').getAttribute("aria-label")).toBe(
      "Bezig"
    );
    button("Verwijder").click();
    expect(button("Zeker?").textContent).toBe("Zeker?");
    button("Zeker?").click();
    reply("a", removed);
    await vi.advanceTimersByTimeAsync(UPDATE_DELAY);
    expect(status()).toBe("Sla op");
  });

  it("takes its colours from the options and the admin config", () => {
    setup({ colors: { outline: "tomato" } });
    window.dispatchEvent(
      new MessageEvent("message", {
        data: {
          colors: { foreground: "#000", outline: "blue" },
          type: "payload-click-to-edit:config",
        },
        origin: ADMIN,
        source: window,
      })
    );
    open();
    expect(variable("outline")).toBe("tomato");
    expect(variable("foreground")).toBe("#000");
  });

  it.each([
    ["moves the label to the other side", 60, "100%"],
    ["puts the label under the toolbar near the top", 10, "53px"],
  ])("%s when the toolbar is in the way", (_, top, expected) => {
    setup();
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(19);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(60);
    // Where the toolbar covers the label's first choice: above the box, or
    // below it near the top.
    const toolbarTop = top < 26 ? top + 23 : top - 20;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function rect(this: Element) {
        return this.shadowRoot ? rectAt(toolbarTop, 28) : rectAt(top, 19);
      }
    );
    open();
    $("#a h2").dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    const box = [...document.body.children].find(
      (el) => (el as HTMLElement).style.pointerEvents === "none"
    );
    const tag = (box as HTMLElement).firstChild as HTMLElement;
    expect(tag.style.top).toBe(expected);
  });

  it("cleans up on unmount", async () => {
    setup();
    open();
    button("Remove").click();
    unmount?.();
    unmount = undefined;
    expect(host()).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
    reply("a");
    window.dispatchEvent(new Event("resize"));
    $("main").append(document.createElement("div"));
    await observed();
    expect(host()).toBeUndefined();
  });
});
