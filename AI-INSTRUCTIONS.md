# Implementing `@nsmnia/payload-click-to-edit` (instructions for AI agents)

You are adding click-to-edit to a Payload CMS 3 or 4 project: clicking an element in Live Preview opens the matching block and field in the admin. Follow these steps in order. Read the project's own conventions (CLAUDE.md, AGENTS.md, lint rules) first and follow them.

The package has three parts, and all three are required:

| Part | Where | Import |
| --- | --- | --- |
| Admin side | Payload config | `clickToEditPlugin` from `@nsmnia/payload-click-to-edit` |
| Overlay | frontend, preview only | `ClickToEdit` from `@nsmnia/payload-click-to-edit/react` |
| Markers | frontend components | `editable` or `Editable` from `@nsmnia/payload-click-to-edit/react` |

**Already installed?** Go to [Upgrading an existing install](#upgrading-an-existing-install).

## Upgrading an existing install

If `@nsmnia/payload-click-to-edit` is already in `package.json`, follow this section instead of Steps 0–6. It takes a 0.x install to 1.0. [`MIGRATION.md`](./MIGRATION.md) explains each change.

### A. Find the installed versions

```sh
pnpm list payload @payloadcms/ui @nsmnia/payload-click-to-edit --depth 0   # or: npm ls, yarn why
```

In a monorepo, check every package that lists one of them.

### B. Upgrade Payload, only if it is below 3.70

This is a change to the whole project, not just this plugin: **say so and ask before doing it.** Then:

1. Pick the newest 3.x: `npm view payload dist-tags.latest` (check that it starts with `3.`).
2. Give `payload` and **every** `@payloadcms/*` package in `package.json` that same version. Mixed versions break the admin.
3. Check the `next` and `react` ranges it needs (`npm view @payloadcms/next@<version> peerDependencies`) and upgrade those if they fall outside.
4. Read Payload's release notes for breaking changes in between.
5. With a SQL database adapter, the schema may have changed: follow the project's migration process. **Never run a migration against a shared or production database.**
6. Regenerate types and the import map, then type-check, test and build before going on.

Don't move a project to Payload 4 (beta) as part of this upgrade unless the user asks for it.

### C. Upgrade the plugin

Add `@payloadcms/ui` with the same version as `payload`, written the same way in `package.json` (exact or with `^`):

```sh
pnpm add @nsmnia/payload-click-to-edit@^1 @payloadcms/ui@<payload version>
```

Then move `clickToEditPlugin()` to the **end** of `plugins`, and run `payload generate:importmap` (Step 2).

### D. Check the project's code

| Search for | If found |
| --- | --- |
| `EditableProps` used in `interface … extends` | Change it to `type X = EditableProps & { … }`. |
| `<ClickToEdit color=` (0.1) | Change it to `colors={{ outline: "…" }}`. |
| `data-payload-path` in CSS or tests | Keeps working for path markers. Only update it where you switch to `editable(block)`. |
| Markers gated per document (e.g. a `?global=` query parameter) | No longer needed. Offer to remove it. |

### E. Ask the user before changing behaviour

- **Colour:** the default went from blue to Payload's primary colour. Keep the new one, or set `colors: { outline: "#2563eb" }`?
- **Blocks by id:** existing `editable(path)` markers keep working. Switch to `editable(block)`? It drops the index paths and **lets editors move and remove blocks** from the preview (`actions: false` turns that off). If yes, follow Step 4, and note that the second argument is a field name, not a label.

### F. Verify and report

Do Step 6, and also check that something from another document (the header on a page) is not outlined. Tell the user which versions changed, and that with separate deployments the admin goes out first or together with the frontend.

## Step 0: Investigate before editing

Find and write down:

1. **Payload version** (`payload` in package.json). Must be 3.70 or newer in the 3.x line, or 4.0.0-beta.15 or newer in 4.x (4 is in beta; the plugin was tested with beta.15, so verify carefully on a later one).
2. **The Payload config** (usually `payload.config.ts`) and its `plugins` array.
3. **Which collections/globals have Live Preview** (`admin.livePreview` on the collection, or `livePreview.collections` globally). Only these need markers.
4. **The frontend** that renders the preview: framework (Next.js App Router?), and **how preview mode is detected** (Next.js: `draftMode().isEnabled`; otherwise a flag or query param). Find where a `draft`/preview boolean already reaches the components that render blocks.
5. **Where fields are rendered**: the component that maps a blocks field to React components (often called `RenderBlocks`), and the page components for collections with plain fields.
6. In Payload 4 the Local API enforces access by default, and collections have versions by default: follow the project's own queries and config, the plugin needs nothing extra.
7. **Response headers**: search for `X-Frame-Options` and `frame-ancestors` (next.config, middleware/proxy, nginx config). Live Preview needs the site to be frameable by the admin.
8. **How the import map is generated and formatted** (`payload generate:importmap`; a formatter may rewrite the file).

If something is missing or ambiguous, ask the user rather than guessing.

## Step 1: Install

Use the project's package manager and add it to the app that contains the Payload config **and** the frontend (in a monorepo, every package that imports it, or the shared package that does).

```sh
pnpm add @nsmnia/payload-click-to-edit
```

## Step 2: Register the plugin

```ts
import { clickToEditPlugin } from "@nsmnia/payload-click-to-edit";

export default buildConfig({
  plugins: [
    // ...existing plugins
    clickToEditPlugin(), // last
  ],
});
```

- Keep it **last**: collections added by later plugins don't get the component that finds rows.
- Editors can also move and remove blocks and array rows from the preview (a toolbar on the clicked block; only for `editable(block)` markers, not paths). It is on by default: tell the user, and pass `actions: false` if they don't want it.
- If the Live Preview frontend is on a **different origin** than the admin, pass `allowedOrigins: ["https://frontend.example.com"]`.
- **Colours:** the outline on the website defaults to Payload's primary colour (near-black in Payload 3, blue in 4). Look for the site's brand colour (a CSS variable such as `--primary`, `--brand`, `--accent` in its global CSS or theme) and pass it as `colors: { outline: "var(--that-variable)" }`. Prefer the variable over a hex value so it follows the site's theme. If the label text is unreadable on it (a light brand colour), also set `foreground` to the site's matching text colour, or `background` to a darker one. `admin` (the flash in the admin) defaults to Payload's own colour: leave it unset.
- Run `payload generate:importmap` (the project's script), after installing and after every upgrade, then format the generated file the way the repo does. Confirm the diff only adds `ClickToEditAdmin` and `ClickToEditForm` from `@nsmnia/payload-click-to-edit/admin`.
- `@payloadcms/ui` is a peer dependency; a Payload project already has it (same version as `payload`).
- Do not hand-edit the import map.

## Step 3: Render the overlay, preview only

Render `<ClickToEdit />` once in the root layout of the frontend, **gated by preview mode**. It is a client component, so it can be rendered from a server layout.

```tsx
import { ClickToEdit } from "@nsmnia/payload-click-to-edit/react";
import { draftMode } from "next/headers";

const { isEnabled } = await draftMode();
// ...
{
  isEnabled && <ClickToEdit />;
}
```

If the layout is static (e.g. uses Cache Components / PPR), render it where the project already reads `draftMode()` or put it inside a `<Suspense>` as the project does for other draft-only UI. Do **not** make a static layout dynamic just for this: follow the pattern the project uses for its existing live-preview listener.

To translate the hover label use `labels={{ edit: "..." }}`; a `formatLabel` function cannot be passed from a server component.

Never render it for visitors. The component also does nothing outside an iframe, but gate it anyway.

## Step 4: Mark what is editable

In the component that maps a blocks field to components, give each block's root the marker. Prefer spreading onto an **existing** root element. If a component returns several siblings or a fragment, wrap it with `<Editable>` (renders `display: contents`, no layout impact).

```tsx
<section {...(isPreview && editable(block))}>          // block or array row, any depth
<h1 {...(isPreview && editable(block, "heading"))}>    // a field in that block
<a {...(isPreview && editable(block, "cta.label"))}>   // a field in a group of it
<h1 {...(isPreview && editable("title"))}>             // a field on the document itself

<Editable enabled={isPreview} block={block}>...</Editable>
<Editable enabled={isPreview} block={block} field="heading">...</Editable>
<Editable enabled={isPreview} field="title">...</Editable>
```

No index or path is needed: the admin finds the row by its `id`.

For rich text, put the field marker on an element around the renderer, e.g. `<div {...(isPreview && editable(block, "body"))}><RichText data={block.body} /></div>`. Blocks inside rich text can't be marked.

### Rules

- **The block's `id` must reach the component** that renders the markup (`blockType` too, for the label). Check that props aren't destructured or mapped in a way that drops it; without an `id` there is no marker.
- **Pass `isPreview` down as a prop from where it is already known** (e.g. from the page that has `draft`). Do not call `draftMode()` inside leaf components.
- Don't gate markers per document. Mark the header, footer and page blocks alike in preview mode: the preview only offers what is in the form that is open.
- The innermost marked element wins. Marking the block alone already works: the overlay outlines the exact element under the cursor and clicks are matched to a field by that element's text.
- Start with blocks of the collection the user cares about. Add field markers only where text matching is ambiguous (identical texts in one block) or for non-text things (images).
- Do not change production output: with `isPreview` false there must be no extra DOM or attributes.
- Keep the project's style (types, lint). Do not add `any` to make spreads compile; `{...(isPreview && editable(...))}` type-checks as is, and a type without an `id` property is rejected on purpose.

### Fallback: explicit paths

Only when the `id` isn't available (e.g. the frontend maps blocks to its own shape and it can't be passed through), use `editable(path, label?)` or `<Editable path label>` with the field's **form path**, which follows the collection config:

| Config | Path segment |
| --- | --- |
| `blocks` / `array` field `layout`, row `i` | `layout.i` |
| a field in that row | `layout.i.heading` |
| named `group` or named `tab` | adds its name (`layout.i.cta.label`) |
| unnamed `row`, `collapsible`, unnamed `tab` | adds nothing |

Derive paths from the **collection config**, not from the data shape, and verify one against the admin DOM: the input for `layout.0.heading` has id `field-layout__0__heading`.

## Step 5: Allow framing

Live Preview renders the site in an `<iframe>` inside the admin. If the site sends `X-Frame-Options: DENY`, the pane stays blank.

- Same origin: change it to `SAMEORIGIN`, and keep/add CSP `frame-ancestors 'self'`.
- Other origin: remove `X-Frame-Options` and set `frame-ancestors 'self' https://admin.example.com`.

This is a security header: **tell the user what you changed and why.**

## Step 6: Verify

1. Type-check and lint the changed packages.
2. Start the dev server. Open a document that has Live Preview, toggle Live Preview (the toggler button in the document controls).
3. Hover an element in the preview: it must show an outline and an "Edit: …" label.
4. Click it: the matching row must open in the form, scroll into view and the input must be focused.
5. Test one **nested** block and one **fresh page load** (reload the admin first); rows render lazily, the first click may take a moment.
6. Unless `actions: false`: the clicked block also shows a toolbar. On a local, disposable document, move it down and back up and check the order in the form. With a server-rendered preview without autosave it says "Save to update the preview".

You need a logged-in admin session. **Do not create users or change data in a shared or production database.** If you cannot log in, say so and give the user these steps instead of claiming it works. Report what you verified and what you could not.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Preview pane blank | Framing blocked (Step 5), or on local `http` the CSP `upgrade-insecure-requests` upgrades Payload's preview redirect to `https://localhost`. Remove that directive in development. |
| Hover outline works, click does nothing in admin | Read the admin's browser console (`[payload-click-to-edit]`). Otherwise: plugin not registered or import map not regenerated. |
| Console: id not found | Import map not regenerated, plugin not last, or the block belongs to another document or to rich text. |
| Clicks open the block but never focus a field | Text on screen isn't a field value (hard-coded or transformed). Mark the element with `editable(block, "field")`. |
| No outline on a block | The `id` doesn't reach the component (Step 4). |
| Click works but no move/remove toolbar | The marker is a path (use `editable(block)`), the list is read-only, `actions: false`, or the admin runs an older version (upgrade, regenerate the import map). |
| Field not found | The `field` name doesn't follow the config (named group/tab segments). |
| Field is in another tab | Fields in an inactive tab aren't rendered, so they can't be focused. |
| Layout shifted in preview | A wrapper element was added. Use `<Editable>` (`display: contents`) or spread onto an existing element. |
| Visitors' HTML has `data-payload-*` | Markers aren't gated on preview mode. |

## When you are done

Summarise for the user: files changed, which collections/blocks are marked, any header change, what you verified, and what remains (e.g. blocks not yet marked).
