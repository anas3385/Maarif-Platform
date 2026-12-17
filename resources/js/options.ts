export const days = [
    "الأحد",
    "الاثنين",
    "الثلاثاء",
    "الأربعاء",
    "الخميس",
    "الجمعة",
    "السبت",
];
export const progress = (done: number, total: number) =>
    total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
export const actions: Record<string, string[]> = {
    join: ["أنشئ حسابك", "/register", "إنشاء الحساب"],
    login: ["أهلاً بعودتك", "/login", "دخول"],
    forgot: ["استعادة الحساب", "/forgot-password", "إرسال رابط الاستعادة"],
    reset: ["كلمة مرور جديدة", "/reset-password", "حفظ كلمة المرور"],
    verify: [
        "فعّل حسابك",
        "/email/verification-notification",
        "إعادة إرسال الرابط",
    ],
    confirm: ["تأكيد الهوية", "/user/confirm-password", "تأكيد"],
    start: ["كيف تريد أن تبدأ؟", "/profile", "متابعة"],
    profile: ["حسابي", "/profile", "حفظ التعديلات"],
    challenge: ["تحقّق الإدارة", "/admin/verify", "تحقّق"],
    contact: ["تواصل معنا", "/contact", "إرسال الرسالة"],
    today: ["اليوم"],
    admin: ["الإدارة"],
};
