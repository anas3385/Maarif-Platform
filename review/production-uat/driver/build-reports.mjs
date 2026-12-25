// Writes docs/reports/NB-UAT-01-*.md and data/summary.json from the UAT data, so every number has one source.
import fs from "node:fs";
import { people, rooms } from "./community.mjs";

const ROOT = "D:/pro/nbras";
const OUT = ROOT + "/review/production-uat";
const read = (f, d) => (fs.existsSync(`${OUT}/data/${f}`) ? JSON.parse(fs.readFileSync(`${OUT}/data/${f}`, "utf8")) : d);
const state = read("state.json", {});
const results = Object.values(read("results.json", {})).sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
const issues = Object.values(read("issues.json", {})).sort((a, b) => a.severity.localeCompare(b.severity) || a.id.localeCompare(b.id));
const viewports = read("viewports.json", {});
const shots = read("shots.json", {});
const census = read("census.json", { rooms: {} });
const regression = read("regression.json", {});
const images = fs.readdirSync(`${OUT}/images`);
const count = (s) => results.filter((r) => r.status === s).length;
const planned = results.length, passed = count("pass"), failed = count("fail"), blocked = count("blocked");
const executed = passed + failed;
const rate = executed ? Math.round((100 * passed) / executed) : 0;
const bySev = (s) => issues.filter((i) => i.severity === s);
const fixed = issues.filter((i) => i.status === "fixed-local");
const open = issues.filter((i) => i.status !== "fixed-local");
const screens = Object.keys(viewports).length;
const shotCount = Object.values(shots).filter((s) => images.includes(s.file.replace("images/", ""))).length;
const roomIds = { web: state["room.web"], math: state["room.math"], english: state["room.english"], circle: state["room.circle"] };
const md = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
const statusAr = { pass: "ناجح", fail: "فاشل", blocked: "متعذر" };
const issueStatus = { open: "مفتوحة", "fixed-local": "أُصلحت محليًا في PR", deferred: "مؤجلة", "owner-decision": "قرار المالك" };
const lessonsTotal = census.lessons ?? Object.values(rooms).reduce((n, r) => n + r.units.reduce((m, u) => m + u.lessons.length, 0), 0);
const activities = Object.values(rooms).flatMap((r) => r.units.flatMap((u) => u.lessons)).reduce((a, l) => ({ tasks: a.tasks + (l.task ? 1 : 0), quizzes: a.quizzes + (l.questions?.length ? 1 : 0), questions: a.questions + (l.questions?.length || 0) }), { tasks: 0, quizzes: 0, questions: 0 });
// Checks that failed against main before the local fixes (kept visible so the final pass rate is not misread).
const prefix = [["A03", "UAT-001"], ["A04", "UAT-001"], ["L02", "UAT-006"], ["C01", "UAT-009"]];
const prefixText = `على main قبل الإصلاحات فشلت ${prefix.length} اختبارات: ${prefix.map(([t, i]) => t + " (" + i + ")").join("، ")}؛ النسبة أعلاه على فرع الإصلاحات fix/nb-uat-01.`;
const blockerOpen = issues.filter((i) => i.blocker && i.status !== "fixed-local");
const blockerFixed = issues.filter((i) => i.blocker && i.status === "fixed-local");

const method = "نُفذت الرحلات على النسخة المحلية فقط عبر متصفح Chromium حقيقي (Playwright بلا واجهة) يكتب في النماذج ويضغط الأزرار ويتنقل بين الشاشات بحسابات منفصلة لكل دور، دون Seeders أو SQL لإدخال بيانات UAT. التُقطت الصور من الواجهات وراجعتها بصريًا، وفُحصت كل شاشة آليًا عند سبعة مقاسات (الاتجاه، التمرير الأفقي، الخط، حجم أزرار اللمس)، وجُمعت أخطاء JavaScript وطلبات الشبكة الفاشلة طوال التشغيل.";
const recommendation = `<p><b>القرار المقترح: جاهز للإطلاق التجريبي المحدود بعد اعتماد ودمج فرع الإصلاحات fix/nb-uat-01 ونشره، وليس قبل ذلك.</b></p>
<p>نجح ${passed} من ${executed} اختبارًا منفذًا (${rate}٪) على فرع الإصلاحات، و${blocked} متعذر محليًا. ${prefixText} اكتُشفت ${issues.length} مشكلات: ${bySev("P1").length} من الدرجة P1 و${bySev("P2").length} من P2 و${bySev("P3").length} من P3، ولا P0. المشكلتان المانعتان (${blockerFixed.map((i) => i.id).join("، ")}) أُصلحتا محليًا مع اختبارات وأعيد اختبارهما، لكن الفرع الرئيسي main ما زال يحملهما حتى الدمج.</p>
<p>قبل الإطلاق على 20i: اعتماد PR الإصلاحات، وقرار حد الطلبات لكل IP (UAT-002)، والتحقق على الاستضافة من HTTPS وSMTP الحقيقي والمجدول والعامل والنسخ الاحتياطي، وتجربة هاتف فعلي.</p>`;
const dataHtml = `<p>كل البيانات التجريبية في قاعدة محلية مستقلة <code>nebras_uat</code> (لم تُمس <code>nebras_demo</code> و<code>nebras_test</code>)، والملفات المرفوعة في <code>storage/app/private</code>، والبريد في <code>storage/logs/laravel.log</code>.</p>
<ul>
<li>${Object.keys(people).length} حسابًا بادئتها UAT: مدير، 3 مشرفين، مستخدم مزدوج، 12 طالبًا (+ رسالة زائر).</li>
<li>4 غرف معتمدة: ${Object.values(rooms).map((r) => r.proposal.name).join("، ")}؛ وطلبات: مرفوض «UAT غرفة نقاش عامة»، ملغى «UAT نادي القراءة الأسبوعي»، مسودة «UAT طلب ناقص للاختبار»، وطلب تعديل معتمد لغرفة البرمجة.</li>
<li>${lessonsTotal} درسًا في الوحدات (منها مسودتان ومجدولان)، و${activities.tasks} تطبيقات و${activities.quizzes} اختبارات فيها ${activities.questions} سؤالًا، ومصادر ومقتطفات وطلب تحضير.</li>
<li>محاولات وتصحيحات ومواعيد وتمديد وطلبات مساعدة ونقاشات ورسائل خاصة وجماعية وإعلانات في الغرف الأربع، وبلاغان معالجان، وإجراءات حساب (تنبيه، إيقاف، تفعيل) لحساب راشد، وتقييم جودة، ودورة حالات كاملة لحلقة المذاكرة.</li>
<li>نسخة احتياطية محلية: <code>storage/app/nebras-backups/${state["backup.file"] || "—"}</code>.</li>
</ul>
<h3>بيانات نتجت عن أخطاء المشغّل الآلي (لا عن المنصة)</h3>
<ul>
<li>وحدة فارغة مكررة في كل غرفة، ومسودة «مراجعة: أدوات المطور في المتصفح» مكررة، ومصدران مكرران في غرفة البرمجة (لا حذف في الواجهة، UAT-003).</li>
<li>${state["note.wrongReport"] || ""}</li>
<li>${state["note.raceData"] || ""}</li>
<li>${state["note.sessionData"] || ""}</li>
</ul>
<h3>خطة التنظيف (بعد اعتمادك فقط)</h3>
<ol>
<li>أوقف المنصة: <code>local.bat Stop</code>.</li>
<li>احذف قاعدة <code>nebras_uat</code> وحدها، وأعد <code>.env</code> من النسخة <code>.local/private/env.before-uat</code> (تعيد DB_DATABASE ومفتاح APP_KEY السابق الفارغ) أو أبقِ المفتاح الجديد.</li>
<li>احذف ملفات <code>storage/app/private/{covers,avatars,attempts}</code> المنشأة منذ 24 ديسمبر 2026، ونسخة <code>storage/app/nebras-backups/${state["backup.file"] || ""}</code>، وسجل <code>storage/logs/laravel.log</code>.</li>
<li>احذف <code>.local/private/uat-password.txt</code> و<code>.local/private/uat-sessions</code>.</li>
</ol>
<p>لا تمس هذه الخطوات قواعد البيانات الأخرى ولا الاستضافة. لم تُحذف أي بيانات حتى الآن.</p>`;
const links = [["الدخول", "/login"], ["اليوم", "/today"], ["غرفي", "/rooms"], ["لوحة الإدارة (رمز عبر local.bat Mail)", "/admin"], ["إدارة الغرف", "/rooms?admin=1"], ["غرفة البرمجة", `/rooms?room=${roomIds.web}`], ["متابعة البرمجة", `/rooms?room=${roomIds.web}&channel=followup`], ["رسائل الإنجليزية", `/rooms?room=${roomIds.english}&channel=messages`], ["تواصل معنا", "/contact"]];
const runHtml = `<pre>D:\\pro\\nbras\\local.bat Start     تشغيل MySQL والويب والطابور والجدولة (PHP 8.3)
D:\\pro\\nbras\\local.bat Status    حالة الخدمات
D:\\pro\\nbras\\local.bat Mail      آخر رمز إدارة من صندوق البريد المحلي
D:\\pro\\nbras\\local.bat Stop      إيقاف كل الخدمات (يحفظ البيانات)</pre>
<p>روابط مباشرة على <code>http://localhost:8085</code>:</p><ul>${links.map(([t, p]) => `<li><a href="http://localhost:8085${p}">${t}</a> <code>${p}</code></li>`).join("")}</ul>
<p>حسابات المراجعة: المدير <code>uat.admin@nebras.test</code> · المشرف <code>uat.khalid@nebras.test</code> · الطالبة النشطة <code>uat.sara@nebras.test</code> · المزدوج <code>uat.faisal@nebras.test</code> · المتأخرة <code>uat.lama@nebras.test</code>. كلمة المرور الموحدة في <code>.local/private/uat-password.txt</code>.</p>`;
fs.writeFileSync(`${OUT}/data/summary.json`, JSON.stringify({ method, recommendation, dataHtml, runHtml, rate, planned, executed, passed, failed, blocked }, null, 2));

// ---- TEST MATRIX ----
const matrixMd = `# NB-UAT-01 — مصفوفة الاختبارات

النسخة المحلية \`D:\\pro\\nbras\` · PHP 8.3.38 · MySQL 8.4.13 · قاعدة \`nebras_uat\` · Chromium (Playwright) · ${new Date().toISOString().slice(0, 10)}.

| المؤشر | العدد |
|---|---|
| مخطط | ${planned} |
| منفذ | ${executed} |
| ناجح | ${passed} |
| فاشل | ${failed} |
| متعذر | ${blocked} |
| نسبة النجاح من المنفذ | ${rate}٪ |

> ${prefixText}

## الرحلات والاختبارات

| الرمز | الدور | الرحلة | الاختبار | الحالة | الملاحظة والدليل |
|---|---|---|---|---|---|
${results.map((r) => `| ${r.id} | ${md(r.role)} | ${md(r.journey)} | ${md(r.title)} | ${statusAr[r.status] || r.status} | ${md((r.note || r.error || "").slice(0, 400))} |`).join("\n")}

## المراجعة البصرية للمقاسات

فُحصت كل شاشة عند 360 و390 و430 و768 و1024 و1366 و1920 بكسل: اتجاه RTL، وعدم وجود تمرير أفقي، وتحميل خط IBM Plex Sans Arabic، وأزرار لا تقل عن 44 بكسل على الهاتف.

| الشاشة | الدور | النتيجة |
|---|---|---|
${Object.entries(viewports).map(([, v]) => `| ${md(v.title)} | ${md(v.role)} | ${v.problems.length ? md(v.problems.join(" · ")) : "سليمة في المقاسات السبعة"} |`).join("\n")}

## الاختبارات البرمجية بعد الإصلاحات

| الفحص | النتيجة |
|---|---|
${Object.entries(regression).map(([k, v]) => `| ${md(k)} | ${md(v)} |`).join("\n")}
`;
fs.writeFileSync(`${ROOT}/docs/reports/NB-UAT-01-TEST-MATRIX.md`, matrixMd);

// ---- ISSUES ----
const issuesMd = `# NB-UAT-01 — سجل المشكلات

التصنيف: **P0** أمني أو فقدان بيانات أو توقف · **P1** وظيفة أساسية لا تعمل · **P2** خلل وظيفي أو بصري مؤثر · **P3** تحسين غير ضروري للإطلاق.

| الرمز | الدرجة | يمنع الإطلاق | الحالة | المشكلة |
|---|---|---|---|---|
${issues.map((i) => `| [${i.id}](#${i.id.toLowerCase()}) | ${i.severity} | ${i.blocker ? "نعم" : "لا"} | ${issueStatus[i.status] || i.status} | ${md(i.title)} |`).join("\n")}

${issues.map((i) => `## ${i.id}

**${i.severity} · ${i.title}**

- المجال: ${i.area} · الدور: ${i.role} · الحالة: ${issueStatus[i.status] || i.status} · ${i.blocker ? "يمنع الإطلاق قبل إصلاحه" : "لا يمنع الإطلاق"}
- خطوات إعادة الإنتاج:
${(i.steps || []).map((s, n) => `  ${n + 1}. ${s}`).join("\n")}
- المتوقع: ${i.expected}
- الفعلي: ${i.actual}
- السبب الجذري: ${i.cause}
- الإصلاح المقترح أو المنفذ: ${i.fix}
${i.verification ? `- إعادة الاختبار: ${i.verification}\n` : ""}${i.evidence ? `- ملاحظة: ${i.evidence}\n` : ""}- الأدلة: ${[...(i.images || []).map((x) => `[قبل](../../review/production-uat/${x})`), ...(i.after || []).map((x) => `[بعد](../../review/production-uat/${x})`)].join(" · ") || "—"}
`).join("\n")}`;
fs.writeFileSync(`${ROOT}/docs/reports/NB-UAT-01-ISSUES.md`, issuesMd);

// ---- MAIN REPORT ----
const stateAr = { setup: "قيد التجهيز", active: "نشطة", paused: "متوقفة مؤقتاً", completed: "مكتملة", closed: "مغلقة" };
const roomRows = Object.entries(rooms).map(([k, r]) => {
    const c = census.rooms?.[k] || {};
    return `| ${r.proposal.name} | ${people[r.owner].name} | ${stateAr[c.state] || c.state || "—"} | ${c.members ?? "—"} / ${c.capacity ?? r.capacity} | ${c.units ?? r.units.length} | ${c.lessons ?? "—"} (${c.published ?? "—"} منشور، ${c.scheduled ?? "—"} مجدول، ${c.drafts ?? "—"} مسودة) |`;
}).join("\n");
const report = `# NB-UAT-01 — تقرير اختبار القبول التشغيلي والبصري (نسخة محلية)

> **القرار المقترح: جاهز للإطلاق التجريبي المحدود بعد اعتماد ودمج فرع الإصلاحات \`fix/nb-uat-01\` ونشره، وغير جاهز قبل ذلك.** وُجدت مشكلتان من الدرجة P1 في \`main\` الحالي (${blockerFixed.map((i) => i.id).join("، ")}) وأُصلحتا محليًا مع اختبارات، ولا توجد مشكلة P0.

## 1. النطاق والبيئة

- نُفذ الاختبار على **النسخة المحلية فقط** وفق تعديل النطاق المعتمد، دون أي اختبار أو بيانات أو إعدادات على الاستضافة.
- المصدر: \`main\` المطابق لـ GitHub عند \`609b5eb\`؛ الإصلاحات على الفرع \`fix/nb-uat-01\`.
- التشغيل: \`local.ps1\` على PHP 8.3.38 وMySQL 8.4.13 بخدماته الأربع (MySQL، الويب، الطابور، الجدولة).
- قاعدة اختبار مستقلة \`nebras_uat\` (29 جدولًا بالترحيلات فقط). لم تُحذف أي قاعدة موجودة.
- البريد: مشغل \`log\` المحلي كصندوق التقاط؛ روابط التوثيق والاستعادة والدعوات ورموز الإدارة فُتحت من رسائله الفعلية دون تعطيل أي تحقق.
- المتصفح: Chromium حقيقي (بناء 1254) عبر Playwright بلا واجهة، بحسابات وجلسات منفصلة لكل مستخدم ومنطقة زمنية Asia/Riyadh.
- تغييرات البيئة المحلية (خارج Git): في \`.env\` وُلّد \`APP_KEY\` (كان فارغًا) وأصبح \`DB_DATABASE=nebras_uat\`، والنسخة السابقة في \`.local/private/env.before-uat\`. وفي \`local.ps1\` أُصلح \`Restart\` (انتظار توقف MySQL قبل التشغيل) و\`Stop\` (إيقاف شجرة العمليات كاملة بما فيها خادم \`php -S\` على 8085)، ويرفض \`Start\` التشغيل إذا كان \`APP_KEY\` فارغًا.

## 2. المنهجية

${method}

كل البيانات أُدخلت من الواجهات. الاستثناءات الرسمية فقط: الترحيلات لإنشاء الجداول، وأمر \`nebras:admin\` لمنح دور المدير (المسار المعتمد)، وأمر \`nebras:backup\` للتحقق من النسخ.

## 3. الأرقام

| المؤشر | العدد |
|---|---|
| الاختبارات المخططة | ${planned} |
| المنفذة | ${executed} |
| الناجحة | ${passed} |
| الفاشلة | ${failed} |
| المتعذرة | ${blocked} |
| نسبة النجاح من المنفذ | ${rate}٪ |
| الشاشات المراجعة بصريًا بسبعة مقاسات | ${screens} |
| الصور الفعلية الملتقطة | ${shotCount} |
| الحسابات التجريبية | ${Object.keys(people).length} |
| الغرف | ${Object.keys(rooms).length} |
| الدروس | ${lessonsTotal} |
| الأنشطة | تطبيقات: ${activities.tasks} · اختبارات: ${activities.quizzes} (${activities.questions} سؤالًا) |

${prefixText}

الاختبارات «الفاشلة» صفر في التشغيل النهائي: كل فشل ظهر أثناء العمل إما خلل في المنصة سُجل في سجل المشكلات وأُصلح ثم أعيد اختباره، أو خطأ في نص المشغّل الآلي صُحح وأعيد التنفيذ. الاختبار المتعذر: الدعوة المنتهية بعد 7 أيام (تتطلب تعديل الوقت أو البيانات).

## 4. الغرف والمجتمع التعليمي

| الغرفة | المشرف | الحالة | الأعضاء / السعة | الوحدات | الدروس |
|---|---|---|---|---|---|
${roomRows}

الأدوار والسلوكيات: طالبة نشطة متقدمة في ثلاث غرف (سارة)، طالب أخطأ ثم أعاد (عمر)، متأخرتان حقيقيًا بعد انقضاء موعد متفق عليه (لمى، جود)، غائب بلا نشاط (يوسف)، مسجلة من رابط دعوة (هند)، طالب سحب طلبه ثم أعاده (بدر)، طالب رُفض ثم دُعي شخصيًا (تركي)، طالبة غادرت وعادت بدعوة (مها)، طالب اصطدم بسعة مكتملة وأوقف حسابه مؤقتًا ثم فُعّل (راشد)، ومستخدم يشرف على حلقة ويتعلم في غرفة البرمجة (فيصل).

## 5. الرحلات المنفذة حسب الدور

- **الطالب:** التسجيل والتوثيق والدخول والخروج والاستعادة، الملف والصورة، الانضمام بالرمز والدعوة البريدية ورابط الدعوة، سحب الطلب، المغادرة والعودة، الدروس والتطبيقات بالملفات والاختبارات وإعادتها، المواعيد والتأخر والتمديد والمساعدة والمراجعة المتباعدة، النقاش والأسئلة والرد على الزملاء، الرسائل، الإعلانات، الإشعارات وساعات الهدوء، البلاغات.
- **المشرف:** طلب الغرفة كمسودة واستئنافه وإرساله، رؤية قرار الإدارة والتعديل وإعادة الإرسال، الإعدادات والغلاف والأيقونة واللون والخصوصية، نشر المقدمة، الوحدات والدروس والأنشطة والجدولة والمعاينة، المصادر وطلب التحضير، الدعوات (بريد، رابط، QR، واتساب، إعادة إصدار)، قبول ورفض الانضمام، التصحيح وطلب التحسين، المتابعة والمصفوفة والتمديد والملاحظات الخاصة، الرسائل الفردية والجماعية والإعلانات والنقاش، طلب تعديل البيانات، الإيقاف والاستئناف وطلب الإغلاق والإتمام.
- **الإدارة:** التحقق الإضافي برمز البريد (خاطئ ثم صحيح)، المؤشرات وصحة التشغيل، مراجعة الطلبات (اعتماد، رفض بسبب، طلب تعديل، اعتماد بعد إعادة الإرسال، اعتماد تعديل غرفة قائمة)، الفلترة والبحث، دليل الحسابات وإجراءات الحساب، دليل الغرف والمعاينة الإدارية، البلاغات وإخفاء المحتوى، تقييم الجودة والقرار الإداري، الإغلاق وإعادة الفتح، رسائل «تواصل معنا».

التفاصيل الكاملة لكل اختبار في [مصفوفة الاختبارات](NB-UAT-01-TEST-MATRIX.md)، والصور في [مركز المراجعة](../../review/production-uat/index.html).

## 6. المشكلات

| الرمز | الدرجة | يمنع الإطلاق | الحالة | المشكلة |
|---|---|---|---|---|
${issues.map((i) => `| ${i.id} | ${i.severity} | ${i.blocker ? "نعم" : "لا"} | ${issueStatus[i.status] || i.status} | ${md(i.title)} |`).join("\n")}

- **تمنع الإطلاق:** ${blockerFixed.map((i) => `${i.id} (${i.title})`).join("؛ ")}. أُصلحتا محليًا وتبقيان مانعتين حتى الدمج والنشر.${blockerOpen.length ? ` مفتوحة: ${blockerOpen.map((i) => i.id).join("، ")}.` : ""}
- **أُصلحت محليًا:** ${fixed.map((i) => i.id).join("، ")}.
- **يمكن تأجيلها:** ${open.filter((i) => !i.blocker).map((i) => `${i.id} (${i.severity})`).join("، ")}.

التفاصيل وخطوات إعادة الإنتاج والأسباب الجذرية في [سجل المشكلات](NB-UAT-01-ISSUES.md).

## 7. الإصلاحات والاختبارات

الفرع \`fix/nb-uat-01\` (دون دمج أو نشر):

${fixed.map((i) => `- **${i.id}:** ${i.fix}`).join("\n")}

${Object.entries(regression).map(([k, v]) => `- ${k}: ${v}`).join("\n")}

## 8. جاهزية التشغيل (محليًا)

- الملفات الداخلية غير متاحة عبر الويب (\`.env\` و\`.git\` و\`composer.json\` و\`vendor\` = 404، والتخزين الخاص = 403)، و\`APP_DEBUG=false\` بصفحات خطأ عربية دون تفاصيل تقنية.
- نبضات الجدولة والعامل تتحدث تلقائيًا كل خمس دقائق، ولا مهام فاشلة، والطابور يرسل الدعوات البريدية.
- النسخة الاحتياطية تضم قاعدة البيانات و12 ملفًا مرفوعًا مع بصمة SHA-256، وتظهر في لوحة الإدارة. لم تُختبر الاستعادة فوق القاعدة الحالية.
- طوال الرحلات: 0 أخطاء JavaScript، و0 استجابات 5xx، و0 طلبات شبكة فاشلة؛ استجابات 4xx كلها متوقعة (اختبارات صلاحيات، رموز مرفوضة، روابط المشغّل الخاطئة في البداية).
- غير قابل للاختبار محليًا: HTTPS، وSMTP الحقيقي، ومجدول الاستضافة وعاملها، وحماية النطاق الرئيسي والفرعي.

## 9. ما يحتاج تدخل المالك

1. مراجعة Pull Request الإصلاحات واعتماده ثم النشر (لم يُدمج ولم يُنشر).
2. قرار حد الطلبات لمسارات الدخول والتسجيل لكل عنوان IP (UAT-002) قبل إطلاق في مدرسة أو مختبر بشبكة مشتركة.
3. على 20i: شهادة HTTPS، وSMTP حقيقي، وCron للمجدول كل دقيقة، وتشغيل العامل، وجدولة النسخ ونقلها خارج الخادم، وتجربة هاتف فعلي (iOS وAndroid).
4. اعتماد تأجيل مشكلات P3 أو جدولتها، وقرار تنظيف بيانات UAT بعد مراجعتك.

## 10. البيانات التجريبية والتنظيف

${dataHtml.replace(/<\/?(p|ul|ol)>/g, "\n").replace(/<li>/g, "- ").replace(/<\/li>/g, "").replace(/<h3>(.*?)<\/h3>/g, "\n**$1**\n").replace(/<code>(.*?)<\/code>/g, "`$1`").replace(/<[^>]+>/g, "").replace(/\n{3,}/g, "\n\n")}

## 11. التشغيل والمراجعة

\`\`\`
D:\\pro\\nbras\\local.bat Start     تشغيل الخدمات على http://localhost:8085
D:\\pro\\nbras\\local.bat Mail      آخر رمز إدارة من صندوق البريد المحلي
D:\\pro\\nbras\\local.bat Stop      إيقاف الخدمات مع حفظ البيانات
\`\`\`

الحسابات وكلمة المرور الموحدة: انظر [مركز المراجعة](../../review/production-uat/index.html#accounts)؛ كلمة المرور في \`.local/private/uat-password.txt\` خارج Git.

## 12. حدود الاختبار

- Chromium بلا واجهة، لا أجهزة هاتف فعلية ولا Safari.
- السيناريوهات الزمنية الطويلة (انتهاء الدعوة بعد 7 أيام، تنبيه خمول المشرف بعد 7 أيام، تقدير الإتمام بعد أسبوعين) لم تُنتظر؛ استُعيض عنها بمواعيد قصيرة حقيقية (التأخر بعد 3 دقائق، المراجعة بعد 90 ثانية) وبالاختبارات الآلية الموجودة.
- الترقيم في دليل الحسابات لم يظهر لأن عدد الحسابات أقل من حجم الصفحة.
- الحوارات التأكيدية أصلية من المتصفح (confirm/prompt) ولا تظهر في الصور.
- بعض بيانات UAT تأثرت بأخطاء المشغّل الآلي ووُثقت في القسم 10.
`;
fs.writeFileSync(`${ROOT}/docs/reports/NB-UAT-01-REPORT-AR.md`, report);
console.log({ planned, executed, passed, failed, blocked, rate, screens, shotCount, issues: issues.length });
