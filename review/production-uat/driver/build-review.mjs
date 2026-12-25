// Builds the owner review center (review/production-uat/index.html) from the UAT data files.
// Data is embedded so the page works when opened directly from disk (file://), without a server.
import fs from "node:fs";
import { people, rooms } from "./community.mjs";

const OUT = "D:/pro/nbras/review/production-uat";
const read = (f, d) => (fs.existsSync(`${OUT}/data/${f}`) ? JSON.parse(fs.readFileSync(`${OUT}/data/${f}`, "utf8")) : d);
const results = Object.values(read("results.json", {}));
const shots = read("shots.json", {});
const viewports = read("viewports.json", {});
const issues = Object.values(read("issues.json", {})).sort((a, b) => a.severity.localeCompare(b.severity) || a.id.localeCompare(b.id));
const census = read("census.json", {});
const extra = read("summary.json", {});
const images = new Set(fs.readdirSync(`${OUT}/images`));
const gallery = Object.entries(shots)
    .filter(([, s]) => images.has(s.file.replace("images/", "")))
    .map(([key, s]) => ({ key, ...s }))
    .sort((a, b) => a.at.localeCompare(b.at));
const pairs = [...new Set(gallery.filter((s) => /-(m|d)$/.test(s.key)).map((s) => s.key.replace(/-(m|d)$/, "")))]
    .filter((k) => shots[k + "-m"] && shots[k + "-d"])
    .map((k) => ({ key: k, title: viewports[k]?.title || shots[k + "-m"].title, phone: shots[k + "-m"].file, desktop: shots[k + "-d"].file }));
const data = {
    generated: new Date().toISOString(),
    results,
    gallery,
    pairs,
    issues,
    viewports: Object.entries(viewports).map(([key, v]) => ({ key, title: v.title, role: v.role, group: v.group, problems: v.problems, widths: Object.keys(v.results) })),
    people: Object.entries(people).map(([key, p]) => ({ key, ...p })).concat([{ key: "visitor", name: "زائر (دون حساب)", email: "uat.visitor@nebras.test", role: "visitor", note: "أرسل رسالة «تواصل معنا»" }]),
    rooms: Object.entries(rooms).map(([key, r]) => ({ key, name: r.proposal.name, owner: people[r.owner].name, capacity: r.capacity, units: r.units.length, lessons: r.units.reduce((n, u) => n + u.lessons.length, 0) })),
    census,
    extra,
};

const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>مركز مراجعة اختبار القبول · نبراس · NB-UAT-01</title>
<style>
@font-face { font-family: "Plex Arabic"; font-weight: 400; src: url("../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff2") format("woff2"); }
@font-face { font-family: "Plex Arabic"; font-weight: 700; src: url("../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-700-normal.woff2") format("woff2"); }
:root { --ink:#0f172a; --muted:#475569; --line:#e2e8f0; --bg:#f6f8fb; --card:#fff; --brand:#0b2a5b; --accent:#f5b400; --pass:#15803d; --fail:#b91c1c; --blocked:#b45309; --p0:#7f1d1d; --p1:#b91c1c; --p2:#c2410c; --p3:#475569; }
* { box-sizing: border-box; }
body { margin:0; font-family:"Plex Arabic","IBM Plex Sans Arabic",Tahoma,"Segoe UI",sans-serif; background:var(--bg); color:var(--ink); line-height:1.7; }
header.top { background:var(--brand); color:#fff; padding:28px 20px 22px; }
header.top h1 { margin:0 0 6px; font-size:26px; }
header.top p { margin:0; opacity:.9; }
nav.jump { position:sticky; top:0; z-index:5; background:#fff; border-bottom:1px solid var(--line); display:flex; gap:6px; overflow-x:auto; padding:8px 12px; }
nav.jump a { white-space:nowrap; text-decoration:none; color:var(--brand); padding:8px 12px; border-radius:10px; background:#eef2f9; font-size:14px; min-height:40px; display:inline-flex; align-items:center; }
main { max-width:1180px; margin:0 auto; padding:18px 14px 60px; }
section { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:18px; margin:16px 0; }
section h2 { margin:0 0 12px; font-size:21px; }
.kpis { display:grid; grid-template-columns:repeat(auto-fill,minmax(150px,1fr)); gap:10px; }
.kpi { border:1px solid var(--line); border-radius:12px; padding:12px; }
.kpi b { display:block; font-size:26px; }
.kpi span { color:var(--muted); font-size:14px; }
.decision { border-inline-start:6px solid var(--accent); background:#fffbeb; padding:14px 16px; border-radius:12px; }
.chip { display:inline-block; white-space:nowrap; padding:2px 10px; border-radius:999px; font-size:13px; font-weight:700; color:#fff; }
.pass { background:var(--pass); } .fail { background:var(--fail); } .blocked { background:var(--blocked); } .na { background:#64748b; }
.P0 { background:var(--p0); } .P1 { background:var(--p1); } .P2 { background:var(--p2); } .P3 { background:var(--p3); }
.filters { display:flex; flex-wrap:wrap; gap:8px; margin:0 0 12px; }
.filters button, .filters select, .filters input { font:inherit; padding:8px 12px; border-radius:10px; border:1px solid var(--line); background:#fff; min-height:42px; }
.filters button[aria-pressed=true] { background:var(--brand); color:#fff; border-color:var(--brand); }
table { width:100%; min-width:760px; border-collapse:collapse; font-size:14px; }
td:nth-child(1), td:nth-child(2), td:nth-child(3) { white-space:nowrap; }
th, td { text-align:start; padding:8px; border-bottom:1px solid var(--line); vertical-align:top; overflow-wrap:break-word; }
th { background:#f1f5f9; white-space:nowrap; }
.table-wrap { overflow-x:auto; }
.grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(220px,1fr)); gap:12px; }
figure { margin:0; border:1px solid var(--line); border-radius:12px; overflow:hidden; background:#fff; cursor:zoom-in; }
figure img { width:100%; height:220px; object-fit:cover; object-position:top; display:block; background:#e2e8f0; }
figcaption { padding:8px 10px; font-size:13px; }
figcaption small { color:var(--muted); display:block; }
.pair { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,2.3fr); gap:12px; align-items:start; margin-bottom:18px; }
.pair img { width:100%; border:1px solid var(--line); border-radius:10px; }
.issue { border:1px solid var(--line); border-radius:14px; padding:14px; margin:12px 0; }
.issue h3 { margin:0 0 8px; font-size:18px; }
.issue dl { display:grid; grid-template-columns:140px minmax(0,1fr); gap:6px 12px; margin:10px 0; }
.issue dt { color:var(--muted); }
.issue dd { margin:0; overflow-wrap:anywhere; }
.issue .imgs { display:flex; gap:10px; flex-wrap:wrap; }
.issue .imgs img { width:220px; max-height:300px; object-fit:cover; object-position:top; border:1px solid var(--line); border-radius:8px; cursor:zoom-in; }
.muted { color:var(--muted); }
code { background:#f1f5f9; padding:1px 6px; border-radius:6px; direction:ltr; unicode-bidi:embed; overflow-wrap:anywhere; }
pre { background:#0f172a; color:#e2e8f0; padding:12px; border-radius:10px; overflow-x:auto; direction:ltr; text-align:left; }
#lightbox { position:fixed; inset:0; background:rgba(15,23,42,.92); display:none; z-index:20; overflow:auto; padding:20px; }
#lightbox.open { display:block; }
#lightbox img { display:block; margin:0 auto; max-width:min(1400px,100%); background:#fff; border-radius:8px; }
#lightbox p { color:#fff; text-align:center; }
#lightbox button { position:fixed; top:14px; left:14px; font:inherit; padding:8px 14px; border-radius:10px; border:0; min-height:44px; }
a { color:var(--brand); }
@media (max-width:640px) { .pair { grid-template-columns:minmax(0,1fr); } .issue dl { grid-template-columns:minmax(0,1fr); } header.top h1 { font-size:21px; } }
</style>
</head>
<body>
<header class="top">
  <h1>مركز مراجعة اختبار القبول التشغيلي والبصري · منصة نبراس</h1>
  <p>NB-UAT-01 · نسخة محلية (PHP 8.3 وMySQL) · بيانات تجريبية بادئتها UAT · <span id="gen"></span></p>
</header>
<nav class="jump" aria-label="أقسام التقرير">
  <a href="#summary">الملخص</a><a href="#decision">التوصية</a><a href="#results">نتائج الاختبارات</a><a href="#issues">المشكلات</a><a href="#gallery">معرض الصور</a><a href="#compare">الهاتف والحاسوب</a><a href="#visual">المراجعة البصرية</a><a href="#accounts">الحسابات</a><a href="#data">البيانات التجريبية</a><a href="#run">التشغيل</a>
</nav>
<main>
<section id="summary"><h2>ملخص حالة المنصة</h2><div class="kpis" id="kpis"></div><p class="muted" id="method"></p></section>
<section id="decision"><h2>التوصية النهائية</h2><div class="decision" id="recommendation"></div></section>
<section id="results"><h2>الرحلات والاختبارات المنفذة</h2>
  <div class="filters" id="roleFilters"></div>
  <div class="filters"><select id="journeyFilter" aria-label="الرحلة"><option value="">كل الرحلات</option></select><select id="statusFilter" aria-label="الحالة"><option value="">كل الحالات</option><option value="pass">ناجح</option><option value="fail">فاشل</option><option value="blocked">متعذر</option></select><input id="search" type="search" placeholder="بحث في النتائج" aria-label="بحث"></div>
  <div class="table-wrap"><table><thead><tr><th>الرمز</th><th>الدور</th><th>الرحلة</th><th>الاختبار</th><th>الحالة</th><th>الملاحظة / الدليل</th></tr></thead><tbody id="rows"></tbody></table></div>
</section>
<section id="issues"><h2>سجل المشكلات المكتشفة</h2><p class="muted">P0 أمني أو فقدان بيانات أو توقف · P1 وظيفة أساسية لا تعمل · P2 خلل وظيفي أو بصري مؤثر · P3 تحسين غير ضروري للإطلاق.</p><div id="issueList"></div></section>
<section id="gallery"><h2>معرض الصور الفعلية</h2><div class="filters" id="groupFilters"></div><div class="grid" id="shots"></div></section>
<section id="compare"><h2>مقارنة شاشات الهاتف والحاسوب</h2><p class="muted">يسار: هاتف 390px · يمين: حاسوب 1366px (أو 1920px حيث ذُكر).</p><div id="pairs"></div></section>
<section id="visual"><h2>المراجعة البصرية الآلية للمقاسات</h2><p class="muted">لكل شاشة: الاتجاه RTL، عدم وجود تمرير أفقي، تحميل خط IBM Plex Sans Arabic، وأزرار لا تقل عن 44px على الهاتف، عند 360 و390 و430 و768 و1024 و1366 و1920 بكسل.</p><div class="table-wrap"><table><thead><tr><th>الشاشة</th><th>الدور</th><th>المقاسات</th><th>النتيجة</th></tr></thead><tbody id="vp"></tbody></table></div></section>
<section id="accounts"><h2>الحسابات التجريبية (دون كلمات المرور)</h2><p class="muted">كلمة مرور المراجعة الموحدة محفوظة محليًا خارج Git في <code>.local/private/uat-password.txt</code>.</p><div class="table-wrap"><table><thead><tr><th>الاسم</th><th>البريد</th><th>الدور</th><th>الوصف</th></tr></thead><tbody id="people"></tbody></table></div></section>
<section id="data"><h2>البيانات التجريبية المضافة</h2><div id="dataList"></div></section>
<section id="run"><h2>التشغيل والمراجعة</h2><div id="runInfo"></div></section>
</main>
<div id="lightbox" role="dialog" aria-modal="true" aria-label="عرض الصورة"><button type="button" id="closeBox">إغلاق ✕</button><p id="boxTitle"></p><img id="boxImg" alt=""></div>
<script id="uat-data" type="application/json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script>
const D = JSON.parse(document.getElementById("uat-data").textContent);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const statusLabel = { pass: "ناجح", fail: "فاشل", blocked: "متعذر", na: "غير منطبق" };
const roleOf = (r) => /الإدارة/.test(r) ? "الإدارة" : /مشرف|مزدوج/.test(r) && !/طالب/.test(r) ? "المشرف" : /طالب/.test(r) && !/مشرف|الإدارة/.test(r) ? "الطالب" : /↔|\\//.test(r) ? "تفاعل الأدوار" : r || "عام";
$("gen").textContent = "أُنشئ " + new Date(D.generated).toLocaleString("ar-SA");
const counts = D.results.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});
const executed = (counts.pass || 0) + (counts.fail || 0);
const sev = D.issues.reduce((a, i) => ((a[i.severity] = (a[i.severity] || 0) + 1), a), {});
const kpis = [
  [D.results.length, "اختبار مخطط"], [executed, "منفذ"], [counts.pass || 0, "ناجح"], [counts.fail || 0, "فاشل"], [counts.blocked || 0, "متعذر"],
  [executed ? Math.round((100 * (counts.pass || 0)) / executed) + "٪" : "—", "نسبة النجاح من المنفذ"],
  [D.viewports.length, "شاشة بسبعة مقاسات"], [D.gallery.length, "صورة فعلية"],
  [D.people.length - 1, "حسابًا تجريبيًا"], [D.rooms.length, "غرف"], [D.census.lessons ?? D.rooms.reduce((n, r) => n + r.lessons, 0), "درسًا"], [D.census.attempts ?? "—", "تطبيقًا مسلّمًا (لوحة الإدارة)"],
  [D.issues.length, "مشكلة مسجلة"], [sev.P0 || 0, "مشكلات P0"], [sev.P1 || 0, "مشكلات P1"], [sev.P2 || 0, "مشكلات P2"], [sev.P3 || 0, "مشكلات P3"],
];
$("kpis").innerHTML = kpis.map(([v, l]) => '<div class="kpi"><b>' + esc(v) + "</b><span>" + esc(l) + "</span></div>").join("");
$("method").textContent = D.extra.method || "";
$("recommendation").innerHTML = D.extra.recommendation || "";
const roles = ["الكل", "الطالب", "المشرف", "الإدارة", "تفاعل الأدوار", "عام"];
let role = "الكل";
$("roleFilters").innerHTML = roles.map((r) => '<button type="button" aria-pressed="' + (r === role) + '">' + r + "</button>").join("");
$("roleFilters").addEventListener("click", (e) => { if (e.target.tagName !== "BUTTON") return; role = e.target.textContent; [...$("roleFilters").children].forEach((b) => b.setAttribute("aria-pressed", b === e.target)); renderRows(); });
const journeys = [...new Set(D.results.map((r) => r.journey).filter(Boolean))];
$("journeyFilter").innerHTML += journeys.map((j) => "<option>" + esc(j) + "</option>").join("");
["journeyFilter", "statusFilter", "search"].forEach((id) => $(id).addEventListener("input", renderRows));
function renderRows() {
  const j = $("journeyFilter").value, s = $("statusFilter").value, q = $("search").value.trim();
  const rows = D.results.filter((r) => (role === "الكل" || roleOf(r.role) === role) && (!j || r.journey === j) && (!s || r.status === s) && (!q || JSON.stringify(r).includes(q)))
    .sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
  $("rows").innerHTML = rows.map((r) => "<tr><td><b>" + esc(r.id) + "</b></td><td>" + esc(r.role) + "</td><td>" + esc(r.journey) + "</td><td>" + esc(r.title) + '</td><td><span class="chip ' + r.status + '">' + statusLabel[r.status] + "</span></td><td>" + esc(r.note || r.error || "") + "</td></tr>").join("") || '<tr><td colspan="6">لا نتائج.</td></tr>';
}
renderRows();
const statusText = { open: "مفتوحة", "fixed-local": "أُصلحت محليًا (PR بانتظار الاعتماد)", deferred: "مؤجلة", "owner-decision": "تحتاج قرار المالك" };
$("issueList").innerHTML = D.issues.map((i) => '<article class="issue"><h3><span class="chip ' + i.severity + '">' + i.severity + "</span> " + esc(i.id) + " · " + esc(i.title) + "</h3><p><b>" + (i.blocker ? "يمنع الإطلاق قبل إصلاحه" : "لا يمنع الإطلاق") + "</b> · " + esc(statusText[i.status] || i.status) + " · " + esc(i.area) + " · " + esc(i.role) + "</p><dl><dt>خطوات إعادة الإنتاج</dt><dd><ol>" + (i.steps || []).map((s) => "<li>" + esc(s) + "</li>").join("") + "</ol></dd><dt>المتوقع</dt><dd>" + esc(i.expected) + "</dd><dt>الفعلي</dt><dd>" + esc(i.actual) + "</dd><dt>السبب الجذري</dt><dd>" + esc(i.cause) + "</dd><dt>الإصلاح</dt><dd>" + esc(i.fix) + "</dd>" + (i.verification ? "<dt>إعادة الاختبار</dt><dd>" + esc(i.verification) + "</dd>" : "") + (i.evidence ? "<dt>ملاحظة</dt><dd>" + esc(i.evidence) + "</dd>" : "") + '</dl><div class="imgs">' + [...(i.images || []).map((x) => [x, "قبل"]), ...(i.after || []).map((x) => [x, "بعد"])].map(([x, t]) => '<figure data-src="' + esc(x) + '" data-title="' + esc(i.id + " · " + t) + '"><img loading="lazy" src="' + esc(x) + '" alt="' + esc(t) + '"><figcaption>' + t + "</figcaption></figure>").join("") + "</div></article>").join("");
const groups = ["الكل", ...new Set(D.gallery.map((s) => s.group).filter(Boolean))];
let group = "الكل";
$("groupFilters").innerHTML = groups.map((g) => '<button type="button" aria-pressed="' + (g === group) + '">' + esc(g) + "</button>").join("");
$("groupFilters").addEventListener("click", (e) => { if (e.target.tagName !== "BUTTON") return; group = e.target.textContent; [...$("groupFilters").children].forEach((b) => b.setAttribute("aria-pressed", b === e.target)); renderShots(); });
function renderShots() {
  $("shots").innerHTML = D.gallery.filter((s) => group === "الكل" || s.group === group).map((s) => '<figure data-src="' + esc(s.file) + '" data-title="' + esc(s.title) + '"><img loading="lazy" src="' + esc(s.file) + '" alt="' + esc(s.title) + '"><figcaption>' + esc(s.title) + "<small>" + esc(s.role) + " · " + s.width + "px · " + esc(s.journey) + "</small></figcaption></figure>").join("");
}
renderShots();
$("pairs").innerHTML = D.pairs.map((p) => "<h3>" + esc(p.title) + '</h3><div class="pair"><figure data-src="' + esc(p.phone) + '" data-title="' + esc(p.title + " · هاتف") + '"><img loading="lazy" src="' + esc(p.phone) + '" alt="هاتف"></figure><figure data-src="' + esc(p.desktop) + '" data-title="' + esc(p.title + " · حاسوب") + '"><img loading="lazy" src="' + esc(p.desktop) + '" alt="حاسوب"></figure></div>').join("");
document.querySelectorAll(".pair img").forEach((img) => { img.style.height = "auto"; img.style.objectFit = "contain"; });
$("vp").innerHTML = D.viewports.map((v) => "<tr><td>" + esc(v.title) + "</td><td>" + esc(v.role) + "</td><td>" + v.widths.join("، ") + "</td><td>" + (v.problems.length ? '<span class="chip fail">' + v.problems.length + " ملاحظة</span> " + esc(v.problems.join(" · ")) : '<span class="chip pass">سليمة</span>') + "</td></tr>").join("");
const roleNames = { admin: "مدير رئيسي", supervisor: "مشرف", dual: "مشرف وطالب", student: "طالب", visitor: "زائر" };
$("people").innerHTML = D.people.map((p) => "<tr><td>" + esc(p.name) + '</td><td dir="ltr">' + esc(p.email) + "</td><td>" + esc(roleNames[p.role] || p.role) + "</td><td>" + esc(p.note) + "</td></tr>").join("");
$("dataList").innerHTML = D.extra.dataHtml || "";
$("runInfo").innerHTML = D.extra.runHtml || "";
document.addEventListener("click", (e) => { const f = e.target.closest("figure[data-src]"); if (!f) return; $("boxImg").src = f.dataset.src; $("boxTitle").textContent = f.dataset.title; $("lightbox").classList.add("open"); $("closeBox").focus(); });
$("closeBox").addEventListener("click", () => $("lightbox").classList.remove("open"));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("lightbox").classList.remove("open"); });
</script>
</body>
</html>
`;
fs.writeFileSync(`${OUT}/index.html`, html);
console.log("index.html", (html.length / 1024).toFixed(0) + " KB", "results", results.length, "shots", gallery.length, "pairs", pairs.length, "issues", issues.length);
