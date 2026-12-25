// Phase 8 — permissions, edge cases and local hosting-readiness checks (safe and limited).
import { BASE, ROOT, PHP, launch, close, as, newPage, person, check, shot, state, btn, hub, ready, settle, log, press, blocked, readJson } from "./lib.mjs";
import { rooms } from "./community.mjs";
import { openRoom, tab, plan } from "./hub.mjs";
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const json = { headers: { Accept: "application/json" } };
const room = (key) => state.get("room." + key);
const done = (k) => state.get("done." + k);
const mark = (k, note = new Date().toISOString()) => state.set("done." + k, note);

await launch();
try {
    await check("E01", { title: "منع الطالب من لوحة الإدارة ومسارات الإدارة", role: "طالب", journey: "الصلاحيات" }, async () => {
        const page = await as("omar", { width: 390 });
        const admin = await page.request.get(BASE + "/admin", { maxRedirects: 0 });
        const ops = await page.request.get(BASE + "/hub/admin-operations/dashboard", json);
        const decide = await page.request.post(BASE + "/hub/proposals/1/decision", { ...json, data: { state: "approved", capacity: 5 } });
        await page.goto(BASE + "/rooms?admin=1");
        await settle(page);
        const text = await page.locator("main").innerText();
        await shot(page, "edge-student-admin", "طالب يحاول فتح إدارة الغرف: رسالة صلاحية", { role: "طالب", group: "الحالات الاستثنائية" });
        await page.context().close();
        const statuses = `/admin=${admin.status()} · /hub/admin-operations=${ops.status()} · قرار طلب=${decide.status()}`;
        if (admin.status() !== 403 || ops.status() !== 403 || ![403, 419].includes(decide.status())) throw Error(statuses);
        return statuses + " · الواجهة: " + (text.match(/صلاحيتك[^\n]*/) || ["—"])[0];
    });

    await check("E02", { title: "منع المشرف من إدارة غرفة مشرف آخر", role: "مشرف", journey: "الصلاحيات" }, async () => {
        const page = await as("khalid", { width: 1366 });
        await page.goto(BASE + "/rooms");
        const token = decodeURIComponent((await page.context().cookies()).find((c) => c.name === "XSRF-TOKEN").value);
        const h = { headers: { Accept: "application/json", "X-XSRF-TOKEN": token } };
        const view = await page.request.get(`${BASE}/hub/rooms/${room("math")}`, json);
        const settings = await page.request.post(`${BASE}/hub/rooms/${room("math")}/settings`, { ...h, data: { intro: "x", color: "blue", icon: "book", privacy: "link", visible: true, alerts: true } });
        const invite = await page.request.post(`${BASE}/hub/rooms/${room("math")}/invite`, { ...h, data: {} });
        const lesson = await page.request.post(`${BASE}/hub/learning/${room("math")}/units`, { ...h, data: { title: "UAT اختراق" } });
        await page.context().close();
        const s = `عرض=${view.status()} إعدادات=${settings.status()} دعوة=${invite.status()} وحدة=${lesson.status()}`;
        if ([settings, invite, lesson].some((r) => r.status() < 400)) throw Error(s);
        return s;
    });

    await check("E03", { title: "منع غير الأعضاء من المحتوى الخاص والغلاف والدروس", role: "طالب غير عضو", journey: "الصلاحيات" }, async () => {
        const page = await as("rashed", { width: 390 });
        const codes = {};
        for (const [label, url] of [["الغرفة", `/hub/rooms/${room("web")}`], ["الخطة", `/hub/learning/${room("web")}`], ["الدرس", `/hub/learning/${room("web")}/lessons/1`], ["الرسائل", `/hub/communication/${room("web")}`], ["الغلاف", `/hub/cover/${room("web")}`], ["المتابعة", `/hub/followup/${room("web")}`]])
            codes[label] = (await page.request.get(BASE + url, json)).status();
        await page.context().close();
        const guest = await newPage("guest", { width: 390 });
        const anon = (await guest.request.get(`${BASE}/hub/rooms/${room("web")}`, { maxRedirects: 0 })).status();
        await guest.context().close();
        const s = Object.entries(codes).map(([k, v]) => `${k}=${v}`).join(" ") + ` · زائر=${anon}`;
        if (Object.values(codes).some((c) => c < 400) || ![302, 401].includes(anon)) throw Error(s);
        return s;
    });

    await check("E04", { title: "المشرف الوحيد لا يملك «مغادرة الغرفة» لغرفته", role: "مشرف", journey: "الحالات الاستثنائية" }, async () => {
        const page = await as("khalid", { width: 390 });
        await openRoom(page, rooms.web.proposal.name);
        const leave = await btn(page, "مغادرة الغرفة").count();
        await page.context().close();
        if (leave) throw Error("owner can leave own room");
        return "زر المغادرة غير ظاهر للمشرف؛ الإغلاق يمر عبر «طلب إغلاق» للإدارة";
    });

    blocked("E05", { title: "رفض الدعوة المنتهية (بعد 7 أيام)", role: "طالب", journey: "الحالات الاستثنائية" }, "يتطلب مرور 7 أيام أو تعديل الوقت/البيانات مباشرة، وهو ممنوع في هذا الاختبار. المغطى: الدعوة الملغاة بإعادة الإصدار (M07)، ورحلة J18 الآلية تغطي المنتهية ببيانات اختبار معزولة.");

    await check("E06", { title: "مدخلات ناقصة وغير صحيحة: السعة أقل من المتوقع، ساعات غير صالحة، رسالة قصيرة", role: "مشرف / طالب / زائر", journey: "الحالات الاستثنائية" }, async () => {
        const notes = [];
        if (done("e06.proposal")) notes.push(done("e06.proposal"));
        else {
        const sup = await as("reem", { width: 1366 });
        await sup.goto(BASE + "/rooms");
        await ready(sup);
        await btn(sup, "طلب غرفة مجانية").click();
        const labels = sup.locator(".editor .formGrid > label");
        await labels.first().waitFor();
        const values = ["UAT طلب ناقص للاختبار", "الإنجليزية", "لغات", "وصف", "مبتدئ", "", "هدف", "", "30", "10"];
        for (let i = 0; i < values.length; i++) if (values[i]) await labels.nth(i).locator("input, textarea").first().fill(values[i]);
        await btn(sup, "التالي").click();
        await sup.locator("progress[value='2']").waitFor();
        for (const [i, v] of ["", "6", "2", "3", "مصادر", "طريقة", "", "أسبوعية"].entries()) if (v) await labels.nth(i).locator("input, textarea, select").first().fill(v);
        await btn(sup, "التالي").click();
        await sup.locator("progress[value='3']").waitFor();
        for (const [i, v] of ["شروط", "", "", "إتمام"].entries()) if (v) await labels.nth(i).locator("input, textarea").first().fill(v);
        await btn(sup, "التالي").click();
        await sup.getByRole("checkbox", { name: /أؤكد/ }).check();
        await btn(sup, "إرسال الطلب").click();
        const alert = sup.locator(".editor [role=alert]");
        await alert.waitFor();
        notes.push("طلب الغرفة: " + (await alert.innerText()));
        await shot(sup, "edge-invalid-capacity", "رفض طلب غرفة سعته أقل من العدد المتوقع", { role: "مشرف", group: "الحالات الاستثنائية" });
        await btn(sup, "حفظ وخروج").click();
        await settle(sup);
        await sup.context().close();
        mark("e06.proposal", notes.at(-1));
        }
        const stu = await as("dana", { width: 390 });
        await stu.goto(BASE + "/profile");
        await stu.getByLabel("الساعات المتاحة أسبوعياً").fill("200");
        await stu.locator("form .primary").click();
        await stu.waitForTimeout(800);
        const native = await stu.getByLabel("الساعات المتاحة أسبوعياً").evaluate((e) => e.validationMessage);
        notes.push("الساعات 200: " + (native ? "منعها المتصفح (" + native + ")" : await stu.locator(".error").first().innerText()));
        await stu.context().close();
        const guest = await newPage("guest", { width: 390 });
        await guest.goto(BASE + "/contact");
        await guest.locator("input[type=email]").fill("uat.visitor@nebras.test");
        await guest.locator("textarea").fill("abc");
        await guest.locator("form .primary").click();
        await guest.waitForTimeout(800);
        const contactNative = await guest.locator("textarea").evaluate((e) => e.validationMessage);
        const contactServer = await guest.locator(".error, [role=alert]").first().innerText().catch(() => "");
        notes.push("تواصل «abc»: " + (contactServer || (contactNative ? "منعها المتصفح (" + contactNative + ")" : "لم تظهر رسالة")));
        await shot(guest, "edge-contact-short", "رسالة تواصل أقصر من الحد الأدنى", { role: "زائر", group: "الحالات الاستثنائية" });
        await guest.context().close();
        state.set("draft.invalid", "UAT طلب ناقص للاختبار");
        return notes.join(" · ");
    });

    await check("E07", { title: "الضغط المتكرر على «نشر التعليق» لا يكرر المشاركة", role: "طالب", journey: "الحالات الاستثنائية" }, async () => {
        if (done("e07")) return "سبق التنفيذ";
        mark("e07");
        const page = await as("dana", { width: 390 });
        await openRoom(page, rooms.english.proposal.name, false);
        await plan(page);
        await page.locator(".learning li").filter({ hasText: "بناء جمل بسيطة" }).getByRole("button", { name: "فتح الدرس" }).click();
        await settle(page);
        await press(btn(page, "نقاش الدرس"));
        const feed = page.locator(".room-communication");
        await feed.waitFor();
        await settle(page);
        const text = "I study English every day. UAT double-click test.";
        const before = await feed.getByText(text).count();
        await page.getByLabel("نص التعليق").fill(text);
        const post = btn(page, "نشر التعليق");
        await post.evaluate((el) => el.scrollIntoView({ block: "center" }));
        await post.dblclick();
        await page.waitForTimeout(1500);
        await press(btn(page, "تحديث النقاش"));
        await settle(page);
        const after = await feed.getByText(text).count();
        await page.context().close();
        if (after - before !== 1) throw Error(`posted ${after - before} times`);
        return "نقرتان متتاليتان نشرتا تعليقًا واحدًا";
    });

    await check("E08", { title: "انتهاء الجلسة أثناء الاستخدام: رسالة واضحة دون فقدان صامت", role: "طالب", journey: "الحالات الاستثنائية" }, async () => {
        const page = await as("dana", { width: 390 });
        await page.getByRole("link", { name: "الرسائل", exact: true }).click();
        await ready(page);
        await btn(page, rooms.english.proposal.name).click();
        await page.locator(".room-communication").waitFor();
        await settle(page); // no request in flight, so no response can restore the cookie
        await page.context().clearCookies();
        await page.getByLabel("نص الرسالة").fill("UAT: رسالة بعد انتهاء الجلسة (يجب ألا تُرسل)");
        await press(btn(page, "إرسال الرسالة"));
        await page.waitForTimeout(1500);
        const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
        await shot(page, "edge-session-expired", "إرسال رسالة بعد انتهاء الجلسة", { role: "طالب", group: "الحالات الاستثنائية" });
        await page.context().close();
        const msg = (text.match(/انتهت الجلسة[^.]*/) || [""])[0];
        if (!msg) throw Error("no visible session message: " + text.slice(0, 200));
        const owner = await as("reem", { width: 390 });
        const feed = await (await owner.request.get(`${BASE}/hub/communication/${room("english")}?channel=messages`, json)).json();
        const id = feed.learners.find((l) => l.name === person("dana").name).id;
        const thread = await (await owner.request.get(`${BASE}/hub/communication/${room("english")}?channel=messages&learner=${id}`, json)).json();
        await owner.context().close();
        if (thread.items.some((i) => i.body.includes("يجب ألا تُرسل"))) throw Error("message stored after session expiry");
        return "ظهر «" + msg + "» ولم تُحفظ الرسالة (419)";
    });

    await check("E09", { title: "عدم وصول الملفات الداخلية عبر الويب (.env و.git والسجلات والتخزين الخاص)", role: "زائر", journey: "جاهزية الاستضافة" }, async () => {
        const guest = await newPage("guest", { width: 390 });
        const results = {};
        for (const path of ["/.env", "/.git/config", "/composer.json", "/artisan", "/storage/logs/laravel.log", "/vendor/autoload.php", "/storage/app/private/avatars", "/.local/private/root.cnf", "/build/manifest.json"])
            results[path] = (await guest.request.get(BASE + path, { maxRedirects: 0 })).status();
        await guest.context().close();
        const exposed = Object.entries(results).filter(([p, s]) => p !== "/build/manifest.json" && s === 200);
        if (exposed.length) throw Error("exposed: " + JSON.stringify(exposed));
        return Object.entries(results).map(([p, s]) => `${p}=${s}`).join(" ");
    });

    await check("E10", { title: "إعدادات التشغيل المحلية: APP_DEBUG مغلق وصفحات الخطأ عربية دون تفاصيل تقنية", role: "زائر", journey: "جاهزية الاستضافة" }, async () => {
        const env = fs.readFileSync(ROOT + "/.env", "utf8");
        const debug = (env.match(/^APP_DEBUG=(.*)$/m) || [])[1];
        const guest = await newPage("guest", { width: 390 });
        await guest.goto(BASE + "/hub/rooms/999999");
        await settle(guest);
        const text = await guest.locator("body").innerText();
        await guest.goto(BASE + "/no-such-page");
        const notFound = await guest.locator("body").innerText();
        await guest.context().close();
        if (debug !== "false" || /Stack trace|Illuminate\\|vendor\//.test(text + notFound)) throw Error("debug " + debug);
        return `APP_DEBUG=${debug}؛ صفحة 404: «${notFound.replace(/\s+/g, " ").slice(0, 60)}»`;
    });

    await check("E11", { title: "النسخ الاحتياطي المحلي يشمل قاعدة البيانات والمرفقات مع بصمة SHA-256 (دون استعادة)", role: "تشغيل", journey: "جاهزية الاستضافة" }, async () => {
        const out = state.get("backup.file") ? "Backup created: " + state.get("backup.file") : execFileSync(PHP, ["artisan", "nebras:backup"], { cwd: ROOT, encoding: "utf8" }).trim();
        const name = (out.match(/Backup created: (\S+\.zip)/) || [])[1];
        if (!name) throw Error(out);
        const file = `${ROOT}/storage/app/nebras-backups/${name}`;
        const dump = execFileSync(PHP, ["-r", "$z=new ZipArchive;$z->open($argv[1]);for($i=0;$i<$z->numFiles;$i++)echo $z->getNameIndex($i),PHP_EOL;echo \"MANIFEST:\",$z->getFromName(\"manifest.json\");", file], { encoding: "utf8" });
        const [names, manifestText] = dump.split("MANIFEST:");
        const list = names.split(/\r?\n/).filter(Boolean);
        const manifest = JSON.parse(manifestText);
        const files = list.filter((f) => !["database.sql", "manifest.json"].includes(f));
        state.set("backup.file", name);
        if (!list.includes("database.sql") || !files.length) throw Error(list.join(", "));
        return `${name}: database.sql + ${files.length} ملفًا (أغلفة وصور ومرفقات) + manifest.json (${Object.keys(manifest).join("، ")})؛ ${(fs.statSync(file).size / 1024).toFixed(0)} KB`;
    });

    await check("E12", { title: "تحديث نبضات الجدولة والعامل تلقائيًا وظهور النسخة في لوحة الإدارة", role: "الإدارة", journey: "جاهزية الاستضافة" }, async () => {
        const { adminVerify } = await import("./lib.mjs");
        const admin = await as("admin", { width: 1366 });
        await adminVerify(admin);
        await admin.goto(BASE + "/admin");
        await admin.getByRole("heading", { name: "مراقبة التشغيل" }).waitFor();
        await settle(admin);
        const text = (await admin.locator("main").innerText()).replace(/\s+/g, " ");
        await shot(admin, "adm-health-after", "مراقبة التشغيل بعد النسخ الاحتياطي ومرور دورات الجدولة", { role: "الإدارة", group: "الإدارة المركزية" });
        await admin.context().close();
        const stamp = (label) => (text.match(new RegExp(label + "\\s*(\\d{4}-\\d\\d-\\d\\dT[\\d:]+)")) || [])[1];
        const before = state.get("health.before") || {};
        const now = { scheduler: stamp("آخر نبضة للجدولة"), worker: stamp("آخر نبضة للعامل"), backup: (text.match(/آخر نسخة موثقة\s*([^·]{1,60})/) || [])[1] };
        const s = `قبل: جدولة ${String(before.scheduler).slice(0, 19)} · بعد: جدولة ${now.scheduler} عامل ${now.worker} · النسخة: ${now.backup}`;
        if (!now.scheduler || String(before.scheduler).startsWith(now.scheduler)) throw Error("scheduler heartbeat did not advance: " + s);
        return s;
    });

    await check("E13", { title: "أخطاء JavaScript وطلبات الشبكة الفاشلة خلال كل الرحلات", role: "الجميع", journey: "جاهزية الاستضافة" }, async () => {
        const events = readJson("D:/pro/nbras/review/production-uat/data/browser-events.json", []);
        const pageErrors = events.filter((e) => e.kind === "pageerror");
        const failed = events.filter((e) => e.kind === "requestfailed" && !/ERR_ABORTED/.test(e.text));
        const http5 = events.filter((e) => /^http5/.test(e.kind));
        const summary = { total: events.length, pageerror: pageErrors.length, requestfailed: failed.length, http5xx: http5.length, http4xx: events.filter((e) => /^http4/.test(e.kind)).length };
        state.set("events.summary", summary);
        if (pageErrors.length || http5.length) throw Error(JSON.stringify(summary) + " " + JSON.stringify([...pageErrors, ...http5].slice(0, 3)));
        return JSON.stringify(summary);
    });

    await check("V08", { title: "مراجعة بصرية للحالات الفارغة والحسابات الجديدة", role: "طالب", journey: "بصري" }, async () => {
        const page = await as("rashed", { width: 360 });
        await page.goto(BASE + "/rooms");
        await ready(page);
        await shot(page, "stu-rooms-empty", "«غرفي» لطالب بلا عضويات (حالة فارغة، 360px)", { role: "طالب", group: "الحالات الفارغة" });
        await page.getByRole("link", { name: "الرسائل", exact: true }).click();
        await ready(page);
        await shot(page, "stu-messages-empty", "الرسائل لطالب بلا غرف (حالة فارغة)", { role: "طالب", group: "الحالات الفارغة" });
        await page.context().close();
    });
} finally {
    await close();
}
log("phase 8 done");
