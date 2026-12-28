import type { Block } from "payload";

const Hero: Block = {
  slug: "hero",
  fields: [
    { name: "heading", type: "text", required: true },
    { name: "text", type: "textarea" },
    {
      name: "cta",
      type: "group",
      fields: [
        { name: "label", type: "text" },
        { name: "url", type: "text" },
      ],
    },
  ],
};

const Features: Block = {
  slug: "features",
  fields: [
    { name: "heading", type: "text" },
    {
      name: "items",
      type: "array",
      fields: [
        { name: "title", type: "text", required: true },
        { name: "description", type: "textarea" },
      ],
    },
  ],
};

const Card: Block = {
  slug: "card",
  fields: [
    { name: "heading", type: "text", required: true },
    { name: "text", type: "textarea" },
  ],
};

const Columns: Block = {
  slug: "columns",
  fields: [{ name: "content", type: "blocks", blocks: [Card] }],
};

const RichTextBlock: Block = {
  slug: "richText",
  fields: [{ name: "body", type: "richText" }],
};

export const layoutBlocks: Block[] = [Hero, Features, Columns, RichTextBlock];
