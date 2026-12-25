"use client";

import { useEffect } from "react";

import { mountOverlay } from "./dom/overlay.js";
import type { OverlayOptions } from "./dom/overlay.js";

export interface ClickToEditProps extends Partial<OverlayOptions> {}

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
export const ClickToEdit = ({ adminOrigin, ...options }: ClickToEditProps) => {
  useEffect(() => {
    if (window.self === window.top) {
      return;
    }
    return mountOverlay({
      ...options,
      adminOrigin: adminOrigin ?? detectAdminOrigin(),
    });
    // The options are plain values; re-mounting on every render isn't needed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminOrigin, options.color]);

  return null;
};
