// Shared helpers for the NB-UAT-01 browser driver (local only).
import { chromium } from "playwright";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { people } from "./community.mjs";

export const ROOT = "D:/pro/nbras";
export const BASE = process.env.UAT_BASE || "http://localhost:8085";
export const OUT = ROOT + "/review/production-uat";
export const PHP = ROOT + "/.local/runtime/php83/php.exe";
const CHROME = process.env.UAT_CHROME || "C:/Users/LENOVO/AppData/Local/ms-playwright/chromium-1254/chrome-win64/chrome.exe";
const SESSIONS = ROOT + "/.local/private/uat-sessions";
export const PASSWORD = fs.readFileSync(ROOT + "/.local/private/uat-password.txt", "utf8").trim();
export const WIDTHS = [360, 390, 430, 768, 1024, 1366, 1920];

const files = {
    results: OUT + "/data/results.json",
    shots: OUT + "/data/shots.json",
    viewports: OUT + "/data/viewports.json",
    events: OUT + "/data/browser-events.json",
    state: OUT + "/data/state.json",
};
export const readJson = (file, fallback) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback);
const writeJson = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
const update = (file, fallback, fn) => {
    const value = readJson(file, fallback);
    fn(value);
    writeJson(file, value);
};

// Persistent identifiers discovered through the UI (room ids, invite codes are NOT stored).
export const state = {
    get: (key) => readJson(files.state, {})[key],
    set: (key, value) => update(files.state, {}, (s) => (s[key] = value)),
};

let current = "setup";
export const log = (...args) => console.log(new Date().toISOString().slice(11, 19), ...args);

export function record(id, fields) {
    update(files.results, {}, (all) => {
        all[id] = { ...(all[id] || {}), ...fields, id, at: new Date().toISOString() };
    });
}

// Runs one acceptance check. status: pass | fail | blocked (could not run) | na.
export async function check(id, meta, fn) {
    if (process.env.UAT_ONLY && !process.env.UAT_ONLY.split(",").includes(id)) return true; // rerun selected checks only
    current = id;
    try {
        const note = await fn();
        const previous = readJson(files.results, {})[id];
        if (note === "سبق التنفيذ" && previous?.status === "pass") return log("KEEP", id, meta.title), true;
        record(id, { ...meta, status: "pass", note: note || meta.note || "", error: undefined });
        log("PASS", id, meta.title);
        return true;
    } catch (error) {
        record(id, { ...meta, status: "fail", error: String(error?.message || error).replace(/\u001b\[[0-9;]*m/g, "").slice(0, 900) });
        log("FAIL", id, meta.title, "→", String(error?.message || error).split("\n")[0]);
        const at = (error?.stack || "").split("\n").find((l) => l.includes("/driver/0"));
        if (at) log("   at", at.trim());
        if (lastPage && !lastPage.isClosed()) {
            log("   url", lastPage.url());
            await lastPage.screenshot({ path: OUT + "/data/fail-" + id + ".png", fullPage: true }).catch(() => {});
        }
        if (meta.critical) throw error;
        return false;
    }
}
export function issue(id, fields) {
    update(OUT + "/data/issues.json", {}, (all) => (all[id] = { ...(all[id] || {}), ...fields, id }));
}
// Keeps POSTs to auth endpoints under the 12/min per-IP limiter, and waits out a 429 like a real user would.
let authPosts = [];
export async function paceAuth() {
    authPosts = authPosts.filter((t) => Date.now() - t < 61000);
    if (authPosts.length >= 10) await new Promise((r) => setTimeout(r, 61000 - (Date.now() - authPosts[0])));
    authPosts.push(Date.now());
}
export const blocked = (id, meta, reason) => {
    record(id, { ...meta, status: "blocked", note: reason });
    log("BLOCKED", id, meta.title, "→", reason);
};

export function person(key) {
    const p = people[key];
    if (!p) throw Error("Unknown person " + key);
    return { key, ...p };
}

let browser;
let lastPage;
export async function launch() {
    browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--disable-dev-shm-usage", "--lang=ar"] });
    return browser;
}
export const close = () => browser?.close();

function instrument(page, who) {
    // Counts fetch/XHR requests in flight so settle() can wait like a person pausing between actions.
    page.__inflight = 0;
    const api = (r) => ["fetch", "xhr"].includes(r.resourceType());
    page.on("request", (r) => api(r) && page.__inflight++);
    page.on("requestfinished", (r) => api(r) && page.__inflight--);
    page.on("requestfailed", (r) => api(r) && page.__inflight--);
    const push = (kind, text) =>
        update(files.events, [], (all) => all.push({ step: current, who, kind, text: String(text).slice(0, 400), url: page.url(), at: new Date().toISOString() }));
    page.on("console", (m) => m.type() === "error" && push("console", m.text()));
    page.on("pageerror", (e) => push("pageerror", e.message));
    page.on("requestfailed", (r) => !r.url().startsWith("data:") && push("requestfailed", r.method() + " " + r.url() + " " + (r.failure()?.errorText || "")));
    page.on("response", (r) => r.status() >= 400 && push("http" + r.status(), r.request().method() + " " + r.url()));
}

export async function newPage(who = "guest", { width = 390, height = 860, storage } = {}) {
    const context = await browser.newContext({
        viewport: { width, height },
        locale: "ar-SA",
        timezoneId: "Asia/Riyadh",
        storageState: storage,
        acceptDownloads: true,
    });
    const page = await context.newPage();
    lastPage = page;
    page.setDefaultTimeout(15000);
    page.on("dialog", (d) => d.accept(d.type() === "prompt" ? page.__prompt || "" : undefined));
    instrument(page, who);
    return page;
}

// Opens a signed-in page for a person, reusing a stored session when still valid.
export async function as(key, opts = {}) {
    const p = person(key);
    const file = `${SESSIONS}/${key}.json`;
    const page = await newPage(key, { ...opts, storage: fs.existsSync(file) ? file : undefined });
    await page.goto(BASE + "/today");
    if (page.url().includes("/login") || page.url().endsWith(":8085/")) await login(page, p);
    await page.context().storageState({ path: file });
    return page;
}
export const forget = (key) => fs.rmSync(`${SESSIONS}/${key}.json`, { force: true });

export async function login(page, p, password = PASSWORD) {
    await paceAuth();
    await page.goto(BASE + "/login");
    await page.locator("input[type=email]").fill(p.email);
    await page.locator("input[type=password]").fill(password);
    await page.locator("form .primary").click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
}

// ---- local mailbox (MAIL_MAILER=log) ----
// The log mailer stores links unencoded; only soft line breaks and "=3D" may appear (same handling as tests/browser).
function decodeQP(text) {
    return text.replace(/=\r?\n/g, "").replaceAll("=3D", "=").replaceAll("&amp;", "&");
}
export function mailbox(email) {
    const file = ROOT + "/storage/logs/laravel.log";
    if (!fs.existsSync(file)) return [];
    const raw = fs.readFileSync(file, "utf8");
    return raw
        .split(/\r?\n(?=\[\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\] )/)
        .filter((entry) => /^\[[^\]]+\] \w+\.DEBUG: /.test(entry) && /\r?\nTo: /.test(entry) && entry.includes(email))
        .map((entry) => {
            const decoded = decodeQP(entry);
            const subject = (decoded.match(/\nSubject: (.*)/) || [])[1] || "";
            return { at: entry.slice(1, 20), subject: decodeHeader(subject), body: decoded };
        });
}
function decodeHeader(value) {
    // RFC 2047 Q-encoded words, e.g. =?utf-8?Q?...?=
    return value.replace(/=\?utf-8\?Q\?([^?]*)\?=/gi, (_, q) => {
        const bytes = [];
        const s = q.replace(/_/g, " ");
        for (let i = 0; i < s.length; i++) {
            if (s[i] === "=" && /^[0-9A-F]{2}$/i.test(s.slice(i + 1, i + 3))) {
                bytes.push(parseInt(s.slice(i + 1, i + 3), 16));
                i += 2;
            } else bytes.push(s.charCodeAt(i));
        }
        return Buffer.from(bytes).toString("utf8");
    }).replace(/\s+/g, " ");
}
export async function waitMail(email, test, { after = 0, timeout = 30000 } = {}) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
        const found = mailbox(email).slice(after).filter(test);
        if (found.length) return found.at(-1);
        await new Promise((r) => setTimeout(r, 700));
    }
    throw Error("No mail for " + email);
}
export const mailCount = (email) => mailbox(email).length;
export function linkIn(mail, part) {
    const match = mail.body.match(new RegExp(BASE.replace(/[.:/]/g, (c) => "\\" + c) + "/" + part + "[^\"<>\\s]+", "g"));
    if (!match) throw Error("No " + part + " link in mail");
    return match.at(-1);
}

// ---- admin step-up (code mailed to the admin) ----
export async function adminVerify(page) {
    const admin = person("admin");
    const allowed = async () => (await page.request.get(BASE + "/hub?admin=1", { headers: { Accept: "application/json" } })).ok();
    if (await allowed()) return;
    await page.goto(BASE + "/admin", { waitUntil: "networkidle" }).catch(() => page.goto(BASE + "/admin", { waitUntil: "networkidle" }));
    const send = page.getByText("أرسل رمزاً إلى بريدي");
    await send.waitFor();
    const before = mailCount(admin.email);
    await send.click();
    await page.getByRole("status").waitFor();
    const mail = await waitMail(admin.email, (m) => m.body.includes("رمز دخول الإدارة"), { after: before });
    const code = mail.body.match(/رمز دخول الإدارة[^\d]*(\d{6})/)[1];
    await page.locator("input").fill(code);
    await page.locator("form .primary").click();
    await page.getByRole("heading", { name: "مراقبة التشغيل" }).or(page.getByRole("heading", { name: /نظرة عامة/ })).first().waitFor();
    if (!(await allowed())) throw Error("admin step-up did not grant access");
}

// ---- screenshots and audits ----
export async function settle(page) {
    await page.waitForLoadState("load", { timeout: 8000 }).catch(() => {});
    for (let quiet = 0, start = Date.now(); quiet < 3 && Date.now() - start < 10000; ) {
        await page.waitForTimeout(120);
        quiet = page.__inflight > 0 ? 0 : quiet + 1;
    }
    await page.locator("[aria-busy=true]").first().waitFor({ state: "detached", timeout: 6000 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await page.waitForTimeout(250);
}
export async function shot(page, name, title, meta = {}) {
    await settle(page);
    if (meta.width) await page.setViewportSize({ width: meta.width, height: page.viewportSize().height });
    if (meta.width) await settle(page);
    const file = `images/${name}.jpg`;
    await page.evaluate(() => window.scrollTo(0, 0));
    const viewport = page.viewportSize();
    // Full captures grow the viewport to the content height, so fixed bars sit where users see them.
    if (meta.full ?? true) {
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        await page.setViewportSize({ width: viewport.width, height: Math.min(Math.max(height, viewport.height), 7000) });
        await page.waitForTimeout(200);
    }
    await page.screenshot({
        path: `${OUT}/${file}`,
        type: "jpeg",
        quality: 72,
        mask: [page.locator("input[type=password]"), page.locator("input[autocomplete=one-time-code]"), ...(meta.mask || [])],
        maskColor: "#334155",
    });
    await page.setViewportSize(viewport);
    update(files.shots, {}, (all) => {
        all[name] = { file, title, width: viewport.width, role: meta.role || "", group: meta.group || "", journey: meta.journey || current, at: new Date().toISOString() };
    });
    return file;
}
export async function audit(page) {
    return page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const visible = (el) => {
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
        };
        const clipped = (el) => {
            for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
                const o = getComputedStyle(p).overflowX;
                if (o === "auto" || o === "scroll" || o === "hidden") return true;
            }
            return false;
        };
        const controls = [...document.querySelectorAll("button, [role=button], a.button, summary")].filter(visible);
        const small = controls.filter((el) => el.getBoundingClientRect().height < 44).map((el) => (el.textContent || el.getAttribute("aria-label") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40));
        const outside = [...document.body.querySelectorAll("*")]
            .filter((el) => visible(el) && !clipped(el))
            .filter((el) => {
                const r = el.getBoundingClientRect();
                return r.right > vw + 1 || r.left < -1;
            })
            .slice(0, 5)
            .map((el) => el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.split(" ")[0] : ""));
        return {
            dir: document.documentElement.dir,
            lang: document.documentElement.lang,
            overflow: document.documentElement.scrollWidth - vw,
            font: getComputedStyle(document.body).fontFamily,
            fontReady: document.fonts.check('16px "IBM Plex Sans Arabic"'),
            small,
            outside,
            title: document.title,
        };
    });
}
// Checks one screen at every required width; stores the audit and returns issues found.
export async function matrix(page, key, title, { phone = 390, desktop = 1366, role = "", group = "", shots = true } = {}) {
    const original = page.viewportSize();
    const results = {};
    const problems = [];
    for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await settle(page);
        const a = await audit(page);
        results[width] = a;
        if (a.dir !== "rtl") problems.push(`${width}px: الاتجاه ${a.dir}`);
        if (a.overflow > 1) problems.push(`${width}px: تمرير أفقي ${a.overflow}px (${a.outside.join(", ")})`);
        if (!/IBM Plex Sans Arabic/.test(a.font) || !a.fontReady) problems.push(`${width}px: الخط ${a.font}`);
        if (width <= 430 && a.small.length) problems.push(`${width}px: أزرار أقل من 44px: ${[...new Set(a.small)].slice(0, 4).join(" | ")}`);
        if (shots && width === phone) await shot(page, key + "-m", title + " · هاتف " + width, { role, group, full: true });
        if (shots && width === desktop) await shot(page, key + "-d", title + " · حاسوب " + width, { role, group, full: true });
    }
    update(files.viewports, {}, (all) => (all[key] = { title, role, group, problems, results }));
    await page.setViewportSize(original);
    await settle(page);
    return problems;
}

// Clicks after centering the control, the way a person scrolls a button out from under the fixed bottom bar.
export async function press(locator) {
    await locator.first().evaluate((el) => el.scrollIntoView({ block: "center" }));
    await locator.first().click();
}
export const btn = (page, name) => page.getByRole("button", { name, exact: true });
export const hub = (page) => page.locator(".hub");
export async function ready(page) {
    await page.locator(".hub[aria-busy=false] h1").first().waitFor().catch(() => {});
    await settle(page);
}
export const artisan = (...args) => execFileSync(PHP, ["artisan", ...args], { cwd: ROOT, encoding: "utf8" });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
