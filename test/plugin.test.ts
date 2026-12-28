import type { Config } from "payload";
import { describe, expect, it } from "vitest";

import { clickToEditPlugin } from "../src/plugin.js";

const base = { collections: [] } as unknown as Config;

describe("clickToEditPlugin", () => {
  it("registers the admin listener as a provider", () => {
    const config = clickToEditPlugin()(base) as Config;
    expect(config.admin?.components?.providers).toEqual([
      {
        clientProps: { allowedOrigins: [] },
        path: "@nsmnia/payload-click-to-edit/admin#ClickToEditAdmin",
      },
    ]);
  });

  it("passes allowed origins to the client", () => {
    const config = clickToEditPlugin({
      allowedOrigins: ["https://www.example.com"],
    })(base) as Config;
    expect(config.admin?.components?.providers).toMatchObject([
      { clientProps: { allowedOrigins: ["https://www.example.com"] } },
    ]);
  });

  it("passes the colours to the client", () => {
    const colors = {
      admin: "var(--theme-success-500)",
      background: "var(--navy)",
      foreground: "#fff",
      outline: "var(--brand)",
    };
    const config = clickToEditPlugin({ colors })(base) as Config;
    expect(config.admin?.components?.providers).toMatchObject([
      { clientProps: { colors } },
    ]);
  });

  it("passes `actions` to the client", () => {
    const config = clickToEditPlugin({ actions: false })(base) as Config;
    expect(config.admin?.components?.providers).toMatchObject([
      { clientProps: { actions: false } },
    ]);
  });

  it("keeps existing providers and admin settings", () => {
    const existing = {
      ...base,
      admin: {
        components: { providers: ["my-lib/provider#Provider"] },
        user: "users",
      },
    } as unknown as Config;
    const config = clickToEditPlugin()(existing) as Config;
    expect(config.admin?.user).toBe("users");
    expect(config.admin?.components?.providers).toHaveLength(2);
    expect(config.admin?.components?.providers?.[0]).toBe(
      "my-lib/provider#Provider"
    );
  });

  it("is idempotent", () => {
    const once = clickToEditPlugin()(base) as Config;
    const twice = clickToEditPlugin()(once) as Config;
    expect(twice.admin?.components?.providers).toHaveLength(1);
  });

  it("does nothing when disabled", () => {
    expect(clickToEditPlugin({ enabled: false })(base)).toBe(base);
  });
});

const withEntities = () =>
  ({
    collections: [
      { slug: "posts", fields: [] },
      {
        slug: "pages",
        fields: [],
        admin: {
          useAsTitle: "title",
          components: {
            edit: {
              beforeDocumentControls: ["a#A"],
              SaveButton: "s#S",
            },
            beforeList: ["l#L"],
          },
        },
      },
    ],
    globals: [
      { slug: "header", fields: [] },
      {
        slug: "footer",
        fields: [],
        admin: {
          components: {
            elements: {
              beforeDocumentControls: [{ path: "b#B" }],
              SaveButton: "s#S",
            },
          },
        },
      },
    ],
  }) as unknown as Config;

describe("form component", () => {
  const FORM = "@nsmnia/payload-click-to-edit/admin#ClickToEditForm";
  it("is added to every collection and global, keeping existing ones", () => {
    const config = clickToEditPlugin()(withEntities()) as Config;
    expect(config.collections?.map((c) => c.admin?.components)).toEqual([
      { edit: { beforeDocumentControls: [FORM] } },
      {
        beforeList: ["l#L"],
        edit: { beforeDocumentControls: ["a#A", FORM], SaveButton: "s#S" },
      },
    ]);
    expect(config.collections?.[1]?.admin?.useAsTitle).toBe("title");
    expect(config.globals?.map((g) => g.admin?.components?.elements)).toEqual([
      { beforeDocumentControls: [FORM] },
      { beforeDocumentControls: [{ path: "b#B" }, FORM], SaveButton: "s#S" },
    ]);
  });

  // Payload 4 renamed a global's `elements` slot container to `edit`.
  it("is added where both Payload 3 and 4 look for it on globals", () => {
    const config = clickToEditPlugin()(withEntities()) as Config;
    const header = config.globals?.[0]?.admin?.components;
    expect(header).toEqual({
      edit: { beforeDocumentControls: [FORM] },
      elements: { beforeDocumentControls: [FORM] },
    });
    const own = clickToEditPlugin()({
      admin: {},
      globals: [
        {
          slug: "header",
          fields: [],
          admin: { components: { edit: { SaveButton: "s#S" } } },
        },
      ],
    } as unknown as Config) as Config;
    expect(own.globals?.[0]?.admin?.components).toEqual({
      edit: { SaveButton: "s#S", beforeDocumentControls: [FORM] },
      elements: { beforeDocumentControls: [FORM] },
    });
  });

  it("is added once", () => {
    const once = clickToEditPlugin()(withEntities()) as Config;
    const twice = clickToEditPlugin()(once) as Config;
    expect(twice.collections).toEqual(once.collections);
    expect(twice.globals).toEqual(once.globals);
    expect(twice.admin).toEqual(once.admin);
  });

  it("does not mutate the incoming config", () => {
    const config = withEntities();
    clickToEditPlugin()(config);
    expect(config).toEqual(withEntities());
  });

  it("leaves everything alone when disabled", () => {
    const config = withEntities();
    expect(clickToEditPlugin({ enabled: false })(config)).toBe(config);
    expect(config).toEqual(withEntities());
  });
});
