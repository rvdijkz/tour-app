import { useEffect } from "react";
import { useBlocker } from "react-router";

const QUESTION = "You have unsaved changes. Leave without saving?";

/** Asks for confirmation when needed; true means that the user may leave. */
export function confirmLeaving(unsaved: boolean): boolean {
  return !unsaved || window.confirm(QUESTION);
}

/** Warns before unsaved changes are lost, in the two ways a user can leave a page. */
export function useUnsavedWarning(unsaved: boolean) {
  // 1. Another page inside the app. The router pauses the navigation until we decide.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => unsaved && currentLocation.pathname !== nextLocation.pathname
  );
  useEffect(() => {
    if (blocker.state === "blocked") {
      if (confirmLeaving(true)) {
        blocker.proceed();
      } else {
        blocker.reset();
      }
    }
  }, [blocker]);

  // 2. Closing or reloading the tab. That is outside React, so we listen to the browser. The
  // cleanup removes the listener as soon as everything is saved or the page disappears.
  useEffect(() => {
    if (!unsaved) {
      return;
    }
    const askConfirmation = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", askConfirmation);
    return () => window.removeEventListener("beforeunload", askConfirmation);
  }, [unsaved]);
}
