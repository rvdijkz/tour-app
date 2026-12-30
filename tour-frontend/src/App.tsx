import { Navigate, Route, Routes } from "react-router";
import { listEditions } from "./api/editionsApi";
import { AsyncContent } from "./components/AsyncContent";
import { EditionLayout } from "./components/EditionLayout";
import { useApiData } from "./hooks/useApiData";
import { EntryPage } from "./pages/EntryPage";
import { PlayerPage } from "./pages/PlayerPage";
import { ResultsPage } from "./pages/ResultsPage";
import { RidersPage } from "./pages/RidersPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StandingsPage } from "./pages/StandingsPage";

/**
 * Root component: loads the editions once and decides which page belongs to the URL.
 *
 * The routes are nested, so `EditionLayout` stays on screen while only the page inside it is
 * replaced. The router itself is added in `main.tsx`, which lets tests use their own.
 */
export default function App() {
  // `listEditions` is defined outside the component, so it needs no useCallback.
  const editions = useApiData(listEditions);

  return (
    <AsyncContent state={editions}>
      {(list) =>
        list.length === 0 ? (
          <main>
            <h1>Tour de France Game</h1>
            <p>No edition has been created yet.</p>
          </main>
        ) : (
          <Routes>
            <Route path="/:year" element={<EditionLayout editions={list} />}>
              <Route index element={<Navigate to="standings" replace />} />
              <Route path="standings" element={<StandingsPage />} />
              <Route path="players/:playerId" element={<PlayerPage />} />
              <Route path="entry" element={<EntryPage />} />
              <Route path="results" element={<ResultsPage />} />
              <Route path="riders" element={<RidersPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
            {/* The API returns the newest edition first, and that is the active one */}
            <Route path="*" element={<Navigate to={`/${list[0].year}/standings`} replace />} />
          </Routes>
        )
      }
    </AsyncContent>
  );
}
