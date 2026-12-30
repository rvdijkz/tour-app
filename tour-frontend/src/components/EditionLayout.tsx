import type { ChangeEvent } from "react";
import { NavLink, Outlet, useNavigate, useParams } from "react-router";
import type { Edition } from "../api/types";
import type { EditionContext } from "../hooks/useEdition";

interface EditionLayoutProps {
  /** All editions, newest first */
  editions: Edition[];
  /** Whether to show the administration pages */
  administrator: boolean;
  refreshEditions: () => Promise<void>;
}

const PAGES = [
  { path: "standings", label: "Standings" },
  { path: "entry", label: "My entry" },
  { path: "results", label: "Results" },
  { path: "riders", label: "Riders" },
  { path: "settings", label: "Settings" }
];

const ADMIN_PAGES = [
  { path: "admin/setup", label: "Set up edition" },
  { path: "admin/stages", label: "Enter stages" },
  { path: "admin/final", label: "Enter final results" }
];

/**
 * Header and navigation around every page of one edition.
 *
 * The year comes from the URL instead of `useState`. The URL is then the single source of
 * truth: links can be shared, and the browser's back button works without extra code.
 */
export function EditionLayout({ editions, administrator, refreshEditions }: EditionLayoutProps) {
  const { year } = useParams();
  const navigate = useNavigate();
  const edition = editions.find((candidate) => String(candidate.year) === year);
  const context = edition && ({ edition, administrator, refreshEditions } satisfies EditionContext);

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
          <PageLinks label="Edition pages" year={edition.year} pages={PAGES} />
          {administrator && edition.active && (
            <PageLinks label="Administration" year={edition.year} pages={ADMIN_PAGES} />
          )}
          <main>
            {/* The page that matches the rest of the URL is rendered here */}
            <Outlet context={context} />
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

interface PageLinksProps {
  /** Tells screen reader users which menu this is */
  label: string;
  year: number;
  pages: { path: string; label: string }[];
}

function PageLinks({ label, year, pages }: PageLinksProps) {
  return (
    <nav aria-label={label}>
      {pages.map((page) => (
        // NavLink marks the current page with aria-current, which the stylesheet uses
        <NavLink key={page.path} to={`/${year}/${page.path}`}>
          {page.label}
        </NavLink>
      ))}
    </nav>
  );
}
