/** Type-only checks of the JSX forms; `pnpm typecheck` is the test. */
import { Editable, editable } from "../src/react.js";

interface Hero {
  heading: string;
  id?: string | null;
  blockType: "hero";
}

export const forms = (hero: Hero, isPreview: boolean) => (
  <>
    <Editable enabled={isPreview} block={hero}>
      x
    </Editable>
    <Editable enabled={isPreview} block={hero} field="heading">
      x
    </Editable>
    <Editable enabled={isPreview} field="title">
      x
    </Editable>
    <Editable path={["layout", 0]} label="hero">
      x
    </Editable>
    {/* @ts-expect-error no `id` property */}
    <Editable block={{ blockType: "hero" }}>x</Editable>
    {/* @ts-expect-error a path and a block cannot be combined */}
    <Editable block={hero} path="layout.0">
      x
    </Editable>
  </>
);

export const spreads = (hero: Hero, isPreview: boolean | undefined) => (
  <>
    <section {...(isPreview && editable(hero))} />
    <div {...(isPreview && editable(hero, "heading"))} />
    <div {...(isPreview && editable("title"))} />
  </>
);
