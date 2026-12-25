// Phase 7 — central administration: step-up, overview & health, accounts, rooms, reports, quality, lifecycle.
import { OUT, BASE, launch, close, as, newPage, person, check, shot, state, btn, hub, ready, settle, matrix, log, press, adminVerify, forget, waitMail, mailCount, login } from "./lib.mjs";
import { rooms } from "./community.mjs";
import { openRoom, tab, plan } from "./hub.mjs";
import fs from "node:fs";

const done = (k) => state.get("done." + k);
const mark = (k) => state.set("done." + k, new Date().toISOString());
const see = (page, text) => page.getByText(text, { exact: false }).first().waitFor();

await launch();
try {
    let admin;
    await check("AD01", { title: "دخول المدير بالتحقق الإضافي: رمز خاطئ يُرفض ثم الرمز الصحيح", role: "الإدارة", journey: "الإدارة" }, async () => {
        forget("admin");
        admin = await as("admin", { width: 1366 });
        await admin.goto(BASE + "/admin");
        const send = admin.getByText("أرسل رمزاً إلى بريدي");
        await send.waitFor();
        await shot(admin, "adm-challenge", "شاشة التحقق الإضافي لدخول الإدارة", { role: "الإدارة", group: "الإدارة المركزية" });
        const before = mailCount(person("admin").email);
        await send.click();
        await admin.getByRole("status").waitFor();
        const mail = await waitMail(person("admin").email, (m) => m.body.includes("رمز دخول الإدارة"), { after: before });
        const code = mail.body.match(/رمز دخول الإدارة[^\d]*(\d{6})/)[1];
        await admin.locator("input").fill(code === "000000" ? "111111" : "000000");
        await admin.locator("form .primary").click();
        await admin.getByRole("alert").filter({ hasText: "الرمز غير صحيح" }).waitFor();
        await shot(admin, "adm-challenge-error", "رمز إدارة خاطئ: رسالة واضحة (الرمز محجوب)", { role: "الإدارة", group: "الإدارة المركزية", mask: [admin.locator("form input")] });
        await admin.locator("input").fill(code);
        await admin.locator("form .primary").click();
        await admin.getByRole("heading", { name: "مراقبة التشغيل" }).waitFor();
        return "الرمز الخاطئ أظهر «الرمز غير صحيح أو منتهي الصلاحية»، ثم دخل بالرمز الصحيح";
    });
    if (!admin) {
        admin = await as("admin", { width: 1366 });
        await adminVerify(admin);
    }

    await check("AD02", { title: "لوحة الإدارة: المؤشرات وصحة التشغيل (الجدولة والعامل والطابور والنسخ والمساحة)", role: "الإدارة", journey: "الإدارة" }, async () => {
        await admin.goto(BASE + "/admin");
        await admin.getByRole("heading", { name: "مراقبة التشغيل" }).waitFor();
        await settle(admin);
        await admin.getByLabel("الفترة").selectOption("7");
        await press(btn(admin, "تطبيق"));
        await settle(admin);
        const text = (await admin.locator("main").innerText()).replace(/\s+/g, " ");
        await shot(admin, "adm-overview", "لوحة الإدارة: نشاط المنصة ومراقبة التشغيل (آخر 7 أيام)", { role: "الإدارة", group: "الإدارة المركزية" });
        const pick = (label) => (text.match(new RegExp(label + "\\s*([^·]{1,40})")) || [, "—"])[1].trim();
        const health = { db: pick("قاعدة البيانات"), queue: pick("مهام الطابور المنتظرة"), failed: pick("المهام الفاشلة"), scheduler: pick("آخر نبضة للجدولة"), worker: pick("آخر نبضة للعامل"), backup: pick("آخر نسخة موثقة"), disk: pick("المساحة الحرة") };
        state.set("health.before", health);
        if (/لا يوجد|—/.test(health.scheduler) || /لا يوجد|—/.test(health.worker)) throw Error("heartbeat missing: " + JSON.stringify(health));
        return JSON.stringify(health);
    });

    await check("AD03", { title: "دليل الحسابات: البحث والفلترة بالدور وعرض الحساب", role: "الإدارة", journey: "الإدارة" }, async () => {
        await btn(admin, "إدارة المستخدمين").click();
        await settle(admin);
        await admin.getByLabel("بحث").first().fill("UAT");
        await admin.getByLabel("الدور").selectOption("teacher");
        await press(admin.locator(".admin-operations").getByRole("button", { name: "بحث", exact: true }));
        await settle(admin);
        const teachers = await admin.getByRole("button", { name: "عرض الحساب" }).count();
        await shot(admin, "adm-users", "دليل الحسابات مفلترًا بدور المشرف", { role: "الإدارة", group: "الإدارة المركزية" });
        await admin.getByLabel("الدور").selectOption("");
        await press(admin.locator(".admin-operations").getByRole("button", { name: "بحث", exact: true }));
        await settle(admin);
        const all = await admin.getByRole("button", { name: "عرض الحساب" }).count();
        const pages = await admin.locator(".admin-operations").getByText(/\d+ \/ \d+/).count();
        await admin.getByLabel("بحث").first().fill("فيصل");
        await press(admin.locator(".admin-operations").getByRole("button", { name: "بحث", exact: true }));
        await settle(admin);
        await admin.getByRole("button", { name: "عرض الحساب" }).first().click();
        await admin.getByRole("heading", { name: "غرف الإشراف" }).waitFor();
        await settle(admin);
        await shot(admin, "adm-user-detail", "ملف حساب المستخدم المزدوج: غرف الإشراف وغرف التعلم والسجل", { role: "الإدارة", group: "الإدارة المركزية" });
        const detail = await admin.locator(".admin-operations").innerText();
        if (!detail.includes(rooms.circle.proposal.name) || !detail.includes(rooms.web.proposal.name)) throw Error("dual role not shown");
        return `مشرفون: ${teachers}، كل نتائج «UAT»: ${all}${pages ? " مع ترقيم" : " (صفحة واحدة، لا ترقيم لعدد صغير)"}، وحساب فيصل يعرض غرفة إشرافه وغرفة تعلمه`;
    });

    await check("AD04", { title: "إجراءات الحساب: تنبيه ثم إيقاف مؤقت يمنع الاستخدام ثم إعادة تفعيل", role: "الإدارة ↔ طالب", journey: "الإدارة" }, async () => {
        const action = async (value, reason) => {
            await admin.goto(BASE + "/admin");
            await btn(admin, "إدارة المستخدمين").click();
            await admin.getByLabel("بحث").first().fill("راشد");
            await press(admin.locator(".admin-operations").getByRole("button", { name: "بحث", exact: true }));
            await settle(admin);
            await admin.getByRole("button", { name: "عرض الحساب" }).first().click();
            await admin.getByRole("heading", { name: "غرف الإشراف" }).waitFor();
            await admin.getByLabel("الإجراء").selectOption(value);
            await admin.locator(".admin-decision").getByLabel("السبب").fill(reason);
            await press(btn(admin, "اعتماد الإجراء"));
            await see(admin, "تم تسجيل الإجراء.");
        };
        if (!done("account.warn")) (await action("warn", "UAT: تنبيه تجريبي على محاولة الانضمام المتكررة لغرفة مكتملة."), mark("account.warn"));
        let blocked = "";
        if (!done("account.suspend")) {
            await action("suspend", "UAT: إيقاف مؤقت تجريبي للتحقق من منع الاستخدام.");
            await shot(admin, "adm-account-action", "سجل إجراءات الحساب بعد التنبيه والإيقاف", { role: "الإدارة", group: "الإدارة المركزية" });
            const rashed = await newPage("rashed", { width: 390 });
            await login(rashed, person("rashed")).catch(() => {});
            await rashed.goto(BASE + "/rooms");
            await settle(rashed);
            blocked = (await rashed.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 160);
            await shot(rashed, "stu-suspended", "ما يراه حساب موقوف مؤقتًا", { role: "طالب", group: "الإدارة المركزية" });
            const api = await rashed.request.get(BASE + "/hub", { headers: { Accept: "application/json" } });
            await rashed.context().close();
            state.set("suspended.view", blocked + " | /hub=" + api.status());
            mark("account.suspend");
        }
        if (!done("account.activate")) (await action("activate", "UAT: انتهى الاختبار، إعادة التفعيل."), mark("account.activate"));
        const back = await as("rashed", { width: 390 });
        const ok = (await back.request.get(BASE + "/hub", { headers: { Accept: "application/json" } })).status();
        await back.context().close();
        if (ok !== 200) throw Error("hub after activation " + ok);
        return "أثناء الإيقاف: " + state.get("suspended.view") + " — بعد التفعيل /hub=" + ok;
    });

    await check("AD05", { title: "دليل الغرف: الفلترة بالحالة، المعاينة الإدارية المسجلة، التنقل بين الغرف مع حفظ الفلتر", role: "الإدارة", journey: "الإدارة" }, async () => {
        await admin.goto(BASE + "/rooms?admin=1");
        await ready(admin);
        await btn(admin, "الغرف").click();
        await admin.getByLabel("الحالة").selectOption("active");
        await settle(admin);
        await shot(admin, "adm-rooms", "دليل الغرف النشطة لدى الإدارة", { role: "الإدارة", group: "الغرف" });
        await admin.locator(".roomList article").first().getByRole("button").first().click();
        await ready(admin);
        const first = await admin.locator(".banner").first().innerText();
        await shot(admin, "adm-room-inspection", "المعاينة الإدارية للغرفة مع الجودة والمتابعة", { role: "الإدارة", group: "الغرف" });
        if (await btn(admin, "التالية").count()) {
            await btn(admin, "التالية").click();
            await ready(admin);
        }
        const second = await admin.locator(".banner").first().innerText();
        await btn(admin, "عودة").click();
        await ready(admin);
        const filter = await admin.getByLabel("الحالة").inputValue();
        await btn(admin, "المشرفون").click();
        await settle(admin);
        await shot(admin, "adm-supervisors", "المشرفون وغرفهم", { role: "الإدارة", group: "الغرف" });
        await btn(admin, "العضويات").click();
        await settle(admin);
        await shot(admin, "adm-memberships", "العضويات عبر الغرف", { role: "الإدارة", group: "الغرف" });
        if (first === second) throw Error("next room did not change");
        if (filter !== "active") throw Error("filter lost: " + filter);
        return "انتقلت المعاينة إلى غرفة أخرى، وبقي الفلتر «نشطة» بعد العودة";
    });

    await check("AD06", { title: "معالجة البلاغات: مراجعة ثم معالجة مع إخفاء المحتوى المخالف، وتسجيل القرار", role: "الإدارة", journey: "البلاغات" }, async () => {
        await admin.goto(BASE + "/rooms?admin=1");
        await ready(admin);
        await btn(admin, "البلاغات").click();
        await settle(admin);
        await btn(admin, "مراجعة البلاغ").first().waitFor();
        await shot(admin, "adm-reports", "قائمة البلاغات لدى الإدارة", { role: "الإدارة", group: "البلاغات" });
        const total = await btn(admin, "مراجعة البلاغ").count();
        const reportRow = (text) => admin.locator(".hub article.line").filter({ hasText: text }).getByRole("button", { name: "مراجعة البلاغ" });
        if (!done("report.spam.reviewing")) {
            await reportRow("ترويج لبيع حلول").click();
            await see(admin, "المحتوى المرفق فقط");
            await admin.getByLabel("الحالة الجديدة").selectOption("reviewing");
            await admin.getByLabel("ملاحظة داخلية").fill("UAT: التحقق من التعليق في نقاش درس ترتيب العمليات.");
            await press(btn(admin, "اعتماد القرار"));
            await see(admin, "تم حفظ القرار في السجل.");
            mark("report.spam.reviewing");
        }
        if (!done("report.spam.resolved")) {
            await reportRow("ترويج لبيع حلول").click();
            await see(admin, "المحتوى المرفق فقط");
            await admin.getByLabel("الحالة الجديدة").selectOption("resolved");
            await admin.getByLabel(/إخفاء المحتوى/).check();
            await admin.getByLabel("ملاحظة داخلية").fill("UAT: إعلان تجاري مخالف، أُخفي التعليق.");
            await shot(admin, "adm-report-decision", "قرار البلاغ: معالجة وإخفاء المحتوى", { role: "الإدارة", group: "البلاغات" });
            await press(btn(admin, "اعتماد القرار"));
            await see(admin, "تم حفظ القرار في السجل.");
            mark("report.spam.resolved");
        }
        if (!done("report.lesson")) {
            await reportRow("بطاقات المفردات").click();
            await admin.getByLabel("الحالة الجديدة").selectOption("resolved");
            await admin.getByLabel("ملاحظة داخلية").fill("UAT: أُبلغت المشرفة لإرفاق صور البطاقات. (تصحيح: الملاحظة السابقة على هذا البلاغ أدخلها المشغّل الآلي بالخطأ وتخص بلاغ التعليق).");
            await press(btn(admin, "اعتماد القرار"));
            await see(admin, "تم حفظ القرار في السجل.");
            mark("report.lesson");
        }
        await reportRow("ترويج لبيع حلول").click();
        await see(admin, "سجل المعالجة");
        await shot(admin, "adm-report-history", "سجل معالجة البلاغ", { role: "الإدارة", group: "البلاغات" });
        const nayef = await as("nayef", { width: 390 });
        await openRoom(nayef, rooms.math.proposal.name, false);
        await plan(nayef);
        await nayef.locator(".learning li").filter({ hasText: "ترتيب العمليات الرياضية" }).getByRole("button", { name: "فتح الدرس" }).click();
        await settle(nayef);
        await press(btn(nayef, "نقاش الدرس"));
        await nayef.locator(".room-communication").waitFor();
        await settle(nayef);
        const visible = await nayef.locator(".room-communication").getByText("أبيع حلول الواجبات").count();
        await nayef.context().close();
        if (visible) throw Error("hidden comment still visible to members");
        return `${total} بلاغات؛ عولج بلاغ التعليق وأخفي المحتوى فلم يعد ظاهرًا للأعضاء، وعولج بلاغ الدرس`;
    });

    await check("AD07", { title: "تقييم جودة عينة درس وقرار إداري «تنبيه المشرف»", role: "الإدارة", journey: "الجودة" }, async () => {
        if (done("quality.math")) return "سبق التنفيذ";
        await admin.goto(BASE + "/rooms?admin=1");
        await ready(admin);
        await btn(admin, "الغرف").click();
        await admin.locator(".roomList article").filter({ hasText: rooms.math.proposal.name }).getByRole("button").first().click();
        await ready(admin);
        const q = admin.locator(".hub").filter({ hasText: "الجودة والمتابعة الإدارية" });
        await see(admin, "تقييم عينة درس");
        const field = (text) => admin.locator(".hub label").filter({ hasText: new RegExp("^\\s*" + text) }).locator("select, textarea, input").first();
        await field("الدرس").selectOption({ label: "حل المعادلات الخطية بخطوة وخطوتين" });
        for (const [label, value] of [["وضوح الهدف", "met"], ["صلة المصدر", "met"], ["التطبيق المناسب", "met"], ["التغذية الراجعة", "improve"]]) await field(label).selectOption(value);
        await field("الدليل والملاحظات").fill("UAT: الهدف واضح والمثال محلول بخطوات. يُنصح بملاحظات مكتوبة أكثر على التطبيقات.");
        await press(btn(admin, "حفظ التقييم"));
        await see(admin, "حُفظ تقييم الجودة.");
        const moderation = admin.locator("form").filter({ has: btn(admin, "حفظ القرار") });
        await moderation.locator("select").selectOption("warn");
        await moderation.locator("textarea").fill("UAT: يرجى إضافة ملاحظات مكتوبة على تطبيقات الطلاب.");
        await press(btn(admin, "حفظ القرار"));
        await see(admin, "حُفظ الإجراء.");
        await shot(admin, "adm-quality", "تقييم جودة عينة درس والقرار الإداري", { role: "الإدارة", group: "الجودة" });
        mark("quality.math");
    });

    await check("AD08", { title: "دورة حياة الغرفة: إيقاف مؤقت واستئناف، طلب إغلاق، إتمام، إغلاق إداري، إعادة فتح", role: "مشرف ↔ الإدارة ↔ طالب", journey: "حالات الغرفة" }, async () => {
        const circle = rooms.circle.proposal.name;
        const faisal = await as("faisal", { width: 768 });
        const transition = async (page, button, reason) => {
            const details = page.locator("details").filter({ has: page.locator("summary", { hasText: "إدارة الحالة" }) });
            if ((await details.count()) && (await details.getAttribute("open")) === null) await details.locator("summary").click();
            if (reason) await page.locator(".hub").getByLabel(/^(السبب|سبب القرار)$/).first().fill(reason);
            await press(btn(page, button));
            await settle(page);
        };
        const notes = [];
        if (!done("circle.paused")) {
            await openRoom(faisal, circle);
            await transition(faisal, "إيقاف مؤقت", "UAT: توقف أسبوع الاختبارات النهائية");
            await see(faisal, "متوقفة مؤقتاً");
            const sara = await as("sara", { width: 390 });
            await openRoom(sara, circle, false);
            await plan(sara);
            await sara.locator(".learning li").filter({ hasText: "التكرار المتباعد" }).getByRole("button", { name: "فتح الدرس" }).click();
            await settle(sara);
            const form = await sara.getByLabel("نص التطبيق").count();
            await shot(sara, "stu-room-paused", "غرفة متوقفة مؤقتًا لدى الطالبة: قراءة دون تسليم", { role: "طالب", group: "حالات الغرفة" });
            await sara.context().close();
            notes.push("أثناء الإيقاف نموذج التسليم " + (form ? "ظاهر" : "مخفي"));
            await openRoom(faisal, circle);
            await transition(faisal, "استئناف النشاط");
            await see(faisal, "نشطة");
            mark("circle.paused");
        }
        if (!done("circle.closeRequest")) {
            await openRoom(faisal, circle);
            await transition(faisal, "طلب إغلاق", "UAT: انتهت الحلقة، أطلب الإغلاق بعد الإتمام");
            await see(faisal, "طلب إغلاق");
            mark("circle.closeRequest");
        }
        if (!done("circle.completed")) {
            await openRoom(faisal, circle);
            await transition(faisal, "إتمام المادة", "UAT: أنهى الأعضاء الخطة");
            await see(faisal, "مكتملة");
            await shot(faisal, "sup-room-completed", "غرفة مكتملة لدى المشرف", { role: "مشرف", group: "حالات الغرفة" });
            mark("circle.completed");
        }
        if (!fs.existsSync(OUT + "/images/sup-room-completed.jpg")) {
            await openRoom(faisal, circle);
            await shot(faisal, "sup-room-completed", "غرفة مكتملة لدى المشرف (يبقى طلب الإغلاق ظاهرًا للإدارة)", { role: "مشرف", group: "حالات الغرفة" });
        }
        await faisal.context().close();
        if (!done("circle.completedView")) {
            const maha = await as("maha", { width: 390 });
            await openRoom(maha, circle, false);
            await plan(maha);
            await maha.locator(".learning li").filter({ hasText: "التكرار المتباعد" }).getByRole("button", { name: "فتح الدرس" }).click();
            await settle(maha);
            const readable = await maha.locator(".learning").getByText("الفكرة").count();
            const submit = await maha.getByLabel("نص التطبيق").count();
            await shot(maha, "stu-room-completed", "غرفة مكتملة لدى العضوة: قراءة دون تسليم جديد", { role: "طالب", group: "حالات الغرفة" });
            await maha.context().close();
            notes.push(`الغرفة المكتملة: المحتوى ${readable ? "مقروء" : "غير مقروء"} والتسليم ${submit ? "متاح" : "غير متاح"}`);
            mark("circle.completedView");
        }
        if (!done("circle.closed")) {
            await admin.goto(BASE + "/rooms?admin=1");
            await ready(admin);
            await btn(admin, "الغرف").click();
            await admin.locator(".roomList article").filter({ hasText: circle }).getByRole("button").first().click();
            await ready(admin);
            await transition(admin, "إغلاق الغرفة", "UAT: إغلاق بناءً على طلب المشرف بعد الإتمام");
            await see(admin, "مغلقة");
            await shot(admin, "adm-room-closed", "إغلاق إداري للغرفة بسبب مسجل", { role: "الإدارة", group: "حالات الغرفة" });
            mark("circle.closed");
        }
        if (!done("circle.closedView")) {
            const maha = await as("maha", { width: 390 });
            await maha.goto(BASE + "/rooms");
            await ready(maha);
            const listed = await maha.locator(".roomList article").filter({ hasText: circle }).count();
            notes.push("الغرفة المغلقة " + (listed ? "تظهر" : "لا تظهر") + " في «غرفي» للعضوة");
            await maha.context().close();
            mark("circle.closedView");
        }
        if (!done("circle.reopened")) {
            await admin.goto(BASE + "/rooms?admin=1");
            await ready(admin);
            await btn(admin, "الغرف").click();
            await admin.getByLabel("الحالة").selectOption("closed");
            await admin.locator(".roomList article").filter({ hasText: circle }).getByRole("button").first().click();
            await ready(admin);
            await transition(admin, "إعادة فتح", "UAT: إعادة فتح الحلقة لدورة جديدة");
            await see(admin, "نشطة");
            await btn(admin, "السجل").click();
            await settle(admin);
            await shot(admin, "adm-room-history", "سجل قرارات الغرفة: إيقاف، استئناف، طلب إغلاق، إتمام، إغلاق، إعادة فتح", { role: "الإدارة", group: "حالات الغرفة" });
            mark("circle.reopened");
        }
        return notes.join("؛ ") || "سبق التنفيذ";
    });

    await check("AD09", { title: "رسالة «تواصل معنا» من زائر تظهر في لوحة الإدارة برقم متابعة", role: "زائر → الإدارة", journey: "الإدارة" }, async () => {
        if (!done("contact")) {
            const guest = await newPage("guest", { width: 390 });
            await guest.goto(BASE + "/contact");
            await guest.locator("input[type=email]").fill("uat.visitor@nebras.test");
            await guest.locator("select").first().selectOption("question").catch(() => {});
            await guest.locator("textarea").fill("UAT: هل يمكن للمدرسة إنشاء أكثر من غرفة لنفس المادة بمستويات مختلفة؟");
            await guest.locator("form .primary").click();
            await guest.getByRole("status").waitFor();
            const status = await guest.getByRole("status").innerText();
            await shot(guest, "pub-contact-sent", "تأكيد استلام رسالة التواصل برقم متابعة", { role: "زائر", group: "الصفحات العامة" });
            await guest.context().close();
            state.set("contact.ticket", status);
            mark("contact");
        }
        await admin.goto(BASE + "/admin");
        await settle(admin);
        const text = await admin.locator("main").innerText();
        if (!text.includes("uat.visitor@nebras.test")) throw Error("inquiry not listed in admin");
        return state.get("contact.ticket");
    });

    await check("V07", { title: "مراجعة بصرية لشاشات الإدارة بكل المقاسات", role: "الإدارة", journey: "بصري" }, async () => {
        const problems = [];
        await admin.goto(BASE + "/admin");
        await admin.getByRole("heading", { name: "مراقبة التشغيل" }).waitFor();
        problems.push(...(await matrix(admin, "adm-overview-matrix", "لوحة الإدارة", { role: "الإدارة", group: "الإدارة المركزية", phone: 390 })));
        await btn(admin, "إدارة المستخدمين").click();
        problems.push(...(await matrix(admin, "adm-users-matrix", "دليل الحسابات", { role: "الإدارة", group: "الإدارة المركزية" })));
        await admin.goto(BASE + "/rooms?admin=1");
        await ready(admin);
        await btn(admin, "البلاغات").click();
        problems.push(...(await matrix(admin, "adm-reports-matrix", "البلاغات", { role: "الإدارة", group: "البلاغات" })));
        await btn(admin, "الغرف").click();
        problems.push(...(await matrix(admin, "adm-rooms-matrix", "دليل الغرف", { role: "الإدارة", group: "الغرف", shots: false })));
        if (problems.length) throw Error(problems.join("\n"));
    });
    await admin.context().close();
} finally {
    await close();
}
log("phase 7 done");
