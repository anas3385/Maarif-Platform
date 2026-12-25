// Navigation helpers for the hub screen (/rooms), shared by the phase scripts.
import { BASE, btn, ready, settle } from "./lib.mjs";

export async function openRoom(page, name, teacher = true) {
    await page.goto(BASE + "/rooms");
    await ready(page);
    if (teacher) await btn(page, "أشرف").click();
    await page.locator(".roomList article").filter({ hasText: name }).getByRole("button").first().click();
    await ready(page);
}
export async function tab(page, name) {
    await page.locator(".hub").getByRole("button", { name, exact: true }).first().click();
    await settle(page);
}
// Opens the plan and waits for the lesson list request, so existence checks never run on an empty screen.
export async function plan(page) {
    const loaded = page.waitForResponse((r) => /^\/hub\/learning\/\d+$/.test(new URL(r.url()).pathname) && r.request().method() === "GET").catch((e) => e);
    await tab(page, "الخطة");
    if ((await loaded) instanceof Error) throw await loaded;
    await settle(page);
}
