// Reproduces UAT-006: an action that refreshes the lesson, immediately followed by a task submission.
import { launch, close, as, state, BASE, OUT } from "./lib.mjs";
import { rooms } from "./community.mjs";
import { openRoom, plan } from "./hub.mjs";
const [who, key, title, tag] = process.argv.slice(2);
await launch();
const page = await as(who, { width: 390 });
await openRoom(page, rooms[key].proposal.name, false);
await plan(page);
const card = page.locator(".learning li").filter({ hasText: title });
await card.getByRole("button", { name: "فتح الدرس" }).click();
await page.getByLabel("نص التطبيق").waitFor();
await page.waitForTimeout(1500);
// Slow network for reads only (2 s per lesson/plan GET), like a weak mobile connection.
await page.route(/\/hub\/learning\/\d+(\/lessons\/\d+)?$/, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch(); // the server answers now; the answer arrives 2 s later
    await new Promise((r) => setTimeout(r, 2000));
    await route.fulfill({ response });
});
await page.locator(".learning").getByLabel(/كيف تقيّم فهمك/).selectOption("practice"); // starts a lesson refresh
await page.getByLabel("نص التطبيق").fill("خوارزمية الوضوء: النية، غسل اليدين، المضمضة، الاستنشاق، غسل الوجه. المخرج: وضوء صحيح.");
await page.getByRole("button", { name: "تسليم التطبيق" }).click();
await page.waitForTimeout(8000);
const shown = await page.locator(".learning").getByText("قيد المراجعة").count();
const formStill = await page.getByLabel("نص التطبيق").count();
const room = state.get("room." + key);
const planData = await (await page.request.get(`${BASE}/hub/learning/${room}`, { headers: { Accept: "application/json" } })).json();
const lesson = planData.units.flatMap((u) => u.lessons).find((l) => l.title === title);
const view = await (await page.request.get(`${BASE}/hub/learning/${room}/lessons/${lesson.id}`, { headers: { Accept: "application/json" } })).json();
await page.screenshot({ path: `${OUT}/images/issue-006-${tag}.png`, fullPage: true });
console.log(JSON.stringify({ who, pendingShown: shown > 0, formStillShown: formStill > 0, taskAttemptsOnServer: view.attempts.filter((a) => a.kind === "task").length }));
await close();
