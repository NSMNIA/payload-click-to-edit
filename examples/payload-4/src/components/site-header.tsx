import { editable } from "@nsmnia/payload-click-to-edit/react";

import type { Header } from "@/payload-types";

export const SiteHeader = ({
  header,
  isPreview,
}: {
  header: Header;
  isPreview: boolean;
}) => (
  <header>
    <strong {...(isPreview && editable("siteName"))}>{header.siteName}</strong>
    <nav>
      {header.links?.map((link) => (
        <a href={link.url} key={link.id} {...(isPreview && editable(link))}>
          {link.label}
        </a>
      ))}
    </nav>
  </header>
);
