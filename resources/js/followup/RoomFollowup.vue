<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "../rooms";
import { cellLabels, stateOf, type Student, type Cell } from "./types";

const props = defineProps<{ roomId: number }>();
const endpoint = "/followup/" + props.roomId;
const data = ref<{
    owner: boolean;
    active: boolean;
    rows: Student[];
    page: number;
    pages: number;
    unanswered?: boolean;
    summary?: {
        waiting?: string;
        next_due?: string;
        difficulty?: {
            title: string;
            affected: number;
            attempted: number;
            notice: boolean;
        };
    };
}>();
const selected = ref<{ uid: number; cell: Cell }>();
const filter = ref("");
const layout = ref("list");
const dateValue = ref("");
const detail = ref("");
const busy = ref(false);
const error = ref("");
const notice = ref("");
const visibleRows = computed(
    () =>
        data.value?.rows
            .map((row) => ({
                ...row,
                cells: row.cells.filter(
                    (cell) => !filter.value || stateOf(cell) === filter.value,
                ),
            }))
            .filter((row) => row.cells.length) ?? [],
);
const date = (value: string) =>
    new Date(value.replace(" ", "T") + "Z").toLocaleString("ar");
async function fetchPage(number = 1) {
    data.value = await api(endpoint + "?page=" + number);
}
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
function select(uid: number, cell: Cell) {
    selected.value = { uid, cell };
    dateValue.value = "";
    detail.value = data.value?.owner ? (cell.private_note ?? "") : "";
    notice.value = "";
}
function update(action: string, remembered?: boolean) {
    if (!selected.value) return;
    const { uid, cell } = selected.value;
    void run(async () => {
        await api(endpoint + "/" + cell.id, {
            action,
            student: uid,
            text: detail.value,
            remembered,
            at: dateValue.value
                ? new Date(dateValue.value).toISOString()
                : null,
        });
        await fetchPage(data.value?.page);
        const updated = data.value?.rows
            .find((row) => row.id === uid)
            ?.cells.find((item) => item.id === cell.id);
        if (updated) select(uid, updated);
        notice.value = "تم حفظ المتابعة.";
    });
}
onMounted(() => run(() => fetchPage()));
</script>
<template>
    <section class="card followup-panel">
        <h2>{{ data?.owner ? "متابعة الطلاب" : "متابعتي في هذه الغرفة" }}</h2>
        <p v-if="busy" role="status">جارٍ التحميل…</p>
        <p v-else-if="notice" role="status">{{ notice }}</p>
        <div v-if="error" role="alert">
            <p>{{ error }}</p>
            <button @click="run(() => fetchPage(data?.page))">
                إعادة التحميل
            </button>
        </div>
        <template v-if="data">
            <div v-if="data.unanswered">
                <p>يوجد تنبيه متابعة للغرفة.</p>
                <button
                    :disabled="busy"
                    @click="
                        run(async () => {
                            await api(endpoint + '/acknowledge', {});
                            await fetchPage(data?.page);
                            notice = 'سُجّلت استجابتك.';
                        })
                    "
                >
                    تأكيد المتابعة
                </button>
            </div>
            <p v-if="!data.active">المتابعة متاحة للقراءة حاليًا.</p>
            <div v-if="data.owner && data.summary" class="followup-detail">
                <h3>ملخص الغرفة</h3>
                <p v-if="data.summary.waiting">
                    أقدم تطبيق ينتظر التصحيح · {{ date(data.summary.waiting) }}
                    <a :href="'/rooms?room=' + roomId + '&channel=tasks'"
                        >انتقل إلى التصحيح</a
                    >
                </p>
                <p v-if="data.summary.next_due">
                    الموعد الأقرب · {{ date(data.summary.next_due) }}
                </p>
                <p v-if="data.summary.difficulty">
                    {{
                        data.summary.difficulty.notice
                            ? "درس يحتاج متابعة"
                            : "مؤشر صعوبة"
                    }}
                    · {{ data.summary.difficulty.title }} ·
                    {{ data.summary.difficulty.affected }} من
                    {{ data.summary.difficulty.attempted }} محاولين طلبوا مساعدة
                    أو أخفقوا في المحاولة الأولى.
                </p>
            </div>
            <div v-if="data.owner" class="row">
                <label
                    >حالة المتابعة<select v-model="filter">
                        <option value="">كل الحالات</option>
                        <option
                            v-for="(label, value) in cellLabels"
                            :key="value"
                            :value="value"
                        >
                            {{ label }}
                        </option>
                    </select></label
                >
                <button
                    :aria-pressed="layout === 'list'"
                    @click="layout = 'list'"
                >
                    القائمة
                </button>
                <button
                    :aria-pressed="layout === 'matrix'"
                    @click="layout = 'matrix'"
                >
                    المصفوفة
                </button>
            </div>
            <p v-if="!visibleRows.length">لا توجد دروس مطابقة للمتابعة.</p>
            <div
                v-if="layout === 'matrix' && data.owner && visibleRows.length"
                class="matrix-scroll"
                tabindex="0"
                aria-label="مصفوفة متابعة الطلاب"
            >
                <table>
                    <thead>
                        <tr>
                            <th>الطالب</th>
                            <th
                                v-for="cell in data.rows[0]?.cells"
                                :key="cell.id"
                            >
                                {{ cell.title }}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="row in visibleRows" :key="row.id">
                            <th>{{ row.name }}</th>
                            <td
                                v-for="cell in data.rows[0]?.cells"
                                :key="cell.id"
                            >
                                <button
                                    v-if="
                                        row.cells.some(
                                            (item) => item.id === cell.id,
                                        )
                                    "
                                    :disabled="busy"
                                    @click="
                                        select(
                                            row.id,
                                            row.cells.find(
                                                (item) => item.id === cell.id,
                                            )!,
                                        )
                                    "
                                >
                                    {{
                                        cellLabels[
                                            stateOf(
                                                row.cells.find(
                                                    (item) =>
                                                        item.id === cell.id,
                                                )!,
                                            )
                                        ]
                                    }}
                                </button>
                                <span v-else>—</span>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <section
                v-else
                v-for="row in visibleRows"
                :key="row.id"
                class="followup-row"
            >
                <h3 v-if="data.owner">{{ row.name }}</h3>
                <button
                    v-for="cell in row.cells"
                    :key="cell.id"
                    :disabled="busy"
                    @click="select(row.id, cell)"
                >
                    {{ cell.title }} · {{ cellLabels[stateOf(cell)] }}
                </button>
            </section>
            <div v-if="data.pages > 1" class="row">
                <button
                    :disabled="busy || data.page === 1"
                    @click="
                        selected = undefined;
                        run(() => fetchPage(data!.page - 1));
                    "
                >
                    السابق
                </button>
                <span>{{ data.page }} / {{ data.pages }}</span>
                <button
                    :disabled="busy || data.page >= data.pages"
                    @click="
                        selected = undefined;
                        run(() => fetchPage(data!.page + 1));
                    "
                >
                    التالي
                </button>
            </div>
            <section v-if="selected" class="followup-detail">
                <h3>{{ selected.cell.title }}</h3>
                <p v-if="selected.cell.due">
                    الموعد · {{ date(selected.cell.due) }}
                </p>
                <p v-else>لا يوجد موعد متفق عليه.</p>
                <p v-if="selected.cell.attempt">
                    آخر محاولة · {{ selected.cell.attempt.number }} ·
                    {{
                        selected.cell.attempt.kind === "task"
                            ? "تطبيق"
                            : "اختبار"
                    }}
                </p>
                <p v-if="selected.cell.help">
                    طلب المساعدة · {{ selected.cell.help }}
                </p>
                <p v-if="selected.cell.extension_requested">يوجد طلب تمديد.</p>
                <p v-if="selected.cell.evidence">
                    دليل التعلّم ·
                    {{
                        {
                            read: "تأكيد القراءة",
                            applied: "تطبيق مقبول",
                            completed: "درس مكتمل",
                        }[selected.cell.evidence]
                    }}
                </p>
                <p v-if="selected.cell.review">
                    المراجعة · {{ date(selected.cell.review) }}
                </p>
                <template v-if="data.active && !busy">
                    <label
                        v-if="
                            data.owner ||
                            (!selected.cell.due &&
                                !selected.cell.locked &&
                                !selected.cell.completed)
                        "
                        >الموعد حسب توقيت جهازك<input
                            v-model="dateValue"
                            type="datetime-local"
                    /></label>
                    <template v-if="data.owner">
                        <div class="row">
                            <button
                                v-if="
                                    selected.cell.due &&
                                    !selected.cell.completed
                                "
                                :disabled="!dateValue"
                                @click="update('extend')"
                            >
                                تمديد الموعد
                            </button>
                            <button
                                :disabled="!dateValue"
                                @click="update('suggest_review')"
                            >
                                اقتراح مراجعة
                            </button>
                            <button
                                v-if="selected.cell.help"
                                @click="update('resolve')"
                            >
                                إغلاق طلب المساعدة
                            </button>
                        </div>
                        <label
                            >ملاحظة خاصة للمشرف<textarea
                                v-model.trim="detail"
                                maxlength="1500"
                                rows="2"
                            ></textarea>
                        </label>
                        <button @click="update('note')">حفظ الملاحظة</button>
                        <a
                            :href="
                                '/rooms?room=' +
                                roomId +
                                '&channel=messages&learner=' +
                                selected.uid
                            "
                            >مراسلة الطالب</a
                        >
                    </template>
                    <template v-else-if="!selected.cell.locked">
                        <button
                            v-if="
                                !selected.cell.due && !selected.cell.completed
                            "
                            :disabled="!dateValue"
                            @click="update('agree')"
                        >
                            اعتماد موعدي
                        </button>
                        <button
                            v-if="
                                selected.cell.due &&
                                !selected.cell.completed &&
                                !selected.cell.extension_requested
                            "
                            @click="update('request_extension')"
                        >
                            طلب تمديد
                        </button>
                        <template v-if="!selected.cell.help">
                            <label
                                >ما المساعدة التي تحتاجها؟<textarea
                                    v-model.trim="detail"
                                    maxlength="1500"
                                    rows="2"
                                ></textarea>
                            </label>
                            <button :disabled="!detail" @click="update('help')">
                                أرسل طلب المساعدة
                            </button>
                        </template>
                        <div v-if="selected.cell.evidence" class="row">
                            <button @click="update('review', true)">
                                استرجعت الفكرة</button
                            ><button @click="update('review', false)">
                                أحتاج مراجعة أخرى
                            </button>
                        </div>
                    </template>
                </template>
            </section>
        </template>
    </section>
</template>
<style scoped>
.matrix-scroll {
    overflow: auto;
    max-width: 100%;
}
table {
    border-collapse: collapse;
}
td,
th {
    padding: 8px;
    border: 1px solid #dce4ef;
    min-width: 9rem;
}
.followup-row,
.followup-detail {
    display: grid;
    gap: 12px;
}
.followup-detail {
    border-top: 1px solid #dce4ef;
    padding-block-start: 16px;
}
</style>
