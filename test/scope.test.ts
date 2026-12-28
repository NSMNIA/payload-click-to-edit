import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mountOverlay } from "../src/dom/overlay.js";
import { CHECK_DELAY } from "../src/dom/scope.js";
import { editable } from "../src/shared.js";
import { $ } from "./helpers.js";

const ADMIN = "https://admin.example.com";
const CHECK = "payload-click-to-edit:check";

const attrs = (props: Record<string, string>) =>
  Object.entries(props)
    .map(([key, value]) => `${key}="${value}"`)
    .join(" ");

const unknown = (
  ids: string[],
  paths: string[],
  { origin = ADMIN, source = window as MessageEventSource } = {}
) =>
  window.dispatchEvent(
    new MessageEvent("message", {
      data: { ids, paths, type: "payload-click-to-edit:unknown" },
      origin,
      source,
    })
  );

const box = () =>
  [...document.body.children].find(
    (el) => (el as HTMLElement).style.pointerEvents === "none"
  ) as HTMLElement;

const hover = (selector: string) =>
  $(selector).dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));

const waitForCheck = () => vi.advanceTimersByTimeAsync(CHECK_DELAY);

describe("other documents", () => {
  let unmount: (() => void) | undefined;
  let post: ReturnType<typeof vi.spyOn>;

  const sent = (type: string) =>
    post.mock.calls.flatMap(([message]) =>
      (message as { type: string }).type === type ? [message] : []
    );
  const selected = () => sent("payload-click-to-edit:select");

  beforeEach(async () => {
    vi.useFakeTimers();
    document.body.innerHTML = `
      <header><a id="link" ${attrs(editable({ id: "l1" }))}>Home</a></header>
      <p id="title" ${attrs(editable("title"))}>Title</p>
      <section id="hero" ${attrs(editable({ id: "h1" }))}><h2>Hero</h2></section>`;
    post = vi.spyOn(window.parent, "postMessage").mockImplementation(() => {
      // nobody there
    });
    unmount = mountOverlay({ adminOrigin: ADMIN });
    await waitForCheck();
  });

  afterEach(() => {
    unmount?.();
    document.body.innerHTML = "";
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("asks the admin about every marker", () => {
    expect(post).toHaveBeenCalledWith(
      { ids: ["h1", "l1"], paths: ["title"], type: CHECK },
      ADMIN
    );
  });

  it("asks again only when markers come or go", async () => {
    $("body").append($("#hero"));
    await waitForCheck();
    expect(sent(CHECK)).toHaveLength(1);

    $("header").insertAdjacentHTML(
      "beforeend",
      `<a ${attrs(editable({ id: "l2" }))}>More</a>`
    );
    await waitForCheck();
    expect(sent(CHECK)).toHaveLength(2);
  });

  it("neither outlines nor reports what the form doesn't have", () => {
    unknown(["h1"], ["title"]);
    for (const selector of ["#hero h2", "#title"]) {
      hover(selector);
      expect(box().style.display).toBe("none");
      $(selector).click();
    }
    expect(selected()).toEqual([]);

    hover("#link");
    expect(box().style.display).toBe("block");
    $("#link").click();
    expect(selected()).toHaveLength(1);
  });

  it("drops the outline already on an element that turns out not to count", () => {
    hover("#title");
    expect(box().style.display).toBe("block");
    unknown([], ["title"]);
    expect(box().style.display).toBe("none");
  });

  it("falls back to an outer marker that does count", () => {
    $("#hero").insertAdjacentHTML(
      "beforeend",
      `<span id="inner" ${attrs(editable("other"))}>Inner</span>`
    );
    unknown([], ["other"]);
    $("#inner").click();
    expect(selected()).toEqual([
      expect.objectContaining({ id: "h1", text: "Inner" }),
    ]);
  });

  it("believes only the admin", () => {
    unknown(["l1"], [], { origin: "https://evil.example.com" });
    unknown(["l1"], [], { source: null as unknown as MessageEventSource });
    $("#link").click();
    expect(selected()).toHaveLength(1);
  });
});
