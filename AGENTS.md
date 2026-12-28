# AGENTS.md: working on @nsmnia/payload-click-to-edit

A Payload 3 and 4 plugin plus two small React components that turn clicks in Live Preview into "open this block and field" in the admin. See `README.md` for what it does and `AI-INSTRUCTIONS.md` for how consumers integrate it.

## Layout

```
src/
  index.ts        plugin + editable() + toPath  (no React, no DOM; safe to import in payload.config)
  plugin.ts       clickToEditPlugin: admin provider + form component on every collection and global
  shared.ts       message type, attribute names, editable()
  path.ts         path helpers (row ids, field ids, safe-path check, row id → path)
  admin.tsx       "use client"  <ClickToEditAdmin>, <ClickToEditForm>  (entry: /admin)
  preview.tsx     "use client"  <ClickToEdit>       (entry: /preview)
  react.tsx       <Editable>, server-safe; re-exports <ClickToEdit> and editable  (entry: /react)
  dom/
    match.ts      text → input matching (pure)
    reveal.ts     admin: open rows, find + focus the field
    actions.ts    admin: may this row be moved or removed (read from its DOM)
    overlay.ts    preview: hover outline + click → postMessage
    scope.ts      preview: which markers belong to the open document
    toolbar.ts    preview: move/remove toolbar on the clicked block
    rect.ts       preview: box of an element, also `display: contents`
test/             vitest + jsdom
examples/         runnable apps: payload-3 (port 3000) and payload-4 (port 3001)
```

## Commands

[mise](https://mise.jdx.dev) provides node, pnpm, hk, actionlint and shellcheck, locked in `mise.lock`; CI uses the same files. [hk](https://hk.jdx.dev) (`hk.pkl`) runs oxlint, oxfmt, tsc and actionlint, on staged files before each commit and on everything in CI.

```sh
mise install     # tools, and the pre-commit hook (run `mise trust` first in a new clone)
pnpm install
hk check --all   # what CI checks, plus tests and build
hk fix --all     # apply the fixes
pnpm test        # must pass
pnpm lint        # oxlint (Ultracite presets), must pass
pnpm format      # oxfmt
pnpm typecheck
pnpm build       # tsc → dist (no bundler on purpose: keeps "use client" directives)
```

The examples are separate pnpm projects with their own lockfiles; see `examples/README.md`.

```sh
cd examples/payload-4   # or payload-3
pnpm install            # also installs and builds the plugin
pnpm dev
pnpm typecheck
PAYLOAD_SECRET=anything pnpm build
pnpm plugin:update      # after changing src/
```

- Keep the two apps identical apart from what the Payload versions need.
- After changing the plugin's `peerDependencies` or `dependencies`, run `pnpm install` in both examples and commit their lockfiles (CI installs them frozen).
- Editor tools that forward ports can hold 3001 while the Payload 3 app runs. `pnpm exec next dev --port 3101` works around it.

## Rules

- **Keep entries separated.** `index.ts` must stay free of React and DOM code. `admin.tsx` and `preview.tsx` start with `"use client"`; check `dist/*.js` keeps the directive after a build.
- **All DOM logic lives in `src/dom/`** as plain functions, and gets a jsdom test. The React files stay thin wrappers.
- **Security:** the admin only acts on messages from an allowed origin, sent by an iframe of the current page, with a path (or id and field, and the path joined from them) that passes `isSafePath`. For an action it also needs `actions` enabled and a known action, and it looks the row up by id and checks it is allowed right then. Never weaken this or build selectors from unchecked input.
- **Payload internals are version-sensitive**: row ids (`a-b-row-n`), `.collapsible__toggle(--collapsed)`, `.render-fields`, field ids (`field-a__b`). They are verified against Payload 3.94. If you change them, say which version you checked, and extend `test/reveal.test.ts` (its fake form mimics lazy rendering and collapsed rows).
- **Rich text** has no `field-…` id or class. `reveal.ts` finds the lexical container by `data-field-path` (in 3.85, not in 3.80), else by its label's `for` (`field-a__b-<form uuid>`). The editor mounts after its container. Checked in a browser with 3.70.0, 3.97.0 and 4.0.0-beta.15.
- **Payload 4** (checked in 4.0.0-beta.15, in source and in the examples): the same markup, ids and form API. Two differences, both handled: a global's components moved from `admin.components.elements` to `admin.components.edit` (the plugin fills both), and `--theme-success-500` became `--color-border-selected-strong`. The 3.x side was checked in 3.97.0 with the examples.
- **Rows by id** relies on two more internals, checked in `@payloadcms/ui` 3.94.0 and 3.70.0: form state holds `<rowPath>.id` for every block and array row, and `beforeDocumentControls` (`admin.components.edit` on collections, `admin.components.elements` on globals) renders inside the document's `<Form>`. `ClickToEditForm` and `ClickToEditAdmin` share a module-level set, so they stay in the same entry.
- **Move and remove** rely on, checked in `@payloadcms/ui` 3.94.0 and 3.70.0: `useForm()` gives `moveFieldRow`, `removeFieldRow` and `disabled`; form state has `<listPath>.rows`; in `BlockRow` and `ArrayRow` the row id is on a wrapper whose first `.collapsible__toggle-wrap` is its own header; that header holds `.array-actions` unless read-only and `.collapsible__drag` only when sortable. Ids of rows repeat across forms (document drawers), so lookups for a row are scoped to the `<form>` of its `ClickToEditForm`. `test/rows.ts` mimics the markup.
- **Default colour** of the preview is the admin's primary: `#2f2f2f` (3, `--theme-elevation-800` in the light theme) is built in; a 4 admin, recognised by `--color-bg-brand`, sends `#0d99ff` as `defaultOutline` in the config message. It has its own CSS variable so the site's `--click-to-edit-outline` still wins.
- The autosave default is 2000 ms (`payload` 3.97); `UPDATE_DELAY` in `toolbar.ts` must stay well above it.
- **Messages** (types in `shared.ts`): `…:select`, `…:ready`, `…:config`, and `…:row` (admin → preview: `{ id, canMoveUp, canMoveDown, canRemove, done? }`), `…:action` (preview → admin: `{ id, action }`), `…:check` (preview → admin: `{ ids, paths }` on the page) and `…:unknown` (admin → preview: those not in an open form; until it arrives every marker counts). Older sides ignore types they don't know; don't change the shape of existing ones.
- Payload 3.70.0 is the minimum: the first version whose import map includes `beforeDocumentControls` of globals.
- **Tool versions** are requested in `mise.toml` (pnpm: `packageManager` in `package.json`) and locked in `mise.lock`. After changing one, run `mise lock --platform linux-x64,linux-arm64,macos-arm64` and commit the result; CI installs with `--locked` and fails on a stale lock. An `hk` update also changes the two URLs in `hk.pkl`.
- The publish job keeps `cache: false` on `mise-action`: a restored cache could end up in a release.
- **Peer deps only**: `payload`, `@payloadcms/ui` and `react` stay peerDependencies. No runtime dependencies.
- Update `README.md` and `AI-INSTRUCTIONS.md` whenever behaviour or API changes.
- No bundler, no side effects at import time (`"sideEffects": false`).

## Releasing

Releases are published by GitHub Actions (`.github/workflows/publish.yml`) with npm trusted publishing: no npm token is stored anywhere.

One-time setup on npmjs.com: the package → Settings → **Trusted Publisher** → GitHub Actions → organization `NSMNIA`, repository `payload-click-to-edit`, workflow `publish.yml`.

To release:

1. `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build`, and `npm pack --dry-run` (only `dist`, `README.md`, `LICENSE`, `AI-INSTRUCTIONS.md`, `MIGRATION.md`, `package.json`). For a major release, update `MIGRATION.md`.
2. `pnpm release:patch` (or `release:minor` / `release:major`). It runs `npm version` (bumps `package.json`, commits, creates the `vX.Y.Z` tag) and then `git push --follow-tags`. For a pre-release, run `npm version prerelease --preid=beta && git push --follow-tags` by hand. The workflow checks the tag matches `package.json`, runs lint, typecheck, tests and build, publishes with provenance and then creates the GitHub release with generated notes. Pre-release versions (`1.0.0-beta.1`) are published under the `next` dist-tag.
3. In a scratch Payload project: install the published version and run through `AI-INSTRUCTIONS.md`.

Breaking changes to the `data-payload-path`, `data-payload-id` or `data-payload-field` attributes or the message format need a major bump (older admin/preview pairs must keep working within a major).
