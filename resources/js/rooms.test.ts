import { it, expect } from "vitest";
import { steps, fields, pick, duration, instant } from "./rooms";
it("covers each plan field once", () => {
    expect(steps.flat()).toEqual(Object.keys(fields));
    expect(steps[1]).toContain("cadence");
});
it("supports Arabic search", () =>
    expect(pick([{ name: "برمجة" }, { name: "لغة" }], " لغة ")).toEqual([
        { name: "لغة" },
    ]));
it("shows the agreed schedule", () => {
    expect(duration({ schedule: "open" })).toBe("خطة مفتوحة");
    expect(
        duration({ schedule: "timed", start: "2027-01-01", end: "2027-02-01" }),
    ).toContain("2027-02-01");
});
it("reads zoneless server timestamps as UTC", () => {
    const utc = Date.UTC(2026, 11, 24, 22, 24, 28);
    expect(instant("2026-12-24 22:24:28").getTime()).toBe(utc);
    expect(instant("2026-12-24T22:24:28.000000Z").getTime()).toBe(utc);
    expect(instant("2026-12-25T01:24:28+03:00").getTime()).toBe(utc);
    expect(instant("2026-12-30").getDate()).toBe(30);
});
