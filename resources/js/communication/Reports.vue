<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api, date } from "../rooms";
type Report = {
    id: number;
    room: string;
    room_id: number;
    reporter: string;
    reason: string;
    snapshot: string;
    created_at: string;
    status: string;
    target_type: string;
    target_id: number;
    category: string;
    reviewer: string | null;
    kind: string | null;
    sender_id: number | null;
    hidden_at: string | null;
};
type History = {
    id: number;
    action: string;
    reason: string;
    previous: string;
    next: string;
    created_at: string;
};
const statuses: Record<string, string> = {
    new: "جديد",
    reviewing: "قيد المراجعة",
    needs_info: "يحتاج معلومات إضافية",
    resolved: "تمت المعالجة",
    rejected: "مرفوض",
    closed: "مغلق",
};
const types: Record<string, string> = {
    messages: "رسالة خاصة",
    discussion: "تعليق نقاش",
    announcements: "إعلان",
    lesson: "درس",
    user: "مستخدم",
    room: "سلوك داخل الغرفة",
    communication: "محتوى تواصل",
};
const result = ref<{
    data: Report[];
    current_page: number;
    last_page: number;
}>();
const busy = ref(false);
const error = ref("");
const notice = ref("");
const filter = ref("");
const selected = ref<Report>();
const history = ref<History[]>([]);
const decision = ref("reviewing");
const note = ref("");
const hide = ref(false);
async function run(work: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    notice.value = "";
    try {
        await work();
    } catch (e) {
        error.value = (e as Error).message;
    } finally {
        busy.value = false;
    }
}
async function fetchPage(page = 1) {
    result.value = await api(
        "/communication-reports?page=" +
            page +
            (filter.value ? "&status=" + filter.value : ""),
    );
}
async function load(page = 1) {
    await run(async () => {
        selected.value = undefined;
        await fetchPage(page);
    });
}
async function open(report: Report) {
    await run(async () => {
        history.value = await api(
            "/communication-reports/" + report.id + "/history",
        );
        selected.value = report;
        decision.value = "reviewing";
        note.value = "";
        hide.value = false;
    });
}
async function save() {
    const item = selected.value;
    if (!item || !confirm("اعتماد قرار البلاغ؟")) return;
    await run(async () => {
        await api("/communication-reports/" + item.id, {
            status: decision.value,
            note: note.value,
            hide: hide.value && decision.value === "resolved",
        });
        await fetchPage(result.value?.current_page);
        selected.value = undefined;
        notice.value = "تم حفظ القرار في السجل.";
    });
}
onMounted(() => load());
</script>
<template>
    <section class="card">
        <h2>بلاغات الغرف</h2>
        <p v-if="busy" role="status">جارٍ التحميل…</p>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-if="notice" role="status">{{ notice }}</p>
        <template v-if="!selected"
            ><label
                >حالة البلاغ<select v-model="filter" @change="load()">
                    <option value="">كل الحالات</option>
                    <option
                        v-for="(label, key) in statuses"
                        :key="key"
                        :value="key"
                    >
                        {{ label }}
                    </option>
                </select></label
            ><button v-if="error" @click="load()">إعادة التحميل</button>
            <p v-if="result && !result.data.length">لا توجد بلاغات.</p>
            <article
                v-for="report in result?.data"
                :key="report.id"
                class="line"
            >
                <h3>
                    {{ report.room }} ·
                    {{ types[report.kind || report.target_type] }}
                </h3>
                <p>
                    {{ statuses[report.status] }} ·
                    {{ date(report.created_at) }}
                </p>
                <p>{{ report.reason }}</p>
                <button :disabled="busy" @click="open(report)">
                    مراجعة البلاغ
                </button>
            </article>
            <div v-if="result && result.last_page > 1" class="row">
                <button
                    :disabled="busy || result.current_page <= 1"
                    @click="load(result.current_page - 1)"
                >
                    السابق</button
                ><span>{{ result.current_page }} / {{ result.last_page }}</span
                ><button
                    :disabled="busy || result.current_page >= result.last_page"
                    @click="load(result.current_page + 1)"
                >
                    التالي
                </button>
            </div></template
        >
        <template v-else
            ><button @click="load(result?.current_page)">
                العودة إلى البلاغات
            </button>
            <h3>{{ selected.room }} · {{ statuses[selected.status] }}</h3>
            <p>المبلّغ · {{ selected.reporter }}</p>
            <p>السبب · {{ selected.reason }}</p>
            <blockquote>{{ selected.snapshot }}</blockquote>
            <p>المحتوى المرفق فقط؛ لا يتاح تصفح المحادثة الخاصة.</p>
            <p v-if="selected.hidden_at">هذا المحتوى مخفي.</p>
            <a :href="'/rooms?admin=1&room=' + selected.room_id"
                >معاينة الغرفة</a
            ><a
                v-if="selected.sender_id || selected.target_type === 'user'"
                :href="
                    '/admin?user=' + (selected.sender_id || selected.target_id)
                "
                >إدارة الحساب من دليل المستخدمين</a
            >
            <form
                v-if="selected.status !== 'closed'"
                class="decision"
                @submit.prevent="save"
            >
                <label
                    >الحالة الجديدة<select v-model="decision">
                        <option
                            v-for="(label, key) in statuses"
                            v-show="key !== 'new'"
                            :key="key"
                            :value="key"
                        >
                            {{ label }}
                        </option>
                    </select></label
                ><label
                    >ملاحظة داخلية<textarea
                        v-model.trim="note"
                        required
                        minlength="3"
                        maxlength="1000"
                    /></label
                ><label
                    v-if="
                        decision === 'resolved' &&
                        selected.kind &&
                        !selected.hidden_at
                    "
                    ><input v-model="hide" type="checkbox" /> إخفاء المحتوى
                    المبلّغ عنه</label
                ><button class="primary" :disabled="busy">اعتماد القرار</button>
            </form>
            <h3>سجل المعالجة</h3>
            <p v-if="!history.length">لا إجراءات سابقة.</p>
            <div v-for="h in history" :key="h.id" class="line">
                <b>{{ statuses[h.previous] }} ← {{ statuses[h.next] }}</b>
                <p>{{ h.reason }}</p>
                <small>{{ date(h.created_at) }}</small>
            </div></template
        >
    </section>
</template>
<style scoped>
.decision {
    display: grid;
    gap: 12px;
    margin-block: 16px;
}
blockquote {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    border-inline-start: 3px solid #ffb51b;
    padding: 12px;
}
a {
    display: block;
    color: #073b78;
    margin-block: 8px;
}
button {
    min-height: 44px;
}
</style>
