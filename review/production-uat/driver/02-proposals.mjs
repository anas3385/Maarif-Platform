// Phase 2 — room requests: draft & resume, submit, admin review (changes / reject / approve), cancel.
import { BASE, launch, close, as, check, shot, state, btn, hub, ready, adminVerify, matrix, log } from "./lib.mjs";
import { rooms } from "./community.mjs";
import { fields, steps } from "../../../resources/js/rooms.ts";

const see = (page, text) => hub(page).getByText(text, { exact: false }).first().waitFor();

async function openHub(page, admin = false) {
    await page.goto(BASE + (admin ? "/rooms?admin=1" : "/rooms"));
    await ready(page);
}
// Fills the visible step of the four-step request form from a data object.
async function fillStep(page, step, data) {
    const keys = steps[step].filter((k) => !["start", "end"].includes(k) || data.schedule === "timed");
    const labels = page.locator(".editor .formGrid > label");
    await labels.first().waitFor();
    const count = await labels.count();
    if (count !== keys.length) throw Error(`step ${step + 1}: ${count} fields on screen, expected ${keys.length}`);
    for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const label = labels.nth(i);
        const text = (await label.innerText()).trim();
        if (!text.startsWith(fields[k])) throw Error(`field ${i} shows "${text.slice(0, 30)}", expected ${fields[k]}`);
        if (data[k] === undefined) continue;
        const control = label.locator("input, textarea, select").first();
        if ((await control.evaluate((e) => e.tagName)) === "SELECT") await control.selectOption(String(data[k]));
        else await control.fill(String(data[k]));
    }
}
async function submitRequest(page, data, { images, resume } = {}) {
    if (!resume) {
        await btn(page, "طلب غرفة مجانية").click();
        await page.locator(".editor").waitFor();
    }
    for (let step = 0; step < 3; step++) {
        await fillStep(page, step, data);
        if (images) await shot(page, `${images}-step${step + 1}`, `طلب غرفة · الخطوة ${step + 1} من 4`, { role: "مشرف", group: "طلبات الغرف" });
        await btn(page, "التالي").click();
        await page.locator(`progress[value="${step + 2}"]`).waitFor();
    }
    await page.getByRole("checkbox", { name: /أؤكد صحة البيانات/ }).check();
    if (images) await shot(page, `${images}-step4`, "طلب غرفة · مراجعة الطلب قبل الإرسال", { role: "مشرف", group: "طلبات الغرف" });
    await btn(page, "إرسال الطلب").click();
    await see(page, "تم تحديث طلباتك");
}
async function myRequest(page, name) {
    await btn(page, "طلباتي").click();
    const item = page.locator("details.card").filter({ has: page.locator("summary", { hasText: name }) });
    await item.locator("summary").click();
    return item;
}
async function decide(admin, name, action, { capacity, note, internal } = {}) {
    await openHub(admin, true);
    const item = admin.locator("details.card").filter({ has: admin.locator("summary", { hasText: name }) }).first();
    await item.locator("summary").click();
    if (capacity) await item.getByLabel("السعة المعتمدة").fill(String(capacity));
    if (note) await item.getByLabel("رسالة للمشرف").fill(note);
    if (internal) await item.getByLabel("ملاحظة داخلية").fill(internal);
    return item;
}
async function roomId(page, name) {
    const data = await (await page.request.get(BASE + "/hub", { headers: { Accept: "application/json" } })).json();
    const room = data.rooms.find((r) => r.data?.name === name);
    if (!room) throw Error("room not visible: " + name);
    return room.id;
}

await launch();
try {
    await check("R01", { title: "حفظ طلب الغرفة كمسودة تلقائيًا ثم استئنافه بعد إعادة التحميل", role: "مشرف", journey: "طلبات الغرف" }, async () => {
        if (state.get("proposal.web")) return "سبق التنفيذ";
        const page = await as("khalid", { width: 1366 });
        await openHub(page);
        await shot(page, "sup-hub-empty", "غرفي للمشرف قبل أي طلب (حالة فارغة)", { role: "مشرف", group: "طلبات الغرف" });
        await btn(page, "طلب غرفة مجانية").click();
        await page.locator(".editor").waitFor();
        await fillStep(page, 0, { name: rooms.web.proposal.name, subject: rooms.web.proposal.subject });
        await see(page, "حُفظت المسودة");
        await btn(page, "حفظ وخروج").click();
        await page.reload();
        await ready(page);
        const item = await myRequest(page, rooms.web.proposal.name);
        await item.getByText("مسودة").first().waitFor();
        await shot(page, "sup-request-draft", "طلب محفوظ كمسودة في «طلباتي»", { role: "مشرف", group: "طلبات الغرف" });
        await item.getByRole("button", { name: "متابعة التعديل" }).click();
        const restored = await page.locator(".editor .formGrid > label").first().locator("input").inputValue();
        if (restored !== rooms.web.proposal.name) throw Error("restored name: " + restored);
        await submitRequest(page, rooms.web.proposal, { images: "sup-request", resume: true });
        await (await myRequest(page, rooms.web.proposal.name)).getByText("قيد المراجعة").first().waitFor();
        state.set("proposal.web", "pending");
        await page.context().close();
        return "استُعيد الاسم بعد إعادة التحميل، وأرسل الطلب بالخطوات الأربع وأصبح «قيد المراجعة»";
    });

    await check("R02", { title: "تقديم طلبات الرياضيات والإنجليزية والحلقة والطلب العام", role: "مشرف", journey: "طلبات الغرف" }, async () => {
        const weak = { ...rooms.circle.proposal, name: "UAT غرفة نقاش عامة", subject: "عام", summary: "غرفة للنقاش في أي موضوع.", goal: "النقاش.", sources: "لا يوجد.", capacity: 200, expected: 100 };
        for (const [key, owner, data, width] of [["math", "mona", rooms.math.proposal, 1024], ["english", "reem", rooms.english.proposal, 1366], ["weak", "faisal", weak, 768]]) {
            if (state.get("proposal." + key)) continue;
            const page = await as(owner, { width });
            await openHub(page);
            await submitRequest(page, data);
            state.set("proposal." + key, "pending");
            await page.context().close();
        }
        return "3 طلبات أرسلت من حسابات المشرفين";
    });

    await check("R03", { title: "إلغاء طالب لطلب غرفة قيد المراجعة على هاتف 360px", role: "طالب", journey: "طلبات الغرف" }, async () => {
        if (state.get("proposal.cancelled")) return "سبق التنفيذ";
        const page = await as("rashed", { width: 360 });
        await openHub(page);
        const data = { ...rooms.circle.proposal, name: "UAT نادي القراءة الأسبوعي", subject: "القراءة", capacity: 10, expected: 8 };
        await submitRequest(page, data, { images: "stu-request" });
        const item = await myRequest(page, data.name);
        await item.getByRole("button", { name: "إلغاء الطلب" }).click();
        await item.getByText("ملغاة").first().waitFor();
        await shot(page, "stu-request-cancelled", "طلب غرفة ملغى من مقدمه (360px)", { role: "طالب", group: "طلبات الغرف" });
        state.set("proposal.cancelled", true);
        await page.context().close();
        return "أُرسل الطلب ثم أُلغي وظهرت حالة «ملغاة»";
    });

    const admin = await as("admin", { width: 1366 });
    await adminVerify(admin);

    await check("R04", { title: "مراجعة الإدارة: إعادة طلب الرياضيات للتعديل مع رسالة", role: "الإدارة", journey: "طلبات الغرف" }, async () => {
        if (state.get("proposal.math") !== "pending") return "سبق التنفيذ";
        await openHub(admin, true);
        await shot(admin, "adm-requests", "قائمة طلبات الغرف لدى الإدارة", { role: "الإدارة", group: "مراجعة الطلبات" });
        const item = await decide(admin, rooms.math.proposal.name, "changes", { note: "الخطة جيدة. أضيفي مصادر تطبيقية لكل وحدة، ووضحي طريقة تقييم التطبيقات الواقعية.", internal: "UAT: مراجعة أولى، تحتاج مصادر." });
        await shot(admin, "adm-request-review", "تفاصيل الطلب ونموذج القرار", { role: "الإدارة", group: "مراجعة الطلبات" });
        await item.getByRole("button", { name: "طلب تعديل" }).click();
        await see(admin, "سُجّل القرار");
        await admin.locator("summary", { hasText: rooms.math.proposal.name }).getByText("تحتاج تعديلاً").waitFor();
        state.set("proposal.math", "changes");
    });

    await check("R05", { title: "رفض الطلب العام مع بيان السبب", role: "الإدارة", journey: "طلبات الغرف" }, async () => {
        if (state.get("proposal.weak") !== "pending") return "سبق التنفيذ";
        const item = await decide(admin, "UAT غرفة نقاش عامة", "rejected", { note: "الطلب عام ولا يحدد مادة أو خطة أو مصادر. نرحب بطلب لحلقة محددة الهدف وبسعة مناسبة." });
        await item.getByRole("button", { name: "رفض", exact: true }).click();
        await see(admin, "سُجّل القرار");
        await admin.locator("summary", { hasText: "UAT غرفة نقاش عامة" }).getByText("مرفوضة").waitFor();
        state.set("proposal.weak", "rejected");
    });

    await check("R06", { title: "اعتماد طلبي البرمجة والإنجليزية مع تحديد السعة", role: "الإدارة", journey: "طلبات الغرف" }, async () => {
        for (const key of ["web", "english"]) {
            if (state.get("proposal." + key) !== "pending") continue;
            const item = await decide(admin, rooms[key].proposal.name, "approved", { capacity: rooms[key].capacity, internal: "UAT: مستوفٍ للمعايير." });
            await item.getByRole("button", { name: "اعتماد" }).click();
            await see(admin, "سُجّل القرار");
            state.set("proposal." + key, "approved");
        }
        await admin.locator("summary", { hasText: rooms.web.proposal.name }).getByText("معتمدة").waitFor();
    });

    await check("R07", { title: "المشرفة ترى طلب التعديل وسببه، تعدّل وتعيد الإرسال، فتعتمده الإدارة", role: "مشرف", journey: "طلبات الغرف" }, async () => {
        if (state.get("proposal.math") === "approved") return "سبق التنفيذ";
        const page = await as("mona", { width: 1024 });
        await openHub(page);
        const item = await myRequest(page, rooms.math.proposal.name);
        await item.getByText("أضيفي مصادر تطبيقية").waitFor();
        if (await item.getByText("UAT: مراجعة أولى").count()) throw Error("internal note visible to supervisor");
        await shot(page, "sup-request-changes", "طلب يحتاج تعديلًا مع رسالة الإدارة (الملاحظة الداخلية مخفية)", { role: "مشرف", group: "طلبات الغرف" });
        await item.getByRole("button", { name: "متابعة التعديل" }).click();
        rooms.math.proposal.sources += " وأوراق تطبيقية لكل وحدة: ميزانية الأسرة، الخصومات، فواتير الكهرباء.";
        rooms.math.proposal.assessment = "اختبار قصير بعد كل درس، وتطبيق واقعي يقيمه المشرف بسلم من ثلاثة مستويات.";
        await submitRequest(page, rooms.math.proposal, { resume: true });
        await page.context().close();
        const decided = await decide(admin, rooms.math.proposal.name, "approved", { capacity: rooms.math.capacity });
        await decided.getByText("إعادة الإرسال").first().waitFor();
        await decided.getByRole("button", { name: "اعتماد" }).click();
        await see(admin, "سُجّل القرار");
        state.set("proposal.math", "approved");
        return "ظهرت رسالة الإدارة دون الملاحظة الداخلية، وسُجل «إعادة الإرسال» ثم الاعتماد";
    });

    await check("R08", { title: "المشرف المرفوض يرى السبب ثم يقدم طلبًا محددًا يُعتمد بسعة 3", role: "مشرف", journey: "طلبات الغرف" }, async () => {
        if (state.get("proposal.circle") === "approved") return "سبق التنفيذ";
        const page = await as("faisal", { width: 768 });
        await openHub(page);
        const item = await myRequest(page, "UAT غرفة نقاش عامة");
        await item.getByText("الطلب عام ولا يحدد مادة").waitFor();
        await shot(page, "sup-request-rejected", "طلب مرفوض مع سبب الرفض (768px)", { role: "مشرف", group: "طلبات الغرف" });
        await submitRequest(page, rooms.circle.proposal);
        await page.context().close();
        const decided = await decide(admin, rooms.circle.proposal.name, "approved", { capacity: rooms.circle.capacity });
        await decided.getByRole("button", { name: "اعتماد" }).click();
        await see(admin, "سُجّل القرار");
        state.set("proposal.circle", "approved");
    });

    await check("R09", { title: "فلترة طلبات الإدارة وبحثها وترتيبها", role: "الإدارة", journey: "مراجعة الطلبات" }, async () => {
        await openHub(admin, true);
        await admin.getByLabel("الحالة").selectOption("approved");
        const approved = await admin.locator("details.card").count();
        await admin.getByLabel("بحث").fill("الرياضيات");
        const searched = await admin.locator("details.card").count();
        await shot(admin, "adm-requests-filtered", "فلترة الطلبات المعتمدة والبحث بالاسم", { role: "الإدارة", group: "مراجعة الطلبات" });
        await admin.getByLabel("بحث").fill("");
        await admin.getByLabel("الحالة").selectOption("");
        const all = await admin.locator("details.card").count();
        await btn(admin, "الأحدث").click().catch(() => btn(admin, "الأقدم").click());
        if (approved !== 4 || searched !== 1) throw Error(`approved=${approved} searched=${searched} all=${all}`);
        return `معتمدة ${approved}، البحث «الرياضيات» ${searched}، الكل ${all} (الملغاة من الطالب ضمنها)`;
    });

    await check("R10", { title: "تسجيل معرّفات الغرف المعتمدة من واجهة المشرف", role: "مشرف", journey: "طلبات الغرف" }, async () => {
        for (const key of Object.keys(rooms)) {
            const page = await as(rooms[key].owner, { width: 390 });
            state.set("room." + key, await roomId(page, rooms[key].proposal.name));
            await page.context().close();
        }
        return JSON.stringify(Object.fromEntries(Object.keys(rooms).map((k) => [k, state.get("room." + k)])));
    });

    await check("V02", { title: "مراجعة بصرية لشاشة طلبات الإدارة بكل المقاسات", role: "الإدارة", journey: "بصري" }, async () => {
        await openHub(admin, true);
        const problems = await matrix(admin, "adm-requests-matrix", "طلبات الغرف (الإدارة)", { role: "الإدارة", group: "مراجعة الطلبات", shots: false });
        if (problems.length) throw Error(problems.join("\n"));
    });
    await admin.context().close();
} finally {
    await close();
}
log("phase 2 done");
