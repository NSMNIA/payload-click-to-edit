import type { Payload } from "payload";

/** A fake account for local development. Never created in production. */
export const demoUser = {
  email: "demo@example.com",
  password: "demo-password",
};

/** Fills an empty database with sample content. */
export const seed = async (payload: Payload) => {
  // Seeding has no logged-in user. Payload 4 enforces access by default.
  const { totalDocs: users } = await payload.count({
    collection: "users",
    overrideAccess: true,
  });
  if (users === 0) {
    await payload.create({
      collection: "users",
      data: demoUser,
      overrideAccess: true,
    });
  }

  const { totalDocs: pages } = await payload.count({
    collection: "pages",
    overrideAccess: true,
  });
  if (pages > 0) {
    return;
  }

  await payload.updateGlobal({
    slug: "header",
    overrideAccess: true,
    data: {
      siteName: "Click to edit",
      links: [
        { label: "Home", url: "/" },
        { label: "Admin", url: "/admin" },
      ],
    },
  });

  await payload.create({
    collection: "pages",
    overrideAccess: true,
    data: {
      _status: "published",
      title: "Sample page",
      slug: "home",
      layout: [
        {
          blockType: "hero",
          heading: "Edit what you see",
          text: "Open this page in the admin, turn on Live Preview and click any element.",
          cta: { label: "Read the plugin docs", url: "/" },
        },
        {
          blockType: "features",
          heading: "What to try",
          items: [
            {
              title: "Click a heading",
              description: "The row opens and the field gets focus.",
            },
            {
              title: "Move a block",
              description: "Use the arrows on the toolbar in the preview.",
            },
            {
              title: "Remove a block",
              description: "It asks twice, as there is no undo.",
            },
          ],
        },
        {
          blockType: "columns",
          content: [
            {
              blockType: "card",
              heading: "Left card",
              text: "A block inside a block.",
            },
            {
              blockType: "card",
              heading: "Right card",
              text: "Nested blocks move within their own list.",
            },
          ],
        },
      ],
    },
  });
};
