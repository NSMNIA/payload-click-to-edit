# Upgrading to 1.0

This guide is for upgrading from 0.2. Coming from 0.1, also read [the last section](#coming-from-01).

**Your markers keep working.** `editable(path, label)`, `<Editable path label>`, `toPath`, `<ClickToEdit />` and the plugin options are still there, and `/preview` and the root exports haven't moved. What changes is the requirements and some behaviour.

Using a coding agent? Tell it: _"Update @nsmnia/payload-click-to-edit to ^1, then follow 'Upgrading an existing install' in `node_modules/@nsmnia/payload-click-to-edit/AI-INSTRUCTIONS.md`."_

## Required

### 1. Check your versions

|  | 0.2 | 1.0 |
| --- | --- | --- |
| `payload` | 3.x | **3.70 or newer**, or 4.0.0-beta.15 or newer |
| `@payloadcms/ui` | not used | **new peer dependency**, same version as `payload` |
| `react` | 18 or 19 | 18 or 19 (Payload 4 itself needs React 19) |

If you're below Payload 3.70, upgrade Payload first.

### 2. Update the package

Give `@payloadcms/ui` the exact version you use for `payload`:

```sh
pnpm add @nsmnia/payload-click-to-edit@^1 @payloadcms/ui@<your payload version>
```

Only the admin entry imports `@payloadcms/ui`. In a monorepo with a separate frontend package, your package manager may still ask for it there.

### 3. Move the plugin to the end

```ts
plugins: [
  // ...your other plugins
  clickToEditPlugin(),
],
```

It now adds a component to every collection and global, so it must run after plugins that add them.

### 4. Regenerate the import map

```sh
pnpm payload generate:importmap
```

Commit the result. The diff adds `ClickToEditForm`. Without it, the admin can't find blocks by id or tell documents apart.

### 5. Deploy the admin first, or together with the frontend

This matters only if they are deployed separately.

| Admin | Frontend | Result |
| --- | --- | --- |
| 1.0 | 0.2 | Works as before |
| 0.2 | 1.0 | Path markers work; clicks on `editable(block)` are ignored |

## What behaves differently

### The default colour

The outline and label were blue (`#2563eb`). They now use Payload's primary colour: near-black (`#2f2f2f`) in Payload 3, blue (`#0d99ff`) in Payload 4. Colours you set yourself are unaffected. To keep the old blue:

```ts
clickToEditPlugin({ colors: { outline: "#2563eb" } });
```

### Only the open document is clickable

Markers of another document are now ignored: no outline, and a click does what it normally does, so a link is followed. While editing a page the site header is left alone, and while editing the header global the page is.

- If you gated markers per document yourself (a query parameter, an extra prop), you can remove that.
- A path marker belongs to the open document if that document has its **first field name**. If a page and a global both have a `title`, the global's preview still offers the page's.

### Move and remove

Blocks and array rows marked with `editable(block)` get a toolbar in the preview with move up, move down and remove. Path markers never do, so **nothing appears until you switch markers** (below). To keep it off:

```ts
clickToEditPlugin({ actions: false });
```

### TypeScript: `EditableProps`

It is now a union, so an interface can't extend it. Use an intersection:

```ts
// 0.2
interface WrapperProps extends EditableProps {
  className?: string;
}

// 1.0
type WrapperProps = EditableProps & { className?: string };
```

## Optional: mark blocks by id

This replaces index paths, and is what gives editors move and remove.

```tsx
// Before
{
  layout.map((block, index) => (
    <section
      key={block.id}
      {...(isPreview && editable(["layout", index], block.blockType))}
    >
      <h1 {...(isPreview && editable(["layout", index, "heading"]))}>
        {block.heading}
      </h1>
    </section>
  ));
}

// After: no index, at any depth
{
  layout.map((block) => (
    <section key={block.id} {...(isPreview && editable(block))}>
      <h1 {...(isPreview && editable(block, "heading"))}>{block.heading}</h1>
    </section>
  ));
}
```

`<Editable path={["layout", i]} label={block.blockType}>` becomes `<Editable block={block}>`.

Watch out for:

- **The second argument is a field, not a label.** `editable(block, "Call to action")` compiles, but looks for a field with that name. The hover label now comes from `blockType`, and array rows are labelled "item". Keep the path form where you need your own label.
- **The `id` must reach the component.** Without one, no marker is added.
- **Don't pass the document.** For its own fields keep `editable("title")`.
- **Some blocks can't be found by id:** those inside rich text, and those in another document.
- **Selectors:** id markers use `data-payload-id` and `data-payload-field`, not `data-payload-path`. Update CSS or tests that look for the old attribute.

## Check it

1. Open a document with Live Preview and click a block: its row opens and a field gets focus.
2. Hover something that belongs to another document, such as the header on a page: nothing is outlined.
3. If you use `editable(block)`: on a local or throwaway document, move a block down and back.

If something does nothing, look at the admin's browser console for messages starting with `[payload-click-to-edit]`.

## Coming from 0.1

0.2 replaced the `color` prop with `colors`:

```tsx
// 0.1
<ClickToEdit color="#e11d48" />

// 0.2 and later
<ClickToEdit colors={{ outline: "#e11d48" }} />
```
