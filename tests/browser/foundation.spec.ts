import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
test("J20 RTL layouts and account journey", async ({ page }) => {
    if (
        process.env.DB_DATABASE !== "nebras_browser" ||
        process.env.MAIL_MAILER !== "log"
    )
        throw new Error(
            "Use an isolated nebras_browser database and MAIL_MAILER=log",
        );
    const issues: string[] = [];
    page.on("pageerror", (e) => issues.push(e.message));
    page.on("response", (r) => {
        if (r.status() >= 400) issues.push(r.status() + " " + r.url());
    });
    const check = async () => {
        await page.locator("h1").first().waitFor({ timeout: 6000 });
        await page.evaluate(() => document.fonts.ready);
        expect(await page.locator("html").getAttribute("dir")).toBe("rtl");
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBeTruthy();
    };
    const shot = async (name: string) => {
        await check();
        await page.screenshot({
            path: "docs/reports/images/nb-02/" + name + ".png",
            fullPage: true,
        });
    };
    for (const width of [360, 390, 430, 768, 1024, 1366, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        for (const path of ["/", "/join", "/login", "/contact"]) {
            await page.goto(path);
            await check();
            if (width === 390 && path === "/join") await shot("join-phone");
            if (width === 768 && path === "/contact")
                await shot("contact-tablet");
            if (width === 1440 && path === "/") await shot("home-desktop");
        }
    }
    const click = async () => page.locator("form .primary").click();
    const email = "learner" + Date.now() + "@example.com";
    const mail = () =>
        readFileSync("storage/logs/laravel.log", "utf8")
            .replace(/=\r?\n/g, "")
            .replaceAll("=3D", "=")
            .replaceAll("&amp;", "&");
    const link = (part: string) =>
        mail()
            .match(
                new RegExp("http://127.0.0.1:8137/" + part + '[^"<>\\s]+', "g"),
            )!
            .at(-1)!;
    await page.locator("input[type=email]").fill(email);
    await page.locator("textarea").fill("أود أن أعرف كيف أبدأ التعلّم.");
    await click();
    await expect(page.getByRole("status")).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/join?invite=ABC123");
    await page.locator("input[autocomplete=name]").fill("سلمى");
    await page.locator("input[type=email]").fill(email);
    for (const i of await page.locator("input[type=password]").all())
        await i.fill("example-12345");
    await click();
    await page.waitForURL("**/email/verify", { timeout: 5000 });
    await page.goto(link("email/verify/"));
    await expect(page.locator("h1")).toContainText("تبدأ");
    await page.locator('input[placeholder^="مثال"]').fill("تصميم أول موقع لي");
    await page.reload();
    await expect(page.locator('input[placeholder^="مثال"]')).toHaveValue(
        "تصميم أول موقع لي",
    );
    await click();
    await expect(page.locator("h1")).toContainText("سلمى");
    await shot("today-phone");
    await expect(page.getByText("حفظنا دعوتك", { exact: false })).toBeVisible();
    await page.getByText("غرفي", { exact: true }).click();
    await expect(page.locator("h1")).toHaveText("غرفي");
    await page.getByText("حسابي", { exact: true }).click();
    await page.locator("input[type=number]").fill("6");
    await click();
    await expect(page.locator("strong")).toContainText("6");
    await page.getByLabel("خروج").click();
    await page.waitForURL("**/");
    await page.goto("/forgot-password");
    await page.locator("input[type=email]").fill(email);
    await click();
    await expect(page.getByRole("status")).toBeVisible();
    await page.goto(link("reset-password/"));
    for (const i of await page.locator("input[type=password]").all())
        await i.fill("new-example-456");
    await click();
    await page.waitForURL("**/login", { timeout: 5000 });
    // NB-UAT-01 UAT-001: a failed login keeps the email and shows the server error.
    await page.locator("input[type=email]").fill(email);
    await page.locator("input[type=password]").fill("wrong-example-0");
    await click();
    await expect(page.getByRole("alert")).toContainText("غير صحيحة");
    await expect(page.locator("input[type=email]")).toHaveValue(email);
    execFileSync("php", ["artisan", "nebras:admin", email], { input: "yes\n" });
    await page.locator("input[type=email]").fill(email);
    await page.locator("input[type=password]").fill("new-example-456");
    await click();
    await page.waitForURL("**/today", { timeout: 5000 });
    await page.goto("/admin");
    await page.getByText("أرسل رمزاً إلى بريدي").click();
    await expect(page.getByRole("status")).toBeVisible();
    const code = mail()
        .match(/\b\d{6}\b/g)!
        .at(-1)!;
    await page.locator("input").fill(code);
    await click();
    await expect(page.locator("h1")).toContainText("نظرة عامة");
    await page.setViewportSize({ width: 1366, height: 850 });
    await shot("admin-desktop");
    await page.goto("file://" + process.cwd() + "/review/roadmap/index.html");
    await expect(page.locator("details")).toHaveCount(5);
    await page.locator("select").selectOption({ index: 1 });
    await expect(page.locator("details")).toHaveCount(1);
    await shot("roadmap");
    expect(issues).toEqual([]);
});
