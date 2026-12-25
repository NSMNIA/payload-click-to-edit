"use client";

import type { ReactNode } from "react";
import { useEffect } from "react";

import { revealTarget } from "./dom/reveal.js";
import { isSafePath } from "./path.js";
import { MESSAGE_TYPE } from "./shared.js";
import type { ClickToEditMessage } from "./shared.js";

export interface ClickToEditAdminProps {
  children?: ReactNode;
  /**
   * Extra origins the preview may be served from. The admin's own origin is
   * always accepted.
   */
  allowedOrigins?: string[];
}

/**
 * Admin side of click-to-edit. Registered as an admin provider by the plugin:
 * listens for clicks reported by the Live Preview iframe and opens the block
 * and field they belong to.
 */
export const ClickToEditAdmin = ({
  children,
  allowedOrigins,
}: ClickToEditAdminProps) => {
  // A stable key, so a new array with the same origins doesn't re-subscribe.
  const originsKey = (allowedOrigins ?? []).join(",");

  useEffect(() => {
    const extraOrigins = originsKey ? originsKey.split(",") : [];
    const onMessage = (event: MessageEvent<Partial<ClickToEditMessage>>) => {
      const data = event.data;
      if (data?.type !== MESSAGE_TYPE || !isSafePath(data.path)) {
        return;
      }
      const trusted =
        event.origin === window.location.origin ||
        extraOrigins.includes(event.origin);
      // Only the Live Preview iframe of this very page may drive the form.
      const fromFrame = [...document.querySelectorAll("iframe")].some(
        (frame) => frame.contentWindow === event.source
      );
      if (!trusted || !fromFrame) {
        return;
      }
      void revealTarget({
        path: data.path,
        text: typeof data.text === "string" ? data.text : "",
      });
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [originsKey]);

  return children;
};
