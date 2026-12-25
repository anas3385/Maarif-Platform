// Phase 4 — invitations and memberships across the four rooms.
import { BASE, PASSWORD, launch, close, as, newPage, person, check, shot, state, btn, hub, ready, settle, waitMail, mailCount, linkIn, paceAuth, log, matrix } from "./lib.mjs";
import { rooms } from "./community.mjs";
import { openRoom, tab } from "./hub.mjs";

const name = (key) => rooms[key].proposal.name;
const see = (page, text) => hub(page).getByText(text, { exact: false }).first().waitFor();

async function newCode(owner, key) {
    await openRoom(owner, name(key));
    await tab(owner, "الدعوات");
    await owner.locator(".hub input[type=email]").fill("");
    await btn(owner, "إنشاء رابط ورمز").click();
    const link = owner.getByLabel("رابط الدعوة");
    await link.waitFor();
    const value = await link.inputValue();
    const code = new URL(value).searchParams.get("invite");
    if (!code) throw Error("no code in " + value);
    return code;
}
async function preview(page, code) {
    await page.goto(BASE + "/rooms");
    await ready(page);
    await btn(page, "الدعوات").click();
    await page.getByLabel("رمز الدعوة").fill(code);
    await btn(page, "عرض التفاصيل").click();
    await settle(page);
}
async function request(key, code, shotName) {
    const page = await as(key, { width: 390 });
    await preview(page, code);
    if (shotName) await shot(page, shotName, "معاينة الغرفة قبل طلب الانضمام بالرمز", { role: "طالب", group: "الانضمام" });
    await btn(page, "طلب الانضمام").click();
    await see(page, "قيد المراجعة");
    await page.context().close();
}
async function decideMember(owner, key, who, action, expect) {
    await openRoom(owner, name(key));
    await tab(owner, "الأعضاء");
    const row = owner.locator(".hub article").filter({ hasText: person(who).name });
    await row.first().waitFor();
    await row.getByRole("button", { name: action, exact: true }).click();
    await row.getByText(expect).first().waitFor();
}
async function emailInvite(owner, key, who) {
    await openRoom(owner, name(key));
    await tab(owner, "الدعوات");
    const before = mailCount(person(who).email);
    await owner.locator(".hub input[type=email]").fill(person(who).email);
    await btn(owner, "إرسال دعوة بريدية").click();
    await see(owner, person(who).email);
    return waitMail(person(who).email, (m) => m.body.includes("invite="), { after: before, timeout: 40000 }); // sent by the queue worker
}
async function acceptEmailInvite(who, key, shotName) {
    const page = await as(who, { width: 390 });
    await page.goto(BASE + "/rooms");
    await ready(page);
    await btn(page, "الدعوات").click();
    await page.getByText(`دعوة بريدية للغرفة ${state.get("room." + key)}`).first().click();
    await settle(page);
    if (shotName) await shot(page, shotName, "دعوة بريدية شخصية جاهزة للتأكيد", { role: "طالب", group: "الانضمام" });
    await btn(page, "تأكيد الانضمام").click();
    await see(page, "تم تسجيل طلبك أو عضويتك");
    await page.context().close();
}

await launch();
try {
    const khalid = await as("khalid", { width: 1366 });

    await check("M01", { title: "دعوة بريدية من المشرف تصل عبر الطابور وتقبلها الطالبة من «الدعوات»", role: "مشرف ↔ طالب", journey: "الانضمام" }, async () => {
        if (state.get("member.web.sara")) return "سبق التنفيذ";
        const mail = await emailInvite(khalid, "web", "sara");
        await shot(khalid, "sup-invite-email", "إصدار دعوة بريدية للطالبة", { role: "مشرف", group: "الدعوات" });
        await acceptEmailInvite("sara", "web", "stu-invite-email");
        state.set("member.web.sara", true);
        return "وصل البريد بالرابط: " + linkIn(mail, "join").replace(/invite=[^&]+/, "invite=…");
    });

    let webCode = state.get("code.web");
    await check("M02", { title: "رابط ورمز ومشاركة واتساب وQR لغرفة البرمجة", role: "مشرف", journey: "الدعوات" }, async () => {
        webCode = await newCode(khalid, "web");
        const wa = await khalid.getByRole("link", { name: "واتساب" }).getAttribute("href");
        if (!decodeURIComponent(wa).includes("UAT أساسيات البرمجة")) throw Error("WhatsApp text lacks room name");
        const qr = await khalid.getByRole("link", { name: "تنزيل QR" }).getAttribute("href");
        if (!qr.startsWith("data:image")) throw Error("QR not generated");
        await shot(khalid, "sup-invite-link", "رابط ورمز الدعوة مع واتساب وQR (رموز محلية تتطلب موافقة المشرف)", { role: "مشرف", group: "الدعوات" });
        state.set("code.web", webCode);
        return "رابط واتساب يحتوي اسم الغرفة، وQR صورة data:";
    });

    await check("M03", { title: "طلاب يطلبون الانضمام بالرمز (عمر، لمى، يوسف، فيصل)", role: "طالب", journey: "الانضمام" }, async () => {
        for (const [i, who] of ["omar", "lama", "yousef", "faisal"].entries()) {
            if (state.get(`request.web.${who}`)) continue;
            await request(who, webCode, i === 0 ? "stu-join-preview" : undefined);
            state.set(`request.web.${who}`, true);
        }
        const page = await as("omar", { width: 390 });
        await page.goto(BASE + "/rooms");
        await ready(page);
        await btn(page, "طلبات الانضمام").click();
        await see(page, "قيد المراجعة");
        await shot(page, "stu-joins", "طلبات انضمام الطالب وحالتها", { role: "طالب", group: "الانضمام" });
        await page.context().close();
    });

    await check("M04", { title: "تسجيل طالبة جديدة من رابط الدعوة وإكمال طلب الانضمام بعد التوثيق", role: "طالب", journey: "الانضمام" }, async () => {
        if (state.get("request.web.hind")) return "سبق التنفيذ";
        const p = person("hind");
        const page = await newPage("hind", { width: 360 });
        await page.goto(BASE + "/join?invite=" + webCode);
        await page.getByText("دعوتك محفوظة").waitFor();
        await page.locator("input[autocomplete=name]").fill(p.name);
        await page.locator("input[type=email]").fill(p.email);
        for (const input of await page.locator("input[type=password]").all()) await input.fill(PASSWORD);
        await shot(page, "stu-join-invite", "التسجيل من رابط دعوة غرفة (الدعوة محفوظة)", { role: "طالب", group: "الانضمام" });
        await paceAuth();
        await page.locator("form .primary").click();
        await page.waitForURL((u) => u.pathname === "/email/verify", { waitUntil: "commit", timeout: 30000 });
        const mail = await waitMail(p.email, (m) => m.body.includes("/email/verify/"));
        await page.goto(linkIn(mail, "email/verify/"));
        await page.waitForURL((u) => u.pathname === "/today", { waitUntil: "commit" });
        await btn(page, "أتعلّم").click();
        await page.getByLabel("هدفك التعليمي").fill("تعلم تصميم صفحات الويب");
        await page.locator("form .primary").click();
        await page.getByText("حفظنا دعوتك", { exact: false }).waitFor();
        await shot(page, "stu-today-invite", "لوحة اليوم تذكّر بالدعوة المحفوظة", { role: "طالب", group: "الانضمام" });
        await page.getByText("مراجعة الدعوة", { exact: true }).click();
        await ready(page);
        await btn(page, "مراجعة الدعوة المحفوظة").click();
        await btn(page, "طلب الانضمام").click();
        await see(page, "قيد المراجعة");
        await page.context().storageState({ path: "D:/pro/nbras/.local/private/uat-sessions/hind.json" });
        await page.context().close();
        state.set("registered.hind", true);
        state.set("request.web.hind", true);
    });

    await check("M05", { title: "المشرف يقبل طلبات الانضمام من «الأعضاء» ويرى الأرقام تتحدث", role: "مشرف", journey: "الانضمام" }, async () => {
        await openRoom(khalid, name("web"));
        await tab(khalid, "الأعضاء");
        await shot(khalid, "sup-members-pending", "طلبات الانضمام المعلقة لدى المشرف", { role: "مشرف", group: "الأعضاء" });
        for (const who of ["omar", "lama", "yousef", "faisal", "hind"]) {
            if (state.get(`member.web.${who}`)) continue;
            await decideMember(khalid, "web", who, "قبول", "نشطة");
            state.set(`member.web.${who}`, true);
        }
        await openRoom(khalid, name("web"));
        await tab(khalid, "الأعضاء");
        await shot(khalid, "sup-members", "أعضاء غرفة البرمجة بعد القبول", { role: "مشرف", group: "الأعضاء" });
        const header = await khalid.locator(".hub").innerText();
        return (header.match(/الأعضاء\s*\d+/) || [""])[0] + " · " + (header.match(/المتاح\s*\d+/) || [""])[0];
    });

    await check("M06", { title: "منع تكرار طلب الانضمام لعضو نشط", role: "طالب", journey: "الحالات الاستثنائية" }, async () => {
        const page = await as("omar", { width: 390 });
        await preview(page, webCode);
        const join = btn(page, "طلب الانضمام");
        if (await join.count()) {
            await join.click();
            await settle(page);
        }
        const text = await hub(page).innerText();
        await shot(page, "edge-duplicate-join", "محاولة طلب انضمام مكرر من عضو نشط", { role: "طالب", group: "الحالات الاستثنائية" });
        const data = await (await page.request.get(BASE + "/hub", { headers: { Accept: "application/json" } })).json();
        const mine = data.joins.filter((j) => j.room_id === state.get("room.web"));
        await page.context().close();
        if (mine.length !== 1) throw Error("memberships for room: " + mine.length);
        return "عضوية واحدة فقط بعد المحاولة؛ الرسالة: " + (text.match(/(عضو|مسجل|تم تسجيل|الإجراء غير متاح)[^\n]{0,60}/) || ["—"])[0];
    });

    await check("M07", { title: "إعادة إصدار الرابط تلغي الرمز السابق", role: "مشرف ↔ طالب", journey: "الحالات الاستثنائية" }, async () => {
        const old = webCode;
        await openRoom(khalid, name("web"));
        await tab(khalid, "الدعوات");
        const row = khalid.locator(".hub article").filter({ hasText: "رابط عام بموافقة" }).first();
        await row.getByRole("button", { name: "إعادة إصدار" }).click();
        await khalid.getByLabel("رابط الدعوة").waitFor();
        const fresh = new URL(await khalid.getByLabel("رابط الدعوة").inputValue()).searchParams.get("invite");
        if (fresh === old) throw Error("code unchanged");
        state.set("code.web", fresh);
        webCode = fresh;
        await shot(khalid, "sup-invites-list", "سجل الدعوات بعد إعادة الإصدار", { role: "مشرف", group: "الدعوات" });
        const page = await as("rashed", { width: 390 });
        await preview(page, old);
        await see(page, "انتهت الدعوة");
        await shot(page, "edge-revoked-invite", "رمز قديم بعد إعادة الإصدار: «انتهت الدعوة»", { role: "طالب", group: "الحالات الاستثنائية" });
        await page.context().close();
    });

    // Math room: code requests, a withdrawn request that is re-sent.
    const mona = await as("mona", { width: 1024 });
    await check("M08", { title: "غرفة الرياضيات: طلبات بالرمز، وسحب طلب ثم إعادته", role: "طالب ↔ مشرف", journey: "الانضمام" }, async () => {
        let code = state.get("code.math");
        if (!code) state.set("code.math", (code = await newCode(mona, "math")));
        for (const who of ["nayef", "jood", "lama"]) if (!state.get(`request.math.${who}`)) (await request(who, code), state.set(`request.math.${who}`, true));
        if (!state.get("request.math.badr")) {
            await request("badr", code);
            const page = await as("badr", { width: 430 });
            await page.goto(BASE + "/rooms");
            await ready(page);
            await btn(page, "طلبات الانضمام").click();
            await btn(page, "سحب الطلب").click();
            await see(page, "تم حفظ التغيير");
            await shot(page, "stu-join-withdrawn", "سحب طلب الانضمام قبل الموافقة", { role: "طالب", group: "الانضمام" });
            await page.context().close();
            await request("badr", code);
            state.set("request.math.badr", true);
        }
        for (const who of ["nayef", "jood", "lama", "badr"]) if (!state.get(`member.math.${who}`)) (await decideMember(mona, "math", who, "قبول", "نشطة"), state.set(`member.math.${who}`, true));
    });

    // English room: one rejection, later a personal invitation; a member leaves and returns by invitation.
    const reem = await as("reem", { width: 1366 });
    await check("M09", { title: "غرفة الإنجليزية: قبول ورفض، ودعوة شخصية لطالب مرفوض ولطالبة من غرفة أخرى", role: "مشرف ↔ طالب", journey: "الانضمام" }, async () => {
        let code = state.get("code.english");
        if (!code) state.set("code.english", (code = await newCode(reem, "english")));
        for (const who of ["dana", "turki", "maha"]) if (!state.get(`request.english.${who}`)) (await request(who, code), state.set(`request.english.${who}`, true));
        for (const who of ["dana", "maha"]) if (!state.get(`member.english.${who}`)) (await decideMember(reem, "english", who, "قبول", "نشطة"), state.set(`member.english.${who}`, true));
        if (!state.get("rejected.english.turki")) {
            await decideMember(reem, "english", "turki", "رفض", "مرفوضة");
            await shot(reem, "sup-members-rejected", "رفض طلب انضمام", { role: "مشرف", group: "الأعضاء" });
            state.set("rejected.english.turki", true);
        }
        for (const who of ["turki", "sara"]) {
            if (state.get(`member.english.${who}`)) continue;
            await emailInvite(reem, "english", who);
            await acceptEmailInvite(who, "english");
            state.set(`member.english.${who}`, true);
        }
    });

    await check("M10", { title: "مغادرة عضوة للغرفة ثم عودتها بدعوة شخصية جديدة", role: "طالب ↔ مشرف", journey: "الانضمام" }, async () => {
        if (state.get("rejoined.english.maha")) return "سبق التنفيذ";
        const page = await as("maha", { width: 390 });
        await openRoom(page, name("english"), false);
        await btn(page, "مغادرة الغرفة").click();
        await see(page, "تم حفظ التغيير");
        await page.goto(BASE + "/rooms");
        await ready(page);
        const after = await page.locator(".roomList article").filter({ hasText: name("english") }).count();
        await page.context().close();
        if (after) throw Error("room still listed after leaving");
        await emailInvite(reem, "english", "maha");
        await acceptEmailInvite("maha", "english");
        state.set("rejoined.english.maha", true);
        return "اختفت الغرفة من «غرفي» بعد المغادرة ثم عادت بعد قبول الدعوة الجديدة";
    });

    // Study circle (capacity 3): fill it, then a fourth student meets a full room.
    const faisal = await as("faisal", { width: 768 });
    await check("M11", { title: "حلقة المذاكرة: اكتمال السعة (3) وإخفاء زر الانضمام للطالب الرابع", role: "طالب", journey: "الحالات الاستثنائية" }, async () => {
        let code = state.get("code.circle");
        if (!code) state.set("code.circle", (code = await newCode(faisal, "circle")));
        for (const who of ["lama", "maha", "sara"]) {
            if (!state.get(`request.circle.${who}`)) (await request(who, code), state.set(`request.circle.${who}`, true));
            if (!state.get(`member.circle.${who}`)) (await decideMember(faisal, "circle", who, "قبول", "نشطة"), state.set(`member.circle.${who}`, true));
        }
        const page = await as("rashed", { width: 390 });
        await preview(page, code);
        await see(page, "اكتملت السعة");
        if (await btn(page, "طلب الانضمام").count()) throw Error("join button shown for a full room");
        await shot(page, "edge-room-full", "معاينة غرفة مكتملة السعة دون زر انضمام", { role: "طالب", group: "الحالات الاستثنائية" });
        const forced = await page.evaluate(async (c) => {
            const token = decodeURIComponent(document.cookie.split("; ").find((v) => v.startsWith("XSRF-TOKEN="))?.slice(11) || "");
            const r = await fetch("/hub/enter", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", "X-XSRF-TOKEN": token }, body: JSON.stringify({ code: c, join: true, confirmed: true }) });
            return r.status + " " + (await r.text()).slice(0, 120);
        }, code);
        await page.context().close();
        if (forced.startsWith("2")) throw Error("server accepted a request for a full room: " + forced);
        return "الواجهة تخفي الزر، والخادم يرفض الطلب المباشر: " + forced;
    });

    await check("M12", { title: "الطالبة متعددة الغرف ترى غرفها الثلاث، والمستخدم المزدوج يتعلم ويشرف", role: "طالب / مزدوج", journey: "الانضمام" }, async () => {
        const sara = await as("sara", { width: 390 });
        await sara.goto(BASE + "/rooms");
        await ready(sara);
        const count = await sara.locator(".roomList article").count();
        await shot(sara, "stu-my-rooms", "«غرفي» لطالبة في ثلاث غرف", { role: "طالب", group: "الانضمام" });
        await sara.context().close();
        const dual = await as("faisal", { width: 768 });
        await dual.goto(BASE + "/rooms");
        await ready(dual);
        await see(dual, name("web"));
        await shot(dual, "dual-learn", "المستخدم المزدوج: «أتعلّم» يعرض غرفة البرمجة", { role: "مزدوج", group: "الأدوار" });
        await btn(dual, "أشرف").click();
        await see(dual, name("circle"));
        await shot(dual, "dual-teach", "المستخدم المزدوج: «أشرف» يعرض حلقته", { role: "مزدوج", group: "الأدوار" });
        await dual.context().close();
        if (count !== 3) throw Error("sara rooms: " + count);
        return "سارة: 3 غرف؛ فيصل: يتعلم في البرمجة ويشرف على الحلقة";
    });

    await check("V04", { title: "مراجعة بصرية لشاشات الانضمام والأعضاء بكل المقاسات", role: "طالب / مشرف", journey: "بصري" }, async () => {
        const problems = [];
        const sara = await as("sara", { width: 390 });
        await sara.goto(BASE + "/rooms");
        await ready(sara);
        problems.push(...(await matrix(sara, "stu-rooms-matrix", "غرفي (طالب)", { role: "طالب", group: "الانضمام" })));
        await btn(sara, "الدعوات").click();
        problems.push(...(await matrix(sara, "stu-invite-matrix", "الانضمام برمز", { role: "طالب", group: "الانضمام", shots: false })));
        await sara.context().close();
        await openRoom(khalid, name("web"));
        await tab(khalid, "الأعضاء");
        problems.push(...(await matrix(khalid, "sup-members-matrix", "أعضاء الغرفة (مشرف)", { role: "مشرف", group: "الأعضاء" })));
        await tab(khalid, "الدعوات");
        problems.push(...(await matrix(khalid, "sup-invites-matrix", "الدعوات (مشرف)", { role: "مشرف", group: "الدعوات", shots: false })));
        if (problems.length) throw Error(problems.join("\n"));
    });
    for (const p of [khalid, mona, reem, faisal]) await p.context().close();
} finally {
    await close();
}
log("phase 4 done");
