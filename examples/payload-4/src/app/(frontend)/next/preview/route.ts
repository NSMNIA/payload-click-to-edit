import config from "@payload-config";
import { draftMode } from "next/headers";
import { redirect } from "next/navigation";
import { getPayload } from "payload";

/** Turns on draft mode for a logged-in user, then shows the page. */
export async function GET(request: Request) {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: request.headers });
  const draft = await draftMode();
  if (!user) {
    draft.disable();
    return new Response("You are not allowed to preview this page", {
      status: 403,
    });
  }
  draft.enable();

  // Only ever a path on this site: the slug is encoded.
  const { searchParams } = new URL(request.url);
  const slug = encodeURIComponent(searchParams.get("slug") || "home");
  redirect(`/${slug}`);
}
