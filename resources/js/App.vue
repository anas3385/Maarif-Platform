<script setup lang="ts">
import Rooms from "./Rooms.vue";
import Operations from "./admin/Operations.vue";
import TodayFollowup from "./followup/Today.vue";
import { Head, Link, useForm, usePage, router } from "@inertiajs/vue3";
import { ref, watch, computed } from "vue";
import {
    BookOpen,
    ArrowLeft,
    Mail,
    ShieldCheck,
    Check,
    UserRound,
    Sun,
    MessageSquare,
    Layers,
    LogOut,
    Users,
    GraduationCap,
    Clock,
    ChevronDown,
    Target,
    Send,
} from "@lucide/vue";
import {
    DialogRoot,
    DialogContent,
    DialogOverlay,
    DialogTitle,
    DialogDescription,
    DialogClose,
    DialogPortal,
} from "reka-ui";
import { actions, days, progress } from "./options";
interface Profile {
    intent: string;
    goal: string;
    hours: number;
    weekly: boolean;
    specialty: string;
    days: number[];
}
const p = defineProps<{
    member?: {
        id: number;
        name: string;
        email: string;
        is_admin: boolean;
        preferences?: Profile;
        avatar?: string;
    };
    email?: string;
    token?: string;
    invited?: boolean;
    status?: string;
    total?: number;
    verified?: number;
    count?: number;
    inquiries?: {
        id: string;
        email: string;
        message: string;
        category: string;
        reference: string;
    }[];
}>();
const { history, location } = window;
const mode = usePage().component;
const pref = p.member?.preferences;
const form = useForm({
    email: p.email || p.member?.email || "",
    name: p.member?.name || "",
    password: "",
    password_confirmation: "",
    token: p.token || "",
    category: "question",
    reference: "",
    message: "",
    intent: pref?.intent || "later",
    goal: pref?.goal || "",
    specialty: pref?.specialty || "",
    hours: pref?.hours ?? 3,
    weekly: pref?.weekly ?? true,
    days: pref?.days || ([] as number[]),
    photo: null as File | null,
    code: "",
});
const policy = ref(location.hash.slice(1));
const drawer = ref("");
const categories: Record<string, string> = {
    question: "استفسار",
    technical: "مشكلة تقنية",
    request: "متابعة طلب",
    idea: "اقتراح",
    report: "بلاغ",
};
const otherErrors = computed(() =>
    Object.fromEntries(
        Object.entries(form.errors).filter(
            ([k]) =>
                ![
                    "name",
                    "email",
                    "password",
                    "password_confirmation",
                    "hours",
                    "message",
                    "code",
                    "photo",
                ].includes(k),
        ),
    ),
);
const draftKey = "nebras.goal." + p.member?.id;
function clearDraft() {
    try {
        sessionStorage.removeItem(draftKey);
    } catch {
        /* storage disabled */
    }
}
if (p.member && ["profile", "start"].includes(mode)) {
    try {
        form.goal = sessionStorage.getItem(draftKey) ?? form.goal;
    } catch {
        /* storage disabled */
    }
    watch(
        () => form.goal,
        (goal) => {
            try {
                sessionStorage.setItem(draftKey, goal ?? "");
            } catch {
                /* storage disabled */
            }
        },
    );
}
const logout = () => {
    clearDraft();
    router.post("/logout");
};
const submit = () =>
    form.post(actions[mode][1], {
        onSuccess: () => {
            if (["profile", "start"].includes(mode)) clearDraft();
            form.reset(
                "password",
                "password_confirmation",
                "message",
                "reference",
                "code",
            );
        },
    });
const notify = () => router.post("/admin/send");
const notes: Record<string, string> = {
    rooms: "ستظهر غرفك هنا بعد قبول عضويتك.",
    messages: "ستظهر محادثاتك هنا عند بدء التعلّم.",
    terms: "استخدم حسابك الشخصي، واحترم خصوصية زملائك وحقوق أصحاب المصادر. التسجيل والتعلّم والإشراف مجانية. تخضع الغرف لموافقة الإدارة.",
    privacy:
        "نحفظ بيانات حسابك وأهدافك لتخصيص تجربتك. تصل رسائل التواصل إلى الإدارة. يمكنك طلب تعديل بياناتك أو حذفها عبر صفحة التواصل.",
};
</script>
<template>
    <Head :title="(actions[mode]?.[0] || 'نتعلّم معاً') + ' | نبراس'" />
    <header>
        <div class="wrap bar">
            <Link :href="member ? '/today' : '/'"
                ><img src="/logo.svg" alt="نبراس" class="logo"
            /></Link>
            <nav>
                <Link href="/contact">تواصل معنا</Link>
                <template v-if="member">
                    <Link v-if="member.is_admin" href="/admin">الإدارة</Link>
                    <button aria-label="خروج" @click="logout">
                        <LogOut />
                    </button>
                </template>
                <Link v-else class="outlineBtn" href="/login">الدخول</Link>
            </nav>
        </div>
    </header>
    <main v-if="mode === 'home'" class="wrap">
        <section class="hero">
            <div>
                <small>نبراس للتعلّم التعاوني</small>
                <h1>نتعلّم معاً،<br /><span>ونعلّم بعضنا.</span></h1>
                <p>
                    شارك ما تتقنه مع زملائك، وتعلّم مهارة جديدة في غرفة صغيرة
                    بخطة واضحة ومتابعة شخصية.
                </p>
                <Link class="primary" :href="member ? '/today' : '/join'"
                    >{{ member ? "متابعة" : "ابدأ مجاناً" }} <ArrowLeft
                /></Link>
            </div>
            <div class="art">
                <div class="demo">
                    <div class="bar">
                        <small>مثال على غرفة</small><BookOpen />
                    </div>
                    <h2>أساسيات التصميم</h2>
                    <p>خطّة التعلّم</p>
                    <progress :value="progress(2, 3)" max="100" />
                    <div
                        v-for="(item, i) in [
                            'التوازن البصري',
                            'تنسيق الألوان',
                            'صمّم بطاقتك الأولى',
                        ]"
                        :key="item"
                        class="step"
                    >
                        <Check v-if="i < 2" /><Clock v-else />{{ item }}
                    </div>
                </div>
            </div>
        </section>
        <section class="features">
            <div
                v-for="(item, i) in [
                    'اختر هدفك',
                    'تعلّم مع زملائك',
                    'طبّق ما تعلّمته',
                ]"
                :key="item"
            >
                <component :is="[Target, Users, GraduationCap][i]" />
                <h3>{{ item }}</h3>
            </div>
        </section>
    </main>
    <Rooms v-else-if="mode === 'rooms'" :invited="invited" />
    <main v-else-if="mode === 'today'" class="wrap dash">
        <small>اليوم</small>
        <h1>أهلاً، {{ member?.name }}</h1>
        <section class="gridCards">
            <article class="card dark">
                <Target />
                <h2>هدفي الأسبوعي</h2>
                <p>{{ pref?.goal || "حدّد ما ترغب في تعلّمه" }}</p>
                <strong>{{ pref?.hours }} ساعات للتعلّم</strong
                ><Link href="/profile">تعديل الهدف ←</Link>
            </article>
            <article class="card">
                <BookOpen />
                <h2>
                    {{
                        pref?.intent === "teach"
                            ? "خطتي للتعليم"
                            : "رحلتي التعليمية"
                    }}
                </h2>
                <p>
                    {{
                        invited
                            ? "حفظنا دعوتك. راجع تفاصيلها قبل الانضمام."
                            : pref?.intent === "teach"
                              ? "يمكنك الآن تقديم طلب غرفة تعليمية مجانية."
                              : "لا توجد دروس مجدولة حالياً."
                    }}
                </p>
                <Link
                    class="primary"
                    :href="invited ? '/rooms?invite=1' : '/rooms'"
                    >{{ invited ? "مراجعة الدعوة" : "استعرض غرفك" }}</Link
                >
            </article>
        </section>
        <TodayFollowup />
    </main>
    <main v-else-if="mode === 'admin'" class="wrap dash">
        <small>الإدارة المركزية</small>
        <h1>نظرة عامة</h1>
        <Link class="primary mb-4" href="/rooms?admin=1"
            >إدارة الغرف والطلبات</Link
        >
        <section class="features">
            <div
                v-for="(s, i) in ['الحسابات', 'البريد المؤكّد', 'رسائل التواصل']"
                :key="s"
            >
                {{ s }}<b>{{ [total, verified, count][i] }}</b>
            </div>
        </section>
        <Operations />
        <article class="card">
            <h2>أحدث رسائل التواصل</h2>
            <p v-if="!count">لم تصل رسائل بعد.</p>
            <details v-for="m in inquiries" :key="m.id">
                <summary>
                    {{ categories[m.category] }} · <bdi>{{ m.email }}</bdi>
                </summary>
                <bdi>{{ m.id }} {{ m.reference }}</bdi>
                <p>{{ m.message }}</p>
            </details>
        </article>
    </main>
    <main v-else class="narrow">
        <form class="card" @submit.prevent="submit">
            <div v-if="['login', 'join'].includes(mode)" class="tabs">
                <Link href="/join" :class="{ active: mode === 'join' }"
                    >حساب جديد</Link
                ><Link href="/login" :class="{ active: mode === 'login' }"
                    >تسجيل الدخول</Link
                >
            </div>
            <h1>{{ actions[mode][0] }}</h1>
            <p v-if="invited && ['join', 'start'].includes(mode)">
                دعوتك محفوظة لحين إتاحة الغرف.
            </p>
            <p v-if="status && mode !== 'today'" class="notice" role="status">
                {{
                    mode === "contact"
                        ? "استلمنا رسالتك. رقم المتابعة " + status
                        : ["verification-link-sent", "sent"].includes(status)
                          ? "تحقّق من بريدك الإلكتروني"
                          : status
                }}
            </p>
            <template v-if="['profile', 'start'].includes(mode)">
                <div class="choices">
                    <button
                        v-for="(label, id) in {
                            learn: 'أتعلّم',
                            teach: 'أُعلّم',
                            later: 'أقرر لاحقاً',
                        }"
                        :key="id"
                        type="button"
                        :aria-pressed="form.intent === id"
                        @click="form.intent = String(id)"
                    >
                        {{ label }}
                    </button>
                </div>
                <template v-if="mode === 'profile'">
                    <img
                        v-if="member?.avatar"
                        src="/avatar"
                        class="size-16 rounded-full object-cover"
                        alt="صورتي" />
                    <label
                        >صورة شخصية<input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            @change="
                                form.photo =
                                    ($event.target as HTMLInputElement)
                                        .files?.[0] || null
                            "
                        /><span
                            class="error"
                            role="alert"
                            v-if="form.errors.photo"
                            >{{ form.errors.photo }}</span
                        ></label
                    >
                    <label
                        >الاختصاص<input
                            v-model="form.specialty"
                            maxlength="100" /></label
                ></template>
                <label
                    >هدفك التعليمي<input
                        v-model="form.goal"
                        placeholder="مثال، تصميم أول موقع لي"
                        maxlength="240"
                /></label>
                <label
                    >الساعات المتاحة أسبوعياً<input
                        v-model="form.hours"
                        type="number"
                        min="0"
                        max="168"
                        required
                    /><span
                        class="error"
                        role="alert"
                        v-if="form.errors.hours"
                        >{{ form.errors.hours }}</span
                    ></label
                >
                <details>
                    <summary>أيام التعلّم والإشعارات <ChevronDown /></summary>
                    <div class="flex flex-wrap gap-3">
                        <label v-for="(day, i) in days" :key="day"
                            ><input
                                v-model="form.days"
                                type="checkbox"
                                :value="i"
                            />
                            {{ day }}</label
                        >
                    </div>
                    <label
                        ><input v-model="form.weekly" type="checkbox" /> أرغب في
                        ملخص أسبوعي</label
                    >
                </details>
            </template>
            <label v-if="['join', 'profile'].includes(mode)"
                >الاسم<input
                    v-model="form.name"
                    required
                    maxlength="80"
                    autocomplete="name"
                /><span class="error" role="alert" v-if="form.errors.name">{{
                    form.errors.name
                }}</span></label
            >
            <label
                v-if="
                    ['join', 'login', 'forgot', 'reset', 'contact'].includes(
                        mode,
                    )
                "
                >البريد الإلكتروني<input
                    v-model="form.email"
                    dir="ltr"
                    type="email"
                    placeholder="name@example.com"
                    autocomplete="email"
                    required
                /><span class="error" role="alert" v-if="form.errors.email">{{
                    form.errors.email
                }}</span></label
            >
            <label v-if="['join', 'login', 'reset', 'confirm'].includes(mode)"
                >كلمة المرور<input
                    v-model="form.password"
                    dir="ltr"
                    type="password"
                    :autocomplete="
                        ['join', 'reset'].includes(mode)
                            ? 'new-password'
                            : 'current-password'
                    "
                    required
                /><span
                    class="error"
                    role="alert"
                    v-if="form.errors.password"
                    >{{ form.errors.password }}</span
                ></label
            >
            <label v-if="['join', 'reset'].includes(mode)"
                >تأكيد كلمة المرور<input
                    v-model="form.password_confirmation"
                    type="password"
                    autocomplete="new-password"
                    dir="ltr"
                    required
                /><span>١٠ أحرف على الأقل</span
                ><span
                    class="error"
                    role="alert"
                    v-if="form.errors.password_confirmation"
                    >{{ form.errors.password_confirmation }}</span
                ></label
            >
            <Link v-if="mode === 'login'" href="/forgot-password"
                >نسيت كلمة المرور؟</Link
            >
            <template v-if="mode === 'verify'"
                ><Mail />
                <p>
                    أرسلنا رابط التفعيل إلى <bdi>{{ member?.email }}</bdi>.
                    افتحه لإكمال حسابك.
                </p></template
            >
            <template v-if="mode === 'challenge'"
                ><ShieldCheck /><button
                    type="button"
                    class="outlineBtn"
                    @click="notify"
                >
                    أرسل رمزاً إلى بريدي</button
                ><label
                    >الرمز صالح لخمس دقائق<input
                        v-model="form.code"
                        inputmode="numeric"
                        autocomplete="one-time-code"
                        required
                    /><span
                        class="error"
                        role="alert"
                        v-if="form.errors.code"
                        >{{ form.errors.code }}</span
                    ></label
                ></template
            >
            <template v-if="mode === 'contact'">
                <label
                    >الموضوع<select v-model="form.category">
                        <option
                            v-for="(label, key) in categories"
                            :key="key"
                            :value="key"
                        >
                            {{ label }}
                        </option>
                    </select></label
                >
                <label v-if="form.category === 'request'"
                    >رقم الطلب (اختياري)<input v-model="form.reference"
                /></label>
                <label
                    >رسالتك<textarea
                        v-model="form.message"
                        rows="4"
                        minlength="5"
                        maxlength="3000"
                        required
                    />
                    <span
                        class="error"
                        role="alert"
                        v-if="form.errors.message"
                        >{{ form.errors.message }}</span
                    ></label
                >
            </template>
            <p v-for="(error, k) in otherErrors" :key="k" role="alert">
                {{ error }}
            </p>
            <button class="primary w-full" :disabled="form.processing">
                {{ form.processing ? "لحظة…" : actions[mode][2]
                }}<Send v-if="mode === 'contact'" /><ArrowLeft v-else />
            </button>
        </form>
    </main>
    <footer v-if="!member">
        <a href="#terms" @click="policy = 'terms'">الشروط</a
        ><a href="#privacy" @click="policy = 'privacy'">الخصوصية</a>
    </footer>
    <nav
        v-if="member && ['today', 'profile', 'rooms'].includes(mode)"
        class="dock"
    >
        <Link href="/today" :class="{ active: mode === 'today' }"
            ><Sun />اليوم</Link
        ><Link href="/rooms" :class="{ active: mode === 'rooms' }"
            ><Layers />غرفي</Link
        ><Link href="/rooms?inbox=1"><MessageSquare />الرسائل</Link
        ><Link href="/profile" :class="{ active: mode === 'profile' }"
            ><UserRound />حسابي</Link
        >
    </nav>
    <DialogRoot
        :open="!!notes[drawer || policy]"
        @update:open="
            (v) => {
                if (!v) {
                    drawer = '';
                    policy = '';
                    history.replaceState(
                        null,
                        '',
                        location.pathname + location.search,
                    );
                }
            }
        "
    >
        <DialogPortal
            ><DialogOverlay
                class="fixed inset-0 bg-slate-950/50"
            /><DialogContent class="card modal"
                ><DialogTitle>{{
                    drawer
                        ? drawer === "rooms"
                            ? "غرفي"
                            : "الرسائل"
                        : policy === "terms"
                          ? "الشروط"
                          : "الخصوصية"
                }}</DialogTitle
                ><DialogDescription>{{
                    notes[drawer || policy]
                }}</DialogDescription
                ><DialogClose class="outlineBtn"
                    >إغلاق</DialogClose
                ></DialogContent
            ></DialogPortal
        ></DialogRoot
    >
</template>
