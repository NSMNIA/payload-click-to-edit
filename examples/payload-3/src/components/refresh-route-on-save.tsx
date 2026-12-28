"use client";

import { RefreshRouteOnSave as PayloadRefreshRouteOnSave } from "@payloadcms/live-preview-react";
import { useRouter } from "next/navigation";

/** Re-renders the server components each time the admin saves. */
export const RefreshRouteOnSave = () => {
  const router = useRouter();
  return (
    <PayloadRefreshRouteOnSave
      refresh={() => router.refresh()}
      // The admin and the site share an origin. Renders nothing on the server.
      serverURL={typeof window === "undefined" ? "" : window.location.origin}
    />
  );
};
