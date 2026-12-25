// Phase 9 — remaining journeys: room data change request, search, keyboard use, loading state, long content, census.
import { BASE, launch, close, as, newPage, person, check, shot, state, btn, hub, ready, settle, matrix, log, press, adminVerify, login, OUT } from "./lib.mjs";
import { rooms } from "./community.mjs";
import { openRoom, tab, plan } from "./hub.mjs";
import fs from "node:fs";

const done = (k) => state.get("done." + k);
const mark = (k) => state.set("done." + k, new Date().toISOString());
const json = { headers: { Accept: "application/json" } };

await launch();
try {
    await check("X10", { title: "طلب المشرف تعديل بيانات الغرفة (الوصف والسعة) واعتماد الإدارة له على الغرفة نفسها", role: "مشرف ↔ الإدارة", journey: "تجهيز الغرف" }, async () => {
        const name = rooms.web.proposal.name;
        if (!done("change.request")) {
            const khalid = await as("khalid", { width: 1366 });
            await openRoom(khalid, name);
            await tab(khalid, "الخطة");
            await khalid.locator("summary", { hasText: "بيانات الغرفة والضوابط" }).click();
            await press(btn(khalid, "طلب تعديل البيانات والضوابط"));
            const labels = khalid.locator(".editor .formGrid > label");
            await labels.first().waitFor();
            if (!(await labels.nth(1).locator("input").evaluate((e) => e.readOnly))) throw Error("subject is editable in a change request");
            await labels.nth(3).locator("textarea").fill(rooms.web.proposal.summary + " أضيف مشروع جماعي صغير في نهاية الوحدة الرابعة.");
            await labels.nth(9).locator("input").fill("30");
            await shot(khalid, "sup-change-request", "طلب تعديل بيانات غرفة قائمة (المادة ثابتة للقراءة)", { role: "مشرف", group: "طلبات الغرف" });
            for (let i = 0; i < 3; i++) {
                await btn(khalid, "التالي").click();
                await khalid.locator(`progress[value="${i + 2}"]`).waitFor();
            }
            await khalid.getByRole("checkbox", { name: /أؤكد/ }).check();
            await btn(khalid, "إرسال الطلب").click();
            await hub(khalid).getByText("تم تحديث طلباتك").first().waitFor();
            await khalid.context().close();
            mark("change.request");
        }
        if (!done("change.approved")) {
            const admin = await as("admin", { width: 1366 });
            await adminVerify(admin);
            await admin.goto(BASE + "/rooms?admin=1");
            await ready(admin);
            const item = admin.locator("details.card").filter({ hasText: "تعديل الغرفة رقم" }).filter({ hasText: name }).first();
            await item.locator("summary").click();
            await item.getByLabel("السعة المعتمدة").fill("30");
            await item.getByLabel("ملاحظة داخلية").fill("UAT: تعديل وصف وسعة معقول.");
            await item.getByRole("button", { name: "اعتماد" }).click();
            await hub(admin).getByText("سُجّل القرار").first().waitFor();
            await admin.context().close();
            mark("change.approved");
        }
        const sara = await as("sara", { width: 390 });
        await sara.goto(BASE + "/rooms");
        await ready(sara);
        const card = await sara.locator(".roomList article").filter({ hasText: name }).innerText();
        await openRoom(sara, name, false);
        const main = await hub(sara).innerText();
        await sara.context().close();
        if (!/\/\s*30/.test(card) || !main.includes("مشروع جماعي صغير")) throw Error("change not applied: " + card.replace(/\s+/g, " "));
        return "بعد الاعتماد: السعة 30 والوصف الجديد ظاهر للطالبة، والمادة لم تتغير";
    });

    await check("X11", { title: "البحث في «غرفي» وفلترة الحالة", role: "طالب", journey: "التنقل" }, async () => {
        const sara = await as("sara", { width: 390 });
        await sara.goto(BASE + "/rooms");
        await ready(sara);
        await sara.getByLabel("بحث").fill("الإنجليزية");
        await settle(sara);
        const one = await sara.locator(".roomList article").count();
        await shot(sara, "stu-rooms-search", "البحث في «غرفي» بكلمة «الإنجليزية»", { role: "طالب", group: "الانضمام" });
        await sara.getByLabel("بحث").fill("كيمياء");
        await settle(sara);
        const none = await sara.locator(".roomList article").count();
        await sara.context().close();
        if (one !== 1 || none !== 0) throw Error(`search: ${one}, ${none}`);
        return "«الإنجليزية» ← غرفة واحدة، «كيمياء» ← لا نتائج مع رسالة فارغة";
    });

    await check("X12", { title: "الاستخدام بلوحة المفاتيح: الدخول بالتنقل Tab وEnter وإبراز التركيز", role: "طالب", journey: "إمكانية الوصول" }, async () => {
        const page = await newPage("omar", { width: 1366 });
        await page.goto(BASE + "/login");
        await page.locator("input[type=email]").focus();
        await page.keyboard.type(person("omar").email);
        await page.keyboard.press("Tab");
        const onPassword = await page.evaluate(() => document.activeElement?.getAttribute("type"));
        await page.keyboard.type(fs.readFileSync("D:/pro/nbras/.local/private/uat-password.txt", "utf8").trim());
        await page.keyboard.press("Enter");
        await page.waitForURL((u) => u.pathname === "/today", { waitUntil: "commit" });
        await settle(page);
        const focus = [];
        for (let i = 0; i < 6; i++) {
            await page.keyboard.press("Tab");
            focus.push(await page.evaluate(() => {
                const el = document.activeElement;
                const s = getComputedStyle(el);
                return { tag: el.tagName, text: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 20), ring: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 || s.boxShadow !== "none" };
            }));
        }
        await shot(page, "acc-keyboard-focus", "تنقل لوحة المفاتيح: إبراز العنصر المحدد", { role: "طالب", group: "إمكانية الوصول", full: false });
        await page.context().close();
        const withoutRing = focus.filter((f) => !f.ring);
        if (onPassword !== "password") throw Error("Tab did not reach password");
        return `Tab من البريد إلى كلمة المرور ثم Enter للدخول؛ ${focus.length - withoutRing.length}/${focus.length} عناصر بإبراز تركيز ظاهر` + (withoutRing.length ? ` (دونه: ${withoutRing.map((f) => f.tag + " " + f.text).join("، ")})` : "");
    });

    await check("X13", { title: "حالة التحميل على اتصال بطيء", role: "طالب", journey: "بصري" }, async () => {
        const page = await as("dana", { width: 390 });
        await page.route(/\/hub\/today$/, async (route) => {
            const response = await route.fetch();
            await new Promise((r) => setTimeout(r, 2500));
            await route.fulfill({ response });
        });
        await page.goto(BASE + "/today");
        const loading = page.getByText("جارٍ تحميل المتابعة…");
        await loading.waitFor({ timeout: 5000 });
        await shot(page, "stu-loading", "حالة التحميل في لوحة اليوم (اتصال بطيء)", { role: "طالب", group: "الحالات الفارغة", full: false });
        await page.getByRole("region", { name: "متابعة التعلم" }).getByRole("link", { name: "متابعة الغرفة" }).first().waitFor();
        await page.context().close();
        return "ظهرت «جارٍ تحميل المتابعة…» ثم بيانات المتابعة";
    });

    await check("X14", { title: "المحتوى الطويل ورابط طويل دون مسافات لا يسببان تمريرًا أفقيًا", role: "طالب", journey: "بصري" }, async () => {
        const page = await as("sara", { width: 360 });
        await openRoom(page, rooms.english.proposal.name, false);
        await plan(page);
        await page.locator(".learning li").filter({ hasText: "التعارف: Greetings and Introductions" }).getByRole("button", { name: "فتح الدرس" }).click();
        await settle(page);
        await press(btn(page, "نقاش الدرس"));
        const feed = page.locator(".room-communication");
        await feed.waitFor();
        await settle(page);
        if (!done("long.comment")) {
            const long = "ملخصي للدرس: " + "التحية ثم الاسم ثم البلد ثم العمر، ونختم بعبارة لطيفة. ".repeat(8) + " المصدر: https://example.org/very/long/path/without/any/spaces/for/the/overflow/check/Greetings-and-Introductions-Practice-Sheet-Level-1";
            await page.getByLabel("نص التعليق").fill(long);
            await press(btn(page, "نشر التعليق"));
            await feed.getByText("ملخصي للدرس").first().waitFor();
            mark("long.comment");
        }
        const problems = await matrix(page, "stu-long-content", "نقاش بمحتوى طويل ورابط طويل", { role: "طالب", group: "النقاش" });
        await page.context().close();
        if (problems.length) throw Error(problems.join("\n"));
        return "لا تمرير أفقي في كل المقاسات مع تعليق طويل ورابط بلا مسافات";
    });

    await check("X15", { title: "جرد المجتمع التعليمي عبر واجهات المنصة (الحسابات والغرف والدروس والنشاط)", role: "الإدارة", journey: "النتائج النهائية" }, async () => {
        const census = { rooms: {} };
        let lessons = 0;
        for (const [key, r] of Object.entries(rooms)) {
            const owner = await as(r.owner, { width: 390 });
            const id = state.get("room." + key);
            const detail = await (await owner.request.get(`${BASE}/hub/rooms/${id}`, json)).json();
            const learning = await (await owner.request.get(`${BASE}/hub/learning/${id}`, json)).json();
            const all = learning.units.flatMap((u) => u.lessons);
            const published = all.filter((l) => l.publish_at && new Date(l.publish_at.replace(" ", "T") + (/Z|\+/.test(l.publish_at) ? "" : "Z")) <= new Date()).length;
            const follow = await (await owner.request.get(`${BASE}/hub/followup/${id}`, json)).json();
            const done = follow.rows.reduce((n, row) => n + row.cells.filter((c) => c.completed).length, 0);
            census.rooms[key] = { name: r.proposal.name, state: detail.room.state, members: detail.members.filter((m) => m.state === "active").length, capacity: detail.room.capacity, units: learning.units.length, lessons: all.length, published, scheduled: all.filter((l) => l.publish_at).length - published, drafts: all.filter((l) => !l.publish_at).length, completedCells: done };
            lessons += all.length;
            await owner.context().close();
        }
        const admin = await as("admin", { width: 1366 });
        await adminVerify(admin);
        const dash = await (await admin.request.get(`${BASE}/hub/admin-operations/dashboard`, json)).json();
        const users = await (await admin.request.get(`${BASE}/hub/admin-operations/users?q=UAT`, json)).json();
        await admin.context().close();
        census.lessons = lessons;
        census.dashboard = dash;
        census.users = users.total ?? users.data?.length;
        census.attempts = dash?.metrics?.attempts ?? dash?.activity?.attempts ?? dash?.attempts ?? null;
        fs.writeFileSync(`${OUT}/data/census.json`, JSON.stringify(census, null, 2));
        return Object.values(census.rooms).map((r) => `${r.name}: ${r.state}، ${r.members} أعضاء/${r.capacity}، ${r.units} وحدات، ${r.lessons} دروس (${r.published} منشور، ${r.scheduled} مجدول، ${r.drafts} مسودة)`).join(" | ") + ` · حسابات UAT: ${census.users}`;
    });
} finally {
    await close();
}
log("phase 9 done");
