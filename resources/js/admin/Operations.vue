<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api, date, labels } from "../rooms";

type Account = {
    id: number;
    name: string;
    email: string;
    account_state: string;
    is_admin: boolean;
    last_activity_at: string | null;
    created_at: string;
    email_verified_at: string | null;
};
type Audit = {
    id: number;
    action: string;
    previous: string | null;
    next: string | null;
    reason: string;
    created_at: string;
    actor_id: number;
};
type Room = { id: number; data: { name: string }; state: string };
type Detail = {
    user: Account;
    teaching: Room[];
    learning: Room[];
    history: Audit[];
};
type Page = { data: Account[]; current_page: number; last_page: number };
const metrics = ref<Record<string, number>>({});
const operations = ref<Record<string, string | number | null>>({});
const page = ref<Page>();
const detail = ref<Detail>();
const mode = ref("overview");
const search = ref("");
const role = ref("");
const state = ref("");
const period = ref("30");
const from = ref("");
const to = ref("");
const busy = ref(false);
const error = ref("");
const notice = ref("");
const reason = ref("");
const action = ref("warn");
const accountLabels: Record<string, string> = {
    active: "نشط",
    restricted: "مقيّد",
    suspended: "موقوف",
    warn: "تنبيه",
    restrict: "تقييد التواصل",
    suspend: "إيقاف مؤقت",
    activate: "إعادة تفعيل",
    deletion_request: "تسجيل طلب حذف",
};
const opLabels: Record<string, string> = {
    database: "قاعدة البيانات",
    pending_jobs: "مهام الطابور المنتظرة",
    failed_jobs: "المهام الفاشلة",
    last_scheduler: "آخر نبضة للجدولة",
    last_worker: "آخر نبضة للعامل",
    backup: "آخر نسخة موثقة",
    version: "الإصدار",
    disk_free_bytes: "المساحة الحرة",
};
const daysAgo = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d.toLocaleDateString("sv-SE");
};
const statusLabel = computed(() =>
    detail.value ? accountLabels[detail.value.user.account_state] : "",
);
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
async function summary() {
    await run(async () => {
        const q = new URLSearchParams();
        if (period.value === "custom") {
            if (!from.value || !to.value)
                throw Error("حدّد بداية الفترة ونهايتها");
            q.set("from", from.value);
            q.set("to", to.value);
        } else {
            q.set("from", daysAgo(Math.max(0, Number(period.value) - 1)));
            q.set("to", daysAgo(0));
        }
        const r = await api<{
            metrics: Record<string, number>;
            operations: Record<string, string | number | null>;
        }>("/admin-operations/dashboard?" + q);
        metrics.value = r.metrics;
        operations.value = r.operations;
    });
}
async function users(n = 1) {
    await run(async () => {
        const q = new URLSearchParams({ page: String(n) });
        if (search.value) q.set("q", search.value);
        if (role.value) q.set("role", role.value);
        if (state.value) q.set("state", state.value);
        page.value = await api("/admin-operations/users?" + q);
        detail.value = undefined;
    });
}
async function open(id: number) {
    await run(async () => {
        detail.value = await api("/admin-operations/users/" + id);
        reason.value = "";
        action.value = "warn";
    });
}
async function save() {
    const id = detail.value?.user.id;
    if (!id || !confirm("تأكيد تسجيل الإجراء الإداري؟")) return;
    await run(async () => {
        await api("/admin-operations/users/" + id, {
            action: action.value,
            reason: reason.value,
        });
        detail.value = await api("/admin-operations/users/" + id);
        reason.value = "";
        notice.value = "تم تسجيل الإجراء.";
    });
}
function change(value: string) {
    mode.value = value;
    if (value === "users") void users();
    else void summary();
}
function opValue(k: string, v: string | number | null) {
    if (v === null) return "لا توجد نتيجة موثقة";
    if (k === "disk_free_bytes")
        return (Number(v) / 1073741824).toFixed(2) + " GB";
    if (k === "database") return "متصلة";
    return v;
}
onMounted(() => {
    const user = Number(new URLSearchParams(location.search).get("user"));
    if (user > 0) {
        mode.value = "users";
        void open(user);
    } else void summary();
});
</script>
<template>
    <section class="admin-operations">
        <div class="row admin-tabs" role="group" aria-label="أقسام الإدارة">
            <button
                type="button"
                :aria-pressed="mode === 'overview'"
                @click="change('overview')"
            >
                المؤشرات والتشغيل
            </button>
            <button
                type="button"
                :aria-pressed="mode === 'users'"
                @click="change('users')"
            >
                إدارة المستخدمين
            </button>
        </div>
        <p v-if="error" role="alert" class="error">
            {{ error }}
            <button @click="mode === 'users' ? users() : summary()">
                إعادة المحاولة
            </button>
        </p>
        <p v-if="busy" role="status">جارٍ التحميل…</p>
        <p v-if="notice" role="status">{{ notice }}</p>
        <template v-if="mode === 'overview'">
            <article class="card">
                <h2>نشاط المنصة</h2>
                <form class="row" @submit.prevent="summary">
                    <label
                        >الفترة<select v-model="period">
                            <option value="1">اليوم</option>
                            <option value="7">آخر 7 أيام</option>
                            <option value="30">آخر 30 يوماً</option>
                            <option value="90">آخر 90 يوماً</option>
                            <option value="custom">فترة مخصصة</option>
                        </select></label
                    >
                    <template v-if="period === 'custom'"
                        ><label
                            >من<input
                                v-model="from"
                                type="date"
                                required /></label
                        ><label
                            >إلى<input
                                v-model="to"
                                type="date"
                                required /></label
                    ></template>
                    <button class="primary" :disabled="busy">تطبيق</button>
                </form>
                <p class="muted">
                    تؤثر الفترة في النشاط والتطبيقات خلال الفترة فقط؛ بقية
                    المؤشرات أرصدة حالية.
                </p>
                <div class="admin-metrics">
                    <div v-for="(value, key) in metrics" :key="key">
                        <small>{{ key }}</small><strong>{{
                            value.toLocaleString("ar")
                        }}</strong>
                    </div>
                </div>
            </article>
            <article class="card">
                <h2>مراقبة التشغيل</h2>
                <dl class="admin-metrics">
                    <div v-for="(value, key) in operations" :key="key">
                        <dt>{{ opLabels[key] || key }}</dt>
                        <dd>{{ opValue(key, value) }}</dd>
                    </div>
                </dl>
                <p>
                    النبضات والنسخ لا تعد سليمة حتى تتحقق الإدارة من حداثة
                    نتائجها.
                </p>
            </article>
        </template>
        <template v-else>
            <article class="card" v-if="!detail">
                <h2>دليل الحسابات</h2>
                <form class="row" @submit.prevent="users()">
                    <label
                        >بحث<input
                            v-model.trim="search"
                            placeholder="الاسم أو البريد" /></label
                    ><label
                        >الدور<select v-model="role">
                            <option value="">الكل</option>
                            <option value="student">طالب</option>
                            <option value="teacher">مشرف</option>
                            <option value="admin">مدير</option>
                        </select></label
                    ><label
                        >الحالة<select v-model="state">
                            <option value="">الكل</option>
                            <option
                                v-for="s in [
                                    'active',
                                    'restricted',
                                    'suspended',
                                ]"
                                :key="s"
                                :value="s"
                            >
                                {{ accountLabels[s] }}
                            </option>
                        </select></label
                    ><button class="primary" :disabled="busy">بحث</button>
                </form>
                <p v-if="page && !page.data.length">لا توجد نتائج.</p>
                <div v-for="u in page?.data" :key="u.id" class="account-line">
                    <div>
                        <b>{{ u.name }}</b><br /><bdi>{{ u.email }}</bdi>
                        <p>
                            {{ accountLabels[u.account_state] }} ·
                            {{
                                u.email_verified_at
                                    ? "بريد مؤكّد"
                                    : "بريد غير مؤكّد"
                            }}
                        </p>
                    </div>
                    <button :disabled="busy" @click="open(u.id)">
                        عرض الحساب
                    </button>
                </div>
                <div v-if="page && page.last_page > 1" class="row">
                    <button
                        :disabled="busy || page.current_page === 1"
                        @click="users(page.current_page - 1)"
                    >
                        السابق</button
                    ><span>{{ page.current_page }} / {{ page.last_page }}</span
                    ><button
                        :disabled="busy || page.current_page === page.last_page"
                        @click="users(page.current_page + 1)"
                    >
                        التالي
                    </button>
                </div>
            </article>
            <article v-else class="card account-detail">
                <button @click="users(page?.current_page)">
                    العودة إلى الحسابات
                </button>
                <h2>{{ detail.user.name }}</h2>
                <bdi>{{ detail.user.email }}</bdi>
                <p>
                    {{ statusLabel }} · آخر نشاط:
                    {{
                        detail.user.last_activity_at
                            ? date(detail.user.last_activity_at)
                            : "لا يوجد سجل"
                    }}
                </p>
                <p>تاريخ التسجيل: {{ date(detail.user.created_at) }}</p>
                <h3>غرف الإشراف</h3>
                <p v-if="!detail.teaching.length">لا توجد غرف.</p>
                <a
                    v-for="r in detail.teaching"
                    :key="r.id"
                    :href="'/rooms?admin=1&room=' + r.id"
                    >{{ r.data.name }} · {{ labels[r.state] }}</a
                >
                <h3>غرف التعلم</h3>
                <p v-if="!detail.learning.length">لا توجد عضويات.</p>
                <a
                    v-for="r in detail.learning"
                    :key="r.id"
                    :href="'/rooms?admin=1&room=' + r.id"
                    >{{ r.data.name }} · {{ labels[r.state] }}</a
                >
                <form
                    v-if="!detail.user.is_admin"
                    @submit.prevent="save"
                    class="admin-decision"
                >
                    <h3>إجراء إداري</h3>
                    <label
                        >الإجراء<select v-model="action">
                            <option
                                v-for="a in [
                                    'warn',
                                    'restrict',
                                    'suspend',
                                    'activate',
                                    'deletion_request',
                                ]"
                                :key="a"
                                :value="a"
                            >
                                {{ accountLabels[a] }}
                            </option>
                        </select></label
                    ><label
                        >السبب<textarea
                            v-model.trim="reason"
                            minlength="3"
                            maxlength="1000"
                            required
                        />
                    </label>
                    <p v-if="action === 'suspend'">
                        تتوقف غرف الإشراف وتحفظ البيانات. لا تستأنف تلقائياً بعد
                        التفعيل.
                    </p>
                    <button class="primary" :disabled="busy">
                        اعتماد الإجراء
                    </button>
                </form>
                <h3>سجل الإجراءات</h3>
                <p v-if="!detail.history.length">لا إجراءات سابقة.</p>
                <div
                    v-for="h in detail.history"
                    :key="h.id"
                    class="account-line"
                >
                    <div>
                        <b>{{ accountLabels[h.action] || h.action }}</b>
                        <p>{{ h.reason }}</p>
                        <small
                            >{{ date(h.created_at) }} · {{ h.previous }} ←
                            {{ h.next }} · #{{ h.actor_id }}</small
                        >
                    </div>
                </div>
            </article>
        </template>
    </section>
</template>
<style scoped>
.admin-operations {
    display: grid;
    gap: 16px;
    margin-block: 16px;
}
.admin-tabs {
    flex-wrap: wrap;
}
.admin-tabs button[aria-pressed="true"] {
    background: #073b78;
    color: white;
}
.admin-metrics {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr));
    gap: 10px;
    margin-block: 12px;
}
.admin-metrics > div {
    border: 1px solid #dce4ef;
    border-radius: 12px;
    padding: 12px;
    display: grid;
    gap: 6px;
    overflow-wrap: anywhere;
}
.admin-metrics strong {
    font-size: 24px;
    color: #073b78;
}
.account-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 0;
    border-bottom: 1px solid #dce4ef;
    flex-wrap: wrap;
    overflow-wrap: anywhere;
}
.account-detail,
.admin-decision {
    display: grid;
    gap: 10px;
}
.account-detail a {
    color: #073b78;
}
.admin-operations button {
    min-height: 44px;
}
.admin-operations label {
    min-width: 120px;
}
.admin-operations form {
    flex-wrap: wrap;
}
</style>
