import type { ChangeEvent } from "react";
import { NavLink, Outlet, useNavigate, useParams } from "react-router";
import type { Edition } from "../api/types";

interface EditionLayoutProps {
  /** All editions, newest first */
  editions: Edition[];
}

const PAGES = [
  { path: "standings", label: "Standings" },
  { path: "entry", label: "My entry" },
  { path: "results", label: "Results" },
  { path: "riders", label: "Riders" },
  { path: "settings", label: "Settings" }
];

/**
 * Header and navigation around every page of one edition.
 *
 * The year comes from the URL instead of `useState`. The URL is then the single source of
 * truth: links can be shared, and the browser's back button works without extra code.
 */
export function EditionLayout({ editions }: EditionLayoutProps) {
  const { year } = useParams();
  const navigate = useNavigate();
  const edition = editions.find((candidate) => String(candidate.year) === year);

  function showEdition(event: ChangeEvent<HTMLSelectElement>) {
    navigate(`/${event.target.value}/standings`);
  }

  return (
    <>
      <header className="site-header">
        <h1>Tour de France Game</h1>
        <label>
          Edition{" "}
          <select value={edition?.year ?? ""} onChange={showEdition}>
            {!edition && <option value="">Choose…</option>}
            {editions.map((candidate) => (
              // `key` lets React recognise each option when the list changes
              <option key={candidate.id} value={candidate.year}>
                {candidate.year}
              </option>
            ))}
          </select>
        </label>
        {edition && (
          <span className={edition.active ? "badge badge-active" : "badge"}>
            {edition.active ? "Active edition" : "Historical, read-only"}
          </span>
        )}
      </header>
      {edition ? (
        <>
          <nav aria-label="Edition pages">
            {PAGES.map((page) => (
              // NavLink marks the current page with aria-current, which the stylesheet uses
              <NavLink key={page.path} to={`/${edition.year}/${page.path}`}>
                {page.label}
              </NavLink>
            ))}
          </nav>
          <main>
            {/* The page that matches the rest of the URL is rendered here */}
            <Outlet context={edition} />
          </main>
        </>
      ) : (
        <main>
          <p>There is no edition for {year}.</p>
        </main>
      )}
    </>
  );
}
