<script setup lang="ts">
import { ref } from "vue";
import { api } from "../rooms";
import {
    completionLabel,
    type Lesson,
    type Question,
    type Unit,
} from "./types";

const props = defineProps<{
    endpoint: string;
    units: Unit[];
    unitId: number;
    lesson?: Lesson;
}>();
const emit = defineEmits<{ saved: []; cancel: [] }>();
const original = props.lesson;
const draft = ref({
    title: original?.title ?? "",
    minutes: original?.minutes ?? 15,
    prerequisite_id: original?.prerequisite_id ?? null,
    unit_id: original?.learning_unit_id ?? props.unitId,
    completion: original?.completion ?? "reading",
    revision: original?.revision,
    goal: original?.content.goal ?? "",
    idea: original?.content.idea ?? "",
    source: original?.content.source ?? "",
    example: original?.content.example ?? "",
    task: original?.content.task ?? "",
    questions: (original?.content.questions ?? []).map((q) => ({
        ...q,
        options: [...(q.options ?? [])],
    })) as Question[],
});
const busy = ref(false);
const error = ref("");
const at = ref("");
const questionType = ref<Question["type"]>("choice");
function addQuestion() {
    const type = questionType.value;
    draft.value.questions.push({
        type,
        prompt: "",
        ...(type === "text" ? {} : { answer: 0 }),
        ...(type === "choice" ? { options: ["", ""] } : {}),
    });
}

const pasted = ref("");
function importDraft() {
    try {
        const input = JSON.parse(pasted.value);
        if (!input || typeof input !== "object" || Array.isArray(input))
            throw new Error();
        const fields = {
            title: "title",
            goal: "goal",
            idea: "idea",
            source: "source",
            example: "example",
            task: "task",
        } as const;
        for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
            if (typeof input[key] === "string") draft.value[key] = input[key];
        }
        if (
            Number.isInteger(input.minutes) &&
            input.minutes >= 1 &&
            input.minutes <= 360
        )
            draft.value.minutes = input.minutes;
        if (
            typeof input.question === "string" &&
            draft.value.questions.length < 20
        )
            draft.value.questions.push({
                type: "text",
                prompt: input.question,
            });
        pasted.value = "";
        error.value = "";
    } catch {
        error.value = "ألصق مسودة JSON صالحة.";
    }
}

async function save(publish?: "now" | "schedule") {
    if (busy.value) return;
    if (publish === "schedule" && !at.value) {
        error.value = "حدد وقت النشر.";
        return;
    }
    error.value = "";
    busy.value = true;
    try {
        const path = props.endpoint + "/lessons";
        const data = original?.publish_at
            ? {
                  ...draft.value,
                  questions: original.content.questions,
                  task: original.content.task,
              }
            : draft.value;
        const result = await api<{ id: number; revision: number }>(
            path + (original ? "/" + original.id : ""),
            data,
        );
        draft.value.revision = result.revision;
        if (publish) {
            await api(path + "/" + result.id + "/publish", {
                at:
                    publish === "schedule"
                        ? new Date(at.value).toISOString()
                        : null,
                revision: result.revision,
            });
        }
        emit("saved");
    } catch (problem) {
        error.value = (problem as Error).message;
    } finally {
        busy.value = false;
    }
}
</script>

<template>
    <form class="card lesson-editor" @submit.prevent="save()">
        <h2>{{ original ? "تحرير الدرس" : "درس جديد" }}</h2>
        <details v-if="!original?.publish_at">
            <summary>لصق مسودة التحضير</summary>
            <label
                >ناتج التحضير<textarea
                    v-model="pasted"
                    rows="4"
                    maxlength="16000"
                ></textarea>
            </label>
            <button type="button" :disabled="!pasted" @click="importDraft">
                اعرض المسودة في المحرر
            </button>
            <small
                >راجع الحقول والأسئلة قبل الحفظ. مفتاح الإجابة الخاص لا يُنقل إلى
                نص الطالب.</small
            >
        </details>
        <label
            >العنوان<input v-model.trim="draft.title" required maxlength="120"
        /></label>
        <div class="lesson-fields">
            <label
                >الوحدة<select v-model="draft.unit_id">
                    <option
                        v-for="unit in units"
                        :key="unit.id"
                        :value="unit.id"
                    >
                        {{ unit.title }}
                    </option>
                </select></label
            >
            <label
                >دقائق التعلم<input
                    v-model.number="draft.minutes"
                    type="number"
                    min="1"
                    max="360"
                    required
            /></label>
        </div>
        <label
            >هدف الدرس<textarea
                v-model.trim="draft.goal"
                required
                maxlength="500"
                rows="2"
            ></textarea>
        </label>
        <label
            >الفكرة<textarea
                v-model.trim="draft.idea"
                required
                maxlength="5000"
                rows="3"
            ></textarea>
        </label>
        <label
            >المصدر والصفحة أو التوقيت<textarea
                v-model.trim="draft.source"
                required
                maxlength="2000"
                rows="2"
            ></textarea>
        </label>
        <label
            >مثال محلول<textarea
                v-model.trim="draft.example"
                required
                maxlength="5000"
                rows="3"
            ></textarea>
        </label>
        <p v-if="original?.publish_at">
            يمكن تحديث المحتوى وترتيبه. تبقى الأسئلة والتطبيق وشروط التقييم
            ثابتة بعد النشر.
        </p>
        <fieldset :disabled="!!original?.publish_at">
            <legend>شروط المسار والتقييم</legend>
            <label
                >الدرس المطلوب أولًا<select v-model="draft.prerequisite_id">
                    <option :value="null">بدون شرط</option>
                    <template v-for="unit in units" :key="unit.id">
                        <option
                            v-for="item in unit.lessons.filter(
                                (item) => item.id !== original?.id,
                            )"
                            :key="item.id"
                            :value="item.id"
                        >
                            {{ item.title }}
                        </option>
                    </template>
                </select></label
            >
            <label
                >شرط إتمام الدرس<select v-model="draft.completion">
                    <option
                        v-for="(label, value) in completionLabel"
                        :key="value"
                        :value="value"
                    >
                        {{ label }}
                    </option>
                </select></label
            >
            <label
                >نص التطبيق<textarea
                    v-model.trim="draft.task"
                    maxlength="3000"
                    rows="2"
                ></textarea>
            </label>
            <fieldset v-for="(question, index) in draft.questions" :key="index">
                <legend>السؤال {{ index + 1 }}</legend>
                <label
                    >نص السؤال<input
                        v-model.trim="question.prompt"
                        required
                        maxlength="400"
                /></label>
                <template v-if="question.type === 'choice' && question.options">
                    <label v-for="(_, option) in question.options" :key="option"
                        >الخيار {{ option + 1
                        }}<input
                            v-model.trim="question.options[option]"
                            required
                    /></label>
                    <button
                        v-if="question.options.length < 8"
                        type="button"
                        @click="question.options.push('')"
                    >
                        أضف خيارًا
                    </button>
                </template>
                <label v-if="question.type !== 'text'"
                    >الإجابة الصحيحة<select
                        v-model.number="question.answer"
                        required
                    >
                        <option
                            v-for="(option, j) in question.type === 'boolean'
                                ? ['صواب', 'خطأ']
                                : question.options"
                            :key="j"
                            :value="j"
                        >
                            {{ option || "الخيار " + (j + 1) }}
                        </option>
                    </select></label
                >
                <p v-else>إجابة نصية يراجعها المشرف.</p>
                <button type="button" @click="draft.questions.splice(index, 1)">
                    حذف السؤال
                </button>
            </fieldset>
            <div class="row">
                <label
                    >نوع السؤال<select v-model="questionType">
                        <option value="choice">اختيار من متعدد</option>
                        <option value="boolean">صواب أو خطأ</option>
                        <option value="text">إجابة نصية</option>
                    </select></label
                >
                <button
                    type="button"
                    :disabled="draft.questions.length >= 20"
                    @click="addQuestion"
                >
                    أضف سؤالًا
                </button>
            </div>
        </fieldset>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="row">
            <button type="submit" class="primary" :disabled="busy">
                {{ original?.publish_at ? "حفظ التعديلات" : "حفظ المسودة" }}
            </button>
            <button type="button" :disabled="busy" @click="emit('cancel')">
                رجوع
            </button>
        </div>
        <div v-if="original && !original.publish_at" class="row">
            <button
                type="submit"
                :disabled="busy"
                formnovalidate
                @click.prevent="save('now')"
            >
                انشر الآن
            </button>
            <label
                >موعد النشر حسب توقيت جهازك<input
                    v-model="at"
                    type="datetime-local"
            /></label>
            <button type="button" :disabled="busy" @click="save('schedule')">
                جدولة النشر
            </button>
        </div>
    </form>
</template>
