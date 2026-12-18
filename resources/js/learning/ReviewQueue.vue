<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "../rooms";
import type { LessonView, ReviewRow } from "./types";

const props = defineProps<{ endpoint: string }>();
const items = ref<ReviewRow[]>([]);
const busy = ref(false);
const error = ref("");
const page = ref(1);
const last = ref(1);
const chosen = ref<ReviewRow>();
const lesson = ref<LessonView["lesson"]>();
const feedback = ref("");
const marks = ref<(boolean | null)[]>([]);
async function run(operation: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    try {
        await operation();
    } catch (problem) {
        error.value = (problem as Error).message;
    } finally {
        busy.value = false;
    }
}
async function load(number = page.value) {
    const result = await api<{
        data: ReviewRow[];
        current_page: number;
        last_page: number;
    }>(props.endpoint + "/review?page=" + number);
    items.value = result.data;
    page.value = result.current_page;
    last.value = result.last_page;
}
function choose(row: ReviewRow) {
    void run(async () => {
        lesson.value = (
            await api<LessonView>(props.endpoint + "/lessons/" + row.lesson_id)
        ).lesson;
        feedback.value = "";
        marks.value = lesson.value.content.questions.map(() => null);
        chosen.value = row;
    });
}
function review(decision?: "pass" | "return") {
    if (decision === "return" && !feedback.value.trim()) {
        error.value = "اكتب ما يحتاج الطالب إلى تحسينه.";
        return;
    }
    void run(async () => {
        await api(props.endpoint + "/review/" + chosen.value!.id, {
            decision,
            marks: marks.value,
            feedback: feedback.value,
        });
        chosen.value = undefined;
        await load(1);
    });
}
onMounted(() => run(() => load()));
</script>

<template>
    <section class="card">
        <h2>مراجعة التطبيقات والاختبارات</h2>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-if="busy" role="status">جارٍ التحميل…</p>
        <template v-if="chosen && lesson">
            <button type="button" @click="chosen = undefined">
                العودة إلى القائمة
            </button>
            <h3>{{ chosen.student }} · {{ chosen.title }}</h3>
            <p v-if="chosen.response.text">{{ chosen.response.text }}</p>
            <a
                v-if="chosen.attachment"
                :href="'/hub' + endpoint + '/attachment/' + chosen.id"
                >تنزيل المرفق</a
            >
            <template v-if="chosen.kind === 'quiz'">
                <div
                    v-for="(question, index) in lesson.content.questions"
                    :key="index"
                    class="lesson-attempt"
                >
                    <strong>{{ question.prompt }}</strong>
                    <p v-if="question.type === 'text'">
                        {{ chosen.response.answers?.[index] }}
                    </p>
                    <label v-if="question.type === 'text'"
                        >التقييم<select
                            v-model="marks[index]"
                            aria-label="التقييم"
                        >
                            <option :value="null" disabled>اختر التقييم</option>
                            <option :value="true">صحيحة</option>
                            <option :value="false">تحتاج تحسينًا</option>
                        </select></label
                    >
                    <small v-else>{{
                        chosen.marks?.[index] ? "صحيحة آليًا" : "خاطئة آليًا"
                    }}</small>
                </div>
            </template>
            <label
                >ملاحظات للطالب<textarea
                    v-model.trim="feedback"
                    maxlength="2000"
                    rows="3"
                ></textarea>
            </label>
            <div class="row">
                <template v-if="chosen.kind === 'task'">
                    <button
                        class="primary"
                        :disabled="busy"
                        @click="review('pass')"
                    >
                        قبول التطبيق
                    </button>
                    <button :disabled="busy" @click="review('return')">
                        طلب تحسين
                    </button>
                </template>
                <button
                    v-else
                    class="primary"
                    :disabled="busy"
                    @click="review()"
                >
                    حفظ التصحيح
                </button>
            </div>
        </template>
        <template v-else>
            <p v-if="!busy && !items.length">لا توجد محاولات تنتظر المراجعة.</p>
            <button v-if="error" @click="run(() => load())">
                إعادة تحميل القائمة
            </button>
            <button
                v-for="row in items"
                :key="row.id"
                :disabled="busy"
                @click="choose(row)"
            >
                {{ row.student }} · {{ row.title }} ·
                {{ row.kind === "task" ? "تطبيق" : "اختبار" }} ·
                {{ row.number }}
            </button>
            <div v-if="last > 1" class="row">
                <button
                    :disabled="page <= 1 || busy"
                    @click="run(() => load(page - 1))"
                >
                    السابق
                </button>
                <span>{{ page }} / {{ last }}</span>
                <button
                    :disabled="page >= last || busy"
                    @click="run(() => load(page + 1))"
                >
                    التالي
                </button>
            </div>
        </template>
    </section>
</template>
