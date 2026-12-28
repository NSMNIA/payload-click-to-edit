import type { CollectionConfig } from "payload";

import { layoutBlocks } from "../blocks/config";

export const Pages: CollectionConfig = {
  slug: "pages",
  access: {
    read: ({ req }) => (req.user ? true : { _status: { equals: "published" } }),
  },
  admin: {
    livePreview: {
      url: ({ data }) => `/next/preview?slug=${encodeURIComponent(data.slug)}`,
    },
    useAsTitle: "title",
  },
  fields: [
    { name: "title", type: "text", required: true },
    { name: "slug", type: "text", required: true, unique: true },
    { name: "layout", type: "blocks", blocks: layoutBlocks },
  ],
  versions: { drafts: { autosave: { interval: 375 } } },
};
