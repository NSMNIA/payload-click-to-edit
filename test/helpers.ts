/** `querySelector` that fails the test, instead of returning `null`. */
export const $ = <T extends HTMLElement = HTMLElement>(
  selector: string,
  root: ParentNode = document
): T => {
  const el = root.querySelector<T>(selector);
  if (!el) {
    throw new Error(`No element matches ${selector}`);
  }
  return el;
};
