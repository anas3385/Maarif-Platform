// Generates original cover images and one avatar for the UAT community (drawn with HTML/CSS, no external assets).
import { launch, close, newPage, OUT } from "./lib.mjs";

const covers = {
    web: { title: "أساسيات البرمجة وتطوير الويب", sub: "HTML · CSS · JavaScript", a: "#1d4ed8", b: "#0f172a", glyph: "&lt;/&gt;" },
    math: { title: "الرياضيات التطبيقية", sub: "الجبر · المعادلات · النسب المئوية", a: "#0f766e", b: "#042f2e", glyph: "٪ ∑ س" },
    english: { title: "اللغة الإنجليزية للمبتدئين", sub: "Hello · Words · Reading", a: "#1e3a8a", b: "#111827", glyph: "A B C" },
    circle: { title: "حلقة مهارات المذاكرة", sub: "الاسترجاع · التكرار المتباعد", a: "#334155", b: "#0b1120", glyph: "⟳" },
};
const page = await (await launch(), newPage("assets", { width: 1200, height: 630 }));
for (const [key, c] of Object.entries(covers)) {
    await page.setContent(`<!doctype html><html dir="rtl"><body style="margin:0">
<div style="width:1200px;height:630px;position:relative;overflow:hidden;background:linear-gradient(135deg,${c.a},${c.b});font-family:'IBM Plex Sans Arabic',Tahoma,sans-serif;color:#fff">
  <div style="position:absolute;inset:auto -120px -160px auto;width:520px;height:520px;border-radius:50%;background:rgba(255,255,255,.08)"></div>
  <div style="position:absolute;top:-90px;left:-60px;width:360px;height:360px;border-radius:40px;transform:rotate(18deg);background:rgba(255,255,255,.06)"></div>
  <div style="position:absolute;left:70px;bottom:70px;font-size:120px;font-weight:700;opacity:.22;direction:ltr">${c.glyph}</div>
  <div style="position:absolute;right:80px;top:170px;max-width:760px">
    <div style="font-size:30px;opacity:.85;margin-bottom:18px">نبراس · غرفة تعلّم تعاوني</div>
    <div style="font-size:64px;font-weight:700;line-height:1.25">${c.title}</div>
    <div style="font-size:30px;opacity:.9;margin-top:22px;direction:ltr;text-align:right">${c.sub}</div>
  </div>
</div></body></html>`);
    await page.screenshot({ path: `${OUT}/assets/cover-${key}.png` });
}
await page.setViewportSize({ width: 400, height: 400 });
await page.setContent(`<!doctype html><body style="margin:0"><div style="width:400px;height:400px;background:linear-gradient(160deg,#93c5fd,#1d4ed8);display:grid;place-items:center;font:700 170px Tahoma,sans-serif;color:#fff">س</div></body>`);
await page.screenshot({ path: `${OUT}/assets/avatar-sara.png` });
await close();
console.log("assets ready");
