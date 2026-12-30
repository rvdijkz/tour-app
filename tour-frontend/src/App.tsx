import React, { useState, useEffect } from "react";
import { requestJson } from "./api/httpClient";

import type { HealthStatus } from "./api/types";

/**
 * App Component
 *
 * Serves as the root UI container for the Tour de France pool application.
 *
 * Architectural decisions:
 * - Uses functional component paradigm with React Hooks (`useState`, `useEffect`).
 * - Manages local asynchronous state for backend connectivity status.
 * - Displays a clear loading, connected, or error indicator to confirm frontend-backend communication.
 */
export const App: React.FC = () => {
  /**
   * Status state holds the current backend health status string or null while fetching.
   * `useState` is used here because this state is purely local to the dashboard header.
   */
  const [backendStatus, setBackendStatus] = useState<string | null>(null);

  /**
   * Error state holds any communication error message if the backend cannot be reached.
   */
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  /**
   * Fetch backend health status on initial component mount.
   *
   * How React handles this `useEffect`:
   * - The empty dependency array `[]` tells React to execute this effect function exactly once
   *   after the component has mounted to the DOM.
   * - It avoids infinite re-render loops that would occur if state updates were called directly
   *   in the component render body.
   */
  useEffect(() => {
    let isMounted = true;

    async function checkBackendHealth() {
      try {
        const response = await requestJson<HealthStatus>("/health");
        // Only update state if the component is still mounted to prevent memory leaks
        if (isMounted) {
          setBackendStatus(response.status);
          setErrorMessage(null);
        }
      } catch (err) {
        if (isMounted) {
          setErrorMessage(err instanceof Error ? err.message : "Failed to connect to backend");
          setBackendStatus(null);
        }
      }
    }

    checkBackendHealth();

    // Cleanup function: runs when the component unmounts
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <div style={{ fontFamily: "sans-serif", margin: "2rem" }}>
      <header>
        <h1>Tour de France Game</h1>
        <p>A web application for Tour de France pool competitions.</p>
      </header>

      <section aria-labelledby="status-heading" style={{ marginTop: "1.5rem", padding: "1rem", border: "1px solid #ccc", borderRadius: "8px" }}>
        <h2 id="status-heading" style={{ fontSize: "1.2rem", marginTop: 0 }}>System Status</h2>
        {backendStatus !== null && (
          <p style={{ color: "green" }}>
            Backend API: <strong>{backendStatus}</strong>
          </p>
        )}
        {errorMessage !== null && (
          <p style={{ color: "red" }}>
            Backend API Error: <strong>{errorMessage}</strong>
          </p>
        )}
        {backendStatus === null && errorMessage === null && (
          <p style={{ color: "#666" }}>Checking backend connectivity...</p>
        )}
      </section>
    </div>
  );
};

export default App;
