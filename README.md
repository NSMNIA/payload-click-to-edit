<p align="center">
  <img src="docs/hero.png" alt="Clicking the heading in Payload's Live Preview opens the Heading field in the admin" width="100%" />
</p>

# @nsmnia/payload-click-to-edit

Click an element in Payload's **Live Preview** and jump straight to the block and field behind it in the admin: the row opens, scrolls into view and the input gets focus.

- Works for blocks (nested ones too), arrays, groups and plain fields, in any collection or global.
- No paths to work out: pass the block, and it is found by its id at any depth.
- Zero-config for text: if an element isn't marked, the clicked text is matched against the inputs of the enclosing block.
- Nothing ships to visitors: the markup and overlay only exist while you preview.
- Admin side is a Payload plugin; frontend side is one import.

```
Live Preview iframe                          Admin
┌──────────────────────┐   postMessage    ┌───────────────────────────┐
│ <h1 data-payload-id= │ ───────────────▶ │ finds the row with that id│
│  "66f…" data-payload-│  {id, field,     │ opens it, focuses         │
│  field="heading">    │   text}          │ `heading`                 │
└──────────────────────┘                  └───────────────────────────┘
```

## Install

```sh
pnpm add @nsmnia/payload-click-to-edit
```

Peer dependencies: `payload` and `@payloadcms/ui` 3.70 or newer (3.x, or [4.0 beta](#requirements-and-gotchas)), and `react` 18 or 19.

Upgrading from 0.x? Follow [`MIGRATION.md`](./MIGRATION.md).

## Setup

### 1. Add the plugin

```ts
// payload.config.ts
import { clickToEditPlugin } from "@nsmnia/payload-click-to-edit";

export default buildConfig({
  plugins: [clickToEditPlugin()], // keep it last
  // ...
});
```

Then run `payload generate:importmap`. Do this after installing **and after upgrading**: the plugin registers admin components. Put it **last** in `plugins`, because collections added by later plugins don't get the component that finds rows.

### 2. Render the overlay in your preview

Render `<ClickToEdit />` once, **only while previewing** (for Next.js: in draft mode). It does nothing unless the page is inside an iframe.

```tsx
// app/(frontend)/layout.tsx
import { ClickToEdit } from "@nsmnia/payload-click-to-edit/react";
import { draftMode } from "next/headers";

export default async function Layout({ children }) {
  const { isEnabled } = await draftMode();
  return (
    <html>
      <body>
        {children}
        {isEnabled && <ClickToEdit />}
      </body>
    </html>
  );
}
```

### 3. Mark your blocks

```tsx
import { editable } from "@nsmnia/payload-click-to-edit/react";

{
  layout.map((block) => (
    <section key={block.id} {...(isPreview && editable(block))}>
      ...
    </section>
  ));
}
```

That is enough: hovering outlines the exact element under the cursor, and a click opens the block and focuses the field holding that text. It works for blocks and array rows at any depth.

`editable()` reads the block's `id` (and `blockType`, for the label), so the `id` **must reach the component** that renders the markup. Without one, no marker is added.

For exact targeting, or for things without text such as images, name the field:

```tsx
<h1 {...(isPreview && editable(block, "heading"))}>{block.heading}</h1>
<a {...(isPreview && editable(block, "cta.label"))}>{block.cta.label}</a>
```

For rich text, name the field on an element around it. A click anywhere inside focuses that editor:

```tsx
<div {...(isPreview && editable(block, "body"))}>
  <RichText data={block.body} />
</div>
```

Fields on the document itself (not in a block) are named on their own. Don't pass the document, only blocks and rows are found by id:

```tsx
<h1 {...(isPreview && editable("title"))}>{doc.title}</h1>
```

No wrapper element handy (a component that returns several siblings)? Use `<Editable>`, which adds a box-less `display: contents` element and leaves the layout untouched:

```tsx
import { Editable } from "@nsmnia/payload-click-to-edit/react";

<Editable enabled={isPreview} block={block}>...</Editable>
<Editable enabled={isPreview} block={block} field="heading">...</Editable>
<Editable enabled={isPreview} field="title">...</Editable>
```

Gate these on your preview flag. `{...false}` spreads nothing, and `<Editable enabled={false}>` renders just its children, so production HTML is unchanged.

**The innermost marked element wins.**

## Examples

[`examples/`](./examples) has two runnable apps with the same content, one on Payload 3 and one on Payload 4:

```sh
cd examples/payload-3   # or payload-4
pnpm install
pnpm dev
```

## Move and remove

Clicking a block or array row marked with `editable(block)` or `editable(block, "field")` also shows a small toolbar on it in the preview: **move up**, **move down** and **remove**. It works at any depth and moves one place within the same list. Remove asks twice (`Sure?`), because Payload has no undo.

Only what the admin's form offers for that row is shown: nothing on a read-only list, no moves on a list with `admin.isSortable: false`, no "up" on the first row. If nothing is allowed there is no toolbar. Escape or a click outside marked elements dismisses it. Turn it off with `clickToEditPlugin({ actions: false })`.

The buttons change the **open form**, as the admin's own row menu does. Good to know:

- Only within the same list. Moving a block into another list isn't possible.
- The preview shows the change when it gets the new data: immediately with client-side live preview, after a save or autosave with a server-rendered one. From your click until the change is there, the toolbar shows only a loader, so the arrows never run ahead of the block. If nothing arrives within 4 seconds, the buttons come back with "Save to update the preview", and you can keep moving before you save.
- With autosave, a removal is saved to the draft. If you enabled versions, you can recover it from there.
- Only `editable(block)` markers get a toolbar, never [explicit paths](#advanced-explicit-paths): after an unsaved move an index can point at another row.
- Like Payload, it lets you go below `minRows`; saving validates it.

## Advanced: explicit paths

`editable(path, label?)` and `<Editable path label>` take a **form path** instead, the dotted path Payload uses (`"layout.2.heading"` or `["layout", 2]`). Use this when the `id` isn't available in your frontend data.

```tsx
<section {...(isPreview && editable(["layout", index], "hero"))}>
```

`editable`, `toPath` and the plugin are also exported from the package root, and `<ClickToEdit />` from `/preview`.

## Let an AI agent set it up

[`AI-INSTRUCTIONS.md`](./AI-INSTRUCTIONS.md) is a step-by-step guide written for coding agents (Claude Code, Cursor, …): what to inspect in your project, how to derive the right field paths, how to verify. It ships in the npm package, so after installing you can tell your agent: _"Set up @nsmnia/payload-click-to-edit following `node_modules/@nsmnia/payload-click-to-edit/AI-INSTRUCTIONS.md`."_

Upgrading from 0.x? The installed copy of the guide is still the old one, so have it update first: _"Update @nsmnia/payload-click-to-edit to ^1, then follow 'Upgrading an existing install' in `node_modules/@nsmnia/payload-click-to-edit/AI-INSTRUCTIONS.md`."_

## How a click is resolved

| You click | Sent to the admin | Result |
| --- | --- | --- |
| `editable(block, "heading")` | the block's id + `heading` | the rows above open, the field is focused |
| Inside `editable(block)`, not marked itself | the block's id + the **clicked text** | the row opens; the input whose value best matches the text is focused, otherwise the row is highlighted |
| `editable("title")`, or an explicit path | that path | as above: a field is focused, a row is searched by text |
| Anything not inside a marked element | – | normal click |
| A marker of **another document** | – | normal click, no outline |

**Only the open document is clickable.** A preview often shows more than what you are editing: a page has the site's header, and a global is previewed on a page. The preview asks the admin which of its markers are in the open form and leaves the rest alone, so you don't need to gate markers per document. Rows are recognised by their id. An explicit path is recognised by its first field name, so if a page and a global both have a `title`, the global's preview also offers the page's.

Payload's form keeps the id of every block and array row, so the admin looks the id up there to get its form path. If something can't be found, the browser console of the admin says why (`[payload-click-to-edit]`).

**What gets outlined.** The outline follows the element you point at, not the whole block: a button in a hero outlines the button, a heading outlines the heading. Inside a block marker the overlay picks the closest `a`, `button`, heading, `p`, `li`, `img`, `blockquote`, form control and similar, or an element holding its own text. Only padding and empty space outline the whole block. The label says what it is (`Edit: hero · link`). An element with its own field marker is outlined as a whole.

Cmd/Ctrl-click is never intercepted, so you can still follow links in the preview.

## Options

### `clickToEditPlugin(options?)`

| Option | Default |  |
| --- | --- | --- |
| `enabled` | `true` | Turn the plugin off without removing it. |
| `allowedOrigins` | `[]` | Origins the preview is served from when that isn't the admin's own origin, e.g. `["https://www.example.com"]`. The admin's own origin is always accepted. |
| `colors` | see [Colours](#colours) | `{ outline, background, foreground, admin }`: the colours of the highlight on the website and of the flash in the admin. |
| `actions` | `true` | [Move and remove](#move-and-remove) from the preview. When `false` the admin neither offers nor runs them. |

### `<ClickToEdit />`

| Prop | Default |  |
| --- | --- | --- |
| `adminOrigin` | detected | Origin of the admin framing the page. Detected from `ancestorOrigins` / `document.referrer`; set it if your setup hides both. Messages are only sent to this origin. |
| `labels` | English | Words of the hover label and the toolbar, e.g. `{ edit: "Bewerk", heading: "kop" }`. Keys: `edit`, `heading`, `text`, `link`, `button`, `image`, `video`, `item`, `input`, `field`, `block`, and for the toolbar `moveUp`, `moveDown`, `remove`, `confirmRemove`, `saveToUpdate`, `updating` (the loader, for screen readers), all optional. |
| `formatLabel` | – | `(label, kind) => string`, for full control over the hover label. Wins over `labels`. |
| `colors` | from config | `{ outline, background, foreground }` for this page. Wins over the plugin's `colors` and the CSS variables. |

The default label is `Edit: <label> · <kind>`, without the kind for `field` and `block`.

```tsx
<ClickToEdit labels={{ edit: "Bewerk", heading: "kop", link: "link" }} />
```

A function can't be passed from a Next.js server component (such as a layout) to a client component, so use `labels` there. `formatLabel` only works when `<ClickToEdit />` is rendered from your own client component.

### Colours

One object, `colors`, in the plugin (and, per page, on `<ClickToEdit />`):

| Key | Where | Default |
| --- | --- | --- |
| `outline` | website: the outline, its faint fill and the toolbar | Payload's primary colour: `#2f2f2f` (3) or `#0d99ff` (4) |
| `background` | website: background of the hover label and the toolbar | same as `outline` |
| `foreground` | website: text of the hover label and the toolbar | `#fff` |
| `admin` | admin: the flash on the field you land on | Payload's own focus colour (`--theme-success-500` in Payload 3, `--color-border-selected-strong` in 4), so it follows the admin theme |

Every value can be a hex, any CSS colour or a variable of the site, e.g. `var(--brand)`. Variables are resolved on the website, so they follow the site's theme and dark mode.

```ts
// payload.config.ts
clickToEditPlugin({
  colors: {
    outline: "var(--brand)",
    foreground: "var(--brand-foreground)",
    admin: "var(--brand-accent)",
  },
});
```

For each website colour, the first match wins:

1. `colors` on `<ClickToEdit />`,
2. `colors` in the plugin in `payload.config.ts` (the admin passes it to the preview),
3. the CSS variable `--click-to-edit-outline`, `--click-to-edit-background` or `--click-to-edit-foreground` in the site's own CSS,
4. the default.

```css
/* the CSS route, without touching the Payload config */
:root {
  --click-to-edit-outline: var(--brand);
  --click-to-edit-foreground: var(--brand-foreground);
}
```

The config values are only accepted from the admin frame, and only if they are a plain colour or `var(...)` expression.

## Frontend on another domain

Set `allowedOrigins` in the plugin and, if detection fails, `adminOrigin` on `<ClickToEdit />`.

## Requirements and gotchas

- **Payload 3.70 or newer** (the first version that registers `beforeDocumentControls` of globals in the import map).
- **Payload 4 is in beta.** Tested with 4.0.0-beta.15 (and 3.97.0). The plugin relies on admin markup that a later beta may change. Payload 4 itself needs Node 24.22.3, Next.js 16.4.5 and React 19.3.1 or newer.
- **Your site must allow being framed by the admin.** If you send `X-Frame-Options: DENY`, Live Preview shows a blank pane. Use `SAMEORIGIN` (same origin) or a CSP `frame-ancestors` listing the admin origin.
- **Local `http://` + `upgrade-insecure-requests`**: browsers may upgrade the redirect Payload's preview route performs to `https://localhost` and fail to load the iframe. Drop that CSP directive in development.
- **Ids come from the open document.** A block from another document (e.g. a global rendered on a page) isn't in the form. Blocks inside rich text aren't either.
- A **custom edit view** that replaces Payload's document controls doesn't get the component that finds ids; use explicit paths there.
- **Fields in another tab** (e.g. an SEO tab) aren't rendered until their tab is active, so they can't be focused. Block and array rows work.
- Text matching picks the first best match; if two fields in one block hold identical text, use `editable(block, "field")`.
- Forms render rows lazily: the first click in a deep block can take a moment while Payload renders it. The plugin waits up to a few seconds.
- Upgrade the admin and the frontend together: markers by id need an admin on the same version or newer. The toolbar needs both sides to have it; with one older side, clicks work as before.

## Security

The admin only acts on messages that (1) come from an origin in `allowedOrigins` or its own origin, (2) were sent by an `<iframe>` of the current page, and (3) carry a path, or an id and field, made of word characters, dots and dashes. The path built from an id is checked the same way. The preview only posts to the admin origin it was given. Paths are only used to look up DOM ids, never evaluated. Such a page can also ask which ids and field names are not in the open form, which tells it which ones are.

With `actions` enabled (the default), a page on an allowed origin, framed by the admin, can also **ask to move or remove rows** in the open form, with the rights of the logged-in editor and without that editor clicking anything in the admin. The admin checks the same three things, that the id is safe and the action is one of `move-up`, `move-down`, `remove`, then looks the row up by id and checks that its form offers that action at that moment. Nothing is saved by this itself, but autosave will save it to the draft. Only allow origins you trust, or set `actions: false`. The preview only accepts replies from the admin frame at its admin origin.

## Development

[mise](https://mise.jdx.dev) installs the tools this repo uses (`mise.toml`, locked in `mise.lock`), and [hk](https://hk.jdx.dev) runs the linters (`hk.pkl`) before each commit and in CI.

```sh
mise trust        # once per clone
mise install      # node, pnpm, hk, actionlint, shellcheck and the pre-commit hook
pnpm install
hk check --all    # oxlint, oxfmt, tsc and actionlint
pnpm test         # unit + jsdom tests
pnpm lint         # oxlint (Ultracite presets)
pnpm format       # oxfmt
pnpm typecheck
pnpm build
```

The [examples](./examples) run against your local build.

## License

MIT
