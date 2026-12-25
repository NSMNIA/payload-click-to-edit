# AGENTS.md: working on @nsmnia/payload-click-to-edit

A Payload 3 plugin plus two small React components that turn clicks in Live Preview into "open this block and field" in the admin. See `README.md` for what it does and `AI-INSTRUCTIONS.md` for how consumers integrate it.

## Layout

```
src/
  index.ts        plugin + editable() + toPath  (no React, no DOM; safe to import in payload.config)
  plugin.ts       clickToEditPlugin: registers the admin provider
  shared.ts       message type, attribute names, editable()
  path.ts         path helpers (row ids, field ids, safe-path check)
  admin.tsx       "use client"  <ClickToEditAdmin>  (entry: /admin)
  preview.tsx     "use client"  <ClickToEdit>       (entry: /preview)
  react.tsx       <Editable>, server-safe           (entry: /react)
  dom/
    match.ts      text → input matching (pure)
    reveal.ts     admin: open rows, find + focus the field
    overlay.ts    preview: hover outline + click → postMessage
test/             vitest + jsdom
```

## Commands

```sh
pnpm install
pnpm test        # must pass
pnpm typecheck
pnpm build       # tsc → dist (no bundler on purpose: keeps "use client" directives)
```

## Rules

- **Keep entries separated.** `index.ts` must stay free of React and DOM code. `admin.tsx` and `preview.tsx` start with `"use client"`; check `dist/*.js` keeps the directive after a build.
- **All DOM logic lives in `src/dom/`** as plain functions, and gets a jsdom test. The React files stay thin wrappers.
- **Security:** the admin only acts on messages from an allowed origin, sent by an iframe of the current page, with a path that passes `isSafePath`. Never weaken this or build selectors from unchecked input.
- **Payload internals are version-sensitive**: row ids (`a-b-row-n`), `.collapsible__toggle(--collapsed)`, `.render-fields`, field ids (`field-a__b`). They are verified against Payload 3.94. If you change them, say which version you checked, and extend `test/reveal.test.ts` (its fake form mimics lazy rendering and collapsed rows).
- **Peer deps only**: `payload` and `react` stay peerDependencies. No runtime dependencies.
- Update `README.md` and `AI-INSTRUCTIONS.md` whenever behaviour or API changes.
- No bundler, no side effects at import time (`"sideEffects": false`).

## Releasing

1. `pnpm test && pnpm typecheck && pnpm build`
2. `npm pack --dry-run`: only `dist`, `README.md`, `LICENSE`, `AI-INSTRUCTIONS.md`, `package.json`.
3. `npm version <patch|minor|major>` (creates a commit and tag), `git push --follow-tags`.
4. `pnpm publish` (`prepublishOnly` re-runs typecheck, tests and build).
5. In a scratch Payload project: install the published version and run through `AI-INSTRUCTIONS.md`.

Breaking changes to the `data-payload-path` attribute or the message format need a major bump (older admin/preview pairs must keep working within a major).
