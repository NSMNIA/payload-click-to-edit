"use client";

import type { ReactNode } from "react";
import { useEffect } from "react";

import { revealTarget } from "./dom/reveal.js";
import { isSafePath } from "./path.js";
import {
  CONFIG_TYPE,
  MESSAGE_TYPE,
  READY_TYPE,
  isSafeColor,
} from "./shared.js";
import type { ClickToEditColors, ClickToEditConfigMessage } from "./shared.js";

export interface ClickToEditAdminProps {
  children?: ReactNode;
  /**
   * Extra origins the preview may be served from. The admin's own origin is
   * always accepted.
   */
  allowedOrigins?: string[];
  /** Set through the plugin's `colors` option. */
  colors?: ClickToEditColors;
}

/**
 * Admin side of click-to-edit. Registered as an admin provider by the plugin:
 * listens for clicks reported by the Live Preview iframe and opens the block
 * and field they belong to.
 */
export const ClickToEditAdmin = ({
  children,
  allowedOrigins,
  colors,
}: ClickToEditAdminProps) => {
  // A stable key, so a new array with the same origins doesn't re-subscribe.
  const originsKey = (allowedOrigins ?? []).join(",");
  const colorsKey = JSON.stringify(colors ?? {});

  useEffect(() => {
    const extraOrigins = originsKey ? originsKey.split(",") : [];
    const { admin, ...preview } = JSON.parse(colorsKey) as ClickToEditColors;
    const adminColor = isSafeColor(admin) ? admin : undefined;
    const isTrusted = (event: MessageEvent) => {
      const trusted =
        event.origin === window.location.origin ||
        extraOrigins.includes(event.origin);
      // Only the Live Preview iframe of this very page may talk to the form.
      const fromFrame = [...document.querySelectorAll("iframe")].some(
        (frame) => frame.contentWindow === event.source
      );
      return trusted && fromFrame;
    };

    const onMessage = (
      event: MessageEvent<{ type?: string; path?: unknown; text?: unknown }>
    ) => {
      const data = event.data;
      if (data?.type === READY_TYPE) {
        if (Object.keys(preview).length > 0 && isTrusted(event)) {
          const config: ClickToEditConfigMessage = {
            colors: preview,
            type: CONFIG_TYPE,
          };
          (event.source as Window).postMessage(config, event.origin);
        }
        return;
      }
      if (data?.type !== MESSAGE_TYPE || !isSafePath(data.path)) {
        return;
      }
      if (!isTrusted(event)) {
        return;
      }
      void revealTarget({
        path: data.path,
        text: typeof data.text === "string" ? data.text : "",
        color: adminColor,
      });
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [originsKey, colorsKey]);

  return children;
};
