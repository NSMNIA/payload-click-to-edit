import type { ReactNode } from "react";

import { toPath } from "./path.js";
import type { FormPath } from "./path.js";
import { editable } from "./shared.js";

export interface EditableProps {
  /** Form path of the thing inside, e.g. `["layout", 2]` or `"title"`. */
  path: FormPath;
  /** Label shown on the hover outline. */
  label?: string;
  /** Pass `false` outside preview mode to render the children untouched. */
  enabled?: boolean;
  children: ReactNode;
}

/**
 * Wraps children in a box-less element carrying the click-to-edit attributes,
 * without changing the layout. Server-component safe.
 */
export const Editable = ({
  path,
  label,
  enabled = true,
  children,
}: EditableProps) =>
  enabled ? (
    <div style={{ display: "contents" }} {...editable(toPath(path), label)}>
      {children}
    </div>
  ) : (
    children
  );
