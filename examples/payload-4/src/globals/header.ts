import type { GlobalConfig } from "payload";

export const Header: GlobalConfig = {
  slug: "header",
  access: { read: () => true },
  admin: {
    // A global has no page of its own: preview it on the home page.
    livePreview: { url: "/next/preview?slug=home" },
  },
  fields: [
    { name: "siteName", type: "text", required: true },
    {
      name: "links",
      type: "array",
      fields: [
        { name: "label", type: "text", required: true },
        { name: "url", type: "text", required: true },
      ],
    },
  ],
};
