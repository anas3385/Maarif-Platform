import { test, expect, type Browser, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";

const btn = (page: Page, name: string) =>
    page.getByRole("button", { name, exact: true });
const room = (page: Page, name: string) =>
    page
        .locator(".roomList article")
        .filter({ hasText: name })
        .getByRole("button");
async function login(browser: Browser, id: number) {
    const page = await browser.newPage({
        viewport: { width: 390, height: 900 },
    });
    page.setDefaultTimeout(9000);
    await page.goto("/login");
    await page.locator("[type=email]").fill("demo" + id + "@example.test");
    await page
        .locator("[type=password]")
        .fill(process.env.NEBRAS_DEMO_PASSWORD!);
    await page.locator("form .primary").click();
    await page.waitForURL("**/today");
    return page;
}
async function shot(page: Page, name: string, preferredWidth = 390) {
    for (const width of [360, 390, 430, 768, 1024, 1366, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
            await page.evaluate(
                () =>
                    document.documentElement.dir === "rtl" &&
                    document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
    }
    await page.setViewportSize({ width: preferredWidth, height: 900 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const height = await page.evaluate(
        () => document.documentElement.scrollHeight,
    );
    await page.setViewportSize({ width: preferredWidth, height });
    await page.screenshot({
        path: "docs/reports/images/nb-04/" + name + ".png",
    });
    await page.setViewportSize({ width: 390, height: 900 });
}
test("J23 five rooms, recovery, supervisor matrix and extension", async ({
    browser,
}) => {
    if (
        process.env.DB_DATABASE !== "nebras_browser" ||
        process.env.MAIL_MAILER !== "log"
    )
        throw Error("Use isolated nebras_browser and mail log");
    execFileSync("php", ["artisan", "db:seed", "--class=FollowupDemoSeeder"]);
    const student = await login(browser, 16);
    const dashboard = student.getByRole("region", { name: "متابعة التعلم" });
    await expect(
        dashboard.getByRole("link", { name: "متابعة الغرفة" }),
    ).toHaveCount(5);
    await expect(dashboard).toContainText("30 دقيقة متأخرة");
    await expect(dashboard).toContainText("بيانات غير كافية");
    await expect(dashboard).toContainText("المتابعة متوقفة لهذه الغرفة حاليًا");
    await shot(student, "today");
    await dashboard
        .locator("article")
        .filter({ hasText: "غرفة المتابعة" })
        .getByRole("link", { name: "متابعة الغرفة" })
        .click();
    // NB-UAT-01 UAT-005: members reach their follow-up from the room tabs too.
    await expect(btn(student, "المتابعة")).toHaveAttribute(
        "aria-pressed",
        "true",
    );
    await btn(student, "استرجاع الفكرة · متأخر").click();
    await btn(student, "طلب تمديد").click();
    await expect(student.locator(".followup-panel")).toContainText(
        "يوجد طلب تمديد.",
    );
    await student
        .getByLabel("ما المساعدة التي تحتاجها؟")
        .fill("أحتاج إلى وقت ومثال إضافي.");
    await btn(student, "أرسل طلب المساعدة").click();
    await expect(student.locator(".followup-panel")).toContainText(
        "أحتاج إلى وقت ومثال إضافي.",
    );
    const owner = await login(browser, 3);
    await owner.getByRole("link", { name: "غرفي" }).click();
    await btn(owner, "أشرف").click();
    await room(owner, "غرفة المتابعة").click();
    await btn(owner, "المتابعة").click();
    await btn(owner, "المصفوفة").click();
    await expect(owner.getByRole("table")).toBeVisible();
    await btn(owner, "طلب متابعة").click();
    await expect(owner.locator(".followup-panel")).toContainText(
        "يوجد طلب تمديد.",
    );
    const latency: number[] = [];
    for (let index = 0; index < 7; index++) {
        const start = performance.now();
        expect((await student.request.get("/hub/today")).ok()).toBe(true);
        latency.push(Math.round(performance.now() - start));
    }
    console.log(
        "NB04 today API ms",
        latency.sort((a, b) => a - b)[3],
        "median / 7",
    );
    await shot(owner, "matrix", 1024);
    await owner
        .getByLabel("الموعد حسب توقيت جهازك")
        .fill(new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 16));
    await btn(owner, "تمديد الموعد").click();
    await expect(owner.locator(".followup-panel")).toContainText(
        "تم حفظ المتابعة.",
    );
    await expect(owner.locator(".followup-panel")).not.toContainText(
        "يوجد طلب تمديد.",
    );
    await btn(student, "الخطة").click();
    await btn(student, "فتح الدرس").click();
    await btn(student, "تأكيد القراءة").click();
    await expect(student.locator(".learning")).toContainText("اكتمل الدرس");
    await btn(student, "نقاش الدرس").click();
    await student.getByLabel("نص التعليق").fill("أعيد شرح القاعدة بمثال آخر.");
    await btn(student, "نشر التعليق").click();
    await expect(student.locator(".room-communication")).toContainText(
        "أعيد شرح القاعدة بمثال آخر.",
    );
    await shot(student, "discussion");
    await btn(student, "إبلاغ عن هذا المحتوى").click();
    await student
        .getByLabel("سبب البلاغ")
        .fill("بلاغ تجريبي لمراجعة هذا التعليق");
    await btn(student, "إرسال البلاغ").click();
    await expect(student.locator(".room-communication")).toContainText(
        "استُلم البلاغ.",
    );
    await student.getByRole("link", { name: "اليوم" }).click();
    await expect(
        student.getByRole("region", { name: "متابعة التعلم" }),
    ).toContainText("أُنجز 1 من 1");
    await btn(owner, "المصادر").click();
    await owner
        .getByLabel("عنوان المصدر أو الرابط")
        .fill("مرجع تمثيل البيانات");
    await owner.getByLabel("الصفحة أو التوقيت").fill("ص ٤");
    await owner.getByLabel("المقتطف المسموح").fill("تُعرض البيانات في جدول.");
    await btn(owner, "حفظ المصدر").click();
    await owner.getByRole("checkbox", { name: /مرجع تمثيل البيانات/ }).check();
    await btn(owner, "نسخ طلب التحضير").click();
    await expect(owner.getByLabel("الطلب الجاهز")).toHaveValue(
        /تُعرض البيانات في جدول/,
    );
    await expect(owner.locator(".hub").getByRole("alert")).toHaveCount(0);
    await shot(owner, "preparation");
    await btn(owner, "الخطة").click();
    // NB-UAT-01 UAT-009: the supervisor reads the lesson discussion from the preview.
    await owner
        .locator(".course-unit li")
        .filter({ hasText: "استرجاع الفكرة" })
        .getByRole("button", { name: "معاينة كطالب" })
        .click();
    await btn(owner, "نقاش الدرس").click();
    await expect(owner.locator(".room-communication")).toContainText(
        "أعيد شرح القاعدة بمثال آخر.",
    );
    await btn(owner, "العودة إلى الخطة").click();
    await btn(owner, "أضف درسًا").click();
    await owner.getByText("لصق مسودة التحضير", { exact: true }).click();
    await owner.getByLabel("ناتج التحضير").fill(
        JSON.stringify({
            title: "تمثيل البيانات",
            goal: "قراءة الجدول",
            idea: "صفوف وأعمدة",
            source: "المرجع ص ٤",
            example: "جدول الدرس",
            private_answer: "حل خاص",
        }),
    );
    await btn(owner, "اعرض المسودة في المحرر").click();
    await expect(owner.getByLabel("العنوان", { exact: true })).toHaveValue(
        "تمثيل البيانات",
    );
    await btn(owner, "حفظ المسودة").click();
    const card = owner
        .locator(".course-unit li")
        .filter({ hasText: "تمثيل البيانات" });
    await expect(card).toContainText("مسودة");
    await card.getByRole("button", { name: "معاينة كطالب" }).click();
    await expect(owner.locator(".learning")).toContainText("معاينة كطالب");
    await expect(owner.locator(".learning")).not.toContainText("حل خاص");
    await student.context().close();
    await owner.context().close();
});
