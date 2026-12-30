import { Outlet } from "react-router";
import { useEditionContext } from "../hooks/useEdition";

/**
 * Wraps the administration pages. This only keeps the screens tidy: real protection is in the
 * backend, because anyone can change what runs in their own browser.
 */
export function AdminOnly() {
  const context = useEditionContext();
  if (!context.administrator) {
    return <p>Only an administrator can use this page.</p>;
  }
  if (!context.edition.active) {
    return <p>This is a historical edition, which can no longer be changed.</p>;
  }
  return <Outlet context={context} />;
}
