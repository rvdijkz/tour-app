import { useOutletContext } from "react-router";
import type { Edition } from "../api/types";

/**
 * The edition being viewed, provided by `EditionLayout`.
 *
 * Pages get it from the surrounding layout route, so it does not have to be passed as a prop
 * through every level in between.
 */
export function useEdition(): Edition {
  return useOutletContext<Edition>();
}
