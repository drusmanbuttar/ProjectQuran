import { readFileSync } from "node:fs";
import { app, pocket } from "./settings.mjs";

// Chapter lengths and names from Pocket Quran's 6,236-ayah metadata.
const lengths = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111,
  110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45,
  83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55,
  78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20,
  56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21,
  11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
];
const names = [
  "Al-Faatiha",
  "Al-Baqara",
  "Aal-i-Imraan",
  "An-Nisaa",
  "Al-Maaida",
  "Al-An'aam",
  "Al-A'raaf",
  "Al-Anfaal",
  "At-Tawba",
  "Yunus",
  "Hud",
  "Yusuf",
  "Ar-Ra'd",
  "Ibrahim",
  "Al-Hijr",
  "An-Nahl",
  "Al-Israa",
  "Al-Kahf",
  "Maryam",
  "Taa-Haa",
  "Al-Anbiyaa",
  "Al-Hajj",
  "Al-Muminoon",
  "An-Noor",
  "Al-Furqaan",
  "Ash-Shu'araa",
  "An-Naml",
  "Al-Qasas",
  "Al-Ankaboot",
  "Ar-Room",
  "Luqman",
  "As-Sajda",
  "Al-Ahzaab",
  "Saba",
  "Faatir",
  "Yaseen",
  "As-Saaffaat",
  "Saad",
  "Az-Zumar",
  "Al-Ghaafir",
  "Fussilat",
  "Ash-Shura",
  "Az-Zukhruf",
  "Ad-Dukhaan",
  "Al-Jaathiya",
  "Al-Ahqaf",
  "Muhammad",
  "Al-Fath",
  "Al-Hujuraat",
  "Qaaf",
  "Adh-Dhaariyat",
  "At-Tur",
  "An-Najm",
  "Al-Qamar",
  "Ar-Rahmaan",
  "Al-Waaqia",
  "Al-Hadid",
  "Al-Mujaadila",
  "Al-Hashr",
  "Al-Mumtahana",
  "As-Saff",
  "Al-Jumu'a",
  "Al-Munaafiqoon",
  "At-Taghaabun",
  "At-Talaaq",
  "At-Tahrim",
  "Al-Mulk",
  "Al-Qalam",
  "Al-Haaqqa",
  "Al-Ma'aarij",
  "Nooh",
  "Al-Jinn",
  "Al-Muzzammil",
  "Al-Muddaththir",
  "Al-Qiyaama",
  "Al-Insaan",
  "Al-Mursalaat",
  "An-Naba",
  "An-Naazi'aat",
  "Abasa",
  "At-Takwir",
  "Al-Infitaar",
  "Al-Mutaffifin",
  "Al-Inshiqaaq",
  "Al-Burooj",
  "At-Taariq",
  "Al-A'laa",
  "Al-Ghaashiya",
  "Al-Fajr",
  "Al-Balad",
  "Ash-Shams",
  "Al-Lail",
  "Ad-Dhuhaa",
  "Ash-Sharh",
  "At-Tin",
  "Al-Alaq",
  "Al-Qadr",
  "Al-Bayyina",
  "Az-Zalzala",
  "Al-Aadiyaat",
  "Al-Qaari'a",
  "At-Takaathur",
  "Al-Asr",
  "Al-Humaza",
  "Al-Fil",
  "Quraish",
  "Al-Maa'un",
  "Al-Kawthar",
  "Al-Kaafiroon",
  "An-Nasr",
  "Al-Masad",
  "Al-Ikhlaas",
  "Al-Falaq",
  "An-Naas",
];
export function verse(s, v) {
  return Number.isInteger(s) &&
    s > 0 &&
    s <= 114 &&
    Number.isInteger(v) &&
    v > 0 &&
    v <= lengths[s - 1]
    ? s + ":" + v
    : null;
}
function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
const assets = new Map();
function resource(file) {
  if (!assets.has(file)) {
    try {
      const raw = readFileSync(
        new URL("../dist/" + file, import.meta.url),
        "utf8",
      );
      const json =
        file === "study.js"
          ? raw.match(/const FAHM_AYAT\s*=\s*(\[[\s\S]*?\])\s*;/)?.[1]
          : raw;
      assets.set(file, JSON.parse(json));
    } catch {
      assets.set(file, null);
    }
  }
  return assets.get(file);
}
function reading(s, v) {
  const entry = resource("arabic.json")?.[s]?.[v - 1];
  if (
    entry?.chapter === s &&
    entry.verse === v &&
    typeof entry.text === "string" &&
    entry.text.trim()
  )
    return (
      '<p dir="rtl" lang="ar" translate="no" class="arabic">' +
      esc(entry.text) +
      "</p><small>From the local Pocket Quran reader</small>"
    );
  return "<p>Open this reference in Pocket Quran. The local Arabic file is unavailable.</p>";
}
function study(s, v) {
  const item = s === 1 && resource("study.js")?.find((a) => a.n === v);
  const prompt =
    '<label>Practice translation · مشق<textarea autocomplete="off" spellcheck="false" dir="auto" placeholder="Write here for this session only"></textarea></label>';
  if (!item)
    return (
      "<p>Use the reference in your own copy of the Quran. Word notes in this pilot cover Al-Fatihah only.</p>" +
      prompt
    );
  const words = item.w
    .map(
      (w) =>
        '<li><b lang="ar" dir="rtl">' +
        esc(w[0]) +
        "</b> " +
        esc(w[1]) +
        ' <bdi lang="ur" dir="rtl">' +
        esc(w[2]) +
        "</bdi></li>",
    )
    .join("");
  return (
    "<small>Fahm teaching draft · Al-Fatihah</small><ul>" +
    words +
    "</ul>" +
    prompt +
    "<details><summary>Compare with the study notes</summary><p>" +
    esc(item.en) +
    '</p><p lang="ur" dir="rtl">' +
    esc(item.ur) +
    "</p></details>"
  );
}
function card(ref, featured = false) {
  const [s, v] = ref.split(":").map(Number);
  return (
    '<details class="card' +
    (featured ? " highlight" : "") +
    '"><summary><span>' +
    esc(names[s - 1]) +
    "</span> <strong>" +
    ref +
    '</strong></summary><div class="inside">' +
    (pocket ? reading(s, v) : study(s, v)) +
    "</div></details>"
  );
}
export function render({ bookmarks, collections = [], recent = [] }) {
  const refs = [
    ...new Set(
      bookmarks
        .filter(
          (b) => b?.type === "ayah" && (!b.group || b.group === "verses_6236"),
        )
        .map((b) => verse(b.key, b.verseNumber))
        .filter(Boolean),
    ),
  ];
  const last =
    pocket && verse(recent[0]?.chapterNumber, recent[0]?.verseNumber);
  const groups = pocket
    ? collections
        .filter((c) => typeof c?.name === "string" && c.name.trim())
        .map((c) => '<bdi class="chip">' + esc(c.name.slice(0, 120)) + "</bdi>")
        .join("")
    : "";
  return (
    (last ? "<h2>Continue reading</h2>" + card(last, true) : "") +
    "<h2>" +
    (pocket ? "Bookmarked ayahs" : "Study a bookmark") +
    "</h2>" +
    (refs.length
      ? refs.map((r) => card(r)).join("")
      : "<p>No compatible ayah bookmarks on this page.</p>") +
    (groups ? "<h2>Collections</h2>" + groups : "") +
    '<p class="hint">First page only · Up to 20 items. ' +
    (pocket
      ? "Reading here leaves your local reading pin unchanged."
      : "Practice text stays on this page. Clear it before closing your private window.") +
    "</p>"
  );
}
export const styles = `
*{box-sizing:border-box}
body{margin:0;background:#f7f5ee;color:#153c3b;font:16px/1.55 system-ui,sans-serif}
main{max-width:640px;margin:0 auto;padding:32px 20px 54px}
header{padding:22px 24px;background:#123e39;color:#fff;border-radius:22px 22px 5px 5px}
header b{font-size:11px;letter-spacing:.14em;color:#ffe2a5}
h1{font:normal 36px/1.1 Georgia,serif;margin:14px 0 6px}
header p{font-size:14px;color:#e0efeb;margin:0}
h2{font-size:18px;margin:24px 0 10px}
details,form{background:white;border:1px solid #c9dbd2;border-radius:12px;margin:8px 0}
summary{cursor:pointer;padding:16px 18px;font-weight:600;overflow-wrap:anywhere}
summary::marker{color:#347369}
strong{float:right;color:#835618;font-variant-numeric:tabular-nums}
.highlight{background:#fef0cf;border-color:#e3c68b}
.inside{border-top:1px solid #dae4de;padding:12px 18px 18px}
.arabic{font:28px/2 serif;margin:6px 0}
ul{padding:0;list-style:none}li{border-bottom:1px solid #dde7df;padding:9px 0;font-size:15px}
li b{font-size:21px;margin-right:6px}li bdi{display:block;font-size:18px}
form{padding:20px}input{accent-color:#165449;width:18px;height:18px;vertical-align:middle}
button,a{display:block;cursor:pointer;background:#15574d;color:white;padding:14px;border:0;border-radius:10px;text-align:center;text-decoration:none;width:100%;font:600 16px system-ui}
a{margin-top:20px}textarea{font:inherit;width:100%;padding:12px;min-height:90px;border:1px solid #98b6a8;border-radius:8px}
.chip{display:inline-block;background:#e1eee8;border-radius:10px;padding:7px 12px;margin:0 6px 6px 0;max-width:100%;overflow-wrap:anywhere}
small,.hint{font-size:14px;color:#4a635f}.hint{margin-top:22px}
:focus-visible{outline:3px solid #a56e14;outline-offset:3px}
`;
export function panel(body, demo = false) {
  return (
    "<main><header><b>QURAN ID &nbsp; / &nbsp; " +
    (demo ? "SAMPLE DATA" : "PRE-LIVE") +
    "</b><h1>" +
    app +
    "</h1><p>" +
    (demo
      ? "Offline preview · No account connected"
      : "Read-only preview · No changes to your records") +
    "</p></header>" +
    body +
    "</main>"
  );
}
