"use client";

import { useEffect, useRef } from "react";

import { defaultFormatLabel, mountOverlay } from "./dom/overlay.js";
import type { OverlayOptions } from "./dom/overlay.js";

export type ClickToEditProps = Partial<OverlayOptions>;

/** Where the admin lives, as seen from inside its Live Preview iframe. */
const detectAdminOrigin = (): string => {
  const ancestor = window.location.ancestorOrigins?.[0];
  if (ancestor) {
    return ancestor;
  }
  try {
    if (document.referrer) {
      return new URL(document.referrer).origin;
    }
  } catch {
    // fall through
  }
  return window.location.origin;
};

/**
 * Render once on the page, only while previewing (e.g. in draft mode). Does
 * nothing unless the page is inside an iframe, so visitors never see it.
 */
export const ClickToEdit = ({
  adminOrigin,
  colors,
  formatLabel,
}: ClickToEditProps) => {
  // Read the latest formatLabel without re-mounting the overlay when an inline
  // function changes identity on every render.
  const formatLabelRef = useRef(formatLabel);
  useEffect(() => {
    formatLabelRef.current = formatLabel;
  });
  // An inline `colors` object changes identity on every render; compare by value.
  const colorsKey = JSON.stringify(colors ?? {});

  useEffect(() => {
    if (window.self === window.top) {
      return;
    }
    return mountOverlay({
      adminOrigin: adminOrigin ?? detectAdminOrigin(),
      colors: JSON.parse(colorsKey) as typeof colors,
      formatLabel: (label, kind) =>
        (formatLabelRef.current ?? defaultFormatLabel)(label, kind),
    });
  }, [adminOrigin, colorsKey]);

  return null;
};
