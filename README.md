<p align="center">
  <img src="docs/hero.png" alt="Clicking the heading in Payload's Live Preview opens the Heading field in the admin" width="100%" />
</p>

# @nsmnia/payload-click-to-edit

Click an element in Payload's **Live Preview** and jump straight to the block and field behind it in the admin: the row opens, scrolls into view and the input gets focus.

- Works for blocks (nested ones too), arrays, groups and plain fields, in any collection or global.
- Zero-config for text: if an element isn't marked, the clicked text is matched against the inputs of the enclosing block.
- Nothing ships to visitors: the markup and overlay only exist while you preview.
- Admin side is a Payload plugin; frontend side is one component and one helper.

```
Live Preview iframe                          Admin
┌──────────────────────┐   postMessage    ┌───────────────────────────┐
│ <h1 data-payload-    │ ───────────────▶ │ opens row `layout.0`,      │
│   path="layout.0.    │  {path, text}    │ focuses `field-layout__0__ │
│   heading">          │                  │ heading`                   │
└──────────────────────┘                  └───────────────────────────┘
```

## Install

```sh
pnpm add @nsmnia/payload-click-to-edit
```

Peer dependencies: `payload` ^3 and `react` 18 or 19.

## Setup

### 1. Add the plugin

```ts
// payload.config.ts
import { clickToEditPlugin } from "@nsmnia/payload-click-to-edit";

export default buildConfig({
  plugins: [clickToEditPlugin()],
  // ...
});
```

Then regenerate the import map: `payload generate:importmap`.

### 2. Render the overlay in your preview

Render `<ClickToEdit />` once, **only while previewing** (for Next.js: in draft mode). It does nothing unless the page is inside an iframe.

```tsx
import { ClickToEdit } from "@nsmnia/payload-click-to-edit/preview";
// app/(frontend)/layout.tsx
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

### 3. Mark what is editable

`editable(path, label?)` returns the attributes; spread them on any element. The path is the field's **form path**, the same dotted path Payload uses (`layout.2.fields.blocks.0.heading`).

```tsx
import { editable } from "@nsmnia/payload-click-to-edit";

// A block in a `layout` blocks field
{
  layout.map((block, index) => (
    <section
      key={block.id}
      {...(isPreview && editable(["layout", index], block.blockType))}
    >
      ...
    </section>
  ));
}

// A plain field, in any collection
<h1 {...(isPreview && editable("title"))}>{doc.title}</h1>;
```

No wrapper element handy (a component that returns several siblings)? Use `<Editable>`, which adds a box-less `display: contents` element and leaves the layout untouched:

```tsx
import { Editable } from "@nsmnia/payload-click-to-edit/react";

<Editable
  enabled={isPreview}
  path={["layout", index, "fields", "blocks", i]}
  label={inner.blockType}
>
  <InnerBlock {...inner} />
</Editable>;
```

Gate these on your preview flag. `{...false}` spreads nothing, and `<Editable enabled={false}>` renders just its children, so production HTML is unchanged.

**The innermost marked element wins.** Mark a block, and mark its heading inside it for exact targeting. Marking only the block is enough to outline the exact element under the cursor (see below).

## Let an AI agent set it up

[`AI-INSTRUCTIONS.md`](./AI-INSTRUCTIONS.md) is a step-by-step guide written for coding agents (Claude Code, Cursor, …): what to inspect in your project, how to derive the right field paths, how to verify. It ships in the npm package, so after installing you can tell your agent: _"Set up @nsmnia/payload-click-to-edit following `node_modules/@nsmnia/payload-click-to-edit/AI-INSTRUCTIONS.md`."_

## How a click is resolved

| You click | Path used | Result |
| --- | --- | --- |
| An element marked with a field path (`layout.0.heading`) | that path | the rows above open, the field is focused |
| An element inside a block row (`layout.0`), not marked itself | the block's path + the **clicked text** | the row opens; the input whose value best matches the text is focused, otherwise the row is highlighted |
| Anything not inside a marked element | – | normal click |

**What gets outlined.** The outline follows the element you point at, not the whole block: a button in a hero outlines the button, a heading outlines the heading. Inside a block marker the overlay picks the closest `a`, `button`, heading, `p`, `li`, `img`, `blockquote`, form control and similar, or an element holding its own text. Only padding and empty space outline the whole block. The label says what it is (`Edit: hero · link`). An element with its own field marker is outlined as a whole.

Cmd/Ctrl-click is never intercepted, so you can still follow links in the preview.

## Options

### `clickToEditPlugin(options?)`

| Option | Default |  |
| --- | --- | --- |
| `enabled` | `true` | Turn the plugin off without removing it. |
| `allowedOrigins` | `[]` | Origins the preview is served from when that isn't the admin's own origin, e.g. `["https://www.example.com"]`. The admin's own origin is always accepted. |
| `colors` | see [Colours](#colours) | `{ outline, background, foreground, admin }`: the colours of the highlight on the website and of the flash in the admin. |

### `<ClickToEdit />`

| Prop | Default |  |
| --- | --- | --- |
| `adminOrigin` | detected | Origin of the admin framing the page. Detected from `ancestorOrigins` / `document.referrer`; set it if your setup hides both. Messages are only sent to this origin. |
| `formatLabel` | `` (label, kind) => `Edit: ${label} · ${kind}` `` | Text of the hover label (translate it here). `kind` is `heading`, `text`, `link`, `button`, `image`, `video`, `item`, `input`, `field` or `block`; the default leaves it out for `field` and `block`. |
| `colors` | from config | `{ outline, background, foreground }` for this page. Wins over the plugin's `colors` and the CSS variables. |

### Colours

One object, `colors`, in the plugin (and, per page, on `<ClickToEdit />`):

| Key | Where | Default |
| --- | --- | --- |
| `outline` | website: the outline and its faint fill | `#2563eb` |
| `background` | website: background of the hover label | same as `outline` |
| `foreground` | website: text of the hover label | `#fff` |
| `admin` | admin: the flash on the field you land on | Payload's own focus colour (`--theme-success-500`), so it follows the admin theme |

Every value can be a hex, any CSS colour or a variable of the site, e.g. `var(--brand)`. Variables are resolved on the website, so they follow the site's theme and dark mode.

```ts
// payload.config.ts
clickToEditPlugin({
  colors: {
    outline: "var(--brand)",
    foreground: "var(--brand-foreground)",
    admin: "var(--theme-success-500)",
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

```tsx
<ClickToEdit formatLabel={(label, kind) => `Bewerk: ${label} (${kind})`} />
```

## Frontend on another domain

Set `allowedOrigins` in the plugin and, if detection fails, `adminOrigin` on `<ClickToEdit />`.

## Requirements and gotchas

- **Your site must allow being framed by the admin.** If you send `X-Frame-Options: DENY`, Live Preview shows a blank pane. Use `SAMEORIGIN` (same origin) or a CSP `frame-ancestors` listing the admin origin.
- **Local `http://` + `upgrade-insecure-requests`**: browsers may upgrade the redirect Payload's preview route performs to `https://localhost` and fail to load the iframe. Drop that CSP directive in development.
- **Fields in another tab** (e.g. an SEO tab) aren't rendered until their tab is active, so they can't be focused. Block and array rows work.
- Text matching picks the first best match; if two fields in one block hold identical text, mark the element with its field path.
- Forms render rows lazily: the first click in a deep block can take a moment while Payload renders it. The plugin waits up to a few seconds.

## Security

The admin only acts on messages that (1) come from an origin in `allowedOrigins` or its own origin, (2) were sent by an `<iframe>` of the current page, and (3) carry a path made of word characters, dots and dashes. The preview only posts to the admin origin it was given. Paths are only used to look up DOM ids, never evaluated.

## Development

```sh
pnpm install
pnpm test         # unit + jsdom tests
pnpm lint         # oxlint (Ultracite presets)
pnpm format       # oxfmt; `pnpm format:check` in CI
pnpm typecheck
pnpm build
```

## License

MIT
