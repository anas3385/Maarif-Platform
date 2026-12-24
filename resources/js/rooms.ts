export type Data = Record<string, string>;
export type Person = { id: number; name: string; email?: string };
export type Proposal = {
    id: number;
    user: Person;
    data: Data;
    room_id: number | null;
    revision: number;
    state: string;
    updated_at: string;
};
export type Settings = {
    intro: string;
    visible: boolean;
    alerts: boolean;
    color: string;
    icon: string;
    privacy: string;
};
export type Room = {
    id: number;
    owner: Person;
    owner_id: number;
    data: Data;
    state: string;
    capacity: number;
    occupied: number;
    settings: Settings | null;
    photo: boolean;
    updated_at: string;
    resume_at?: string;
    closing: boolean;
};
export type Member = {
    id: number;
    user?: Person;
    name?: string;
    state: string;
    room_id: number;
    title: string;
    joined_at?: string;
    updated_at: string;
    user_id: number;
};
export type Invitation = {
    id: number;
    email: string;
    code?: string;
    state: string;
    expires_at: string;
    created_at: string;
    room: number;
};
export type Entry = {
    id: number;
    action: string;
    reason: string;
    internal: string;
    target_id: number;
    created_at: string;
};
export type Hub = {
    uid: number;
    rooms: Room[];
    requests: Proposal[];
    history: Record<number, Entry[]>;
    joins: Member[];
    inbox: Invitation[];
    alerts: {
        link?: string | null;
        id: number;
        message: string;
        created_at: string;
        read_at: string;
    }[];
};
export type Detail = {
    room: Room;
    members: Member[];
    invites: Invitation[];
    events: Entry[];
};
export type Preview = {
    data: Data;
    teacher: string;
    state: string;
    full: boolean;
    direct: boolean;
    code: string;
};
export const fields: Data = {
    name: "اسم الغرفة",
    subject: "المادة",
    category: "التصنيف",
    summary: "الوصف",
    level: "المستوى",
    audience: "الفئة المستهدفة",
    goal: "الهدف النهائي",
    prerequisites: "المتطلبات السابقة",
    expected: "العدد المتوقع",
    capacity: "السعة المطلوبة",
    schedule: "الخطة",
    start: "البداية",
    end: "النهاية",
    lessons: "عدد الدروس",
    frequency: "الدروس أسبوعياً",
    hours: "الساعات أسبوعياً",
    sources: "المنهج والمصادر",
    method: "طريقة التعليم",
    assessment: "التقييم",
    cadence: "وتيرة المتابعة",
    conditions: "شروط الانضمام",
    communication: "قواعد التواصل",
    late: "التأخر",
    completion: "شروط الإتمام",
    delivery: "تسليم المهام",
    absence: "الغياب",
    retry: "إعادة الاختبار",
    visibility: "ظهور الخطة",
    access: "الوصول بعد الانتهاء",
};
export const steps = [
    Object.keys(fields).slice(0, 10),
    Object.keys(fields).slice(10, 20),
    Object.keys(fields).slice(20),
];
export const labels: Data = {
    draft: "مسودة",
    pending: "قيد المراجعة",
    changes: "تحتاج تعديلاً",
    approved: "معتمدة",
    rejected: "مرفوضة",
    cancelled: "ملغاة",
    setup: "قيد التجهيز",
    active: "نشطة",
    paused: "متوقفة مؤقتاً",
    completed: "مكتملة",
    closed: "مغلقة",
    open: "مفتوحة",
    timed: "زمنية",
    left: "غادر",
    removed: "أُزيل",
    used: "مستخدمة",
    revoked: "ملغاة",
    submitted: "إرسال الطلب",
    resubmitted: "إعادة الإرسال",
    settings: "تحديث الإعدادات",
    invited: "إصدار دعوة",
    preview: "معاينة إدارية",
    requestClose: "طلب إغلاق",
    reopen: "إعادة فتح",
    joined: "انضمام",
    requested: "طلب انضمام",
    member_active: "قبول عضوية",
    member_removed: "إزالة عضو",
    member_left: "مغادرة",
    member_rejected: "رفض عضوية",
    member_cancelled: "سحب طلب الانضمام",
};
// Timestamps from DB::table arrive as "Y-m-d H:i:s" in UTC without a zone;
// model dates arrive as ISO with "Z". Both must be read as UTC, as in
// RoomFollowup, so the device shows its own local day.
export function instant(v: string) {
    if (/^\d{4}-\d\d-\d\d$/.test(v)) return new Date(v + "T00:00:00");
    const iso = v.replace(" ", "T");
    return new Date(/(Z|[+-]\d\d:?\d\d)$/i.test(iso) ? iso : iso + "Z");
}
export const date = (v?: string) =>
    v ? instant(v).toLocaleDateString("ar-EG") : "—";
export const duration = (d: Data) =>
    d.schedule === "timed" ? d.start + " ← " + d.end : "خطة مفتوحة";
export function pick<T>(items: T[], search: string) {
    return items.filter((item) =>
        JSON.stringify(item)
            .toLowerCase()
            .includes(search.trim().toLowerCase()),
    );
}
export async function api<T>(url: string, body?: object): Promise<T> {
    const token =
        document.cookie
            .split("; ")
            .find((v) => v.startsWith("XSRF-TOKEN="))
            ?.slice(11) || "";
    const multi = body instanceof FormData;
    const r = await fetch("/hub" + url, {
        method: body ? "POST" : "GET",
        headers: {
            Accept: "application/json",
            "X-XSRF-TOKEN": decodeURIComponent(token),
            ...(multi ? {} : { "Content-Type": "application/json" }),
        },
        body: multi ? body : JSON.stringify(body),
        cache: "no-store",
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok)
        throw Error(
            data.errors
                ? Object.values(data.errors).flat().join(" · ")
                : /[ء-ي]/.test(data.message)
                  ? data.message
                  : (
                        {
                            403: "تحقّق من صلاحيتك أو أعد دخول الإدارة",
                            404: "تعذّر العثور على المطلوب",
                            419: "انتهت الجلسة، أعد الدخول",
                            409: "الإجراء غير متاح في الحالة الحالية",
                            429: "محاولات كثيرة، حاول بعد قليل",
                        } as Record<number, string>
                    )[r.status] || "تعذر إكمال العملية",
        );
    return data;
}
