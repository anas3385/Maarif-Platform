<script setup lang="ts">
import { computed, ref, onMounted, defineAsyncComponent } from "vue";
import {
    Bell,
    BookOpen,
    Users,
    Plus,
    ChevronLeft,
    Code,
    Calculator,
    ArrowRight,
} from "@lucide/vue";
import { Head } from "@inertiajs/vue3";
import {
    api,
    pick,
    duration,
    date,
    labels,
    type Proposal,
    type Hub,
    type Detail,
    type Preview,
    type Member,
    type Invitation,
    type Data,
} from "./rooms";
import ProposalForm from "./ProposalForm.vue";
import PlanSummary from "./PlanSummary.vue";
import RoomQuality from "./admin/RoomQuality.vue";
import GeneralReport from "./communication/GeneralReport.vue";
import "./rooms.css";
defineProps<{ invited?: boolean }>();
const query = new URLSearchParams(location.search),
    admin = query.has("admin");
const tabs: Data = admin
    ? {
          requests: "الطلبات",
          all: "الغرف",
          reports: "البلاغات",
          teachers: "المشرفون",
          joins: "العضويات",
      }
    : {
          learn: "أتعلّم",
          teach: "أشرف",
          requests: "طلباتي",
          joins: "طلبات الانضمام",
          invite: "الدعوات",
          inbox: "الرسائل",
      };
const AlertPreferences = defineAsyncComponent(
    () => import("./communication/AlertPreferences.vue"),
);
const Reports = defineAsyncComponent(
    () => import("./communication/Reports.vue"),
);
const tab = ref(
    admin
        ? "requests"
        : query.has("invite")
          ? "invite"
          : query.has("inbox")
            ? "inbox"
            : "learn",
);
const Communications = defineAsyncComponent(
    () => import("./communication/RoomCommunication.vue"),
);
const communicationRoom = Number(query.get("room"));
const communicationLearner = Number(query.get("learner")) || undefined;
const RoomFollowup = defineAsyncComponent(
    () => import("./followup/RoomFollowup.vue"),
);
const Curriculum = defineAsyncComponent(
    () => import("./followup/Curriculum.vue"),
);
const Course = defineAsyncComponent(() => import("./learning/Course.vue"));
const roomTabs: Data = {
    main: "الرئيسية",
    plan: "الخطة",
    tasks: "التطبيقات",
    followup: "المتابعة",
    curriculum: "المصادر",
    messages: "مراسلة",
    announcements: "الإعلانات",
    members: "الأعضاء",
    invites: "الدعوات",
    settings: "الإعدادات",
    history: "السجل",
};
const hub = ref<Hub>(),
    detail = ref<Detail>(),
    edit = ref<Proposal>(),
    preview = ref<Preview>();
const room = computed(() => detail.value?.room),
    owner = computed(() => !admin && room.value?.owner_id === hub.value?.uid);
const staff = computed(() => admin || owner.value);
const ownMembership = computed(() =>
    hub.value?.joins.find((j) => j.room_id === room.value?.id),
);
const search = ref(""),
    filter = ref(""),
    sort = ref(false),
    sub = ref("main"),
    memberQuery = ref(""),
    memberState = ref("");
const notes = ref<Record<number, string>>({});
const internalNotes = ref<Record<number, string>>({});
const reason = ref(""),
    resume = ref(""),
    email = ref(""),
    code = ref(""),
    qr = ref(""),
    issued = ref(""),
    notice = ref(""),
    error = ref(""),
    busy = ref(false);
const options = ref({
    intro: "",
    icon: "book",
    color: "blue",
    privacy: "link",
    alerts: true,
    visible: false,
});
const cover = ref<File>();
const capacity = ref<Record<number, number>>({});
const rooms = computed(() =>
    pick(hub.value?.rooms || [], search.value).filter(
        (r) =>
            (admin ||
                (r.owner_id === hub.value?.uid) === (tab.value === "teach")) &&
            (!filter.value || r.state === filter.value),
    ),
);
const teachers = computed(() =>
    Array.from(new Map(rooms.value.map((r) => [r.owner_id, r.owner])).values()),
);
const requests = computed(() => {
    const list = pick(hub.value?.requests || [], search.value).filter(
        (p) => !filter.value || p.state === filter.value,
    );
    return sort.value ? list.reverse() : list;
});
const index = computed(() =>
    rooms.value.findIndex((r) => r.id === room.value?.id),
);
const members = computed(() =>
    pick(detail.value?.members || [], memberQuery.value).filter(
        (m) => !memberState.value || m.state === memberState.value,
    ),
);
const icons: Record<string, typeof BookOpen> = {
    book: BookOpen,
    code: Code,
    math: Calculator,
};
const suffix = admin ? "?admin=1" : "";
const url = (id: number) => "/rooms/" + id;
async function refresh() {
    hub.value = await api<Hub>(suffix);
    for (const p of hub.value.requests)
        capacity.value[p.id] = Number(p.data.capacity);
}
function clear() {
    error.value = "";
    notice.value = "";
    reason.value = "";
    resume.value = "";
    email.value = "";
    memberQuery.value = "";
    memberState.value = "";
    issued.value = "";
    qr.value = "";
}
async function run(task: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    notice.value = "";
    try {
        await task();
    } catch (e) {
        error.value = (e as Error).message || "تحقّق من الاتصال";
    } finally {
        busy.value = false;
    }
}
function select(k: string) {
    clear();
    tab.value = k;
    search.value = "";
    filter.value = "";
    preview.value = undefined;
    detail.value = undefined;
    edit.value = undefined;
}
function back() {
    detail.value = undefined;
    edit.value = undefined;
    clear();
    window.scrollTo(0, 0);
}
async function open(id: number, stay = false) {
    const result = await api<Detail>(url(id) + suffix);
    detail.value = result;
    if (!stay) {
        sub.value = "main";
        clear();
        window.scrollTo(0, 0);
    }
    options.value = {
        intro: "",
        icon: "book",
        color: "blue",
        privacy: "link",
        visible: false,
        alerts: true,
        ...result.room.settings,
    };
    cover.value = undefined;
}
function create(id?: number) {
    run(async () => {
        edit.value = await api<Proposal>("/proposals", { room: id });
        detail.value = undefined;
        window.scrollTo(0, 0);
    });
}
function done() {
    select("requests");
    run(async () => {
        await refresh();
        notice.value = "تم تحديث طلباتك";
        window.scrollTo(0, 0);
    });
}
function decision(p: Proposal, state: string) {
    if (!confirm("تأكيد القرار؟")) return;
    run(async () => {
        await api("/proposals/" + p.id + "/decision", {
            state,
            capacity: state === "approved" ? capacity.value[p.id] : null,
            reason: notes.value[p.id],
            internal: internalNotes.value[p.id],
        });
        await refresh();
        clear();
        delete notes.value[p.id];
        delete internalNotes.value[p.id];
        notice.value = "سُجّل القرار";
    });
}
async function mutate(path: string, d: object) {
    await api(path, d);
    await refresh();
    if (room.value) await open(room.value.id, true);
    notice.value = "تم حفظ التغيير";
}
function saveSettings() {
    run(async () => {
        const f = new FormData();
        for (const [k, v] of Object.entries(options.value))
            f.append(k, typeof v === "boolean" ? String(+v) : v);
        if (cover.value) f.append("cover", cover.value);
        await mutate(url(room.value!.id) + "/settings", f);
        sub.value = "main";
        window.scrollTo(0, 0);
    });
}
function change(state: string) {
    if (!confirm("تأكيد تغيير حالة الغرفة؟")) return;
    run(async () => {
        await mutate(url(room.value!.id) + "/state", {
            state,
            reason: reason.value,
            resume_at: state === "paused" ? resume.value : null,
        });
        reason.value = "";
        resume.value = "";
    });
}
function updateMember(m: Member, state: string) {
    const why = state === "removed" ? prompt("سبب الإزالة") : "";
    if (state === "removed" ? !why : !confirm("تأكيد الإجراء؟")) return;
    run(async () => {
        if (state === "left") select("learn");
        await mutate(url(m.room_id) + "/members/" + m.id, {
            state,
            reason: why,
        });
    });
}
function check(token: string, join = false) {
    run(async () => {
        preview.value = undefined;
        const res = await api<Preview>("/enter", {
            code: token,
            join,
            confirmed: join,
        });
        if (join) {
            select(res.direct ? "learn" : "joins");
            await refresh();
            notice.value = "تم تسجيل طلبك أو عضويتك";
        } else preview.value = res;
    });
}
const link = computed(() => location.origin + "/join?invite=" + issued.value);
const message = computed(() => {
    const r = room.value!;
    return [
        "أدعوك إلى " + r.data.name,
        "المشرف " + r.owner.name,
        r.data.goal,
        duration(r.data),
        r.data.hours + " ساعات أسبوعياً",
        link.value,
    ].join("\n");
});
async function showInvite(value: string) {
    issued.value = value;
    qr.value = await (
        await import("qrcode")
    ).toDataURL(link.value, { width: 300, margin: 2 });
}
function issue(i?: Invitation, revoke = false) {
    if (i && !confirm(revoke ? "إلغاء الدعوة؟" : "إصدار دعوة بديلة؟")) return;
    run(async () => {
        const d = await api<{ code?: string }>(
            url(room.value!.id) + "/invite",
            { email: email.value, previous: i?.id, revoke },
        );
        email.value = "";
        issued.value = "";
        await open(room.value!.id, true);
        if (d.code) await showInvite(d.code);
        notice.value = revoke ? "ألغيت الدعوة" : "صدرت الدعوة";
    });
}
const nativeShare = typeof navigator.share === "function";
async function navigatorShare() {
    try {
        await navigator.share({ text: message.value });
    } catch {
        notice.value = "لم تتم المشاركة";
    }
}
async function copy(value: string) {
    try {
        await navigator.clipboard.writeText(value);
        notice.value = "تم النسخ";
    } catch {
        error.value = "انسخ النص مباشرة من الحقل";
    }
}
onMounted(() =>
    run(async () => {
        await refresh();
        const channel = query.get("channel");
        if (
            admin &&
            Number.isSafeInteger(communicationRoom) &&
            communicationRoom > 0
        ) {
            select("all");
            await open(communicationRoom);
        }
        if (
            !admin &&
            Number.isSafeInteger(communicationRoom) &&
            communicationRoom > 0 &&
            (channel === "messages" ||
                channel === "announcements" ||
                channel === "followup" ||
                channel === "tasks")
        ) {
            await open(communicationRoom);
            sub.value = channel;
        }
    }),
);
</script>
<template>
    <Head :title="admin ? 'إدارة الغرف | نبراس' : 'غرفي | نبراس'" />
    <main class="wrap hub" :aria-busy="busy">
        <div v-if="busy || error || notice" class="feedback" aria-live="polite">
            <span v-if="busy">جارٍ التحديث…</span>
            <p v-else-if="error" role="alert">
                {{ error }}
                <button
                    @click="
                        error = '';
                        run(refresh);
                    "
                >
                    تحديث
                </button>
            </p>
            <span v-else>{{ notice }}</span>
            <button
                v-if="!busy"
                @click="
                    notice = '';
                    error = '';
                "
            >
                إغلاق
            </button>
        </div>
        <template v-if="hub">
            <header class="row heading">
                <button v-if="detail" @click="back"><ArrowRight />عودة</button>
                <h1>
                    {{
                        edit
                            ? "طلب غرفة"
                            : detail
                              ? admin
                                  ? "معاينة إدارية"
                                  : detail.room.data.name
                              : admin
                                ? "إدارة الغرف"
                                : "غرفي"
                    }}
                </h1>
                <button
                    v-if="!detail && !edit"
                    aria-label="الإشعارات"
                    @click="select('alerts')"
                >
                    <Bell />{{ hub.alerts.filter((a) => !a.read_at).length }}
                </button>
            </header>
            <ProposalForm v-if="edit" :proposal="edit" @done="done" />
            <template v-else-if="!detail">
                <div v-if="admin" class="stats">
                    <span
                        v-for="s in ['active', 'paused', 'completed', 'closed']"
                        :key="s"
                        ><b>{{
                            hub.rooms.filter((r) => r.state === s).length
                        }}</b>
                        {{ labels[s] }}</span
                    ><span
                        >تحتاج مراجعة
                        <b>{{
                            hub.requests.filter((p) => p.state === "pending")
                                .length
                        }}</b></span
                    >
                </div>
                <div class="row pills">
                    <button
                        v-for="(label, k) in tabs"
                        :key="k"
                        :aria-pressed="tab === k"
                        @click="select(k)"
                    >
                        {{ label }}
                    </button>
                </div>
                <div
                    v-if="
                        !admin &&
                        !['alerts', 'invite', 'inbox', 'reports'].includes(tab)
                    "
                    class="row"
                >
                    <button class="primary" @click="create()">
                        <Plus />طلب غرفة مجانية</button
                    ><button @click="select('invite')">انضم برمز</button>
                </div>
                <div
                    v-if="
                        !['alerts', 'invite', 'inbox', 'reports'].includes(tab)
                    "
                    class="tools"
                >
                    <input
                        v-model="search"
                        type="search"
                        aria-label="بحث"
                        placeholder="بحث…"
                    />
                    <select
                        v-if="!['joins', 'teachers'].includes(tab)"
                        v-model="filter"
                        aria-label="الحالة"
                    >
                        <option value="">كل الحالات</option>
                        <option
                            v-for="s in tab === 'requests'
                                ? [
                                      'pending',
                                      'approved',
                                      'changes',
                                      'rejected',
                                      'cancelled',
                                      ...(admin ? [] : ['draft']),
                                  ]
                                : [
                                      'setup',
                                      'active',
                                      'paused',
                                      'completed',
                                      'closed',
                                  ]"
                            :key="s"
                            :value="s"
                        >
                            {{ labels[s] }}
                        </option>
                    </select>
                    <button v-if="tab === 'requests'" @click="sort = !sort">
                        {{ sort ? "الأقدم" : "الأحدث" }}
                    </button>
                </div>
                <template v-if="tab === 'requests'">
                    <p v-if="!requests.length">لا توجد طلبات مطابقة.</p>
                    <details
                        v-for="p in requests"
                        :key="p.id"
                        class="card"
                        name="request"
                    >
                        <summary>
                            <b>{{ p.data.name || "طلب جديد" }} · {{ p.id }}</b
                            ><span>{{ labels[p.state] }}</span>
                        </summary>
                        <p>
                            {{ p.user.name }} · <bdi>{{ p.user.email }}</bdi> ·
                            {{ date(p.updated_at) }}
                        </p>
                        <p v-if="p.room_id">تعديل الغرفة رقم {{ p.room_id }}</p>
                        <PlanSummary :data="p.data" />
                        <div
                            v-for="e in hub.history[p.id]"
                            :key="e.id"
                            class="line"
                        >
                            {{ date(e.created_at) }} · {{ labels[e.action] }}
                            {{ e.reason }}
                            <p v-if="admin">{{ e.internal }}</p>
                        </div>
                        <div
                            v-if="admin && p.state === 'pending'"
                            class="stack"
                        >
                            <label
                                >السعة المعتمدة<input
                                    v-model="capacity[p.id]"
                                    type="number"
                                    min="1"
                            /></label>
                            <label
                                >رسالة للمشرف<textarea
                                    v-model="notes[p.id]"
                                /></label
                            ><label
                                >ملاحظة داخلية<textarea
                                    v-model="internalNotes[p.id]"
                                />
                            </label>
                            <div class="row">
                                <button
                                    class="primary"
                                    @click="decision(p, 'approved')"
                                >
                                    اعتماد</button
                                ><button @click="decision(p, 'changes')">
                                    طلب تعديل</button
                                ><button @click="decision(p, 'rejected')">
                                    رفض
                                </button>
                            </div>
                        </div>
                        <div v-if="!admin" class="row">
                            <button
                                v-if="['draft', 'changes'].includes(p.state)"
                                class="primary"
                                @click="edit = p"
                            >
                                متابعة التعديل</button
                            ><button
                                v-if="
                                    ['draft', 'changes', 'pending'].includes(
                                        p.state,
                                    )
                                "
                                @click="decision(p, 'cancelled')"
                            >
                                إلغاء الطلب
                            </button>
                        </div>
                    </details>
                </template>
                <template v-else-if="tab === 'invite'">
                    <form class="card" @submit.prevent="check(code)">
                        <h2>الانضمام إلى غرفة</h2>
                        <label
                            >رمز الدعوة<input
                                v-model="code"
                                dir="ltr"
                                required /></label
                        ><button class="primary">عرض التفاصيل</button>
                        <button v-if="invited" type="button" @click="check('')">
                            مراجعة الدعوة المحفوظة
                        </button>
                        <button
                            v-for="i in hub.inbox"
                            :key="i.id"
                            type="button"
                            @click="check(i.code!)"
                        >
                            دعوة بريدية للغرفة {{ i.room }}
                        </button>
                    </form>
                    <article v-if="preview" class="card">
                        <h2>{{ preview.data.name }}</h2>
                        <p>
                            المشرف {{ preview.teacher }} ·
                            {{ labels[preview.state] }}
                        </p>
                        <PlanSummary :data="preview.data" />
                        <strong v-if="preview.full">اكتملت السعة</strong
                        ><button
                            v-else-if="preview.state === 'active'"
                            class="primary"
                            @click="check(preview.code, true)"
                        >
                            {{
                                preview.direct
                                    ? "تأكيد الانضمام"
                                    : "طلب الانضمام"
                            }}
                        </button>
                    </article>
                </template>
                <template v-else-if="tab === 'joins'"
                    ><p v-if="!hub.joins.length">لم تسجّل طلبات بعد.</p>
                    <div
                        v-for="j in pick(hub.joins, search)"
                        :key="j.id"
                        class="row card"
                    >
                        <b>{{ j.title }}</b>{{ j.user?.name }} ·
                        {{ labels[j.state]
                        }}<button
                            v-if="!admin && j.state === 'pending'"
                            @click="updateMember(j, 'cancelled')"
                        >
                            سحب الطلب
                        </button>
                    </div></template
                >
                <template v-else-if="tab === 'inbox'">
                    <section class="card">
                        <h2>رسائل الغرف</h2>
                        <p v-if="!hub.rooms.length">
                            ستظهر المحادثات بعد الانضمام إلى غرفة أو إنشاء غرفة.
                        </p>
                        <button
                            v-for="item in hub.rooms"
                            :key="item.id"
                            @click="
                                run(async () => {
                                    await open(item.id);
                                    sub = 'messages';
                                })
                            "
                        >
                            {{ item.data.name }}
                        </button>
                    </section>
                </template>
                <Reports v-else-if="tab === 'reports'" />
                <template v-else-if="tab === 'alerts'"
                    ><h2>الإشعارات</h2>
                    <AlertPreferences v-if="!admin" />
                    <button
                        v-if="hub.alerts.length"
                        @click="run(() => mutate('/read', {}))"
                    >
                        تعليم الكل كمقروء
                    </button>
                    <p v-else>لا توجد إشعارات بعد.</p>
                    <div v-for="a in hub.alerts" :key="a.id" class="line">
                        {{ a.read_at ? "" : "● " }}{{ a.message }} ·
                        {{ date(a.created_at) }}
                        <a v-if="a.link" :href="a.link">فتح الإشعار</a>
                    </div></template
                >
                <template v-else-if="tab === 'teachers'"
                    ><div v-for="t in teachers" :key="t.id" class="row card">
                        <b>{{ t.name }}</b><button
                            v-for="r in rooms.filter(
                                (x) => x.owner_id === t.id,
                            )"
                            :key="r.id"
                            @click="run(() => open(r.id))"
                        >
                            {{ r.data.name }}
                        </button>
                    </div></template
                >
                <template v-else
                    ><p v-if="!rooms.length" class="card">
                        لا توجد غرف هنا بعد.
                    </p>
                    <section class="roomList">
                        <article v-for="r in rooms" :key="r.id" class="card">
                            <div class="banner" :class="r.settings?.color">
                                <img
                                    v-if="r.photo"
                                    :src="'/hub/cover/' + r.id"
                                    alt=""
                                /><component
                                    :is="icons[r.settings?.icon || 'book']"
                                />{{ r.data.subject }}
                            </div>
                            <h2>{{ r.data.name }}</h2>
                            <p>
                                {{ r.owner.name }} · {{ labels[r.state] }}
                                {{ r.closing ? "· طلب إغلاق" : "" }}
                            </p>
                            <span>{{ duration(r.data) }}</span>
                            <div class="row">
                                <span
                                    ><Users /> {{ r.occupied }} /
                                    {{ r.capacity }}</span
                                ><button
                                    class="outlineBtn"
                                    @click="run(() => open(r.id))"
                                >
                                    {{ admin ? "معاينة" : "فتح الغرفة"
                                    }}<ChevronLeft />
                                </button>
                            </div>
                        </article></section
                ></template>
            </template>
            <template v-else-if="room">
                <div v-if="admin" class="row">
                    <button
                        :disabled="index <= 0"
                        @click="run(() => open(rooms[index - 1].id))"
                    >
                        السابقة</button
                    ><b>{{ room.data.name }}</b
                    ><button
                        :disabled="index < 0 || index >= rooms.length - 1"
                        @click="run(() => open(rooms[index + 1].id))"
                    >
                        التالية
                    </button>
                </div>
                <div class="banner" :class="room.settings?.color">
                    <img
                        v-if="room.photo"
                        :src="'/hub/cover/' + room.id + '?v=' + room.updated_at"
                        alt=""
                    /><component :is="icons[room.settings?.icon || 'book']" />{{
                        room.data.subject
                    }}
                    · {{ room.owner.name }} · {{ labels[room.state] }}
                </div>
                <div class="stats">
                    <span
                        >الأعضاء <b>{{ room.occupied }}</b></span
                    ><span
                        >المتاح <b>{{ room.capacity - room.occupied }}</b></span
                    ><span v-if="staff"
                        >الطلبات
                        <b>{{
                            detail.members.filter((m) => m.state === "pending")
                                .length
                        }}</b></span
                    >
                </div>
                <div class="row pills">
                    <template v-for="(title, k) in roomTabs" :key="k"
                        ><button
                            v-if="
                                ['main', 'plan', 'members'].includes(k) ||
                                (!admin &&
                                    [
                                        'tasks',
                                        'followup',
                                        'messages',
                                        'announcements',
                                    ].includes(k)) ||
                                owner ||
                                (admin && k === 'history')
                            "
                            :aria-pressed="sub === k"
                            @click="sub = k"
                        >
                            {{ title }}
                        </button></template
                    >
                </div>
                <article v-if="sub === 'main'" class="card">
                    <h2>{{ room.data.goal }}</h2>
                    <p>{{ room.data.summary }}</p>
                    <strong>{{
                        room.settings?.intro || "بانتظار نشر المقدمة"
                    }}</strong><span
                        >{{ duration(room.data) }} · {{ room.data.hours }} ساعات
                        أسبوعياً</span
                    >
                    <p v-if="room.resume_at">
                        العودة المتوقعة {{ room.resume_at }}
                    </p>
                    <button
                        v-if="owner && room.state === 'setup' && !room.settings"
                        class="primary"
                        @click="sub = 'settings'"
                    >
                        تجهيز المقدمة
                    </button>
                    <template
                        v-if="
                            owner &&
                            !['completed', 'closed'].includes(room.state)
                        "
                    >
                        <button
                            v-if="room.state !== 'active' && room.settings"
                            class="primary"
                            @click="change('active')"
                        >
                            {{
                                room.state === "setup"
                                    ? "نشر المقدمة وتفعيل الغرفة"
                                    : "استئناف النشاط"
                            }}
                        </button>
                        <button
                            v-if="room.state === 'active'"
                            class="primary"
                            @click="sub = 'invites'"
                        >
                            دعوة الأعضاء
                        </button>
                        <details>
                            <summary>إدارة الحالة</summary>
                            <label>السبب<input v-model="reason" /></label>
                            <label v-if="room.state === 'active'"
                                >العودة المتوقعة (اختياري)<input
                                    v-model="resume"
                                    type="date"
                            /></label>
                            <div class="row">
                                <button
                                    v-if="room.state === 'active'"
                                    @click="change('paused')"
                                >
                                    إيقاف مؤقت</button
                                ><button
                                    v-if="room.state !== 'setup'"
                                    @click="change('completed')"
                                >
                                    إتمام المادة</button
                                ><button
                                    v-if="!room.closing"
                                    @click="change('requestClose')"
                                >
                                    طلب إغلاق
                                </button>
                            </div>
                        </details>
                    </template>
                    <template v-if="admin"
                        ><label>سبب القرار<input v-model="reason" /></label
                        ><button
                            class="outlineBtn"
                            @click="
                                change(
                                    room.state === 'closed'
                                        ? 'reopen'
                                        : 'closed',
                                )
                            "
                        >
                            {{
                                room.state === "closed"
                                    ? "إعادة فتح"
                                    : "إغلاق الغرفة"
                            }}
                        </button></template
                    >
                    <button
                        v-if="
                            !staff && ownMembership && room.state !== 'closed'
                        "
                        @click="updateMember(ownMembership, 'left')"
                    >
                        مغادرة الغرفة
                    </button>
                </article>
                <GeneralReport
                    v-if="!admin && sub === 'main'"
                    :room-id="room.id"
                    type="room"
                />
                <GeneralReport
                    v-if="!staff && sub === 'main'"
                    :room-id="room.id"
                    type="user"
                    :target="room.owner_id"
                />
                <RoomQuality
                    v-if="admin && sub === 'main'"
                    :key="room.id"
                    :room-id="room.id"
                />
                <details v-if="sub === 'plan'" class="card">
                    <summary>بيانات الغرفة والضوابط</summary>
                    <PlanSummary :data="room.data" /><button
                        v-if="owner && room.state !== 'closed'"
                        @click="create(room.id)"
                    >
                        طلب تعديل البيانات والضوابط
                    </button>
                </details>
                <Course
                    v-if="!admin && (sub === 'plan' || sub === 'tasks')"
                    :key="room.id + sub"
                    :room-id="room.id"
                    :owner="owner"
                    :tasks="sub === 'tasks'"
                    :uid="hub.uid"
                />
                <Curriculum
                    v-if="owner && sub === 'curriculum'"
                    :key="room.id"
                    :room-id="room.id"
                />
                <RoomFollowup
                    v-if="!admin && sub === 'followup'"
                    :key="room.id"
                    :room-id="room.id"
                />
                <Communications
                    v-if="
                        !admin &&
                        (sub === 'messages' || sub === 'announcements')
                    "
                    :key="room.id + sub"
                    :room-id="room.id"
                    :channel="sub"
                    :uid="hub.uid"
                    :initial-learner="
                        room.id === communicationRoom && sub === 'messages'
                            ? communicationLearner
                            : undefined
                    "
                />
                <template v-if="sub === 'members'"
                    ><div class="tools">
                        <input
                            v-model="memberQuery"
                            type="search"
                            placeholder="بحث عن عضو"
                        /><select v-if="staff" v-model="memberState">
                            <option value="">الجميع</option>
                            <option
                                v-for="s in [
                                    'active',
                                    'pending',
                                    'rejected',
                                    'left',
                                    'removed',
                                    'cancelled',
                                ]"
                                :key="s"
                                :value="s"
                            >
                                {{ labels[s] }}
                            </option>
                        </select>
                    </div>
                    <p v-if="!staff && !room.settings?.visible">
                        قائمة الأعضاء خاصة.
                    </p>
                    <p v-else-if="!members.length">لا أعضاء مطابقين</p>
                    <article v-for="m in members" :key="m.id" class="card">
                        <b>{{ m.user?.name || m.name }}</b>
                        <template v-if="staff"
                            ><span
                                >{{ labels[m.state] }} ·
                                {{ date(m.updated_at) }}</span
                            >
                            <details>
                                <summary>ملف العضو</summary>
                                <p>
                                    {{ room.data.subject }} ·
                                    {{ room.data.level }}
                                </p>
                                <p>تاريخ الانضمام {{ date(m.joined_at) }}</p>
                            </details>
                            <div
                                v-if="
                                    owner &&
                                    room.state === 'active' &&
                                    m.state === 'pending'
                                "
                                class="row"
                            >
                                <button
                                    class="primary"
                                    @click="updateMember(m, 'active')"
                                >
                                    قبول</button
                                ><button @click="updateMember(m, 'rejected')">
                                    رفض
                                </button>
                            </div>
                            <button
                                v-if="
                                    owner &&
                                    m.state === 'active' &&
                                    room.state !== 'closed'
                                "
                                @click="updateMember(m, 'removed')"
                            >
                                إزالة العضو
                            </button></template
                        >
                    </article>
                </template>
                <template v-if="sub === 'settings' && owner">
                    <form
                        v-if="!['closed', 'completed'].includes(room.state)"
                        class="card editor"
                        @submit.prevent="saveSettings"
                    >
                        <label
                            >المقدمة الترحيبية<textarea
                                v-model="options.intro"
                                required
                                maxlength="1500"
                            />
                        </label>
                        <label
                            >غلاف الغرفة<input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                @change="
                                    cover = ($event.target as HTMLInputElement)
                                        .files?.[0]
                                "
                        /></label>
                        <div class="formGrid">
                            <label
                                >الأيقونة<select v-model="options.icon">
                                    <option value="book">كتاب</option>
                                    <option value="code">برمجة</option>
                                    <option value="math">حساب</option>
                                </select></label
                            >
                            <label
                                >اللون<select v-model="options.color">
                                    <option value="blue">أزرق</option>
                                    <option value="navy">كحلي</option>
                                    <option value="teal">بترولي</option>
                                </select></label
                            >
                        </div>
                        <label
                            >الانضمام<select v-model="options.privacy">
                                <option value="link">
                                    رابط ورمز بموافقة أو دعوة شخصية
                                </option>
                                <option value="private">
                                    دعوات بريدية فقط (إلغاء الروابط)
                                </option>
                            </select></label
                        >
                        <label
                            ><input v-model="options.visible" type="checkbox" />
                            عرض الأسماء للزملاء</label
                        ><label
                            ><input v-model="options.alerts" type="checkbox" />
                            تنبيهات طلبات الانضمام</label
                        >
                        <button class="primary" :disabled="busy">
                            حفظ الإعدادات
                        </button>
                    </form>
                    <p v-else>الإعدادات للقراءة فقط</p></template
                >
                <template v-if="sub === 'invites' && owner">
                    <form
                        v-if="room.state === 'active'"
                        class="card"
                        @submit.prevent="issue()"
                    >
                        <label
                            >البريد الإلكتروني
                            {{
                                room.settings?.privacy === "link"
                                    ? "(اختياري)"
                                    : ""
                            }}<input
                                v-model="email"
                                type="email"
                                :required="room.settings?.privacy === 'private'"
                                dir="ltr" /></label
                        ><button class="primary" :disabled="busy">
                            {{
                                email || room.settings?.privacy === "private"
                                    ? "إرسال دعوة بريدية"
                                    : "إنشاء رابط ورمز"
                            }}
                        </button>
                    </form>
                    <p v-else>الدعوات متوقفة حتى تنشيط الغرفة.</p>
                    <article
                        v-if="issued && room.state === 'active'"
                        class="card"
                    >
                        <bdi>{{ issued }}</bdi><input
                            readonly
                            aria-label="رابط الدعوة"
                            dir="ltr"
                            :value="link"
                        />
                        <div class="row">
                            <button @click="copy(issued)">نسخ الرمز</button
                            ><button @click="copy(link)">نسخ الرابط</button
                            ><a
                                :href="
                                    'https://wa.me/?text=' +
                                    encodeURIComponent(message)
                                "
                                target="_blank"
                                rel="noopener noreferrer"
                                >واتساب</a
                            ><button
                                v-if="nativeShare"
                                @click="navigatorShare()"
                            >
                                مشاركة
                            </button>
                        </div>
                        <img
                            :src="qr"
                            width="160"
                            alt="رمز الاستجابة السريعة"
                        /><a :href="qr" download="nebras.png">تنزيل QR</a>
                    </article>
                    <article
                        v-for="i in detail.invites"
                        :key="i.id"
                        class="card"
                    >
                        <bdi>{{ i.email || "رابط عام بموافقة" }}</bdi><span
                            >{{
                                i.state === "open" && !i.code
                                    ? "منتهية"
                                    : labels[i.state]
                            }}
                            · {{ date(i.created_at) }} ←
                            {{ date(i.expires_at) }}</span
                        >
                        <div v-if="room.state === 'active'" class="row">
                            <button v-if="i.code" @click="showInvite(i.code)">
                                عرض الرابط</button
                            ><button v-if="i.code" @click="issue(i, true)">
                                إلغاء الدعوة</button
                            ><button
                                v-if="i.state !== 'used'"
                                @click="issue(i)"
                            >
                                إعادة إصدار
                            </button>
                        </div>
                    </article>
                </template>
                <template v-if="sub === 'history' && staff"
                    ><div v-for="e in detail.events" :key="e.id" class="line">
                        {{ date(e.created_at) }} · {{ labels[e.action] }}
                        {{ e.reason }}
                        <span v-if="e.target_id">#{{ e.target_id }}</span>
                        {{ e.internal }}
                    </div></template
                >
            </template>
        </template>
    </main>
</template>
