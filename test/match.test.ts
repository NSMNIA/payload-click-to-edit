import { describe, expect, it } from "vitest";

import { findBestField, normalise, scoreMatch } from "../src/dom/match.js";

describe("scoreMatch", () => {
  it("ranks identical > field contains text > text contains field", () => {
    expect(scoreMatch("hello world", "hello world")).toBe(3);
    expect(scoreMatch("hello world and more", "hello world")).toBe(2);
    expect(scoreMatch("hello", "hello world")).toBe(1);
    expect(scoreMatch("other", "hello world")).toBe(0);
  });
  it("ignores values that are too short to mean anything", () => {
    expect(scoreMatch("a", "a")).toBe(0);
    expect(scoreMatch("", "hello")).toBe(0);
  });
});

describe("normalise", () => {
  it("collapses whitespace and case", () => {
    expect(normalise("  Hello \n  World ")).toBe("hello world");
  });
});

const build = (html: string) => {
  const root = document.createElement("div");
  root.innerHTML = html;
  return root;
};

describe("findBestField", () => {
  it("picks the input holding the clicked text", () => {
    const root = build(
      '<input id="a" value="Contact us"><input id="b" value="Our story"><textarea id="c">Long text here</textarea>'
    );
    expect(findBestField(root, "our story")?.id).toBe("b");
    expect(findBestField(root, "Long text")?.id).toBe("c");
  });

  it("prefers an exact match over a partial one", () => {
    const root = build(
      '<input id="partial" value="Welcome to our site"><input id="exact" value="Welcome">'
    );
    expect(findBestField(root, "Welcome")?.id).toBe("exact");
  });

  it("reads rich text editors", () => {
    const root = build(
      '<div id="rt" contenteditable="true">Some <b>rich</b> text</div>'
    );
    expect(findBestField(root, "rich text")?.id).toBe("rt");
  });

  it("skips hidden inputs and checkboxes", () => {
    const root = build(
      '<input type="hidden" value="secret value"><input type="checkbox" value="secret value">'
    );
    expect(findBestField(root, "secret value")).toBeNull();
  });

  it("returns null when nothing matches", () => {
    expect(
      findBestField(build('<input value="abc def">'), "xyz uvw")
    ).toBeNull();
  });
});
