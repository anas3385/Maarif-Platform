import { test, expect, type Browser, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";

const widths = [360, 390, 430, 768, 1024, 1366, 1440, 1920];
const buttons = (page: Page, name: string) =>
    page.getByRole("button", { name, exact: true });
const course = (page: Page) => page.locator(".learning");
async function openRoom(page: Page, teacher = false) {
    await page.goto("/rooms");
    if (teacher) await buttons(page, "أشرف").click();
    await page
        .locator(".roomList article")
        .filter({ hasText: "مختبر مهارات البيانات" })
        .getByRole("button")
        .click();
}
async function login(browser: Browser, id: number, teacher = false) {
    const page = await browser.newPage({
        viewport: { width: 390, height: 900 },
    });
    page.setDefaultTimeout(9000);
    page.on("response", (response) => {
        if (response.status() >= 400 && response.url().includes("/learning/"))
            console.log(
                "Learning HTTP",
                response.status(),
                new URL(response.url()).pathname,
            );
    });
    await page.goto("/login");
    await page.locator("[type=email]").fill("demo" + id + "@example.test");
    await page
        .locator("[type=password]")
        .fill(process.env.NEBRAS_DEMO_PASSWORD!);
    await page.locator("form .primary").click();
    await page.waitForURL("**/today");
    await openRoom(page, teacher);
    return page;
}
async function screenshot(page: Page, name: string) {
    await page.evaluate(() => document.fonts.ready);
    for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        expect(
            await page.evaluate(
                () =>
                    document.documentElement.dir === "rtl" &&
                    document.documentElement.scrollWidth <= innerWidth,
            ),
            name + " " + width,
        ).toBe(true);
        expect(
            await course(page)
                .locator("button:visible")
                .evaluateAll((nodes) =>
                    nodes.every(
                        (node) => node.getBoundingClientRect().height >= 44,
                    ),
                ),
        ).toBe(true);
    }
    await page.setViewportSize({ width: 390, height: 900 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const height = await page.evaluate(
        () => document.documentElement.scrollHeight,
    );
    await page.setViewportSize({ width: 390, height });
    await page.screenshot({
        path: "docs/reports/images/nb-03/" + name + ".png",
    });
    await page.setViewportSize({ width: 390, height: 900 });
}
function card(page: Page, title: string) {
    return course(page)
        .locator("li")
        .filter({
            has: page.getByRole("heading", { name: title, exact: true }),
        });
}
async function create(
    page: Page,
    unit: string,
    title: string,
    options: {
        assessment?: boolean;
        prerequisite?: string;
        schedule?: boolean;
    } = {},
) {
    const group = course(page)
        .locator(".course-unit")
        .filter({
            has: page.getByRole("heading", { name: unit, exact: true }),
        });
    await group.getByRole("button", { name: "أضف درسًا", exact: true }).click();
    await page.getByLabel("العنوان", { exact: true }).fill(title);
    await page
        .getByLabel("هدف الدرس")
        .fill("تفسير البيانات وتطبيق قاعدة حسابية");
    await page
        .getByLabel("الفكرة", { exact: true })
        .fill("ابدأ بتحديد الوارد والصادر.");
    await page
        .getByLabel("المصدر والصفحة أو التوقيت")
        .fill("دليل المختبر · صفحة ٣");
    await page.getByLabel("مثال محلول").fill("الرصيد = ١٠ − ٢ = ٨");
    if (options.prerequisite)
        await page
            .getByLabel("الدرس المطلوب أولًا")
            .selectOption({ label: options.prerequisite });
    if (options.assessment) {
        await page
            .getByLabel("نص التطبيق")
            .fill("احسب رصيد المخزون واذكر الطريقة.");
        await page.getByLabel("شرط إتمام الدرس").selectOption("both");
        await buttons(page, "أضف سؤالًا").click();
        await page.getByLabel("نص السؤال").last().fill("كم يبلغ الرصيد؟");
        await page.getByLabel("الخيار 1", { exact: true }).fill("ثمانية");
        await page.getByLabel("الخيار 2", { exact: true }).fill("عشرة");
        for (const [type, prompt] of [
            ["boolean", "هل نطرح الصادر؟"],
            ["text", "اشرح حساب الرصيد"],
        ]) {
            await page.getByLabel("نوع السؤال").selectOption(type);
            await buttons(page, "أضف سؤالًا").click();
            await page.getByLabel("نص السؤال").last().fill(prompt);
        }
        await screenshot(page, "editor");
    }
    await buttons(page, "حفظ المسودة").click();
    await expect(card(page, title)).toContainText("مسودة");
    if (options.assessment) {
        await card(page, title)
            .getByRole("button", { name: "معاينة كطالب" })
            .click();
        await expect(course(page)).toContainText("معاينة كطالب");
        await expect(
            page.getByRole("button", { name: "أرسل الإجابات" }),
        ).toHaveCount(0);
        await buttons(page, "العودة إلى الخطة").click();
        await expect(
            course(page).getByText("جارٍ التحميل…", { exact: true }),
        ).toHaveCount(0);
    }
    await card(page, title)
        .getByRole("button", { name: "تحرير الدرس" })
        .click();
    if (options.schedule) {
        const date = new Date(Date.now() + 86400000 * 2);
        await page
            .getByLabel("موعد النشر حسب توقيت جهازك")
            .fill(date.toISOString().slice(0, 16));
        await buttons(page, "جدولة النشر").click();
    } else await buttons(page, "انشر الآن").click();
    await expect(card(page, title)).toContainText(
        options.schedule ? "مجدول" : "متاح",
    );
}

test("J21 two-unit course, two members, review, and resume", async ({
    browser,
}) => {
    test.setTimeout(150000);
    if (
        process.env.DB_DATABASE !== "nebras_browser" ||
        process.env.MAIL_MAILER !== "log"
    )
        throw Error("Isolated nebras_browser and mail log required");
    execFileSync("php", ["artisan", "db:seed", "--class=LearningDemoSeeder"]);
    const owner = await login(browser, 3, true);
    await buttons(owner, "الخطة").click();
    for (const title of ["المخزون", "تحليل النتائج"]) {
        await owner.getByLabel("اسم الوحدة").fill(title);
        await buttons(owner, "أضف وحدة").click();
        await expect(
            course(owner).getByRole("heading", { name: title, exact: true }),
        ).toBeVisible();
    }
    await create(owner, "المخزون", "حساب الرصيد", { assessment: true });
    await create(owner, "تحليل النتائج", "قراءة النتائج", {
        prerequisite: "حساب الرصيد",
    });
    await create(owner, "تحليل النتائج", "درس مستقبلي", { schedule: true });
    const first = await login(browser, 16);
    const second = await login(browser, 17);
    await buttons(first, "الخطة").click();
    await expect(card(first, "قراءة النتائج")).toContainText("مقفل");
    await expect(card(first, "درس مستقبلي")).toHaveCount(0);
    await screenshot(first, "map");
    await buttons(first, "القائمة").click();
    await expect(course(first).locator(".course-map")).toHaveCount(0);
    const detail = first.waitForResponse(
        (r) =>
            r.url().includes("/learning/") &&
            /\/lessons\/\d+$/.test(r.url()) &&
            r.request().method() === "GET",
    );
    await card(first, "حساب الرصيد")
        .getByRole("button", { name: "فتح الدرس" })
        .click();
    const response = await detail;
    const payload = await response.json();
    const lessonUrl = new URL(response.url()).pathname;
    const planUrl = lessonUrl.replace(/\/lessons\/\d+$/, "");
    for (const [label, client, url] of [
        ["الخطة", first, planUrl],
        ["الدرس", first, lessonUrl],
        ["قائمة التصحيح", owner, planUrl + "/review"],
    ] as const) {
        const timings: number[] = [];
        for (let index = 0; index < 7; index++) {
            const start = performance.now();
            expect((await client.request.get(url)).ok()).toBe(true);
            timings.push(Math.round(performance.now() - start));
        }
        console.log(
            "NB03 API ms",
            label,
            timings.sort((a, b) => a - b)[3],
            "median / 7",
        );
    }

    expect(payload.lesson.content.questions[0]).not.toHaveProperty("answer");
    expect(payload.lesson.content.questions[1]).not.toHaveProperty("answer");
    await expect(course(first)).toContainText("مثال محلول");
    await screenshot(first, "lesson");
    await first.getByLabel("نص التطبيق").fill("الرصيد ثمانية");
    await first.getByLabel("ملف التطبيق").setInputFiles({
        name: "answer.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("Training data only"),
    });
    await buttons(first, "تسليم التطبيق").click();
    await expect(course(first)).toContainText("قيد المراجعة");
    const file = await course(first)
        .getByRole("link", { name: "تنزيل المرفق" })
        .getAttribute("href");
    expect((await second.request.get(file!)).status()).toBe(403);
    await screenshot(first, "submission");
    await buttons(owner, "التطبيقات").click();
    await owner
        .getByRole("button", { name: /متعلّم 16.*حساب الرصيد.*تطبيق/ })
        .click();
    await owner.getByLabel("ملاحظات للطالب").fill("اذكر القانون المستخدم.");
    await screenshot(owner, "review");
    await buttons(owner, "طلب تحسين").click();
    await expect(course(owner)).toContainText("لا توجد محاولات");
    await openRoom(first);
    await buttons(first, "التطبيقات").click();
    await buttons(first, "عرض التطبيق").click();
    await expect(course(first)).toContainText("اذكر القانون المستخدم.");
    await first.getByLabel("نص التطبيق").fill("الرصيد = الوارد ناقص الصادر.");
    await buttons(first, "إعادة التسليم").click();
    await expect(course(first)).toContainText("محاولة 2");
    await screenshot(first, "assessment");
    await first.getByLabel("ثمانية", { exact: true }).check();
    await first.getByLabel("صواب", { exact: true }).check();
    await first.getByLabel("إجابة نصية").fill("أطرح الصادر من إجمالي الوارد.");
    await buttons(first, "أرسل الإجابات").click();
    await expect(course(first)).toContainText("الاختبار · محاولة 1");
    await openRoom(owner, true);
    await buttons(owner, "التطبيقات").click();
    await owner
        .getByRole("button", { name: /متعلّم 16.*حساب الرصيد.*تطبيق.*2/ })
        .click();
    await buttons(owner, "قبول التطبيق").click();
    await owner
        .getByRole("button", { name: /متعلّم 16.*حساب الرصيد.*اختبار/ })
        .click();
    await owner
        .getByLabel("التقييم", { exact: true })
        .selectOption({ label: "صحيحة" });
    await buttons(owner, "حفظ التصحيح").click();
    const reopened = await login(browser, 16);
    await buttons(reopened, "الخطة").click();
    await expect(card(reopened, "حساب الرصيد")).toContainText("مكتمل");
    await card(reopened, "قراءة النتائج")
        .getByRole("button", { name: "فتح الدرس" })
        .click();
    await buttons(reopened, "تأكيد القراءة").click();
    await expect(course(reopened)).toContainText("اكتمل الدرس");
    await buttons(reopened, "العودة إلى الخطة").click();
    await expect(course(reopened)).toContainText("اكتملت المادة المنشورة");
    await screenshot(reopened, "completed");
    await buttons(second, "الخطة").click();
    await expect(card(second, "قراءة النتائج")).toContainText("مقفل");
    for (const page of [owner, first, second, reopened])
        await page.context().close();
});
