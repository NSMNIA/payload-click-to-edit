/** A Payload form path, as a dotted string or as segments. */
export type FormPath = string | readonly (string | number)[];

/** `["layout", 1, "heading"]` → `"layout.1.heading"`. */
export const toPath = (path: FormPath): string =>
  typeof path === "string" ? path : path.join(".");

/** Paths come from another window, so only accept plain identifiers and dots. */
export const isSafePath = (path: unknown): path is string =>
  typeof path === "string" && /^[\w.-]+$/u.test(path);

/** `true` when the path ends in an array/blocks index, i.e. it names a row. */
export const isRowPath = (path: string): boolean => /(?:^|\.)\d+$/u.test(path);

/**
 * DOM ids Payload gives to the rows a path runs through, outermost first.
 * Row `n` of `a.b` is `a-b-row-n`.
 */
export const rowIds = (path: string): string[] => {
  const segments = path.split(".");
  return segments.flatMap((segment, index) =>
    /^\d+$/u.test(segment)
      ? [`${segments.slice(0, index).join("-")}-row-${segment}`]
      : []
  );
};

/** Payload's id for the input of a field: dots become `__`. */
export const fieldId = (path: string): string =>
  `field-${path.replaceAll(".", "__")}`;
