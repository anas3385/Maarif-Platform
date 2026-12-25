// Phase 5 — learning: lessons, tasks with files, quizzes, supervisor review, due dates, lateness, extension and help.
import { BASE, launch, close, as, person, check, shot, state, btn, hub, ready, settle, matrix, log, sleep, press } from "./lib.mjs";
import { rooms } from "./community.mjs";
import { openRoom, tab, plan } from "./hub.mjs";

const course = (page) => page.locator(".learning");
const card = (page, title) => course(page).locator("li").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const lessonOf = (key, lessonKey) => rooms[key].units.flatMap((u) => u.lessons).find((l) => l.key === lessonKey);
const local = (ms) => new Date(Date.now() + ms + 3 * 3600000).toISOString().slice(0, 16); // Asia/Riyadh device time
const done = (k) => state.get("done." + k);
const mark = (k) => state.set("done." + k, new Date().toISOString());

async function openLesson(page, key, lessonKey) {
    await openRoom(page, rooms[key].proposal.name, false);
    await plan(page);
    const title = lessonOf(key, lessonKey).title;
    const detail = page.waitForResponse((r) => /\/hub\/learning\/\d+\/lessons\/\d+$/.test(new URL(r.url()).pathname) && r.request().method() === "GET").catch((e) => e);
    await card(page, title).getByRole("button", { name: "فتح الدرس" }).click();
    if ((await detail) instanceof Error) throw await detail;
    await settle(page);
}
async function submitTask(page, text, file) {
    if (!(await page.getByLabel("نص التطبيق").count())) return false; // already submitted earlier
    await page.getByLabel("نص التطبيق").fill(text);
    if (file) await page.getByLabel("ملف التطبيق").setInputFiles(file);
    await course(page).getByRole("button", { name: /^(تسليم التطبيق|إعادة التسليم)$/ }).click();
    await course(page).getByText("قيد المراجعة").first().waitFor();
}
async function answerQuiz(page, key, lessonKey, answers) {
    if (!(await course(page).getByRole("button", { name: /^(أرسل الإجابات|أعد الاختبار)$/ }).count())) return false;
    const questions = lessonOf(key, lessonKey).questions;
    for (const [i, q] of questions.entries()) {
        const box = course(page).locator("fieldset").filter({ has: page.locator("legend", { hasText: q.prompt }) }).first();
        if (q.type === "text") await box.getByLabel("إجابة نصية").fill(answers[i]);
        else await box.locator("label.lesson-choice").filter({ hasText: new RegExp("^\\s*" + esc(answers[i]) + "\\s*$") }).locator("input").check();
    }
    await course(page).getByRole("button", { name: /^(أرسل الإجابات|أعد الاختبار)$/ }).click();
    await course(page).getByText(/الاختبار · محاولة \d/).first().waitFor();
}
const correct = (key, lessonKey, texts = []) =>
    lessonOf(key, lessonKey).questions.map((q, i) => (q.type === "text" ? texts[i] || "إجابتي: " + q.prompt : q.type === "boolean" ? ["صواب", "خطأ"][q.answer] : q.options[q.answer]));
async function confirmRead(page) {
    const b = btn(page, "تأكيد القراءة");
    if (await b.count()) {
        await b.click();
        await b.waitFor({ state: "detached" });
        await settle(page);
    }
}
async function confidence(page, value) {
    await course(page).getByLabel(/كيف تقيّم فهمك/).selectOption(value);
    await settle(page);
}
async function act(owner, action, note) {
    await owner.getByRole("button", { name: /^(قبول التطبيق|حفظ التصحيح)$/ }).first().waitFor();
    if (note && (await owner.getByLabel("ملاحظات للطالب").count())) await owner.getByLabel("ملاحظات للطالب").fill(note);
    if (action === "grade" || (action === "auto" && !(await btn(owner, "قبول التطبيق").count()))) {
        const selects = owner.getByLabel("التقييم", { exact: true });
        await selects.first().waitFor();
        for (const select of await selects.all()) await select.selectOption({ label: "صحيحة" });
        await press(btn(owner, "حفظ التصحيح"));
    } else await press(btn(owner, action === "auto" ? "قبول التطبيق" : action));
    const back = btn(owner, "العودة إلى القائمة");
    if (!(await back.waitFor({ state: "detached", timeout: 8000 }).then(() => true, () => false))) {
        const alert = await owner.locator(".learning [role=alert]").allInnerTexts();
        throw Error("review not saved: " + (alert.join(" ") || "still on the item"));
    }
    await settle(owner);
}
async function review(owner, key, student, lessonKey, kind, action, note, { optional = false } = {}) {
    await openRoom(owner, rooms[key].proposal.name);
    await tab(owner, "التطبيقات");
    const title = lessonOf(key, lessonKey).title;
    const item = owner.getByRole("button", { name: new RegExp(`${esc(person(student).name.replace("UAT ", ""))}.*${esc(title)}.*${kind}`) }).first();
    if (optional && !(await item.waitFor({ timeout: 4000 }).then(() => true, () => false))) return false;
    await item.waitFor();
    await item.click();
    await act(owner, action, note);
}
// Students reach their room follow-up from the Today dashboard link (no room tab, see UAT-005).
async function followup(page, key, lessonKey) {
    await openFollowup(page, key);
    await page.locator(".followup-row button").filter({ hasText: lessonOf(key, lessonKey).title }).first().click();
    await page.locator(".followup-detail").waitFor();
}
async function agree(page, key, lessonKey, ms) {
    await followup(page, key, lessonKey);
    if (!(await btn(page, "اعتماد موعدي").count())) return false; // a due date is already agreed
    await page.getByLabel("الموعد حسب توقيت جهازك").fill(local(ms));
    await btn(page, "اعتماد موعدي").click();
    await page.getByText("تم حفظ المتابعة.").first().waitFor();
}
async function openFollowup(page, key) {
    await page.goto(BASE + "/today");
    const region = page.getByRole("region", { name: "متابعة التعلم" });
    await region.waitFor();
    await region.locator("article").filter({ hasText: rooms[key].proposal.name }).getByRole("link", { name: "متابعة الغرفة" }).click();
    await page.locator(".followup-row button").first().waitFor();
    await settle(page);
}
const file = (name, text, mimeType = "text/plain") => ({ name, mimeType, buffer: Buffer.from(text) });

await launch();
try {
    await check("L01", { title: "طالبتان تتفقان على موعد قريب لدرس ولا تنجزانه (لصناعة تأخر حقيقي)", role: "طالب", journey: "المتابعة" }, async () => {
        if (!done("due.lama")) {
            const lama = await as("lama", { width: 390 });
            await agree(lama, "web", "what", 3 * 60000);
            await lama.context().close();
            mark("due.lama");
        }
        if (!done("due.jood")) {
            const jood = await as("jood", { width: 430 });
            await agree(jood, "math", "ops", 3 * 60000);
            await shot(jood, "stu-followup-agree", "متابعة الطالب: اعتماد موعد لإنجاز الدرس", { role: "طالب", group: "المتابعة" });
            await jood.context().close();
            mark("due.jood");
        }
        return "موعدان بعد 3 دقائق لدرسين في البرمجة والرياضيات";
    });

    await check("L02", { title: "الطالبة النشطة: قراءة الدرس، تسليم تطبيق بملف، اختبار، تقييم الفهم", role: "طالب", journey: "التعلم" }, async () => {
        if (done("sara.what")) return "سبق التنفيذ";
        const sara = await as("sara", { width: 390 });
        await agree(sara, "web", "what", 2 * 86400000);
        await openLesson(sara, "web", "what");
        await shot(sara, "stu-lesson", "الدرس لدى الطالبة: الهدف والفكرة والمصدر والمثال والتطبيق والاختبار", { role: "طالب", group: "التعلم" });
        await confirmRead(sara);
        await confidence(sara, "ready");
        await submitTask(sara, "خوارزمية تحضير الحقيبة المدرسية: المدخلات الجدول والكتب. 1) أقرأ جدول الغد 2) أضع كتب كل حصة 3) أضيف الأدوات 4) أتحقق من الواجب 5) أغلق الحقيبة. المخرج: حقيبة جاهزة.", file("algorithm.txt", "UAT training file: bag algorithm"));
        await answerQuiz(sara, "web", "what", correct("web", "what", [, , "مدخلات تطبيق الخرائط: الوجهة، والمخرج: أقصر طريق."]));
        await shot(sara, "stu-lesson-submitted", "بعد تسليم التطبيق والاختبار: المحاولات قيد المراجعة", { role: "طالب", group: "التعلم" });
        await sara.context().close();
        mark("sara.what");
    });

    const khalid = await as("khalid", { width: 1366 });
    await check("L03", { title: "المشرف يقبل التطبيق ويصحح الإجابة النصية فيكتمل الدرس للطالبة", role: "مشرف", journey: "التصحيح" }, async () => {
        if (done("review.sara.what")) return "سبق التنفيذ";
        await openRoom(khalid, rooms.web.proposal.name);
        await tab(khalid, "التطبيقات");
        await shot(khalid, "sup-review-queue", "قائمة التصحيح لدى المشرف", { role: "مشرف", group: "التصحيح" });
        await review(khalid, "web", "sara", "what", "تطبيق", "قبول التطبيق", "خوارزمية واضحة ومرتبة، أحسنتِ في تحديد المخرج.", { optional: true });
        await review(khalid, "web", "sara", "what", "اختبار", "grade", "مثال مناسب.");
        await shot(khalid, "sup-review-done", "بعد قبول التطبيق وتصحيح الاختبار", { role: "مشرف", group: "التصحيح" });
        mark("review.sara.what");
    });

    await check("L04", { title: "تقدم الطالبة النشطة: قراءة، تطبيق يُطلب تحسينه ثم يُقبل، اختبار آلي", role: "طالب ↔ مشرف", journey: "التعلم" }, async () => {
        const sara = await as("sara", { width: 390 });
        if (!done("sara.web")) {
            await openLesson(sara, "web", "web");
            await confirmRead(sara);
            mark("sara.web");
        }
        if (!done("sara.html1")) {
            await openLesson(sara, "web", "html");
            await submitTask(sara, "<h1>سارة</h1><p>أحب القراءة.</p>", file("index.txt", "<h1>Sara</h1><p>I like reading.</p>"));
            mark("sara.html1");
        }
        if (!done("review.sara.html1")) {
            await review(khalid, "web", "sara", "html", "تطبيق", "طلب تحسين", "أضيفي فقرة ثانية وقائمة بهواياتك كما في المطلوب.");
            mark("review.sara.html1");
        }
        if (!done("sara.html2")) {
            await openLesson(sara, "web", "html");
            await course(sara).getByText("أضيفي فقرة ثانية").first().waitFor();
            await shot(sara, "stu-task-returned", "تطبيق أعاده المشرف مع ملاحظاته، وإعادة التسليم", { role: "طالب", group: "التعلم" });
            await submitTask(sara, "<h1>سارة</h1><p>أحب القراءة.</p><p>أتعلم البرمجة.</p><ul><li>الرسم</li><li>السباحة</li></ul>");
            mark("sara.html2");
        }
        if (!done("review.sara.html2")) {
            await review(khalid, "web", "sara", "html", "تطبيق.*2", "قبول التطبيق", "ممتاز، الصفحة مكتملة.");
            mark("review.sara.html2");
        }
        if (!done("sara.css")) {
            await openLesson(sara, "web", "css");
            await answerQuiz(sara, "web", "css", correct("web", "css"));
            await course(sara).getByText("اكتمل الدرس").first().waitFor();
            mark("sara.css");
        }
        if (!done("sara.js")) {
            await openLesson(sara, "web", "js");
            await submitTask(sara, "أضفت زرًا يغير الترحيب: اخترت الزر بـ querySelector وأضفت مستمع click يغير نص الفقرة.", file("script.txt", "button.addEventListener('click', ...)"));
            await answerQuiz(sara, "web", "js", correct("web", "js", [, "عندما نريد تنفيذ دالة عند حدث مثل النقر."]));
            mark("sara.js");
        }
        await openRoom(sara, rooms.web.proposal.name, false);
        await plan(sara);
        await shot(sara, "stu-plan", "خطة الطالبة المتقدمة: دروس مكتملة ومقفلة", { role: "طالب", group: "التعلم" });
        await sara.context().close();
    });

    await check("L05", { title: "طالب يخطئ في الاختبار، يصححه المشرف، فيعيده وينجح، ويسلم تطبيقًا ينتظر المراجعة", role: "طالب ↔ مشرف", journey: "التعلم" }, async () => {
        const wrong = ["لغة برمجة جديدة", "خطأ", "تطبيق الطقس: المدخل المدينة والمخرج درجة الحرارة."];
        if (!done("omar.quiz1")) {
            const omar = await as("omar", { width: 390 });
            await openLesson(omar, "web", "what");
            await confirmRead(omar);
            await answerQuiz(omar, "web", "what", wrong);
            await omar.context().close();
            mark("omar.quiz1");
        }
        if (!done("review.omar.quiz1")) {
            await review(khalid, "web", "omar", "what", "اختبار · 1", "grade", "إجابتك النصية جيدة، راجع تعريف الخوارزمية ثم أعد الاختبار.");
            mark("review.omar.quiz1");
        }
        if (!done("omar.quiz2")) {
            const omar = await as("omar", { width: 390 });
            await openLesson(omar, "web", "what");
            await course(omar).getByRole("button", { name: "أعد الاختبار" }).waitFor();
            await shot(omar, "stu-quiz-failed", "اختبار غير ناجح بعد التصحيح مع إمكانية الإعادة", { role: "طالب", group: "التعلم" });
            await answerQuiz(omar, "web", "what", correct("web", "what", [, , wrong[2]]));
            await omar.context().close();
            mark("omar.quiz2");
        }
        if (!done("review.omar.quiz2")) {
            await review(khalid, "web", "omar", "what", "اختبار · 2", "grade");
            mark("review.omar.quiz2");
        }
        const again = await as("omar", { width: 390 });
        if (!done("omar.web")) {
            await openLesson(again, "web", "web");
            await confirmRead(again);
            mark("omar.web");
        }
        if (!done("omar.html")) {
            await openLesson(again, "web", "html");
            await submitTask(again, "<h1>عمر</h1><p>أحب الألعاب.</p><p>أريد صنع لعبة.</p><ul><li>كرة القدم</li></ul>", file("omar.txt", "<h1>Omar</h1>"));
            mark("omar.html");
        }
        const view = await again.locator(".learning").innerText();
        await again.context().close();
        return "محاولة أولى خاطئة صُححت ثم نجحت الإعادة؛ تطبيق HTML بانتظار المراجعة" + (/قيد المراجعة/.test(view) ? "" : " (تحقق من الحالة)");
    });

    await check("L06", { title: "طلاب آخرون في البرمجة: المستخدم المزدوج وهند يبدآن الدروس", role: "طالب / مزدوج", journey: "التعلم" }, async () => {
        for (const who of ["faisal", "hind"]) {
            if (done(who + ".what")) continue;
            const page = await as(who, { width: who === "hind" ? 360 : 768 });
            await openLesson(page, "web", "what");
            await confirmRead(page);
            await confidence(page, who === "hind" ? "help" : "practice");
            if (who === "faisal") await answerQuiz(page, "web", "what", correct("web", "what", [, , "تطبيق البنك: المدخل المبلغ والمخرج الرصيد."]));
            await page.context().close();
            mark(who + ".what");
        }
    });

    const owners = { web: "khalid", math: "mona", english: "reem", circle: "faisal" };
    // Supervisor reviews every waiting submission in the room (accepts tasks, grades text answers as correct).
    async function reviewAll(key, shotEmpty) {
        const page = await as(owners[key], { width: 1366 });
        await openRoom(page, rooms[key].proposal.name);
        await tab(page, "التطبيقات");
        let reviewed = 0;
        for (let i = 0; i < 15; i++) {
            const items = page.locator(".learning").getByRole("button").filter({ hasText: /·.*(تطبيق|اختبار)/ });
            if (!(await items.count())) break;
            const label = await items.first().innerText();
            if (key === "web" && /عمر السالم.*هيكل صفحة/.test(label)) break; // left waiting on purpose
            await items.first().click();
            await act(page, "auto", "أحسنت، استمر.");
            reviewed++;
        }
        if (shotEmpty) await shot(page, "sup-review-empty", "قائمة التصحيح بعد إنهاء المراجعات (حالة فارغة)", { role: "مشرف", group: "التصحيح" });
        await page.context().close();
        return reviewed;
    }
    await check("L07", { title: "التعلم في الرياضيات والإنجليزية والحلقة مع مراجعة المشرفين عند قفل الدرس التالي", role: "طالب ↔ مشرف", journey: "التعلم" }, async () => {
        const plans = [
            ["nayef", "math", ["ops", "algebra", "equations"]],
            ["badr", "math", ["ops-wrong", "ops"]],
            ["lama", "math", ["ops"]],
            ["dana", "english", ["greet", "words", "sentences", "reading"]],
            ["sara", "english", ["greet"]],
            ["turki", "english", ["greet-read", "greet", "words"]],
            ["maha", "english", ["greet"]],
            ["lama", "circle", ["recall"]],
            ["maha", "circle", ["recall", "spacing"]],
            ["sara", "circle", ["recall"]],
        ];
        const texts = {
            "math.algebra": "التكلفة = 30 + 5س، وعند س = 8 تكون التكلفة 70 ريالًا.",
            "math.equations": "3س − 7 = 11 ← 3س = 18 ← س = 6. التحقق: 18 − 7 = 11.",
            "english.greet": "Hello! My name is __. I am from Saudi Arabia. I am a student. Nice to meet you!",
            "english.sentences": "I wake up early. I go to school. She reads books. We play football. I study English.",
            "circle.spacing": "الأسبوع الأول: الرياضيات السبت والأحد والأربعاء، الإنجليزية الأحد والثلاثاء والسبت. الأسبوع الثاني بالتكرار نفسه.",
        };
        const quizText = { "math.equations": [, "لكي تبقى المعادلة متوازنة."], "english.sentences": [, "My best friend is kind."] };
        let count = 0;
        let reviews = 0;
        for (const [who, key, lessons] of plans) {
            for (const step of lessons) {
                const lessonKey = step.replace(/-.*/, "");
                if (done(`${who}.${key}.${step}`)) continue;
                if (step === "greet" && who === "turki" && done("turki.english.greet")) continue;
                const l = lessonOf(key, lessonKey);
                let page = await as(who, { width: 390 });
                await openRoom(page, rooms[key].proposal.name, false);
                await plan(page);
                if (/مقفل/.test(await card(page, l.title).innerText())) {
                    await page.context().close();
                    reviews += await reviewAll(key);
                    page = await as(who, { width: 390 });
                }
                await openLesson(page, key, lessonKey);
                await confirmRead(page);
                if (!step.endsWith("-read")) {
                    if (l.task) await submitTask(page, texts[`${key}.${lessonKey}`] || "إجابة التطبيق: " + l.task.slice(0, 60));
                    if (l.questions?.length) {
                        const answers = step.endsWith("-wrong") ? l.questions.map((q) => (q.type === "text" ? "لا أعرف" : q.type === "boolean" ? "خطأ" : q.options[1])) : correct(key, lessonKey, quizText[`${key}.${lessonKey}`]);
                        await answerQuiz(page, key, lessonKey, answers);
                    }
                }
                await page.context().close();
                mark(`${who}.${key}.${step}`);
                count++;
            }
        }
        for (const key of ["math", "english", "circle"]) reviews += await reviewAll(key, key === "math");
        return `${count} خطوة تعلم و${reviews} مراجعة من المشرفين`;
    });

    await check("L08", { title: "التأخر الفعلي: الدرس يظهر «متأخر»، وطلب تمديد ومساعدة، والمشرف يمدد ويغلق الطلب", role: "طالب ↔ مشرف", journey: "المتابعة" }, async () => {
        if (done("late.verified")) return "سبق التنفيذ";
        const wait = Date.parse(state.get("done.due.lama")) + 3.3 * 60000 - Date.now();
        if (wait > 0) await sleep(wait);
        const lama = await as("lama", { width: 390 });
        await openFollowup(lama, "web");
        const cell = lama.locator(".followup-row button").filter({ hasText: lessonOf("web", "what").title }).first();
        const label = await cell.innerText();
        if (!/متأخر/.test(label)) throw Error("not overdue: " + label);
        await cell.click();
        if (await btn(lama, "طلب تمديد").count()) await btn(lama, "طلب تمديد").click();
        await lama.getByText("يوجد طلب تمديد.").first().waitFor();
        if (await lama.getByLabel("ما المساعدة التي تحتاجها؟").count()) {
            await lama.getByLabel("ما المساعدة التي تحتاجها؟").fill("لم أفهم الفرق بين المدخلات والمخرجات، أحتاج مثالًا آخر.");
            await btn(lama, "أرسل طلب المساعدة").click();
            await lama.getByText("لم أفهم الفرق").first().waitFor();
        }
        await shot(lama, "stu-followup-late", "درس متأخر مع طلب تمديد وطلب مساعدة", { role: "طالب", group: "المتابعة" });
        await lama.goto(BASE + "/today");
        await lama.getByRole("region", { name: "متابعة التعلم" }).waitFor();
        await settle(lama);
        await shot(lama, "stu-today-late", "لوحة اليوم لطالبة متأخرة: عبء الأسبوع وخطة التعافي", { role: "طالب", group: "المتابعة" });
        await lama.context().close();

        await openRoom(khalid, rooms.web.proposal.name);
        await tab(khalid, "المتابعة");
        await shot(khalid, "sup-followup", "متابعة الطلاب لدى المشرف: ملخص الغرفة", { role: "مشرف", group: "المتابعة" });
        await btn(khalid, "المصفوفة").click();
        await khalid.getByRole("table").waitFor();
        await shot(khalid, "sup-followup-matrix", "مصفوفة متابعة الطلاب والدروس", { role: "مشرف", group: "المتابعة" });
        const row = khalid.locator("tr").filter({ hasText: person("lama").name });
        await row.getByRole("button").filter({ hasText: /طلب متابعة|متأخر/ }).first().click();
        await khalid.locator(".followup-detail").getByText("يوجد طلب تمديد.").waitFor();
        await khalid.getByLabel("الموعد حسب توقيت جهازك").fill(local(2 * 86400000));
        await btn(khalid, "تمديد الموعد").click();
        await khalid.getByText("تم حفظ المتابعة.").first().waitFor();
        await khalid.locator(".followup-detail").getByLabel("ملاحظة خاصة للمشرف").fill("UAT: تواصلت معها، تحتاج مثالًا إضافيًا عن المدخلات.");
        await btn(khalid, "حفظ الملاحظة").click();
        await khalid.getByText("تم حفظ المتابعة.").first().waitFor();
        if (await btn(khalid, "إغلاق طلب المساعدة").count()) {
            await btn(khalid, "إغلاق طلب المساعدة").click();
            await khalid.getByText("تم حفظ المتابعة.").first().waitFor();
        }
        await shot(khalid, "sup-followup-extended", "بعد تمديد الموعد وحفظ ملاحظة خاصة وإغلاق طلب المساعدة", { role: "مشرف", group: "المتابعة" });
        const check = await as("lama", { width: 390 });
        await openFollowup(check, "web");
        const after = await check.locator(".followup-row button").filter({ hasText: lessonOf("web", "what").title }).first().innerText();
        const page = await check.content();
        await check.context().close();
        if (/متأخر/.test(after)) throw Error("still overdue after extension: " + after);
        if (page.includes("UAT: تواصلت معها")) throw Error("private note visible to student");
        mark("late.verified");
        return "ظهر «متأخر» فعليًا بعد انقضاء الموعد، ثم زال بعد التمديد؛ الملاحظة الخاصة لا تظهر للطالبة";
    });

    await check("L09", { title: "تأخر طالبة الرياضيات يظهر لمشرفتها مع ملخص الصعوبة والانتظار", role: "مشرف", journey: "المتابعة" }, async () => {
        const mona = await as("mona", { width: 1024 });
        await openRoom(mona, rooms.math.proposal.name);
        await tab(mona, "المتابعة");
        const text = await mona.locator(".hub").innerText();
        await shot(mona, "sup-followup-math", "متابعة غرفة الرياضيات: متأخرة ومؤشر صعوبة", { role: "مشرف", group: "المتابعة" });
        await mona.context().close();
        if (!/متأخر/.test(text)) throw Error("no overdue state visible for jood");
        return (text.match(/(مؤشر صعوبة|درس يحتاج متابعة)[^\n]{0,80}/) || ["لا يوجد مؤشر صعوبة (أقل من 5 محاولات)"])[0];
    });

    await check("L10", { title: "منع تنزيل مرفق طالب من حساب طالب آخر", role: "طالب", journey: "الصلاحيات" }, async () => {
        const sara = await as("sara", { width: 390 });
        await openLesson(sara, "web", "what");
        const href = await course(sara).getByRole("link", { name: "تنزيل المرفق" }).first().getAttribute("href");
        const own = await sara.request.get(BASE + href);
        await sara.context().close();
        const omar = await as("omar", { width: 390 });
        const other = await omar.request.get(BASE + href);
        await omar.context().close();
        const owner = await khalid.request.get(BASE + href);
        if (own.status() !== 200 || other.status() !== 403 || owner.status() !== 200) throw Error(`own ${own.status()} other ${other.status()} owner ${owner.status()}`);
        return `صاحبة المرفق ${own.status()}، طالب آخر ${other.status()}، المشرف ${owner.status()}`;
    });

    await check("V05", { title: "مراجعة بصرية لشاشات التعلم والمتابعة بكل المقاسات", role: "طالب / مشرف", journey: "بصري" }, async () => {
        const problems = [];
        const sara = await as("sara", { width: 390 });
        await openLesson(sara, "web", "js");
        problems.push(...(await matrix(sara, "stu-lesson-matrix", "صفحة الدرس (طالب)", { role: "طالب", group: "التعلم" })));
        await openRoom(sara, rooms.web.proposal.name, false);
        await plan(sara);
        problems.push(...(await matrix(sara, "stu-plan-matrix", "خطة الغرفة (طالب)", { role: "طالب", group: "التعلم" })));
        await openFollowup(sara, "web");
        problems.push(...(await matrix(sara, "stu-followup-matrix", "متابعتي (طالب)", { role: "طالب", group: "المتابعة" })));
        await sara.goto(BASE + "/today");
        await sara.getByRole("region", { name: "متابعة التعلم" }).waitFor();
        problems.push(...(await matrix(sara, "stu-today-matrix", "لوحة اليوم (طالب)", { role: "طالب", group: "المتابعة" })));
        await sara.context().close();
        await openRoom(khalid, rooms.web.proposal.name);
        await tab(khalid, "المتابعة");
        await btn(khalid, "المصفوفة").click();
        problems.push(...(await matrix(khalid, "sup-matrix-matrix", "مصفوفة المتابعة (مشرف)", { role: "مشرف", group: "المتابعة" })));
        await tab(khalid, "التطبيقات");
        problems.push(...(await matrix(khalid, "sup-review-matrix", "قائمة التصحيح (مشرف)", { role: "مشرف", group: "التصحيح", shots: false })));
        if (problems.length) throw Error(problems.join("\n"));
    });
    await khalid.context().close();
} finally {
    await close();
}
log("phase 5 done");
