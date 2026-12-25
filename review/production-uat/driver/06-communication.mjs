// Phase 6 — communication: lesson discussions, private messages, announcements, group messages, reports, alerts.
import { BASE, launch, close, as, person, check, shot, state, btn, hub, ready, settle, matrix, log, press, sleep } from "./lib.mjs";
import { rooms } from "./community.mjs";
import { openRoom, tab, plan } from "./hub.mjs";

const comm = (page) => page.locator(".room-communication");
const done = (k) => state.get("done." + k);
const mark = (k) => state.set("done." + k, new Date().toISOString());
const lessonTitle = (key, lessonKey) => rooms[key].units.flatMap((u) => u.lessons).find((l) => l.key === lessonKey).title;
const local = (ms) => new Date(Date.now() + ms + 3 * 3600000).toISOString().slice(0, 16);

async function discussion(page, key, lessonKey, teacher = false) {
    await openRoom(page, rooms[key].proposal.name, teacher);
    await plan(page);
    const card = page.locator(".learning li").filter({ has: page.getByRole("heading", { name: lessonTitle(key, lessonKey), exact: true }) });
    await card.getByRole("button", { name: teacher ? "معاينة كطالب" : "فتح الدرس" }).click();
    await settle(page);
    await press(btn(page, "نقاش الدرس"));
    await comm(page).waitFor();
    await settle(page);
}
async function comment(page, text) {
    await page.getByLabel("نص التعليق").fill(text);
    await press(btn(page, "نشر التعليق"));
    await comm(page).getByText(text.slice(0, 30)).first().waitFor();
}

await launch();
try {
    await check("C01", { title: "نقاش الدرس: سؤال طالبة، إجابة زميل، وتعقيب المشرف", role: "طالب ↔ طالب ↔ مشرف", journey: "النقاش" }, async () => {
        const steps = [
            ["hind", false, "سؤال: هل يمكن أن تكون هناك خوارزمية بلا مدخلات؟ مثل منبه يرن كل صباح."],
            ["omar", false, "نعم يا هند، المنبه مدخله الوقت نفسه، فهو يقرأ الساعة ثم يقرر متى يرن."],
            ["khalid", true, "إجابة دقيقة يا عمر. وكل خوارزمية لها مخرج واضح، وقد تكون المدخلات ثابتة أو قادمة من الحساسات."],
            ["sara", false, "مثال آخر: إشارة المرور تأخذ الوقت وعدد السيارات مدخلات."],
        ];
        for (const [i, [who, teacher, text]] of steps.entries()) {
            if (done("discussion.web." + i)) continue;
            const page = await as(who, { width: teacher ? 1366 : 390 });
            await discussion(page, "web", "what", teacher);
            await comment(page, text);
            if (i === steps.length - 1) await shot(page, "stu-discussion", "نقاش الدرس بين الطلاب والمشرف", { role: "طالب", group: "النقاش" });
            await page.context().close();
            mark("discussion.web." + i);
        }
        return "4 تعليقات متتابعة في نقاش درس «ما البرمجة»";
    });

    await check("C02", { title: "رسالة خاصة من طالبة إلى المشرف، والرد من رابط الإشعار", role: "طالب ↔ مشرف", journey: "المراسلة" }, async () => {
        if (!done("msg.hind")) {
            const hind = await as("hind", { width: 360 });
            await hind.getByRole("link", { name: "الرسائل", exact: true }).click();
            await ready(hind);
            await btn(hind, rooms.web.proposal.name).click();
            await comm(hind).waitFor();
            await hind.getByLabel("نص الرسالة").fill("أستاذ خالد، لم أستطع رفع ملف HTML في التطبيق، هل يقبل النظام ملفات txt فقط؟");
            await press(btn(hind, "إرسال الرسالة"));
            await comm(hind).getByText("أُرسلت الرسالة.").waitFor();
            await shot(hind, "stu-message", "رسالة خاصة من الطالبة إلى مشرف الغرفة (360px)", { role: "طالب", group: "المراسلة" });
            await hind.context().close();
            mark("msg.hind");
        }
        if (!done("msg.khalid")) {
            const khalid = await as("khalid", { width: 1366 });
            await khalid.getByRole("link", { name: "غرفي" }).click();
            await ready(khalid);
            await khalid.getByRole("button", { name: "الإشعارات" }).first().click();
            await settle(khalid);
            await shot(khalid, "sup-alerts", "إشعارات المشرف (رسائل وطلبات انضمام ومتابعة)", { role: "مشرف", group: "الإشعارات" });
            const notice = khalid.locator(".line").filter({ hasText: /رسالة/ }).getByRole("link", { name: "فتح الإشعار" }).first();
            await notice.click();
            await comm(khalid).getByText("لم أستطع رفع ملف HTML").waitFor();
            await khalid.getByLabel("نص الرسالة").fill("أهلًا هند، المسموح pdf وصور وtxt. احفظي الملف باسم index.txt أو الصقي الشيفرة في النص.");
            await press(btn(khalid, "إرسال الرسالة"));
            await comm(khalid).getByText("أُرسلت الرسالة.").waitFor();
            await shot(khalid, "sup-message-reply", "رد المشرف على رسالة الطالبة من رابط الإشعار", { role: "مشرف", group: "المراسلة" });
            await khalid.context().close();
            mark("msg.khalid");
        }
        const hind = await as("hind", { width: 360 });
        await hind.getByRole("link", { name: "الرسائل", exact: true }).click();
        await ready(hind);
        await btn(hind, rooms.web.proposal.name).click();
        await comm(hind).getByText("المسموح pdf").waitFor();
        await hind.context().close();
        const omar = await as("omar", { width: 390 });
        await omar.getByRole("link", { name: "الرسائل", exact: true }).click();
        await ready(omar);
        await btn(omar, rooms.web.proposal.name).click();
        await comm(omar).waitFor();
        await settle(omar);
        const leaked = await comm(omar).getByText("لم أستطع رفع ملف HTML").count();
        await omar.context().close();
        if (leaked) throw Error("another learner sees hind's private message");
        return "وصل الرد إلى هند، ولا يرى عمر محادثتها";
    });

    await check("C03", { title: "إعلانات المشرفين في الغرف الأربع يراها الطلاب", role: "مشرف → طالب", journey: "الإعلانات" }, async () => {
        const texts = {
            web: "تذكير: آخر موعد لتسليم تطبيق HTML يوم الخميس، وسأراجع التطبيقات مساء الأربعاء.",
            math: "أضفت ورقة تطبيقية عن الخصومات. حلوها قبل درس النسب المئوية.",
            english: "Speaking day this Saturday! شاركوا بجملة عن عطلتكم في النقاش.",
            circle: "جرّبوا الاسترجاع هذا الأسبوع وسجّلوا ملاحظاتكم.",
        };
        for (const key of Object.keys(texts)) {
            if (done("announce." + key)) continue;
            const page = await as(rooms[key].owner, { width: 1366 });
            await openRoom(page, rooms[key].proposal.name);
            await tab(page, "الإعلانات");
            await page.getByLabel("نص الإعلان").fill(texts[key]);
            await press(btn(page, "نشر الإعلان"));
            await comm(page).getByText("نُشر الإعلان.").waitFor();
            await page.context().close();
            mark("announce." + key);
        }
        const dana = await as("dana", { width: 390 });
        await openRoom(dana, rooms.english.proposal.name, false);
        await tab(dana, "الإعلانات");
        await comm(dana).getByText("Speaking day").waitFor();
        await shot(dana, "stu-announcements", "إعلانات الغرفة لدى الطالبة", { role: "طالب", group: "الإعلانات" });
        await dana.context().close();
    });

    await check("C04", { title: "رسالة جماعية من المشرف إلى طالبين محددين فقط", role: "مشرف → طالب", journey: "المراسلة" }, async () => {
        if (!done("group.web")) {
            const khalid = await as("khalid", { width: 1366 });
            await openRoom(khalid, rooms.web.proposal.name);
            await tab(khalid, "مراسلة");
            await comm(khalid).locator("summary", { hasText: "إرسال إلى مجموعة" }).click();
            const group = comm(khalid).locator("details").filter({ hasText: "إرسال إلى مجموعة" });
            for (const who of ["lama", "yousef"]) {
                const boxes = group.locator("label").filter({ hasText: person(who).name }).locator("input[type=checkbox]");
                if ((await boxes.count()) !== 1) throw Error(person(who).name + " listed " + (await boxes.count()) + " times in the group form");
                await boxes.check();
            }
            await comm(khalid).getByLabel("رسالة المجموعة").fill("مرحبًا، لاحظت أنكما لم تكملا الدرس الأول. هل تحتاجان مساعدة؟ أنا متاح للرد هنا.");
            await shot(khalid, "sup-group-message", "رسالة جماعية لطالبين متأخرين", { role: "مشرف", group: "المراسلة" });
            await press(btn(khalid, "أرسل للمحددِين"));
            await comm(khalid).getByText("أُرسلت الرسالة إلى الطلاب المحددين.").waitFor();
            await khalid.context().close();
            mark("group.web");
        }
        const results = {};
        for (const who of ["yousef", "sara"]) {
            const page = await as(who, { width: 390 });
            await page.getByRole("link", { name: "الرسائل", exact: true }).click();
            await ready(page);
            await btn(page, rooms.web.proposal.name).click();
            await comm(page).waitFor();
            await settle(page);
            results[who] = await comm(page).getByText("لم تكملا الدرس الأول").count();
            if (who === "yousef") await shot(page, "stu-group-received", "الطالب الغائب يستلم رسالة المجموعة في محادثته", { role: "طالب", group: "المراسلة" });
            await page.context().close();
        }
        if (!results.yousef || results.sara) throw Error(JSON.stringify(results));
        return "وصلت ليوسف (ولمى) ولم تصل لسارة";
    });

    await check("C05", { title: "بلاغ عن تعليق مخالف في نقاش درس", role: "طالب", journey: "البلاغات" }, async () => {
        if (!done("spam.badr")) {
            const badr = await as("badr", { width: 430 });
            await discussion(badr, "math", "ops");
            await comment(badr, "UAT تجربة: أبيع حلول الواجبات جاهزة، تواصلوا معي خارج المنصة.");
            await badr.context().close();
            mark("spam.badr");
        }
        if (!done("report.nayef")) {
            const nayef = await as("nayef", { width: 390 });
            await discussion(nayef, "math", "ops");
            const item = comm(nayef).locator(".communication-item").filter({ hasText: "أبيع حلول الواجبات" }).first();
            await item.getByRole("button", { name: "إبلاغ عن هذا المحتوى" }).click();
            await item.getByLabel("سبب البلاغ").fill("ترويج لبيع حلول الواجبات خارج المنصة، يخالف قواعد الغرفة.");
            await item.getByLabel("التصنيف").selectOption("spam");
            await shot(nayef, "stu-report-comment", "نموذج البلاغ عن تعليق محدد", { role: "طالب", group: "البلاغات" });
            await press(item.getByRole("button", { name: "إرسال البلاغ" }));
            await comm(nayef).getByText("استُلم البلاغ.").waitFor();
            await nayef.context().close();
            mark("report.nayef");
        }
        return "بلاغ بتصنيف «إزعاج» عن تعليق بدر";
    });

    await check("C06", { title: "بلاغ عام عن درس من صفحة الدرس", role: "طالب", journey: "البلاغات" }, async () => {
        if (done("report.turki")) return "سبق التنفيذ";
        const turki = await as("turki", { width: 390 });
        await openRoom(turki, rooms.english.proposal.name, false);
        await plan(turki);
        await turki.locator(".learning li").filter({ has: turki.getByRole("heading", { name: lessonTitle("english", "words"), exact: true }) }).getByRole("button", { name: "فتح الدرس" }).click();
        await settle(turki);
        await btn(turki, "إبلاغ عن الدرس").click();
        const form = turki.locator("form").filter({ hasText: "تصل تفاصيل البلاغ للإدارة" }).first();
        await form.getByLabel("التصنيف").selectOption({ label: "أخرى" });
        await form.getByLabel("السبب").fill("المصدر المذكور «بطاقات المفردات» غير متاح لنا، نرجو إرفاق رابط أو صورة للبطاقات.");
        await shot(turki, "stu-report-lesson", "بلاغ عام عن درس (الهوية لا تُكشف للطرف المبلّغ عنه)", { role: "طالب", group: "البلاغات" });
        await press(form.getByRole("button", { name: "إرسال البلاغ" }));
        await turki.getByText("استُلم البلاغ بسرية.").first().waitFor();
        await turki.context().close();
        mark("report.turki");
    });

    await check("C07", { title: "تفضيلات الإشعارات: ساعات الهدوء والمنطقة الزمنية، وتعليم الكل كمقروء", role: "طالب", journey: "الإشعارات" }, async () => {
        const sara = await as("sara", { width: 390 });
        await sara.goto(BASE + "/rooms");
        await ready(sara);
        const bell = sara.getByRole("button", { name: "الإشعارات" }).first();
        const before = (await bell.innerText()).trim();
        await bell.click();
        await settle(sara);
        await sara.locator("summary", { hasText: "ساعات هدوء الإشعارات" }).click();
        await sara.getByLabel(/أجّل الإشعارات خلال/).check();
        await sara.getByLabel("بداية الهدوء").fill("22:00");
        await sara.getByLabel("نهاية الهدوء").fill("06:30");
        await sara.getByLabel("المنطقة الزمنية").fill("Asia/Riyadh");
        await press(sara.locator("details").filter({ hasText: "ساعات هدوء الإشعارات" }).getByRole("button", { name: "حفظ الإعدادات" }));
        await sara.getByText("حُفظت إعدادات الإشعارات.").first().waitFor();
        await shot(sara, "stu-alerts", "إشعارات الطالبة وتفضيلات ساعات الهدوء", { role: "طالب", group: "الإشعارات" });
        if (await btn(sara, "تعليم الكل كمقروء").count()) await press(btn(sara, "تعليم الكل كمقروء"));
        await settle(sara);
        await sara.reload();
        await ready(sara);
        const after = (await sara.getByRole("button", { name: "الإشعارات" }).first().innerText()).trim();
        await sara.context().close();
        return `عداد الإشعارات قبل: ${before} بعد التعليم كمقروء: ${after}`;
    });

    await check("C08", { title: "اقتراح المشرف موعد مراجعة متباعدة، واستجابة الطالبة من لوحة اليوم", role: "مشرف ↔ طالب", journey: "المتابعة الذكية" }, async () => {
        if (!done("suggest.sara")) {
            const khalid = await as("khalid", { width: 1366 });
            await openRoom(khalid, rooms.web.proposal.name);
            await tab(khalid, "المتابعة");
            await btn(khalid, "المصفوفة").click();
            await khalid.locator("tr").filter({ hasText: person("sara").name }).getByRole("button").first().click();
            await khalid.getByLabel("الموعد حسب توقيت جهازك").fill(local(90000));
            await press(btn(khalid, "اقتراح مراجعة"));
            await khalid.getByText("تم حفظ المتابعة.").first().waitFor();
            await khalid.context().close();
            mark("suggest.sara");
        }
        const wait = Date.parse(state.get("done.suggest.sara")) + 100000 - Date.now();
        if (wait > 0) await sleep(wait);
        const sara = await as("sara", { width: 390 });
        await sara.goto(BASE + "/today");
        const region = sara.getByRole("region", { name: "متابعة التعلم" });
        await region.waitFor();
        await settle(sara);
        const text = await region.innerText();
        await shot(sara, "stu-today-review", "لوحة اليوم: مراجعة مستحقة اقترحها المشرف", { role: "طالب", group: "المتابعة الذكية" });
        const review = region.getByRole("link", { name: /مراجعة|متابعة الغرفة/ }).first();
        await review.click();
        await sara.locator(".followup-row button").first().waitFor();
        await sara.locator(".followup-row button").filter({ hasText: lessonTitle("web", "what") }).first().click();
        await press(btn(sara, "استرجعت الفكرة"));
        await sara.getByText("تم حفظ المتابعة.").first().waitFor();
        await sara.context().close();
        return (text.match(/مراجع[^\n]{0,80}/) || ["المراجعة ظاهرة"])[0];
    });

    await check("V06", { title: "مراجعة بصرية لشاشات التواصل بكل المقاسات", role: "طالب / مشرف", journey: "بصري" }, async () => {
        const problems = [];
        const hind = await as("hind", { width: 390 });
        await hind.getByRole("link", { name: "الرسائل", exact: true }).click();
        await ready(hind);
        await btn(hind, rooms.web.proposal.name).click();
        await comm(hind).waitFor();
        problems.push(...(await matrix(hind, "stu-messages-matrix", "المراسلة (طالب)", { role: "طالب", group: "المراسلة" })));
        await discussion(hind, "web", "what");
        problems.push(...(await matrix(hind, "stu-discussion-matrix", "نقاش الدرس (طالب)", { role: "طالب", group: "النقاش" })));
        await hind.context().close();
        const khalid = await as("khalid", { width: 1366 });
        await openRoom(khalid, rooms.web.proposal.name);
        await tab(khalid, "مراسلة");
        problems.push(...(await matrix(khalid, "sup-messages-matrix", "المراسلة (مشرف)", { role: "مشرف", group: "المراسلة" })));
        await khalid.context().close();
        if (problems.length) throw Error(problems.join("\n"));
    });
} finally {
    await close();
}
log("phase 6 done");
