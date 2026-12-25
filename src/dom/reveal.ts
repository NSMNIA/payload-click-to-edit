import { fieldId, isRowPath, rowIds } from "../path.js";
import type { ClickToEditMessage } from "../shared.js";
import { FIELD_SELECTOR, findBestField } from "./match.js";

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** Poll `find` until it returns something or `timeout` ms have passed. */
const poll = async <T>(
  find: () => T | null,
  timeout: number,
  onMiss?: () => void
): Promise<T | null> => {
  const end = Date.now() + timeout;
  do {
    const found = find();
    if (found) {
      return found;
    }
    onMiss?.();
    await sleep(150);
  } while (Date.now() < end);
  return null;
};

const byId = (id: string) =>
  document.querySelector<HTMLElement>(`[id="${id}"]`);

const openRow = async (row: HTMLElement) => {
  const toggle = row.querySelector<HTMLElement>(".collapsible__toggle");
  if (toggle?.classList.contains("collapsible__toggle--collapsed")) {
    toggle.click();
    await sleep(250);
  }
};

/** Payload only renders a row's fields once they scroll into view. */
const renderLazyFields = (scope: ParentNode) => {
  for (const empty of scope.querySelectorAll(".render-fields:empty")) {
    empty.scrollIntoView({ behavior: "instant", block: "nearest" });
  }
};

/** The input behind a field path: Payload puts the id on it or a wrapper class on its container. */
const findFieldByPath = (path: string): HTMLElement | null => {
  const id = fieldId(path);
  // Paths are checked with `isSafePath`, so the id needs no escaping.
  const el =
    byId(id) ?? document.querySelector<HTMLElement>(`[class~="${id}"]`);
  if (!el) {
    return null;
  }
  return el.matches(FIELD_SELECTOR)
    ? el
    : (el.querySelector<HTMLElement>(FIELD_SELECTOR) ?? el);
};

/**
 * The admin keeps to Payload's own look: the same green as its focus ring
 * (`--theme-success-500`), so it follows the admin's theme. The site's colour
 * only applies to the outline in the preview.
 */
const DEFAULT_FLASH_COLOR = "var(--theme-success-500, #2563eb)";

const flash = (el: HTMLElement, color = DEFAULT_FLASH_COLOR) => {
  el.animate?.(
    [
      { outline: `2px solid ${color}`, outlineOffset: "2px" },
      { outline: "2px solid transparent", outlineOffset: "2px" },
    ],
    { duration: 1600, easing: "ease-out" }
  );
};

/**
 * Open the rows a path runs through, find the field (by path, or by the text
 * that was clicked when the path names a row), scroll to it and focus it.
 * Resolves with the element it ended on, or `null` when nothing was found.
 */
export const revealTarget = async ({
  path,
  text,
  color,
}: Pick<ClickToEditMessage, "path" | "text"> & {
  /** Colour of the flash. Default: Payload's own focus colour. */
  color?: string;
}): Promise<HTMLElement | null> => {
  let row: HTMLElement | null = null;
  for (const id of rowIds(path)) {
    // A nested row only exists once the row around it has rendered its fields.
    const parent: ParentNode = row ?? document;
    row = await poll(
      () => byId(id),
      2000,
      () => renderLazyFields(parent)
    );
    if (!row) {
      return null;
    }
    await openRow(row);
  }

  const scope: ParentNode = row ?? document;
  let field: HTMLElement | null;

  if (isRowPath(path)) {
    field = await poll(
      () => findBestField(scope, text),
      600,
      () => renderLazyFields(scope)
    );
    // The text may sit in a collapsed array item inside this block.
    for (let round = 0; !field && round < 3; round += 1) {
      const collapsed = row?.querySelectorAll<HTMLElement>(
        ".collapsible__toggle--collapsed"
      );
      if (!collapsed || collapsed.length === 0) {
        break;
      }
      for (const toggle of collapsed) {
        toggle.click();
      }
      field = await poll(
        () => findBestField(scope, text),
        1500,
        () => renderLazyFields(scope)
      );
    }
  } else {
    field = await poll(
      () => findFieldByPath(path),
      2000,
      () => renderLazyFields(scope)
    );
  }

  const target = field ?? row;
  if (!target) {
    return null;
  }
  target.scrollIntoView({ behavior: "smooth", block: "center" });
  flash(target, color);
  if (field) {
    // Inputs in a row that is still animating open ignore focus(), so retry.
    for (let i = 0; i < 10 && document.activeElement !== field; i += 1) {
      field.focus({ preventScroll: true });
      await sleep(100);
    }
  }
  return target;
};
