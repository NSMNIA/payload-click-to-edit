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

/** The parts of Payload's form state used here: values keyed by form path. */
export type FormFields = Record<
  string,
  { value?: unknown; rows?: readonly unknown[] } | undefined
>;

/** `layout.1.items.2` → row 2 of the list `layout.1.items`. */
export const splitRowPath = (
  rowPath: string
): { listPath: string; index: number } => {
  const dot = rowPath.lastIndexOf(".");
  return {
    index: Number(rowPath.slice(dot + 1)),
    listPath: rowPath.slice(0, dot),
  };
};

/**
 * Form path of the block or array row with this id. Payload keeps it in the
 * form state as `<rowPath>.id`; the document's own `id` is not a row.
 */
export const findRowPath = (fields: FormFields, id: string): string | null => {
  for (const [key, field] of Object.entries(fields)) {
    const value = field?.value;
    if (
      !key.endsWith(".id") ||
      (typeof value !== "string" && typeof value !== "number") ||
      String(value) !== id
    ) {
      continue;
    }
    const rowPath = key.slice(0, -".id".length);
    if (isRowPath(rowPath)) {
      return rowPath;
    }
  }
  return null;
};

/**
 * Whether the form has the field a path starts with, so the path belongs to this
 * document. Only the start: a typo further on should still warn when clicked.
 */
export const hasTopField = (fields: FormFields, path: string): boolean => {
  const [name] = path.split(".");
  return Object.keys(fields).some(
    (key) => key === name || key.startsWith(`${name}.`)
  );
};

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
