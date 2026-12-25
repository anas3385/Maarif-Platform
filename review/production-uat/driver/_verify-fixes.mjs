// Re-tests UAT-005 and UAT-007 in the browser after the local fixes.
import { launch, close, as, shot, btn, settle, check, BASE } from "./lib.mjs";
import { issue } from "./lib.mjs";
import { rooms } from "./community.mjs";
import { openRoom, tab } from "./hub.mjs";
await launch();
await check("X05", { title: "إعادة اختبار UAT-005: تبويب «المتابعة» للطالب داخل الغرفة", role: "طالب", journey: "إعادة الاختبار" }, async () => {
    const page = await as("jood", { width: 390 });
    await openRoom(page, rooms.math.proposal.name, false);
    await tab(page, "المتابعة");
    await page.locator(".followup-row button").first().waitFor();
    const label = await page.locator(".followup-row button").first().innerText();
    await shot(page, "issue-005-after", "بعد الإصلاح: تبويب «المتابعة» داخل الغرفة للطالبة", { role: "طالب", group: "الإصلاحات" });
    await page.context().close();
    issue("UAT-005", { status: "fixed-local", after: ["images/issue-005-after.jpg"], verification: "ظهر التبويب للطالبة جود ويعرض: " + label });
    return label;
});
await check("X07", { title: "إعادة اختبار UAT-007: تاريخ سجل الطلب بالتوقيت المحلي", role: "مشرف", journey: "إعادة الاختبار" }, async () => {
    const page = await as("mona", { width: 1024 });
    await page.goto(BASE + "/rooms");
    await btn(page, "طلباتي").click();
    const item = page.locator("details.card").filter({ hasText: rooms.math.proposal.name }).first();
    await item.locator("summary").click();
    await settle(page);
    const lines = (await item.locator(".line").allInnerTexts()).map((l) => l.replace(/\u200f/g, ""));
    await shot(page, "issue-007-after", "بعد الإصلاح: تواريخ سجل الطلب بتوقيت الجهاز (الرياض)", { role: "مشرف", group: "الإصلاحات" });
    await page.context().close();
    if (!lines.some((l) => l.includes("٢٥/١٢/٢٠٢٦") || l.includes("٢٠٢٦/١٢/٢٥"))) throw Error("dates: " + lines.join(" | "));
    issue("UAT-007", { status: "fixed-local", after: ["images/issue-007-after.jpg"], verification: "سجل طلب الرياضيات يعرض: " + lines.join(" | ") });
    return lines.join(" | ");
});
issue("UAT-006", { status: "fixed-local", after: ["images/issue-006-after.png"], verification: "أعيد السيناريو نفسه (استجابة مبطأة ثانيتين) مع لمى: ظهرت «قيد المراجعة» واختفى النموذج، ومحاولة واحدة في الخادم." });
await close();
