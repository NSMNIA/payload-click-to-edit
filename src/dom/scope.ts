import {
  CHECK_TYPE,
  ID_ATTRIBUTE,
  PATH_ATTRIBUTE,
  UNKNOWN_TYPE,
} from "../shared.js";
import type {
  ClickToEditCheckMessage,
  ClickToEditUnknownMessage,
} from "../shared.js";

/** Markers change in bursts when a preview renders; ask once per burst. */
export const CHECK_DELAY = 100;

const SELECTOR = `[${ID_ATTRIBUTE}], [${PATH_ATTRIBUTE}]`;

/** The ids and paths marked on the page, in an order that moves don't change. */
const collect = () => {
  const ids = new Set<string>();
  const paths = new Set<string>();
  for (const el of document.querySelectorAll(SELECTOR)) {
    const id = el.getAttribute(ID_ATTRIBUTE);
    if (id === null) {
      paths.add(el.getAttribute(PATH_ATTRIBUTE) ?? "");
    } else {
      ids.add(id);
    }
  }
  return { ids: [...ids].toSorted(), paths: [...paths].toSorted() };
};

/**
 * A preview shows more than the document being edited: a page has the site's
 * header, a global is previewed on a page. Asks the admin which markers its form
 * doesn't have. Until it answers (an older admin never does), all of them count.
 */
export const watchScope = ({
  adminOrigin,
  onChange,
}: {
  adminOrigin: string;
  onChange: () => void;
}) => {
  let unknownIds = new Set<string>();
  let unknownPaths = new Set<string>();
  let asked = "";
  let timer: ReturnType<typeof setTimeout> | undefined;

  const ask = () => {
    timer = undefined;
    const markers = collect();
    const key = JSON.stringify(markers);
    if (key === asked) {
      return;
    }
    asked = key;
    if (markers.ids.length > 0 || markers.paths.length > 0) {
      const message: ClickToEditCheckMessage = {
        ...markers,
        type: CHECK_TYPE,
      };
      window.parent.postMessage(message, adminOrigin);
    }
  };
  // Not restarted by later changes, so a busy page can't postpone it for ever.
  const schedule = () => {
    timer ??= setTimeout(ask, CHECK_DELAY);
  };

  const onMessage = (
    event: MessageEvent<Partial<ClickToEditUnknownMessage>>
  ) => {
    const { data } = event;
    if (
      event.source !== window.parent ||
      event.origin !== adminOrigin ||
      data?.type !== UNKNOWN_TYPE ||
      !Array.isArray(data.ids) ||
      !Array.isArray(data.paths)
    ) {
      return;
    }
    unknownIds = new Set(data.ids);
    unknownPaths = new Set(data.paths);
    onChange();
  };

  const observer = new MutationObserver(schedule);
  observer.observe(document.documentElement, {
    attributeFilter: [ID_ATTRIBUTE, PATH_ATTRIBUTE],
    childList: true,
    subtree: true,
  });
  window.addEventListener("message", onMessage);
  schedule();

  return {
    /** A marker of another document. */
    isIgnored: (el: Element): boolean => {
      const id = el.getAttribute(ID_ATTRIBUTE);
      return id === null
        ? unknownPaths.has(el.getAttribute(PATH_ATTRIBUTE) ?? "")
        : unknownIds.has(id);
    },
    destroy: () => {
      clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener("message", onMessage);
    },
  };
};
