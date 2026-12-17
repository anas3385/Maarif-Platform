import { expect, test } from "vitest";
import { progress } from "./options";
test("progress", () => {
    expect(progress(2, 3)).toBe(67);
    expect(progress(0, 0)).toBe(0);
});
