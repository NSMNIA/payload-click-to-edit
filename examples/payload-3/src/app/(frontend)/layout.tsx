import { ClickToEdit } from "@nsmnia/payload-click-to-edit/react";
import { draftMode } from "next/headers";
import type { ReactNode } from "react";

import { RefreshRouteOnSave } from "@/components/refresh-route-on-save";

import "./styles.css";

export default async function Layout({ children }: { children: ReactNode }) {
  const { isEnabled } = await draftMode();
  return (
    <html lang="en">
      <body>
        {children}
        {isEnabled && (
          <>
            <RefreshRouteOnSave />
            <ClickToEdit />
          </>
        )}
      </body>
    </html>
  );
}
