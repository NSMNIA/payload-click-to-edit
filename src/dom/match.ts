/** Inputs a click can land on in the admin form. */
export const FIELD_SELECTOR =
  'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"]';

export const normalise = (value: string): string =>
  value.replaceAll(/\s+/gu, " ").trim().toLowerCase();

/**
 * How well a field value fits the clicked text: 3 identical, 2 the field
 * contains the text, 1 the text contains the field, 0 no match.
 */
export const scoreMatch = (value: string, wanted: string): number => {
  if (value.length < 2 || wanted.length < 2) {
    return 0;
  }
  if (value === wanted) {
    return 3;
  }
  if (value.includes(wanted)) {
    return 2;
  }
  return wanted.includes(value) ? 1 : 0;
};

const readValue = (el: HTMLElement): string =>
  normalise(
    el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
      ? el.value
      : (el.textContent ?? "")
  );

/** The input in `root` whose content best matches `text`, if any. */
export const findBestField = (
  root: ParentNode,
  text: string
): HTMLElement | null => {
  const wanted = normalise(text);
  let best: { el: HTMLElement; score: number } | null = null;
  for (const el of root.querySelectorAll<HTMLElement>(FIELD_SELECTOR)) {
    const score = scoreMatch(readValue(el), wanted);
    if (score > (best?.score ?? 0)) {
      best = { el, score };
    }
  }
  return best?.el ?? null;
};
