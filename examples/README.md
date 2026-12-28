# Examples

The same small site twice: a Next.js frontend and Payload admin in one app, with a SQLite file.

| Folder                     | Payload              | Port |
| -------------------------- | -------------------- | ---- |
| [`payload-3`](./payload-3) | 3.97.0               | 3000 |
| [`payload-4`](./payload-4) | 4.0.0-beta.15 (beta) | 3001 |

The apps differ only in versions, ports, cookie prefix, the `build` script and the files Payload generates.

## Run

You need Node 24.22.3 or newer (or 26.13.1 or newer) and pnpm.

```sh
cd examples/payload-4   # or payload-3
pnpm install            # also installs and builds the plugin from ../..
pnpm dev
```

Open <http://localhost:3001/admin> (3000 for Payload 3). On first start an empty database is filled with a sample page, and in development you are logged in as a fake demo user (`demo@example.com` / `demo-password`).

After changing the plugin's source, run `pnpm plugin:update` and restart `pnpm dev`. The plugin is installed as a copy (`file:../..`), so that `payload`, `@payloadcms/ui` and `react` come from the example and not from the repository root. If the old code keeps showing up, delete `.next`.

## What to click

Open **Pages → Sample page** and turn on Live Preview (the button next to "Publish changes").

- Click a heading, the button or a feature title: the row opens and the field gets focus.
- Click a card: a block inside a block.
- Click the rich text at the bottom: the editor gets focus. A database made before this block existed isn't filled again, so add a **Rich Text** block in the admin, or delete `example.db`.
- Use the toolbar on the clicked block to move or remove it. The page uses autosave, so the preview follows.
- Click "Sample page" at the top of the content: `editable("title")`.

The site header is a global. Open **Globals → Header** and turn on Live Preview there to click its links. Only the header is clickable there, and on a page the header isn't. It has no autosave, so after a move the toolbar says "Save to update the preview".

## Where to look

| File | Shows |
| --- | --- |
| `src/payload.config.ts` | `clickToEditPlugin()`, last in `plugins` |
| `src/app/(frontend)/layout.tsx` | `<ClickToEdit />` in draft mode, next to the refresh listener |
| `src/components/render-blocks.tsx` | `editable(block)`, `editable(block, "heading")`, `<Editable>` |
| `src/app/(frontend)/[[...slug]]/page.tsx` | `editable("title")` |
| `src/app/(frontend)/next/preview/route.ts` | draft mode for logged-in users only |

## Production

`pnpm build` needs `PAYLOAD_SECRET` (see `.env.example`). There is no demo user and no sample content in production, and the SQLite schema is only created automatically in development, so a real deployment also needs [migrations](https://payloadcms.com/docs/database/migrations).
