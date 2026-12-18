<script setup lang="ts">
import { ref, onMounted } from "vue";
import { api, date } from "../rooms";
const p = defineProps<{ roomId: number }>();
type Sample = {
    id: number;
    title: string;
    content: {
        goal: string;
        idea: string;
        source: string;
        task: string | null;
        example: string;
    };
};
type Review = {
    id: number;
    lesson_id: number;
    evidence: string;
    followup_at: string | null;
    created_at: string;
    checks: string;
};
type Detail = {
    lessons: Sample[];
    reviews: Review[];
    history: {
        id: number;
        action: string;
        reason: string;
        previous: string;
        next: string;
        created_at: string;
    }[];
    open_reports: number;
    escalations: unknown[];
    hold: boolean;
};
const detail = ref<Detail>();
const lesson = ref(0);
const checks = ref({
    goal: "met",
    source: "met",
    practice: "met",
    feedback: "met",
});
const descriptions = {
    goal: "وضوح الهدف",
    source: "صلة المصدر",
    practice: "التطبيق المناسب",
    feedback: "التغذية الراجعة",
};
const evidence = ref("");
const followup = ref("");
const reason = ref("");
const action = ref("warn");
const busy = ref(false);
const error = ref("");
const notice = ref("");
const endpoint = "/admin-operations/rooms/" + p.roomId;
async function run(f: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    notice.value = "";
    try {
        await f();
    } catch (e) {
        error.value = (e as Error).message;
    } finally {
        busy.value = false;
    }
}
async function load() {
    detail.value = await api(endpoint);
}
async function quality() {
    await run(async () => {
        await api(endpoint + "/quality", {
            lesson: lesson.value,
            checks: checks.value,
            evidence: evidence.value,
            followup_at: followup.value || null,
        });
        evidence.value = "";
        await load();
        notice.value = "حُفظ تقييم الجودة.";
    });
}
async function moderate() {
    if (!confirm("تأكيد القرار الإداري؟")) return;
    await run(async () => {
        await api(endpoint, { action: action.value, reason: reason.value });
        reason.value = "";
        await load();
        notice.value = "حُفظ الإجراء. حدّث الغرفة لعرض الحالة الجديدة.";
    });
}
onMounted(() => run(load));
</script>
<template>
    <article class="card quality">
        <h2>الجودة والمتابعة الإدارية</h2>
        <p v-if="busy" role="status">جارٍ التحميل…</p>
        <p v-if="error" role="alert">
            {{ error }} <button @click="run(load)">إعادة المحاولة</button>
        </p>
        <p v-if="notice" role="status">{{ notice }}</p>
        <template v-if="detail"
            ><p>
                بلاغات مفتوحة: {{ detail.open_reports }} · تصعيدات بلا رد:
                {{ detail.escalations.length }}
            </p>
            <p v-if="detail.hold">توقف إداري قائم</p>
            <form @submit.prevent="moderate">
                <label
                    >إجراء<select v-model="action">
                        <option value="warn">تنبيه المشرف</option>
                        <option value="followup">طلب متابعة</option>
                        <option value="hold">إيقاف إداري</option>
                        <option value="resume">استئناف إداري</option>
                    </select></label
                ><label
                    >سبب القرار<textarea
                        v-model.trim="reason"
                        required
                        minlength="3"
                        maxlength="1000"
                    /></label
                ><button class="primary" :disabled="busy">حفظ القرار</button>
            </form>
            <h3>تقييم عينة درس</h3>
            <p v-if="!detail.lessons.length">لا دروس منشورة للتقييم.</p>
            <form v-else @submit.prevent="quality">
                <label
                    >الدرس<select v-model="lesson" required>
                        <option :value="0" disabled>اختر درساً</option>
                        <option
                            v-for="l in detail.lessons"
                            :key="l.id"
                            :value="l.id"
                        >
                            {{ l.title }}
                        </option>
                    </select></label
                >
                <div v-if="lesson" class="sample">
                    <template
                        v-for="l in detail.lessons.filter(
                            (x) => x.id === lesson,
                        )"
                        :key="l.id"
                        ><b>{{ l.content.goal }}</b>
                        <p>{{ l.content.idea }}</p>
                        <p>{{ l.content.source }}</p>
                        <p>{{ l.content.task || "لا يوجد تطبيق" }}</p></template
                    >
                </div>
                <label v-for="(label, key) in descriptions" :key="key"
                    >{{ label
                    }}<select v-model="checks[key]">
                        <option value="met">متحقق</option>
                        <option value="improve">يحتاج تحسيناً</option>
                        <option value="na">لا ينطبق</option>
                    </select></label
                ><label
                    >الدليل والملاحظات<textarea
                        v-model.trim="evidence"
                        required
                        maxlength="2000"
                    /></label
                ><label
                    >موعد المتابعة (اختياري)<input
                        v-model="followup"
                        type="date" /></label
                ><button class="primary" :disabled="busy || !lesson">
                    حفظ التقييم
                </button>
            </form>
            <h3>تقييمات سابقة</h3>
            <p v-for="r in detail.reviews" :key="r.id">
                {{ date(r.created_at) }} · {{ r.evidence }} ·
                {{ r.followup_at || "بلا موعد" }}
            </p>
            <h3>سجل المتابعة</h3>
            <p v-for="h in detail.history" :key="h.id">
                {{ date(h.created_at) }} · {{ h.reason }} · {{ h.previous }} ←
                {{ h.next }}
            </p></template
        >
    </article>
</template>
<style scoped>
.quality,
.quality form {
    display: grid;
    gap: 12px;
}
.sample {
    border: 1px solid #dce4ef;
    border-radius: 10px;
    padding: 12px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}
.quality button {
    min-height: 44px;
}
</style>
