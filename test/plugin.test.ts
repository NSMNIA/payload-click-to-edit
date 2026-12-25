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
