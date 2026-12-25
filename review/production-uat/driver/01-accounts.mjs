// Phase 1 — accounts: registration, email verification, onboarding, login/logout, password reset, admin grant.
import { BASE, PASSWORD, PHP, launch, close, newPage, person, check, shot, waitMail, mailCount, linkIn, login, state, matrix, btn, log, paceAuth, issue } from "./lib.mjs";
import { people } from "./community.mjs";
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const devices = { admin: 1366, khalid: 1366, mona: 1024, reem: 1366, faisal: 768 };
const days = { sara: [0, 1, 2, 3, 4], omar: [0, 2, 4], lama: [1, 3], yousef: [5], nayef: [0, 1, 3], jood: [2, 4], badr: [0, 6], dana: [0, 1, 2], turki: [3, 4], maha: [0, 2], rashed: [1, 5] };
const goals = {
    admin: "متابعة جودة الغرف وصحة المنصة",
    khalid: "تعليم أساسيات تطوير الويب بأسلوب عملي",
    mona: "ربط الرياضيات بالحياة اليومية",
    reem: "تمكين المبتدئين من التحدث بالإنجليزية",
    faisal: "مساعدة الطلاب على المذاكرة بذكاء وتعلم البرمجة",
    sara: "بناء أول موقع شخصي لي",
    omar: "تعلم JavaScript وبناء ألعاب بسيطة",
    lama: "تحسين مستواي في البرمجة والرياضيات",
    yousef: "استكشاف البرمجة",
    nayef: "الاستعداد لاختبار الرياضيات",
    jood: "فهم المعادلات والنسب",
    badr: "مراجعة أساسيات الجبر",
    dana: "التحدث بالإنجليزية بثقة",
    turki: "تعلم مفردات الإنجليزية اليومية",
    maha: "تحسين القراءة بالإنجليزية وتنظيم المذاكرة",
    rashed: "تنظيم وقت المذاكرة",
};

async function register(key, { invite } = {}) {
    const p = person(key);
    if (state.get("registered." + key)) return log("skip", key);
    const width = devices[key] || [360, 390, 430][key.length % 3];
    const page = await newPage(key, { width, height: 860 });
    const first = key === "sara" || key === "khalid";
    let before = mailCount(p.email);
    let stage = "new";
    if (state.get("attempt." + key)) {
        // A previous run may have created the account: sign in to find out where it stopped.
        await login(page, p).catch(() => {});
        const path = new URL(page.url()).pathname;
        stage = path === "/email/verify" ? "unverified" : path === "/today" ? "verified" : "new";
    }
    if (stage === "unverified") {
        before = mailCount(p.email);
        await page.getByText("إعادة إرسال الرابط").click();
        await page.getByRole("status").waitFor();
        await shot(page, `acc-resend-${key}`, "إعادة إرسال رابط التفعيل من شاشة التوثيق", { role: p.role, group: "الحسابات" });
    } else if (stage === "new") {
        await page.goto(BASE + "/join" + (invite ? "?invite=" + invite : ""));
        await page.locator("input[autocomplete=name]").fill(p.name);
        await page.locator("input[type=email]").fill(p.email);
        for (const input of await page.locator("input[type=password]").all()) await input.fill(PASSWORD);
        if (first) await shot(page, `acc-join-${key}`, "إنشاء حساب جديد بالبيانات (كلمة المرور محجوبة)", { role: p.role, group: "الحسابات" });
        state.set("attempt." + key, true);
        for (let tries = 0; ; tries++) {
            await paceAuth();
            await page.locator("form .primary").click();
            const outcome = await Promise.race([
                page.waitForURL((u) => u.pathname === "/email/verify", { waitUntil: "commit", timeout: 30000 }).then(() => "ok"),
                page.getByText("طلبات كثيرة").waitFor({ timeout: 30000 }).then(() => "429"),
            ]);
            if (outcome === "ok") break;
            if (tries > 2) throw Error("429 persists on registration");
            log("429 on registration, waiting like a user", key);
            await page.keyboard.press("Escape");
            await page.waitForTimeout(65000);
            await page.goto(BASE + "/join" + (invite ? "?invite=" + invite : ""));
            await page.locator("input[autocomplete=name]").fill(p.name);
            await page.locator("input[type=email]").fill(p.email);
            for (const input of await page.locator("input[type=password]").all()) await input.fill(PASSWORD);
        }
        if (first) await shot(page, `acc-verify-${key}`, "شاشة انتظار توثيق البريد", { role: p.role, group: "الحسابات" });
    }
    if (stage !== "verified") {
        const mail = await waitMail(p.email, (m) => m.body.includes("/email/verify/"), { after: before });
        await page.goto(linkIn(mail, "email/verify/"));
        await page.waitForURL((u) => u.pathname === "/today", { waitUntil: "commit" });
    }
    await page.locator("h1").first().waitFor();
    if (!(await page.getByLabel("هدفك التعليمي").count())) {
        await page.context().storageState({ path: `D:/pro/nbras/.local/private/uat-sessions/${key}.json` });
        await page.context().close();
        return state.set("registered." + key, new Date().toISOString());
    }
    if (first) await shot(page, `acc-start-${key}`, "بدء الاستخدام بعد التوثيق", { role: p.role, group: "الحسابات" });
    await btn(page, p.role === "student" || key === "admin" ? "أتعلّم" : "أُعلّم").click();
    await page.getByLabel("هدفك التعليمي").fill(goals[key]);
    await page.getByLabel("الساعات المتاحة أسبوعياً").fill(String(p.role === "student" ? 3 + (key.length % 5) : 6));
    if (days[key]) {
        await page.locator("summary").filter({ hasText: "أيام التعلّم" }).click();
        const boxes = page.locator("details input[type=checkbox][value]");
        for (const d of days[key]) await boxes.nth(d).check();
    }
    await page.locator("form .primary").click();
    await page.waitForURL((u) => u.pathname === "/today", { waitUntil: "commit" });
    await page.locator("h1").filter({ hasText: p.name.split(" ").at(-1) }).first().waitFor({ timeout: 8000 }).catch(() => {});
    if (first) await shot(page, `acc-today-${key}`, "لوحة اليوم بعد إكمال الملف", { role: p.role, group: "الحسابات" });
    await page.context().storageState({ path: `D:/pro/nbras/.local/private/uat-sessions/${key}.json` });
    await page.context().close();
    state.set("registered." + key, new Date().toISOString());
}

await launch();
try {
    const order = Object.keys(people).filter((k) => k !== "hind");
    await check("A01", { title: "تسجيل 16 حسابًا وتوثيق البريد وإكمال الملف من الواجهة", role: "الجميع", journey: "الحسابات", critical: true }, async () => {
        for (const key of order) await register(key);
        return `${order.length} حسابًا سُجلت من /join ووثقت برابط البريد المحلي (هند تسجل لاحقًا عبر دعوة)`;
    });

    await check("A02", { title: "منح دور المدير بالأمر الرسمي nebras:admin", role: "الإدارة", journey: "الحسابات" }, async () => {
        if (state.get("admin.granted")) return "سبق المنح";
        // The command asks for confirmation; the owner's answer "yes" is given on stdin.
        const out = execFileSync(PHP, ["artisan", "nebras:admin", person("admin").email], { cwd: "D:/pro/nbras", input: "yes\n", encoding: "utf8" });
        if (!out.includes("Administrator enabled")) throw Error(out);
        state.set("admin.granted", true);
        return out.replace(/\s+/g, " ").trim().slice(-120);
    });

    await check("A03", { title: "رفض البيانات غير الصحيحة في التسجيل", role: "طالب", journey: "الحسابات" }, async () => {
        const page = await newPage("guest", { width: 360 });
        await page.goto(BASE + "/join");
        await page.locator("input[autocomplete=name]").fill("UAT اختبار تكرار");
        await page.locator("input[type=email]").fill(person("sara").email);
        const pw = page.locator("input[type=password]");
        await pw.nth(0).fill("short");
        await pw.nth(1).fill("different1");
        await page.locator("form .primary").click();
        await page.locator(".error, [role=alert]").first().waitFor();
        const text = await page.locator("form").innerText();
        await shot(page, "acc-join-errors", "رسائل التحقق عند التسجيل ببريد مستخدم وكلمة مرور قصيرة", { role: "طالب", group: "الحسابات" });
        await page.context().close();
        if (!/مستخدم|مسجل|موجود|taken/i.test(text)) throw Error("No duplicate-email message: " + text.slice(0, 200));
        return "ظهرت رسائل: " + text.replace(/\s+/g, " ").slice(0, 160);
    });

    await check("A04", { title: "تسجيل الدخول بكلمة مرور خاطئة ثم الصحيحة ثم الخروج", role: "طالب", journey: "الحسابات" }, async () => {
        const page = await newPage("omar", { width: 390 });
        await page.goto(BASE + "/login");
        await page.locator("input[type=email]").fill(person("omar").email);
        await page.locator("input[type=password]").fill("wrong-password-1");
        await page.locator("form .primary").click();
        await page.locator(".error, [role=alert]").first().waitFor();
        await shot(page, "acc-login-error", "رسالة خطأ بيانات الدخول", { role: "طالب", group: "الحسابات" });
        await login(page, person("omar"));
        await page.getByLabel("خروج").click();
        await page.waitForURL(BASE + "/");
        const after = await page.request.get(BASE + "/today", { maxRedirects: 0 });
        await page.context().close();
        if (after.status() !== 302) throw Error("Session still valid after logout: " + after.status());
        return "رسالة خطأ ثم دخول ناجح ثم خروج يمنع /today (302)";
    });

    await check("A05", { title: "استعادة كلمة المرور برابط البريد", role: "طالب", journey: "الحسابات" }, async () => {
        const p = person("rashed");
        const page = await newPage("rashed", { width: 360 });
        await page.goto(BASE + "/forgot-password");
        await page.locator("input[type=email]").fill(p.email);
        const before = mailCount(p.email);
        await page.locator("form .primary").click();
        await page.getByRole("status").waitFor();
        await shot(page, "acc-forgot", "طلب رابط استعادة كلمة المرور", { role: "طالب", group: "الحسابات" });
        const mail = await waitMail(p.email, (m) => m.body.includes("/reset-password/"), { after: before });
        await page.goto(linkIn(mail, "reset-password/"));
        for (const input of await page.locator("input[type=password]").all()) await input.fill(PASSWORD + "x");
        await page.locator("form .primary").click();
        await page.waitForURL((u) => u.pathname === "/login", { waitUntil: "commit" });
        await login(page, p, PASSWORD + "x");
        // restore the shared review password through the same flow
        await page.getByLabel("خروج").click();
        await page.goto(BASE + "/forgot-password");
        await page.locator("input[type=email]").fill(p.email);
        const again = mailCount(p.email);
        await page.locator("form .primary").click();
        const second = await waitMail(p.email, (m) => m.body.includes("/reset-password/"), { after: again });
        await page.goto(linkIn(second, "reset-password/"));
        for (const input of await page.locator("input[type=password]").all()) await input.fill(PASSWORD);
        await page.locator("form .primary").click();
        await page.waitForURL((u) => u.pathname === "/login", { waitUntil: "commit" });
        await login(page, p);
        await page.context().close();
        return "رابط الاستعادة وصل للصندوق المحلي، وتغيّرت كلمة المرور ثم أعيدت لكلمة المراجعة الموحدة";
    });

    await check("A06", { title: "تعديل الملف الشخصي ورفع صورة", role: "طالب", journey: "الحسابات" }, async () => {
        const page = await newPage("sara", { width: 390, storage: "D:/pro/nbras/.local/private/uat-sessions/sara.json" });
        await page.goto(BASE + "/profile");
        await page.getByLabel("الاختصاص").fill("طالبة ثانوي · مسار علمي");
        await page.getByLabel("صورة شخصية").setInputFiles("D:/pro/nbras/review/production-uat/assets/avatar-sara.png");
        await page.locator("form .primary").click();
        await page.waitForURL((u) => u.pathname === "/today", { waitUntil: "commit" });
        await page.goto(BASE + "/profile");
        await page.locator("img[alt='صورتي']").waitFor();
        await shot(page, "acc-profile", "الملف الشخصي مع الصورة والاختصاص", { role: "طالب", group: "الحسابات" });
        const avatar = await page.request.get(BASE + "/avatar");
        await page.context().close();
        if (!avatar.ok()) throw Error("avatar " + avatar.status());
        return "حُفظ الاختصاص والصورة (GET /avatar 200)";
    });

    await check("V01", { title: "مراجعة بصرية للصفحات العامة بكل المقاسات", role: "زائر", journey: "بصري" }, async () => {
        const page = await newPage("guest", { width: 390 });
        const problems = [];
        for (const [path, key, title] of [["/", "pub-home", "الصفحة الرئيسية"], ["/join", "pub-join", "إنشاء حساب"], ["/login", "pub-login", "تسجيل الدخول"], ["/contact", "pub-contact", "تواصل معنا"], ["/forgot-password", "pub-forgot", "استعادة كلمة المرور"]]) {
            await page.goto(BASE + path);
            problems.push(...(await matrix(page, key, title, { role: "زائر", group: "الصفحات العامة", shots: ["/", "/join", "/contact"].includes(path) })).map((x) => title + ": " + x));
        }
        await page.context().close();
        if (problems.length) throw Error(problems.join("\n"));
        return "5 صفحات × 7 مقاسات دون تمرير أفقي، RTL، الخط محمّل";
    });
} finally {
    await close();
}
fs.writeFileSync("D:/pro/nbras/review/production-uat/data/.phase1-done", new Date().toISOString());
