import { editable } from "@nsmnia/payload-click-to-edit/react";
import config from "@payload-config";
import { draftMode } from "next/headers";
import { notFound } from "next/navigation";
import { getPayload } from "payload";

import { RenderBlocks } from "@/components/render-blocks";
import { SiteHeader } from "@/components/site-header";

export const dynamic = "force-dynamic";

export default async function Page({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { isEnabled: draft } = await draftMode();
  const { slug: segments } = await params;
  const slug = segments?.join("/") ?? "home";

  const payload = await getPayload({ config });
  const [{ docs }, header] = await Promise.all([
    payload.find({
      collection: "pages",
      draft,
      limit: 1,
      // Draft mode is only switched on for a logged-in user, see next/preview.
      overrideAccess: draft,
      where: { slug: { equals: slug } },
    }),
    payload.findGlobal({ slug: "header" }),
  ]);
  const [page] = docs;
  if (!page) {
    notFound();
  }

  return (
    <>
      <SiteHeader header={header} isPreview={draft} />
      <main>
        <p className="eyebrow" {...(draft && editable("title"))}>
          {page.title}
        </p>
        <RenderBlocks blocks={page.layout} isPreview={draft} />
      </main>
    </>
  );
}
