/**
 * Conversion between instants (as in the API) and Dutch clock time (as in the deadline field),
 * whatever the time zone of the computer. JavaScript has no built-in function for this.
 */

/** The Swedish notation happens to be the one a datetime-local field needs. */
const clock = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Amsterdam"
});

const HOUR_IN_MS = 3_600_000;

/** For example "2027-07-03T10:00:00Z" becomes "2027-07-03T12:00". */
export function toDutchClock(instant: string | number): string {
  return clock.format(new Date(instant)).replace(" ", "T");
}

/**
 * The reverse. Returns null for an invalid time, including the hour that is skipped when
 * summer time starts.
 */
export function fromDutchClock(dutchTime: string): string | null {
  const asUtc = Date.parse(`${dutchTime}Z`);
  if (Number.isNaN(asUtc)) {
    return null;
  }
  // The Netherlands is one or two hours ahead of UTC; see which of them gives this clock time.
  const instant = [2, 1].map((hours) => asUtc - hours * HOUR_IN_MS).find((time) => toDutchClock(time) === dutchTime);
  return instant === undefined ? null : new Date(instant).toISOString();
}
