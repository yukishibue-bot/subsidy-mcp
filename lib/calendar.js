// 補助金の締切カレンダー（.ics）を公募データセットから組み立てる。
// 締切（deadline が "YYYY-MM-DD"）のある公募だけを終日イベントにする。
// 地域・業種の絞り込み: 公募に regions / industries の指定が無ければ
// 「全国・全業種」として扱い、どの購読にも含める。指定がある場合は
// その値か、公募の本文（名称・対象・概要・実施機関）に語が含まれる場合に含める。
import { createHash } from "node:crypto";

function includesText(p, word, fields) {
  return fields.map((f) => p[f] || "").join(" ").includes(word);
}

export function matchesFilters(p, region = "", industry = "") {
  if (region) {
    // regions の指定が無い公募は全国対象として扱い、どの地域の購読にも含める。
    const ok = Array.isArray(p.regions) ? p.regions.includes(region) : true;
    if (!ok) return false;
  }
  if (industry) {
    const ok = Array.isArray(p.industries)
      ? p.industries.includes(industry) || includesText(p, industry, ["name", "summary", "target"])
      : includesText(p, industry, ["name", "summary", "target"]);
    if (!ok) return false;
  }
  return true;
}

function esc(s) {
  return String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

// RFC 5545: 1行は75オクテットまで。続きは行頭に空白を付けて折る。
function fold(line) {
  const out = [];
  let cur = "";
  let curBytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch, "utf8");
    if (curBytes + b > 75) {
      out.push(cur);
      cur = " " + ch;
      curBytes = 1 + b;
    } else {
      cur += ch;
      curBytes += b;
    }
  }
  out.push(cur);
  return out;
}

function ymd(d) {
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

function stamp(d) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function buildCalendarICS(programs, { region = "", industry = "", now = new Date() } = {}) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Studio Nova//subsidy-mcp//JA",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:補助金・助成金の締切（Studio Nova）",
  ];
  const items = programs
    .filter((p) => p.deadline)
    .filter((p) => matchesFilters(p, region, industry))
    .sort((a, b) => (a.deadline < b.deadline ? -1 : 1));
  for (const p of items) {
    const [y, m, d] = p.deadline.split("-").map(Number);
    const start = { ymd: p.deadline.replace(/-/g, "") };
    const end = new Date(Date.UTC(y, m - 1, d) + 86400000);
    const uid = createHash("sha256").update(`${p.name}|${p.deadline}`).digest("hex").slice(0, 24);
    const desc = [
      `実施機関: ${p.agency || ""}`,
      `対象: ${p.target || ""}`,
      p.summary || "",
      `出典: ${p.url || ""}`,
      `確認日: ${p.checked_at || ""}`,
      "締切・条件は変わるため、申請前に出典ページと公募要領で最新情報を確認してください。",
    ].join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid}@subsidy-mcp`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${start.ymd}`,
      `DTEND;VALUE=DATE:${ymd(end)}`,
      `SUMMARY:${esc(`【締切】${p.name}`)}`,
      `DESCRIPTION:${esc(desc)}`,
      ...(p.url ? [`URL:${p.url}`] : []),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.flatMap(fold).join("\r\n") + "\r\n";
}
