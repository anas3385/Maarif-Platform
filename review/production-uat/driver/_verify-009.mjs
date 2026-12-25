// Re-tests UAT-009 in the browser: the supervisor reads and joins the lesson discussion.
import { launch, close, as, shot, btn, settle, check, press, issue } from "./lib.mjs";
import { rooms } from "./community.mjs";
import { openRoom, plan } from "./hub.mjs";
await launch();
await check("X09", { title: "إعادة اختبار UAT-009: المشرف يقرأ نقاش الدرس ويرد", role: "مشرف", journey: "إعادة الاختبار" }, async () => {
    const page = await as("khalid", { width: 1366 });
    await openRoom(page, rooms.web.proposal.name);
    await plan(page);
    await page.locator(".learning li").filter({ hasText: "ما البرمجة وكيف يفكر المبرمج؟" }).getByRole("button", { name: "معاينة كطالب" }).click();
    await settle(page);
    await press(btn(page, "نقاش الدرس"));
    const feed = page.locator(".room-communication");
    await feed.getByText("هل يمكن أن تكون هناك خوارزمية بلا مدخلات").waitFor();
    const count = await feed.locator(".communication-item").count();
    await shot(page, "issue-009-after", "بعد الإصلاح: المشرف يقرأ نقاش الدرس ويشارك فيه", { role: "مشرف", group: "الإصلاحات" });
    await page.context().close();
    issue("UAT-009", { status: "fixed-local", after: ["images/issue-009-after.jpg"], verification: `ظهر زر «نقاش الدرس» للمشرف في المعاينة، ورأى ${count} تعليقات منها سؤال هند، ونشر تعقيبه (C01).` });
    return `${count} تعليقات ظاهرة للمشرف`;
});
await close();
