<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "../rooms";

type Link = { lesson_id: number; kind: "objective" | "task" | "question" };
type Source = {
    id: number;
    reference: string;
    locator: string;
    excerpt: string;
    coverage: "covered" | "partial" | "empty";
    links: Link[];
};
const props = defineProps<{ roomId: number }>();
const endpoint = "/curriculum/" + props.roomId;
const data = ref<{
    editable: boolean;
    sources: Source[];
    lessons: { id: number; title: string }[];
}>();
const form = ref({ reference: "", locator: "", excerpt: "" });
const selected = ref<number[]>([]);
const lesson = ref<number>();
const source = ref<number>();
const kind = ref("objective");
const kinds = { objective: "هدف الدرس", task: "التطبيق", question: "السؤال" };
const coverage = { empty: "بلا درس", partial: "جزئي", covered: "مغطى" };
const prompt = ref("");
const busy = ref(false);
const error = ref("");
const notice = ref("");
async function load() {
    data.value = await api(endpoint);
}
async function run(operation: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    notice.value = "";
    try {
        await operation();
    } catch (problem) {
        error.value = (problem as Error).message;
    } finally {
        busy.value = false;
    }
}
function create() {
    void run(async () => {
        await api(endpoint, form.value);
        form.value = { reference: "", locator: "", excerpt: "" };
        await load();
        notice.value = "حُفظ المصدر.";
    });
}
function connect() {
    void run(async () => {
        await api(endpoint + "/" + source.value + "/link", {
            lesson: lesson.value,
            kind: kind.value,
        });
        await load();
        notice.value = "رُبط المصدر.";
    });
}
function copy() {
    void run(async () => {
        prompt.value = (
            await api<{ prompt: string }>(endpoint + "/prompt", {
                sources: selected.value,
            })
        ).prompt;
        try {
            await navigator.clipboard.writeText(prompt.value);
            notice.value = "نُسخ طلب التحضير.";
        } catch {
            notice.value = "الطلب جاهز للنسخ من الحقل.";
        }
    });
}
onMounted(() => run(load));
</script>
<template>
    <section class="card">
        <h2>المصادر والتحضير</h2>
        <p v-if="busy" role="status">جارٍ التحميل…</p>
        <p v-else-if="notice" role="status">{{ notice }}</p>
        <p v-if="error" role="alert">{{ error }}</p>
        <template v-if="data">
            <form v-if="data.editable" class="card" @submit.prevent="create">
                <label
                    >عنوان المصدر أو الرابط<input
                        v-model.trim="form.reference"
                        required
                        maxlength="200"
                /></label>
                <label
                    >الصفحة أو التوقيت<input
                        v-model.trim="form.locator"
                        required
                        maxlength="160"
                /></label>
                <label
                    >المقتطف المسموح<textarea
                        v-model.trim="form.excerpt"
                        required
                        maxlength="3000"
                        rows="3"
                    ></textarea>
                </label>
                <button class="primary" :disabled="busy">حفظ المصدر</button>
            </form>
            <p v-if="!data.sources.length">لا توجد مصادر بعد.</p>
            <section v-for="item in data.sources" :key="item.id" class="line">
                <label
                    ><input
                        v-model="selected"
                        type="checkbox"
                        :value="item.id"
                        :disabled="
                            selected.length >= 5 && !selected.includes(item.id)
                        "
                    />
                    {{ item.reference }} · {{ item.locator }}</label
                >
                <p>{{ coverage[item.coverage] }}</p>
                <p v-for="link in item.links" :key="link.lesson_id + link.kind">
                    {{
                        data.lessons.find((row) => row.id === link.lesson_id)
                            ?.title
                    }}
                    · {{ kinds[link.kind] }}
                </p>
                <details>
                    <summary>عرض المقتطف</summary>
                    <p>{{ item.excerpt }}</p>
                </details>
            </section>
            <button
                v-if="data.sources.length"
                :disabled="busy || !selected.length"
                @click="copy"
            >
                نسخ طلب التحضير
            </button>
            <label v-if="prompt"
                >الطلب الجاهز<textarea
                    :value="prompt"
                    readonly
                    rows="6"
                ></textarea>
            </label>
            <form
                v-if="
                    data.editable && data.sources.length && data.lessons.length
                "
                class="card"
                @submit.prevent="connect"
            >
                <h3>ربط المصدر بالدرس</h3>
                <label
                    >المصدر<select v-model="source" required>
                        <option
                            v-for="item in data.sources"
                            :key="item.id"
                            :value="item.id"
                        >
                            {{ item.reference }}
                        </option>
                    </select></label
                >
                <label
                    >الدرس<select v-model="lesson" required>
                        <option
                            v-for="item in data.lessons"
                            :key="item.id"
                            :value="item.id"
                        >
                            {{ item.title }}
                        </option>
                    </select></label
                >
                <label
                    >جزء الدرس<select v-model="kind">
                        <option
                            v-for="(label, value) in kinds"
                            :key="value"
                            :value="value"
                        >
                            {{ label }}
                        </option>
                    </select></label
                >
                <button :disabled="busy || !source || !lesson">
                    ربط المصدر
                </button>
            </form>
        </template>
    </section>
</template>
