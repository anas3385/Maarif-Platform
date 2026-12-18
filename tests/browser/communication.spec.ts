import { test, expect, type Browser, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
    page.getByRole("button", { name, exact: true });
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

async function shot(page: Page, name: string) {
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
    await page.setViewportSize({ width: 390, height: 900 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const height = await page.evaluate(
        () => document.documentElement.scrollHeight,
    );
    await page.setViewportSize({ width: 390, height });
    await page.screenshot({
        path: "docs/reports/images/nb-04/" + name + ".png",
    });
    await page.setViewportSize({ width: 390, height: 900 });
}

test("J22 private reply from notification and room announcement", async ({
    browser,
}) => {
    if (
        process.env.DB_DATABASE !== "nebras_browser" ||
        process.env.MAIL_MAILER !== "log"
    )
        throw Error("Use isolated nebras_browser and mail log");
    const learner = await login(browser, 4);
    await learner.getByRole("link", { name: "الرسائل", exact: true }).click();
    await button(learner, "البرمجة").click();
    await learner.getByLabel("نص الرسالة").fill("هل يمكن شرح الخطوة الثانية؟");
    await button(learner, "إرسال الرسالة").click();
    await expect(learner.locator(".room-communication")).toContainText(
        "أُرسلت الرسالة.",
    );
    await shot(learner, "messages");
    const supervisor = await login(browser, 1);
    await supervisor.getByRole("link", { name: "غرفي" }).click();
    await button(supervisor, "الإشعارات").click();
    await expect(supervisor.locator(".hub")).not.toContainText(
        "هل يمكن شرح الخطوة الثانية؟",
    );
    await supervisor.getByRole("link", { name: "فتح الإشعار" }).click();
    await expect(supervisor.locator(".room-communication")).toContainText(
        "هل يمكن شرح الخطوة الثانية؟",
    );
    await supervisor.getByLabel("نص الرسالة").fill("راجع المثال أسفل الدرس.");
    await button(supervisor, "إرسال الرسالة").click();
    await expect(supervisor.locator(".room-communication")).toContainText(
        "أُرسلت الرسالة.",
    );
    await button(supervisor, "الإعلانات").click();
    await supervisor
        .getByLabel("نص الإعلان")
        .fill("الدرس الأول متاح للمراجعة.");
    await button(supervisor, "نشر الإعلان").click();
    await expect(supervisor.locator(".room-communication")).toContainText(
        "نُشر الإعلان.",
    );
    const peer = await login(browser, 15);
    await peer.getByRole("link", { name: "الرسائل", exact: true }).click();
    await button(peer, "البرمجة").click();
    await expect(peer.locator(".room-communication")).toContainText(
        "لا توجد رسائل",
    );
    await button(peer, "الإعلانات").click();
    await expect(peer.locator(".room-communication")).toContainText(
        "الدرس الأول متاح للمراجعة.",
    );
    await shot(peer, "announcements");
    await button(learner, "تحديث الرسائل").click();
    await expect(learner.locator(".room-communication")).toContainText(
        "راجع المثال أسفل الدرس.",
    );
    for (const page of [learner, supervisor, peer])
        await page.context().close();
});
