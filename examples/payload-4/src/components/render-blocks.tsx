import { Editable, editable } from "@nsmnia/payload-click-to-edit/react";
import type { SerializedEditorState } from "@payloadcms/richtext-lexical/lexical";
import { RichText } from "@payloadcms/richtext-lexical/react";

import type { Page } from "@/payload-types";

type Block = NonNullable<Page["layout"]>[number];

const RenderBlock = ({
  block,
  isPreview,
}: {
  block: Block;
  isPreview: boolean;
}) => {
  switch (block.blockType) {
    case "hero": {
      return (
        <section className="hero" {...(isPreview && editable(block))}>
          <h1 {...(isPreview && editable(block, "heading"))}>
            {block.heading}
          </h1>
          <p>{block.text}</p>
          {block.cta?.label && (
            <a className="button" href={block.cta.url ?? "#"}>
              {block.cta.label}
            </a>
          )}
        </section>
      );
    }
    case "features": {
      return (
        <section {...(isPreview && editable(block))}>
          <h2>{block.heading}</h2>
          <ul className="grid">
            {block.items?.map((item) => (
              <li key={item.id} {...(isPreview && editable(item))}>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </li>
            ))}
          </ul>
        </section>
      );
    }
    case "columns": {
      return (
        <section className="grid" {...(isPreview && editable(block))}>
          {block.content?.map((card) => (
            <Editable block={card} enabled={isPreview} key={card.id}>
              <article>
                <h3>{card.heading}</h3>
                <p>{card.text}</p>
              </article>
            </Editable>
          ))}
        </section>
      );
    }
    case "richText": {
      return (
        <section {...(isPreview && editable(block))}>
          <div {...(isPreview && editable(block, "body"))}>
            {block.body && (
              // Payload 4 types the stored state more loosely than Lexical does.
              <RichText data={block.body as SerializedEditorState} />
            )}
          </div>
        </section>
      );
    }
    default: {
      return null;
    }
  }
};

export const RenderBlocks = ({
  blocks,
  isPreview,
}: {
  blocks: Page["layout"];
  isPreview: boolean;
}) =>
  blocks?.map((block) => (
    <RenderBlock block={block} isPreview={isPreview} key={block.id} />
  ));
