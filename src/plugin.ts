import type { CollectionConfig, Config, GlobalConfig, Plugin } from "payload";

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
  /**
   * Offer "move up", "move down" and "remove" on blocks and array rows in the
   * Live Preview. When `false` the admin neither offers nor runs them.
   * Default `true`.
   */
  actions?: boolean;
}

const ADMIN_COMPONENT = "@nsmnia/payload-click-to-edit/admin#ClickToEditAdmin";

const FORM_COMPONENT = "@nsmnia/payload-click-to-edit/admin#ClickToEditForm";

const isComponent = (component: unknown, path: string): boolean =>
  typeof component === "string"
    ? component === path
    : (component as { path?: string } | null)?.path === path;

/** `components` with the form component added, or `null` if it is there already. */
const withForm = <T>(components: T[] = []): (T | string)[] | null =>
  components.some((component) => isComponent(component, FORM_COMPONENT))
    ? null
    : [...components, FORM_COMPONENT];

const addToCollection = (collection: CollectionConfig): CollectionConfig => {
  const { components } = collection.admin ?? {};
  const beforeDocumentControls = withForm(
    components?.edit?.beforeDocumentControls
  );
  return beforeDocumentControls
    ? {
        ...collection,
        admin: {
          ...collection.admin,
          components: {
            ...components,
            edit: { ...components?.edit, beforeDocumentControls },
          },
        },
      }
    : collection;
};

/** Where a global's form components go: `elements` in Payload 3, `edit` in 4. */
const GLOBAL_SLOTS = ["elements", "edit"] as const;

type GlobalComponents = Partial<
  Record<
    (typeof GLOBAL_SLOTS)[number],
    { beforeDocumentControls?: string[] } & Record<string, unknown>
  >
>;

// Each version reads only its own slot and ignores the other, so no need to
// know which one is running.
const addToGlobal = (global: GlobalConfig): GlobalConfig => {
  const components = {
    ...global.admin?.components,
  } as GlobalComponents;
  let changed = false;
  for (const slot of GLOBAL_SLOTS) {
    const beforeDocumentControls = withForm(
      components[slot]?.beforeDocumentControls
    );
    if (beforeDocumentControls) {
      components[slot] = { ...components[slot], beforeDocumentControls };
      changed = true;
    }
  }
  return changed
    ? {
        ...global,
        admin: {
          ...global.admin,
          components: components as NonNullable<
            GlobalConfig["admin"]
          >["components"],
        },
      }
    : global;
};

/**
 * Payload plugin: registers the admin listener that turns clicks in the Live
 * Preview into "open this block and field", and a component in every document
 * form that finds rows by id. Put it last in `plugins`, so it sees collections
 * that other plugins add. Add `<ClickToEdit />` and `editable()` on the
 * frontend to complete the setup.
 */
export const clickToEditPlugin =
  (options: ClickToEditPluginOptions = {}): Plugin =>
  (config: Config): Config => {
    if (options.enabled === false) {
      return config;
    }
    const providers = config.admin?.components?.providers ?? [];
    const hasProvider = providers.some((provider) =>
      isComponent(provider, ADMIN_COMPONENT)
    );
    return {
      ...config,
      ...(config.collections && {
        collections: config.collections.map(addToCollection),
      }),
      ...(config.globals && { globals: config.globals.map(addToGlobal) }),
      admin: {
        ...config.admin,
        components: {
          ...config.admin?.components,
          providers: hasProvider
            ? providers
            : [
                ...providers,
                {
                  clientProps: {
                    actions: options.actions,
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
