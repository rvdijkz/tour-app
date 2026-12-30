import { useOutletContext } from "react-router";
import type { Edition } from "../api/types";

/** What `EditionLayout` shares with the pages inside it. */
export interface EditionContext {
  /** The edition being viewed */
  edition: Edition;
  /** Whether the signed-in user may use the administration pages */
  administrator: boolean;
  /** Fetches the editions again after an administrator has changed something */
  refreshEditions: () => Promise<void>;
}

/**
 * Pages get this from the surrounding layout route, so it does not have to be passed as a prop
 * through every level in between.
 */
export function useEditionContext(): EditionContext {
  return useOutletContext<EditionContext>();
}

/** Shortcut for the many pages that only need the edition. */
export function useEdition(): Edition {
  return useEditionContext().edition;
}
