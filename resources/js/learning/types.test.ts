import { describe, expect, it } from "vitest";
import { nextLesson, type LessonCard } from "./types";
const card = (
    id: number,
    state: LessonCard["state"],
    opened_at?: string,
): LessonCard => ({
    id,
    state,
    opened_at,
    title: "درس",
    minutes: 5,
    publish_at: null,
    prerequisite_id: null,
    has_task: false,
});
describe("nextLesson", () => {
    it("resumes the most recently opened available lesson", () => {
        expect(
            nextLesson([
                {
                    id: 1,
                    title: "وحدة",
                    lessons: [
                        card(1, "available"),
                        card(2, "available", "2026-12-18 00:10:00"),
                        card(3, "available", "2026-12-18 00:20:00"),
                        card(4, "locked"),
                    ],
                },
            ])?.id,
        ).toBe(3);
    });
    it("skips completed and inaccessible lessons", () => {
        expect(
            nextLesson([
                {
                    id: 1,
                    title: "وحدة",
                    lessons: [
                        card(1, "done"),
                        card(2, "locked"),
                        card(3, "scheduled"),
                        card(4, "draft"),
                    ],
                },
            ]),
        ).toBeUndefined();
    });
});
