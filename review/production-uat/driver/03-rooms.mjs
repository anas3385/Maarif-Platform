// Phase 3 — supervisors prepare their rooms: settings, cover, activation, units, lessons, assessments, sources.
import { BASE, OUT, launch, close, as, check, shot, state, btn, hub, ready, matrix, log, settle } from "./lib.mjs";
import { rooms } from "./community.mjs";
import { openRoom, tab, plan } from "./hub.mjs";

const widths = { khalid: 1366, mona: 1024, reem: 1366, faisal: 768 };
const course = (page) => page.locator(".learning");
const card = (page, title) => course(page).locator("li").filter({ has: page.getByRole("heading", { name: title, exact: true }) });

async function settings(page, key) {
    const r = rooms[key];
    await tab(page, "الإعدادات");
    await page.getByLabel("المقدمة الترحيبية").fill(r.intro);
    await page.getByLabel("غلاف الغرفة").setInputFiles(`${OUT}/assets/cover-${key}.png`);
    await page.getByLabel("الأيقونة").selectOption(r.icon);
    await page.getByLabel("اللون").selectOption(r.color);
    await page.locator(".hub label").filter({ hasText: /^\s*الانضمام/ }).locator("select").selectOption(r.privacy);
    await page.getByLabel("عرض الأسماء للزملاء").setChecked(key !== "english");
    await page.getByLabel("تنبيهات طلبات الانضمام").setChecked(true);
    if (key === "web") await shot(page, "sup-settings", "إعدادات الغرفة: المقدمة والغلاف والأيقونة واللون وسياسة الانضمام", { role: "مشرف", group: "تجهيز الغرف" });
    await btn(page, "حفظ الإعدادات").click();
    await hub(page).getByText("تم حفظ التغيير").first().waitFor();
    await tab(page, "الرئيسية");
    await btn(page, "نشر المقدمة وتفعيل الغرفة").click();
    await page.locator(".hub").getByText("نشطة").first().waitFor();
    const cover = await page.request.get(`${BASE}/hub/cover/${state.get("room." + key)}`);
    if (!cover.ok()) throw Error("cover " + cover.status());
}

async function addQuestion(page, q, index) {
    await page.getByLabel("نوع السؤال").selectOption(q.type);
    await btn(page, "أضف سؤالًا").click();
    const box = page.locator(".learning fieldset fieldset").filter({ has: page.locator("legend", { hasText: `السؤال ${index + 1}` }) });
    await box.getByLabel("نص السؤال").fill(q.prompt);
    if (q.type === "choice") {
        for (let i = 0; i < q.options.length; i++) {
            if ((await box.getByLabel(`الخيار ${i + 1}`, { exact: true }).count()) === 0) await box.getByRole("button", { name: "أضف خيارًا" }).click();
            await box.getByLabel(`الخيار ${i + 1}`, { exact: true }).fill(q.options[i]);
        }
    }
    if (q.type !== "text") await box.getByLabel("الإجابة الصحيحة").selectOption(String(q.answer));
}

async function lesson(page, unit, l, titles, { preview = false, images = false } = {}) {
    if ((await card(page, l.title).count()) === 0) {
        const group = course(page).locator(".course-unit").filter({ has: page.getByRole("heading", { name: unit, exact: true }) });
        await group.getByRole("button", { name: "أضف درسًا", exact: true }).click();
        await page.getByLabel("العنوان", { exact: true }).fill(l.title);
        await page.getByLabel("دقائق التعلم").fill(String(l.minutes));
        await page.getByLabel("هدف الدرس").fill(l.goal);
        await page.getByLabel("الفكرة", { exact: true }).fill(l.idea);
        await page.getByLabel("المصدر والصفحة أو التوقيت").fill(l.source);
        await page.getByLabel("مثال محلول").fill(l.example);
        if (l.prerequisite) await page.getByLabel("الدرس المطلوب أولًا").selectOption({ label: titles[l.prerequisite] });
        await page.getByLabel("شرط إتمام الدرس").selectOption(l.completion);
        if (l.task) await page.getByLabel("نص التطبيق").fill(l.task);
        for (const [i, q] of (l.questions || []).entries()) await addQuestion(page, q, i);
        if (images) await shot(page, "sup-lesson-editor", "محرر الدرس: المحتوى وشرط الإتمام والتطبيق والأسئلة", { role: "مشرف", group: "المحتوى التعليمي" });
        await btn(page, "حفظ المسودة").click();
        await card(page, l.title).getByText("مسودة").waitFor();
    }
    if (preview) {
        await card(page, l.title).getByRole("button", { name: "معاينة كطالب" }).click();
        await course(page).getByText("معاينة كطالب").first().waitFor();
        if (await page.getByRole("button", { name: "أرسل الإجابات" }).count()) throw Error("preview allows answering");
        await shot(page, "sup-lesson-preview", "معاينة الدرس كطالب قبل النشر (لا يمكن الإرسال)", { role: "مشرف", group: "المحتوى التعليمي" });
        await btn(page, "العودة إلى الخطة").click();
        await course(page).getByText("جارٍ التحميل…", { exact: true }).waitFor({ state: "detached" }).catch(() => {});
    }
    const status = await card(page, l.title).innerText();
    if (/متاح|مجدول/.test(status)) return;
    await card(page, l.title).getByRole("button", { name: "تحرير الدرس" }).click();
    if (l.schedule) {
        const at = new Date(Date.now() + 3 * 86400000);
        const local = new Date(at.getTime() + 3 * 3600000).toISOString().slice(0, 16); // device time is Asia/Riyadh
        await page.getByLabel("موعد النشر حسب توقيت جهازك").fill(local);
        await btn(page, "جدولة النشر").click();
        await card(page, l.title).getByText("مجدول").waitFor();
    } else {
        await btn(page, "انشر الآن").click();
        await card(page, l.title).getByText("متاح").waitFor();
    }
}

async function build(key, page) {
    const r = rooms[key];
    await plan(page);
    const titles = Object.fromEntries(r.units.flatMap((u) => u.lessons.map((l) => [l.key, l.title])));
    for (const unit of r.units) {
        if (await course(page).getByRole("heading", { name: unit.title, exact: true }).count()) continue;
        await page.getByLabel("اسم الوحدة").fill(unit.title);
        await btn(page, "أضف وحدة").click();
        await course(page).getByRole("heading", { name: unit.title, exact: true }).waitFor();
    }
    let n = 0;
    for (const unit of r.units)
        for (const l of unit.lessons) {
            await lesson(page, unit.title, l, titles, { preview: key === "web" && l.key === "what", images: key === "web" && l.key === "what" });
            n++;
        }
    return n;
}

await launch();
try {
    for (const key of Object.keys(rooms)) {
        const r = rooms[key];
        const page = await as(r.owner, { width: widths[r.owner] });
        await check(`S01-${key}`, { title: `تجهيز «${r.proposal.name}»: الإعدادات والغلاف ونشر المقدمة`, role: "مشرف", journey: "تجهيز الغرف" }, async () => {
            if (state.get("active." + key)) return "سبق التنفيذ";
            await openRoom(page, r.proposal.name);
            await page.locator(".hub").getByText("قيد التجهيز").first().waitFor();
            if (key === "web") await shot(page, "sup-room-setup", "غرفة معتمدة قيد التجهيز بانتظار المقدمة", { role: "مشرف", group: "تجهيز الغرف" });
            await settings(page, key);
            if (key === "web") await shot(page, "sup-room-active", "الغرفة بعد نشر المقدمة وتفعيلها", { role: "مشرف", group: "تجهيز الغرف" });
            state.set("active." + key, true);
        });
        await check(`S02-${key}`, { title: `بناء الوحدات والدروس والأنشطة في «${r.proposal.name}»`, role: "مشرف", journey: "المحتوى التعليمي" }, async () => {
            await openRoom(page, r.proposal.name);
            const n = await build(key, page);
            if (key === "web") await shot(page, "sup-plan", "خطة الغرفة لدى المشرف: وحدات ودروس منشورة ومجدولة", { role: "مشرف", group: "المحتوى التعليمي" });
            state.set("built." + key, n);
            return `${r.units.length} وحدات و${n} دروس`;
        });
        await page.context().close();
    }

    await check("S03", { title: "المصادر والمقتطفات وطلب التحضير ولصق مسودة في المحرر", role: "مشرف", journey: "المحتوى التعليمي" }, async () => {
        const page = await as("khalid", { width: 1366 });
        await openRoom(page, rooms.web.proposal.name);
        const loaded = page.waitForResponse((r) => /^\/hub\/curriculum\/\d+$/.test(new URL(r.url()).pathname) && r.request().method() === "GET").catch((e) => e);
        await tab(page, "المصادر");
        if ((await loaded) instanceof Error) throw await loaded;
        await settle(page);
        for (const [title, where, excerpt] of [
            ["MDN Web Docs · HTML basics", "القسم ٢", "عناصر HTML تتكون من وسم افتتاحي ومحتوى ووسم إغلاق."],
            ["دليل المشرف للتمارين العملية", "ص ١٤", "راجع الصفحة على الهاتف قبل التسليم وتأكد من النص البديل للصور."],
        ]) {
            if (await page.getByRole("checkbox", { name: new RegExp(title.slice(0, 12)) }).count()) continue;
            await page.getByLabel("عنوان المصدر أو الرابط").fill(title);
            await page.getByLabel("الصفحة أو التوقيت").fill(where);
            await page.getByLabel("المقتطف المسموح").fill(excerpt);
            await btn(page, "حفظ المصدر").click();
            await page.getByRole("checkbox", { name: new RegExp(title.slice(0, 12)) }).first().waitFor();
        }
        const sources = await page.getByRole("checkbox").count();
        await page.getByRole("checkbox", { name: /MDN Web Docs/ }).first().check();
        await btn(page, "نسخ طلب التحضير").click();
        const prompt = await page.getByLabel("الطلب الجاهز").inputValue();
        if (!prompt.includes("وسم افتتاحي")) throw Error("prompt lacks excerpt");
        await shot(page, "sup-curriculum", "مصادر الغرفة والمقتطفات وطلب التحضير الجاهز", { role: "مشرف", group: "المحتوى التعليمي" });
        await plan(page);
        if (!(await card(page, "مراجعة: أدوات المطور في المتصفح").count())) {
            await btn(page, "أضف درسًا").first().click();
            await page.getByText("لصق مسودة التحضير", { exact: true }).click();
            await page.getByLabel("ناتج التحضير").fill(JSON.stringify({ title: "مراجعة: أدوات المطور في المتصفح", goal: "فتح أدوات المطور وفحص عنصر في الصفحة", idea: "اضغط F12 ثم اختر العنصر لترى وسومه وتنسيقه.", source: "MDN Web Docs · HTML basics · القسم ٢", example: "فحص عنوان h1 وتغيير لونه مؤقتًا من لوحة Styles.", private_answer: "مفتاح خاص لا يظهر للطالب" }));
            await btn(page, "اعرض المسودة في المحرر").click();
            if ((await page.getByLabel("العنوان", { exact: true }).inputValue()) !== "مراجعة: أدوات المطور في المتصفح") throw Error("draft not imported");
            await btn(page, "حفظ المسودة").click();
            await card(page, "مراجعة: أدوات المطور في المتصفح").first().getByText("مسودة").waitFor();
        }
        await card(page, "مراجعة: أدوات المطور في المتصفح").first().getByRole("button", { name: "معاينة كطالب" }).click();
        await course(page).getByText("معاينة كطالب").first().waitFor();
        if (await course(page).getByText("مفتاح خاص").count()) throw Error("private answer leaked to preview");
        await btn(page, "العودة إلى الخطة").click();
        await page.context().close();
        return `${sources} مصادر ظاهرة، طلب تحضير يتضمن المقتطف، ومسودة ملصقة محفوظة دون ظهور الإجابة الخاصة`;
    });

    await check("V03", { title: "مراجعة بصرية لشاشات الغرفة لدى المشرف بكل المقاسات", role: "مشرف", journey: "بصري" }, async () => {
        const page = await as("khalid", { width: 390 });
        const problems = [];
        await openRoom(page, rooms.web.proposal.name);
        problems.push(...(await matrix(page, "sup-room-main", "الغرفة لدى المشرف", { role: "مشرف", group: "تجهيز الغرف" })));
        await tab(page, "الخطة");
        problems.push(...(await matrix(page, "sup-plan-matrix", "خطة الدروس لدى المشرف", { role: "مشرف", group: "المحتوى التعليمي" })));
        await tab(page, "الإعدادات");
        problems.push(...(await matrix(page, "sup-settings-matrix", "إعدادات الغرفة", { role: "مشرف", group: "تجهيز الغرف", shots: false })));
        await page.context().close();
        if (problems.length) throw Error(problems.join("\n"));
    });
} finally {
    await close();
}
log("phase 3 done");
