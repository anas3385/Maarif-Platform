<script setup lang="ts">
import { computed, ref } from "vue";
import { api } from "../rooms";
import { completionLabel, statusLabel, type LessonView } from "./types";
const props = defineProps<{
    endpoint: string;
    view: LessonView;
    interactive: boolean;
}>();
const emit = defineEmits<{ refreshed: [] }>();
const lesson = computed(() => props.view.lesson);
const route = computed(() => props.endpoint + "/lessons/" + lesson.value.id);
const content = computed(() => lesson.value.content);
const answers = ref<Record<number, string>>({});
const text = ref("");
const file = ref<File>();
const confidence = ref(props.view.progress?.confidence ?? "");
const busy = ref(false);
const error = ref("");
const lastTask = computed(() =>
    props.view.attempts.find((attempt) => attempt.kind === "task"),
);
const lastQuiz = computed(() =>
    props.view.attempts.find((attempt) => attempt.kind === "quiz"),
);
const keys = new Map<string, string>();
function requestId(kind: string) {
    if (!keys.has(kind)) {
        const bytes = Array.from(crypto.getRandomValues(new Uint8Array(16)));
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        const hex = bytes
            .map((value) => value.toString(16).padStart(2, "0"))
            .join("");
        keys.set(
            kind,
            [
                hex.slice(0, 8),
                hex.slice(8, 12),
                hex.slice(12, 16),
                hex.slice(16, 20),
                hex.slice(20),
            ].join("-"),
        );
    }
    return keys.get(kind)!;
}
async function run(path: string, data: object, kind?: string) {
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    try {
        await api(route.value + path, data);
        if (kind) keys.delete(kind);
        if (kind === "task") {
            text.value = "";
            file.value = undefined;
        }
        emit("refreshed");
    } catch (problem) {
        error.value = (problem as Error).message;
    } finally {
        busy.value = false;
    }
}
function submitTask() {
    const body = new FormData();
    body.set("kind", "task");
    body.set("request_id", requestId("task"));
    body.set("text", text.value);
    if (file.value) body.set("attachment", file.value);
    void run("/attempt", body, "task");
}
function submitQuiz() {
    void run(
        "/attempt",
        {
            kind: "quiz",
            request_id: requestId("quiz"),
            answers: content.value.questions.map(
                (_, index) => answers.value[index] ?? "",
            ),
        },
        "quiz",
    );
}
</script>

<template>
    <div class="lesson-reader">
        <article class="card">
            <h2>{{ lesson.title }}</h2>
            <p>
                {{ lesson.minutes }} دقيقة ·
                {{ completionLabel[lesson.completion] }}
            </p>
            <p
                v-if="view.progress?.completed_at"
                class="lesson-done"
                role="status"
            >
                ✓ اكتمل الدرس
            </p>
            <h3>الهدف</h3>
            <p>{{ content.goal }}</p>
            <h3>الفكرة</h3>
            <p>{{ content.idea }}</p>
            <h3>المصدر</h3>
            <p>{{ content.source }}</p>
            <h3>مثال محلول</h3>
            <p>{{ content.example }}</p>
            <button
                v-if="interactive && !view.progress?.read_at"
                :disabled="busy"
                @click="run('/progress', { read: true })"
            >
                تأكيد القراءة
            </button>
            <label v-if="interactive"
                >كيف تقيّم فهمك؟
                <select
                    v-model="confidence"
                    @change="run('/progress', { confidence })"
                >
                    <option disabled value="">اختر تقييمك</option>
                    <option value="ready">أستطيع التطبيق</option>
                    <option value="practice">أحتاج تدريبًا</option>
                    <option value="help">أحتاج مساعدة</option>
                </select>
            </label>
        </article>
        <section v-if="content.task" class="card">
            <h3>التطبيق</h3>
            <p>{{ content.task }}</p>
            <form
                v-if="
                    interactive && (!lastTask || lastTask.status === 'returned')
                "
                @submit.prevent="submitTask"
            >
                <label
                    >نص التطبيق<textarea
                        v-model="text"
                        maxlength="5000"
                        rows="3"
                    ></textarea>
                </label>
                <label
                    >ملف التطبيق<input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.txt"
                        @change="
                            file = ($event.target as HTMLInputElement)
                                .files?.[0]
                        "
                /></label>
                <small>الحد الأقصى للملف 5 ميغابايت.</small>
                <button
                    class="primary"
                    :disabled="busy || (!text.trim() && !file)"
                >
                    {{ lastTask ? "إعادة التسليم" : "تسليم التطبيق" }}
                </button>
            </form>
        </section>
        <section v-if="content.questions.length" class="card">
            <h3>اختبار الفهم</h3>
            <form @submit.prevent="submitQuiz">
                <fieldset
                    v-for="(question, index) in content.questions"
                    :key="index"
                    :disabled="
                        !interactive ||
                        lastQuiz?.status === 'pending' ||
                        lastQuiz?.status === 'passed'
                    "
                >
                    <legend>{{ question.prompt }}</legend>
                    <textarea
                        v-if="question.type === 'text'"
                        v-model.trim="answers[index]"
                        aria-label="إجابة نصية"
                        required
                        maxlength="2000"
                        rows="2"
                    ></textarea>
                    <label
                        v-for="(label, value) in question.type === 'boolean'
                            ? ['صواب', 'خطأ']
                            : (question.options ?? [])"
                        :key="value"
                        class="lesson-choice"
                    >
                        <input
                            v-model="answers[index]"
                            type="radio"
                            :name="'question-' + index"
                            :value="String(value)"
                            required
                        />{{ label }}
                    </label>
                </fieldset>
                <button
                    v-if="
                        interactive &&
                        (!lastQuiz || lastQuiz.status === 'failed')
                    "
                    class="primary"
                    :disabled="busy"
                >
                    {{ lastQuiz ? "أعد الاختبار" : "أرسل الإجابات" }}
                </button>
            </form>
        </section>
        <section v-if="view.attempts.length" class="card">
            <h3>سجل المحاولات</h3>
            <article
                v-for="attempt in view.attempts"
                :key="attempt.id"
                class="lesson-attempt"
            >
                <strong
                    >{{ attempt.kind === "task" ? "التطبيق" : "الاختبار" }} ·
                    محاولة {{ attempt.number }} ·
                    {{ statusLabel[attempt.status] }}</strong
                >
                <p v-if="attempt.feedback">{{ attempt.feedback }}</p>
                <p v-if="attempt.response.text">{{ attempt.response.text }}</p>
                <a
                    v-if="attempt.attachment"
                    :href="'/hub' + endpoint + '/attachment/' + attempt.id"
                    >تنزيل المرفق</a
                >
                <small v-if="attempt.score"
                    >الإجابات الصحيحة {{ attempt.score.correct }} من
                    {{ attempt.score.total }}</small
                >
            </article>
        </section>
        <p v-if="error" class="card" role="alert">{{ error }}</p>
    </div>
</template>
