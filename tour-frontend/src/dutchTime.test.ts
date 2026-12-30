import { describe, expect, it } from "vitest";
import { fromDutchClock, toDutchClock } from "./dutchTime";

describe("dutchTime", () => {
  it.each([
    ["2027-07-03T12:00", "2027-07-03T10:00:00.000Z"],
    ["2027-01-03T12:00", "2027-01-03T11:00:00.000Z"],
    ["2027-07-03T00:30", "2027-07-02T22:30:00.000Z"]
  ])("converts %s in both directions", (dutchTime, instant) => {
    expect(fromDutchClock(dutchTime)).toBe(instant);
    expect(toDutchClock(instant)).toBe(dutchTime);
  });

  it("rejects invalid times and the hour skipped in spring", () => {
    expect(fromDutchClock("")).toBeNull();
    expect(fromDutchClock("2027-03-28T02:30")).toBeNull();
  });
});
