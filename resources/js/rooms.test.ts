import { it, expect } from "vitest";
import { steps, fields, pick, duration } from "./rooms";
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
