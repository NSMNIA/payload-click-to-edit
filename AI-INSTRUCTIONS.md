# Implementing `@nsmnia/payload-click-to-edit` (instructions for AI agents)

You are adding click-to-edit to a Payload CMS 3 project: clicking an element in Live Preview opens the matching block and field in the admin. Follow these steps in order. Read the project's own conventions (CLAUDE.md, AGENTS.md, lint rules) first and follow them.

The package has three parts, and all three are required:

| Part | Where | Entry |
| --- | --- | --- |
| Admin listener | Payload config | `clickToEditPlugin()` from `@nsmnia/payload-click-to-edit` |
| Overlay | frontend, preview only | `<ClickToEdit />` from `@nsmnia/payload-click-to-edit/preview` |
| Markers | frontend components | `editable(path, label?)` from `@nsmnia/payload-click-to-edit`, or `<Editable>` from `@nsmnia/payload-click-to-edit/react` |

## Step 0: Investigate before editing

Find and write down:

1. **Payload version** (`payload` in package.json). Must be 3.x.
2. **The Payload config** (usually `payload.config.ts`) and its `plugins` array.
3. **Which collections/globals have Live Preview** (`admin.livePreview` on the collection, or `livePreview.collections` globally). Only these need markers.
4. **The frontend** that renders the preview: framework (Next.js App Router?), and **how preview mode is detected** (Next.js: `draftMode().isEnabled`; otherwise a flag or query param). Find where a `draft`/preview boolean already reaches the components that render blocks.
5. **Where fields are rendered**: the component that maps a blocks field to React components (often called `RenderBlocks`), and the page components for collections with plain fields.
6. **Response headers**: search for `X-Frame-Options` and `frame-ancestors` (next.config, middleware/proxy, nginx config). Live Preview needs the site to be frameable by the admin.
7. **How the import map is generated and formatted** (`payload generate:importmap`; a formatter may rewrite the file).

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
    clickToEditPlugin(),
  ],
});
```

- If the Live Preview frontend is on a **different origin** than the admin, pass `allowedOrigins: ["https://frontend.example.com"]`.
- **Colours:** the outline on the website defaults to blue. Look for the site's brand colour (a CSS variable such as `--primary`, `--brand`, `--accent` in its global CSS or theme) and pass it as `colors: { outline: "var(--that-variable)" }`. Prefer the variable over a hex value so it follows the site's theme. If the label text is unreadable on it (a light brand colour), also set `foreground` to the site's matching text colour, or `background` to a darker one. `admin` (the flash in the admin) defaults to Payload's own colour: leave it unset.
- Run `payload generate:importmap` (the project's script), then format the generated file the way the repo does. Confirm the diff only adds `@nsmnia/payload-click-to-edit/admin`.
- Do not hand-edit the import map.

## Step 3: Render the overlay, preview only

Render `<ClickToEdit />` once in the root layout of the frontend, **gated by preview mode**. It is a client component, so it can be rendered from a server layout.

```tsx
import { ClickToEdit } from "@nsmnia/payload-click-to-edit/preview";
import { draftMode } from "next/headers";

const { isEnabled } = await draftMode();
// ...
{
  isEnabled && <ClickToEdit />;
}
```

If the layout is static (e.g. uses Cache Components / PPR), render it where the project already reads `draftMode()` or put it inside a `<Suspense>` as the project does for other draft-only UI. Do **not** make a static layout dynamic just for this: follow the pattern the project uses for its existing live-preview listener.

Never render it for visitors. The component also does nothing outside an iframe, but gate it anyway.

## Step 4: Mark what is editable

`editable(path)` returns `{ "data-payload-path": "...", "data-payload-label": "..." }`.

### Getting the path right (the part that goes wrong)

The path is the field's **form path in the admin**, which follows the collection config:

| Config | Path segment |
| --- | --- |
| `blocks` / `array` field `layout`, row `i` | `layout.i` |
| a block's field `heading` | `layout.i.heading` |
| a named `group` `fields` | adds `fields` (`layout.i.fields.blocks.j`) |
| unnamed `row`, `collapsible`, unnamed `tab` | adds nothing |
| **named** `tab` | adds the tab name |
| top-level field `title` | `title` |

Derive paths from the **collection config**, not from the data shape you happen to see in the frontend. Then verify one path against the admin DOM: the input for path `layout.0.heading` has id `field-layout__0__heading`, and row `n` of `a.b` has id `a-b-row-n`.

### Blocks

In the component that maps a blocks field to components, give each block's root the attributes, using the index from the `map`. Prefer spreading onto an **existing** root element. If a component returns several siblings or a fragment, wrap it with `<Editable>` (renders `display: contents`, no layout impact).

```tsx
{
  layout.map((block, index) => (
    <Editable
      key={block.id}
      enabled={isPreview}
      path={["layout", index]}
      label={block.blockType}
    >
      <Block {...block} />
    </Editable>
  ));
}
```

For blocks nested in blocks, use the full path (`["layout", i, "fields", "blocks", j]`).

### Plain fields (non-block collections: horses, events, posts…)

Mark the elements that show a field:

```tsx
<h1 {...(isPreview && editable("title"))}>{doc.title}</h1>
```

### Rules

- **Pass `isPreview` down as a prop from where it is already known** (e.g. from the page that has `draft`). Do not call `draftMode()` inside leaf components.
- The innermost marked element wins, so marking a block **and** its key fields is fine. Marking the block alone already works: the overlay outlines the exact element under the cursor (button, heading, image…) and clicks are matched to a field by that element's text.
- Start with blocks of the collection the user cares about. Add field-level markers only where text matching is ambiguous (identical texts in one block) or for non-text things (images).
- Do not change production output: with `isPreview` false there must be no extra DOM or attributes.
- Keep the project's style (types, lint). Do not add `any` to make spreads compile; `{...(isPreview && editable(...))}` type-checks as is.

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

You need a logged-in admin session. **Do not create users or change data in a shared or production database.** If you cannot log in, say so and give the user these steps instead of claiming it works. Report what you verified and what you could not.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Preview pane blank | Framing blocked (Step 5), or on local `http` the CSP `upgrade-insecure-requests` upgrades Payload's preview redirect to `https://localhost`. Remove that directive in development. |
| Hover outline works, click does nothing in admin | Plugin not registered or import map not regenerated; origin of the preview differs from the admin (`allowedOrigins`). |
| Clicks open the block but never focus a field | Text on screen isn't a field value (hard-coded or transformed). Mark the element with its field path. |
| Wrong row opens | The path doesn't follow the config (named group/tab segments, Step 4). Check the row id in the admin DOM. |
| Field is in another tab | Fields in an inactive tab aren't rendered, so they can't be focused. |
| Layout shifted in preview | A wrapper element was added. Use `<Editable>` (`display: contents`) or spread onto an existing element. |
| Visitors' HTML has `data-payload-path` | Markers aren't gated on preview mode. |

## When you are done

Summarise for the user: files changed, which collections/blocks are marked, any header change, what you verified, and what remains (e.g. blocks not yet marked).
