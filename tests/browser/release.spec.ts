import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const button = (page: Page, name: string) =>
    page.getByRole("button", { name, exact: true });

async function shot(page: Page, name: string) {
    await page.evaluate(() => document.fonts.ready);
    for (const width of [360, 390, 430, 768, 1024, 1366, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
            await page.evaluate(
                () =>
                    document.dir === "rtl" &&
                    document.documentElement.scrollWidth <= innerWidth,
            ),
            name + " " + width,
        ).toBe(true);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({
        path: "docs/reports/images/nb-05/" + name + ".jpg",
        type: "jpeg",
        quality: 84,
        fullPage: true,
    });
}
test("J24 release central administration, report decision and room review", async ({
    page,
}) => {
    if (
        process.env.DB_DATABASE !== "nebras_browser" ||
        process.env.MAIL_MAILER !== "log" ||
        !process.env.NEBRAS_DEMO_PASSWORD
    )
        throw Error("Isolated release demo required");
    page.on("dialog", (d) => d.accept());
    await page.goto("/login");
    await page.locator("[type=email]").fill("demo0@example.test");
    await page
        .locator("[type=password]")
        .fill(process.env.NEBRAS_DEMO_PASSWORD);
    await page.locator("form .primary").click();
    await page.waitForURL("**/today");
    await page.goto("/admin");
    await page.getByText("أرسل رمزاً إلى بريدي").click();
    await expect(page.getByRole("status")).toBeVisible();
    await page.locator("input").fill(
        readFileSync("storage/logs/laravel.log", "utf8")
            .replace(/=\r?\n/g, "")
            .match(/\b\d{6}\b/g)!
            .at(-1)!,
    );
    await page.locator("form .primary").click();
    await expect(
        page.getByRole("heading", { name: "مراقبة التشغيل" }),
    ).toBeVisible();
    await shot(page, "05-central-overview");
    await button(page, "إدارة المستخدمين").click();
    await expect(button(page, "عرض الحساب").first()).toBeVisible();
    await shot(page, "05-accounts");
    await button(page, "عرض الحساب").last().click();
    await expect(
        page.getByRole("heading", { name: "غرف الإشراف" }),
    ).toBeVisible();
    await shot(page, "05-account-detail");
    await page.goto("/rooms?admin=1");
    await button(page, "البلاغات").click();
    await expect(button(page, "مراجعة البلاغ").first()).toBeVisible();
    await shot(page, "05-reports");
    await button(page, "مراجعة البلاغ").first().click();
    await expect(
        page.getByText("المحتوى المرفق فقط؛ لا يتاح تصفح المحادثة الخاصة."),
    ).toBeVisible();
    await shot(page, "05-report-detail");
    await page.getByLabel("الحالة الجديدة").selectOption("reviewing");
    await page.getByLabel("ملاحظة داخلية").fill("مراجعة تجريبية موثقة.");
    await button(page, "اعتماد القرار").click();
    await expect(page.getByText("تم حفظ القرار في السجل.")).toBeVisible();
    await button(page, "مراجعة البلاغ").first().click();
    await expect(page.getByText("مراجعة تجريبية موثقة.")).toBeVisible();
    await page.getByRole("link", { name: "معاينة الغرفة" }).click();
    await expect(page.getByText("وضوح الهدف")).toBeVisible();
    await shot(page, "05-quality");
});
