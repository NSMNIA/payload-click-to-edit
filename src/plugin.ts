import type { Config, Plugin } from "payload";

import type { ClickToEditColors } from "./shared.js";

export interface ClickToEditPluginOptions {
  /** Turn the plugin off without removing it. Default `true`. */
  enabled?: boolean;
  /**
   * Origins the Live Preview frontend is served from, when it isn't the
   * admin's own origin (e.g. `["https://www.example.com"]`).
   */
  allowedOrigins?: string[];
  /**
   * Colours: `outline`, `background` and `foreground` for the website in the
   * Live Preview, `admin` for the flash in the admin. Any CSS colour, or a
   * variable of the site (`"var(--brand)"`, resolved on the frontend). The
   * `colors` prop of `<ClickToEdit />` wins; without either, the site can set
   * `--click-to-edit-outline|background|foreground` in its own CSS.
   */
  colors?: ClickToEditColors;
}

const ADMIN_COMPONENT = "@nsmnia/payload-click-to-edit/admin#ClickToEditAdmin";

const isOurs = (provider: unknown): boolean =>
  typeof provider === "string"
    ? provider === ADMIN_COMPONENT
    : (provider as { path?: string } | null)?.path === ADMIN_COMPONENT;

/**
 * Payload plugin: registers the admin listener that turns clicks in the Live
 * Preview into "open this block and field". Add `<ClickToEdit />` and
 * `editable()` on the frontend to complete the setup.
 */
export const clickToEditPlugin =
  (options: ClickToEditPluginOptions = {}): Plugin =>
  (config: Config): Config => {
    if (options.enabled === false) {
      return config;
    }
    const providers = config.admin?.components?.providers ?? [];
    if (providers.some(isOurs)) {
      return config;
    }
    return {
      ...config,
      admin: {
        ...config.admin,
        components: {
          ...config.admin?.components,
          providers: [
            ...providers,
            {
              clientProps: {
                allowedOrigins: options.allowedOrigins ?? [],
                colors: options.colors,
              },
              path: ADMIN_COMPONENT,
            },
          ],
        },
      },
    };
  };
