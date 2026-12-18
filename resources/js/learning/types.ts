export type Question = {
    type: "choice" | "boolean" | "text";
    prompt: string;
    options?: string[];
    answer?: number;
};

export type LessonContent = {
    goal: string;
    idea: string;
    source: string;
    example: string;
    task: string | null;
    questions: Question[];
};

export type Lesson = {
    id: number;
    learning_unit_id: number;
    title: string;
    minutes: number;
    prerequisite_id: number | null;
    publish_at: string | null;
    completion: "reading" | "task" | "quiz" | "both";
    revision: number;
    content: LessonContent;
};

export type LessonCard = Pick<
    Lesson,
    "id" | "title" | "minutes" | "prerequisite_id" | "publish_at"
> & {
    state: "draft" | "scheduled" | "done" | "locked" | "available";
    opened_at?: string;
    has_task: boolean;
};

export type Unit = { id: number; title: string; lessons: LessonCard[] };
export type Plan = { editable: boolean; active: boolean; units: Unit[] };
export type Attempt = {
    id: number;
    lesson_id: number;
    number: number;
    status: "pending" | "passed" | "returned" | "failed";
    kind: "task" | "quiz";
    response: { text?: string; answers?: string[] };
    attachment: boolean;
    feedback?: string;
    marks?: (boolean | null)[];
    score?: { correct: number; total: number };
};
export type LessonView = {
    lesson: Lesson;
    attempts: Attempt[];
    progress: {
        completed_at?: string;
        read_at?: string;
        confidence?: string;
    } | null;
};
export type ReviewRow = Attempt & { student: string; title: string };
export const statusLabel = {
    pending: "قيد المراجعة",
    passed: "مقبولة",
    returned: "تحتاج تحسينًا",
    failed: "لم تجتز الاختبار",
};
export const completionLabel = {
    reading: "تأكيد القراءة",
    task: "اعتماد التطبيق",
    quiz: "اجتياز الاختبار",
    both: "اعتماد التطبيق واجتياز الاختبار",
};
export function nextLesson(units: Unit[]) {
    const cards = units.flatMap((unit) => unit.lessons);
    return cards
        .filter((lesson) => lesson.state === "available")
        .sort((a, b) =>
            (b.opened_at || "").localeCompare(a.opened_at || ""),
        )[0];
}
