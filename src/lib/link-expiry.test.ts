import { describe, expect, it } from "vitest";
import {
  defaultExpiry,
  expiryDay,
  expiryFromDay,
  firstExpiryDay,
} from "./link-expiry";

describe("link expiry dates", () => {
  it("ends the link at the end of the picked day, local time", () => {
    expect(expiryFromDay("2027-01-15")).toBe(new Date(2027, 0, 16).getTime());
  });

  it("shows the picked day again for a stored expiry", () => {
    const roundTrip = (day: string) => expiryDay(expiryFromDay(day) ?? 0);
    expect(roundTrip("2027-01-15")).toBe("2027-01-15");
    expect(roundTrip("2027-12-31")).toBe("2027-12-31");
  });

  it("gives null for an empty or broken date", () => {
    expect(expiryFromDay("")).toBeNull();
    expect(expiryFromDay("15-01-2027")).toBeNull();
  });

  it("gives null for a half-typed year", () => {
    expect(expiryFromDay("0002-01-15")).toBeNull();
    expect(expiryFromDay("0202-01-15")).toBeNull();
  });

  it("offers tomorrow as the first day", () => {
    expect(firstExpiryDay(new Date(2027, 0, 31, 23, 59).getTime())).toBe(
      "2027-02-01",
    );
  });

  it("defaults to the end of the day 30 days from now", () => {
    const now = new Date(2027, 0, 1, 14, 30).getTime();
    expect(expiryDay(defaultExpiry(now))).toBe("2027-01-31");
  });
});
