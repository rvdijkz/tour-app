import { useCallback, useState } from "react";
import { Navigate, Route, Routes } from "react-router";
import { getMe } from "./api/accountApi";
import { listEditions } from "./api/editionsApi";
import type { Edition } from "./api/types";
import { AdminOnly } from "./components/AdminOnly";
import { AsyncContent } from "./components/AsyncContent";
import { CreateEditionForm } from "./components/CreateEditionForm";
import { EditionLayout } from "./components/EditionLayout";
import { useApiData } from "./hooks/useApiData";
import { EntryPage } from "./pages/EntryPage";
import { FinalAdminPage } from "./pages/FinalAdminPage";
import { PlayerPage } from "./pages/PlayerPage";
import { ResultsPage } from "./pages/ResultsPage";
import { RidersPage } from "./pages/RidersPage";
import { SettingsPage } from "./pages/SettingsPage";
import { SetupAdminPage } from "./pages/SetupAdminPage";
import { StagesAdminPage } from "./pages/StagesAdminPage";
import { StandingsPage } from "./pages/StandingsPage";

/** Defined outside the component, so it stays the same function and needs no useCallback. */
async function loadApp(signal: AbortSignal) {
  const [editions, me] = await Promise.all([listEditions(signal), getMe(signal)]);
  return { editions, administrator: me?.administrator ?? false };
}

/** Root component: loads what every page needs. The router itself is added in `main.tsx`. */
export default function App() {
  const state = useApiData(loadApp);
  return (
    <AsyncContent state={state}>
      {({ editions, administrator }) => <Pages initialEditions={editions} administrator={administrator} />}
    </AsyncContent>
  );
}

interface PagesProps {
  /** Newest first */
  initialEditions: Edition[];
  administrator: boolean;
}

/**
 * Decides which page belongs to the URL. The routes are nested, so `EditionLayout` stays on
 * screen while only the page inside it is replaced.
 */
function Pages({ initialEditions, administrator }: PagesProps) {
  // Refreshing replaces the list in place. Going through "loading" again would remove the
  // current page from the screen, including anything typed in it.
  const [editions, setEditions] = useState(initialEditions);
  const refreshEditions = useCallback(async () => setEditions(await listEditions()), []);

  if (editions.length === 0) {
    return (
      <main>
        <h1>Tour de France Game</h1>
        <p>No edition has been created yet.</p>
        {administrator && <CreateEditionForm refreshEditions={refreshEditions} />}
      </main>
    );
  }
  return (
    <Routes>
      <Route
        path="/:year"
        element={
          <EditionLayout editions={editions} administrator={administrator} refreshEditions={refreshEditions} />
        }
      >
        <Route index element={<Navigate to="standings" replace />} />
        <Route path="standings" element={<StandingsPage />} />
        <Route path="players/:playerId" element={<PlayerPage />} />
        <Route path="entry" element={<EntryPage />} />
        <Route path="results" element={<ResultsPage />} />
        <Route path="riders" element={<RidersPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="admin" element={<AdminOnly />}>
          <Route path="setup" element={<SetupAdminPage />} />
          <Route path="stages" element={<StagesAdminPage />} />
          <Route path="final" element={<FinalAdminPage />} />
        </Route>
      </Route>
      {/* The newest edition is the active one */}
      <Route path="*" element={<Navigate to={`/${editions[0].year}/standings`} replace />} />
    </Routes>
  );
}
