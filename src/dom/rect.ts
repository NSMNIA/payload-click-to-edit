/** `display: contents` elements have no box, so use the union of their children. */
export const getRect = (el: Element): DOMRect | null => {
  if (getComputedStyle(el).display !== "contents") {
    return el.getBoundingClientRect();
  }
  const rects = [...el.children].map((child) => child.getBoundingClientRect());
  if (rects.length === 0) {
    return null;
  }
  const left = Math.min(...rects.map((r) => r.left));
  const top = Math.min(...rects.map((r) => r.top));
  const right = Math.max(...rects.map((r) => r.right));
  const bottom = Math.max(...rects.map((r) => r.bottom));
  return new DOMRect(left, top, right - left, bottom - top);
};
