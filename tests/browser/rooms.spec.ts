import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const mail = () =>
    readFileSync("storage/logs/laravel.log", "utf8")
        .replace(/=\r?\n/g, "")
        .replaceAll("=3D", "=")
        .replaceAll("&amp;", "&");
let p: Page;
const sessions = new Map<
    number,
    Awaited<ReturnType<import("@playwright/test").BrowserContext["cookies"]>>
>();
const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
const see = (s: string) => expect(p.locator(".hub")).toContainText(s);
const ready = () => p.locator(".hub[aria-busy=false] h1").waitFor();
const code = (id: number) =>
    execFileSync("php", [
        "-r",
        'require "vendor/autoload.php"; $a=require "bootstrap/app.php";$a->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap(); echo App\\Models\\Invite::findOrFail(' +
            id +
            ")->code();",
    ]).toString();
test.beforeEach(async ({ page }) => {
    if (
        process.env.DB_DATABASE !== "nebras_browser" ||
        process.env.MAIL_MAILER !== "log" ||
        !process.env.NEBRAS_DEMO_PASSWORD
    )
        throw Error("Isolated demo required");
    p = page;
    p.setDefaultTimeout(6400);
    p.on("dialog", (d) =>
        d.accept(d.type() === "prompt" ? "غياب طويل" : undefined),
    );
    await p.setViewportSize({ width: 360, height: 840 });
});
async function login(n: number) {
    await p.context().clearCookies();
    if (sessions.has(n)) {
        await p.context().addCookies(sessions.get(n)!);
        await p.goto(n ? "/rooms" : "/rooms?admin=1");
        await ready();
        return;
    }
    await p.goto("/login");
    await p.locator("[type=email]").fill("demo" + n + "@example.test");
    await p.locator("[type=password]").fill(process.env.NEBRAS_DEMO_PASSWORD!);
    await p.locator("form .primary").click();
    await p.waitForURL("**/today");
    if (!n) {
        await p.goto("/admin");
        await p.getByText("أرسل رمزاً إلى بريدي").click();
        await expect(p.getByRole("status")).toBeVisible();
        await p.locator("input").fill(
            mail()
                .match(/\b\d{6}\b/g)!
                .at(-1)!,
        );
        await p.locator("form .primary").click();
        await expect(p.locator("h1")).toContainText("نظرة عامة");
    }
    sessions.set(n, await p.context().cookies());
    await p.goto(n ? "/rooms" : "/rooms?admin=1");
    await ready();
}
async function shot(name: string, w = 360) {
    await ready();
    await p.evaluate(() => document.fonts.ready);
    for (const width of [360, 390, 430, 768, 1024, 1366, 1440, 1920]) {
        await p.setViewportSize({ width, height: 840 });
        expect(
            await p.evaluate(
                () =>
                    document.dir === "rtl" &&
                    document.documentElement.scrollWidth <= innerWidth,
            ),
            name + " " + width,
        ).toBe(true);
        expect(
            await p
                .locator(".hub button:visible")
                .evaluateAll((nodes) =>
                    nodes
                        .filter((n) => n.getBoundingClientRect().height < 44)
                        .map((n) => n.textContent),
                ),
        ).toEqual([]);
        if (width === w) {
            await p.evaluate(() => window.scrollTo(0, 0));
            if (!["mine", "room"].includes(name))
                await p.setViewportSize({
                    width,
                    height: await p.evaluate(
                        () => document.documentElement.scrollHeight,
                    ),
                });
            await p.screenshot({
                path: "docs/reports/images/nb-02/" + name + ".png",
            });
        }
    }
    await p.setViewportSize({ width: 360, height: 840 });
}
async function open(name = "البرمجة", teacher = true) {
    if (teacher) await click("أشرف");
    await p
        .locator(".roomList article")
        .filter({ hasText: name })
        .locator("button")
        .click();
    await ready();
}
async function enter(id: number) {
    await click("الدعوات");
    await p.getByLabel("رمز الدعوة").fill(code(id));
    await click("عرض التفاصيل");
    await ready();
}
async function submit(images = false) {
    for (let i = 1; i <= 3; i++) {
        await expect(p.locator("progress")).toHaveAttribute("value", String(i));
        for (const item of await p.locator(".editor [required]").all())
            if (!(await item.inputValue()))
                await item.fill(
                    (await item.getAttribute("type")) === "number"
                        ? "5"
                        : "تعلّم أساسيات التحليل",
                );
        if (images) await shot("step" + i);
        await click("التالي");
    }
    await p.getByRole("checkbox").check();
    if (images) await shot("step4");
    await click("إرسال الطلب");
    await see("تم تحديث طلباتك");
}
test("J01 create", async () => {
    await login(7);
    await click("طلب غرفة مجانية");
    await submit(true);
    await see("قيد المراجعة");
});
test("J02 restore", async () => {
    await login(8);
    await click("طلب غرفة مجانية");
    await p.locator("[name=name]").fill("المنطق");
    await see("حُفظت المسودة");
    await p.reload();
    await click("طلباتي");
    await p.locator("summary").first().click();
    await click("متابعة التعديل");
    await expect(p.locator("[name=name]")).toHaveValue("المنطق");
});
test("J03 review", async () => {
    await login(0);
    await shot("admin", 1440);
    await p.locator("summary").filter({ hasText: "الجبر" }).click();
    await p
        .locator("details[open]")
        .getByLabel("رسالة للمشرف")
        .fill("أضف مصادر");
    await shot("review", 768);
    await click("طلب تعديل");
    await see("سُجّل القرار");
    await expect(
        p.locator("summary").filter({ hasText: "الجبر" }),
    ).toContainText("تحتاج");
});
test("J04 resubmit approve", async () => {
    await login(2);
    await click("طلباتي");
    await p.locator("summary").filter({ hasText: "الكيمياء" }).click();
    await click("متابعة التعديل");
    await submit();
    await login(0);
    await p.locator("summary").filter({ hasText: "الكيمياء" }).click();
    await click("اعتماد");
    await see("سُجّل القرار");
    await expect(
        p.locator("summary").filter({ hasText: "الكيمياء" }),
    ).toContainText("معتمدة");
});
test("J05 customize", async () => {
    await login(3);
    await open("مختبر");
    await click("الإعدادات");
    await p.locator("textarea").fill("لنبدأ معاً");
    await shot("settings");
    await click("حفظ الإعدادات");
    await see("لنبدأ معاً");
    await click("نشر المقدمة وتفعيل الغرفة");
    await see("نشطة");
});
test("J06 email", async () => {
    await login(1);
    await open();
    await click("دعوة الأعضاء");
    await p.locator("[type=email]").fill("demo9@example.test");
    const previousMailLength = mail().length;
    await click("إرسال دعوة بريدية");
    await see("demo9@example.test");
    await ready();
    execFileSync("php", [
        "artisan",
        "queue:work",
        "--once",
        "--stop-when-empty",
    ]);
    expect(mail().slice(previousMailLength)).toContain("demo9@example.test");
});
test("J07 WhatsApp offline", async () => {
    await login(1);
    await open();
    await click("دعوة الأعضاء");
    await click("إنشاء رابط ورمز");
    const a = p.getByText("واتساب");
    await expect(a).toBeVisible();
    expect(decodeURIComponent((await a.getAttribute("href")) || "")).toContain(
        "البرمجة",
    );
    await expect(p.getByText("تنزيل QR")).toHaveAttribute(
        "href",
        /^data:image/,
    );
    await shot("invite");
    await p
        .context()
        .route("https://wa.me/**", (route) =>
            route.fulfill({ body: "offline" }),
        );
    const popup = p.waitForEvent("popup");
    await a.click();
    await (await popup).close();
});
test("J08 register via invitation", async () => {
    await p.goto("/join?invite=" + code(3));
    await p.locator("[autocomplete=name]").fill("سلمى");
    await p.locator("[type=email]").fill("new" + Date.now() + "@example.com");
    for (const i of await p.locator("[type=password]").all())
        await i.fill(process.env.NEBRAS_DEMO_PASSWORD! + "Az1");
    await p.locator("form .primary").click();
    await p.waitForURL("**/email/verify");
    await p.goto(
        mail()
            .match(/http:\/\/127.0.0.1:8137\/email\/verify\/[^"<>\s]+/g)!
            .at(-1)!,
    );
    await p.locator("form .primary").click();
    await p.getByText("مراجعة الدعوة", { exact: true }).click();
    await click("مراجعة الدعوة المحفوظة");
    await click("طلب الانضمام");
    await see("قيد المراجعة");
});
test("J09 code", async () => {
    await login(10);
    await enter(4);
    await shot("preview");
    await click("طلب الانضمام");
    await see("قيد المراجعة");
    await shot("joins");
});
test("J10 moderation", async () => {
    await login(1);
    await open();
    await click("الأعضاء");
    await shot("members");
    for (const [name, act, result] of [
        ["ريم", "قبول", "نشطة"],
        ["سليم", "رفض", "مرفوضة"],
    ]) {
        const row = p.locator("article").filter({ hasText: name });
        await row.getByText(act, { exact: true }).click();
        await expect(row).toContainText(result);
    }
    await click("السجل");
    await shot("events");
});
test("J11 multi room", async () => {
    await login(4);
    await shot("mine");
    await expect(p.locator(".roomList article")).toHaveCount(2);
    await open("البرمجة", false);
    await click("الخطة");
    await shot("plan", 768);
    await click("الأعضاء");
    await see("قائمة الأعضاء خاصة");
    await shot("private");
    await click("عودة");
    await click("الدعوات");
    await p.getByText("دعوة بريدية للغرفة 2").click();
    await click("تأكيد الانضمام");
    await expect(p.locator(".roomList article")).toHaveCount(3);
});
test("J12 dual role", async () => {
    await login(1);
    await see("الرياضيات");
    await click("أشرف");
    await see("البرمجة");
    await shot("teacher", 768);
    await open();
    await shot("room");
    await click("عودة");
    await click("الإشعارات");
    await shot("alerts");
});
test("J13 leave", async () => {
    await login(15);
    await open("البرمجة", false);
    await click("مغادرة الغرفة");
    await see("تم حفظ التغيير");
    await expect(p.locator(".roomList article")).toHaveCount(0);
});
test("J14 pause resume", async () => {
    await login(2);
    await open("الفيزياء");
    await p.locator("summary").click();
    await p.getByLabel("السبب").fill("استراحة قصيرة");
    await shot("state");
    await click("إيقاف مؤقت");
    await see("متوقفة مؤقتاً");
    await click("استئناف النشاط");
    await see("نشطة");
});
test("J15 admin browse", async () => {
    await login(0);
    await click("المشرفون");
    await shot("supervisors", 1024);
    await click("العضويات");
    await shot("roster", 1366);
    await click("الغرف");
    await p.getByLabel("الحالة").selectOption("active");
    await shot("directory", 1440);
    await p.locator("article button").first().click();
    await ready();
    await shot("inspection", 1366);
    const title = await p.locator(".banner").innerText();
    await click("التالية");
    await expect(p.locator(".banner")).not.toHaveText(title);
    await click("عودة");
    await expect(p.getByLabel("الحالة")).toHaveValue("active");
});
test("J16 forbidden", async () => {
    await login(11);
    expect((await p.request.get("/hub/rooms/1")).status()).toBe(403);
    await p.goto("/rooms?admin=1");
    await see("صلاحيتك");
});
test("J17 full", async () => {
    await login(12);
    await enter(5);
    await see("اكتملت السعة");
    await expect(p.getByText("طلب الانضمام", { exact: true })).toHaveCount(0);
});
test("J18 invalid invites", async () => {
    await login(12);
    for (const id of [1, 2]) {
        await enter(id);
        await see("انتهت الدعوة");
        await click("إغلاق");
    }
});
test("J19 360px", async () => {
    await login(10);
    await click("طلب غرفة مجانية");
    await submit();
    await p.locator("summary").first().click();
    await click("إلغاء الطلب");
    await see("ملغاة");
    expect(p.viewportSize()?.width).toBe(360);
});
