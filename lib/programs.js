// 公募データセット（data/programs.json）の検索と締切チェック。
// データセットは公式の公募ページで確認した項目だけを、出典URLと
// 確認日つきで保持する。ここでは読み取りと絞り込みだけを行う。
import { readFileSync } from "node:fs";

let cache = null;

export function loadPrograms(path = new URL("../data/programs.json", import.meta.url)) {
  if (cache) return cache;
  cache = JSON.parse(readFileSync(path, "utf8"));
  return cache;
}

// テスト用にデータセットを差し替える。
export function setPrograms(data) {
  cache = data;
}

export function searchPrograms(keyword = "") {
  const { programs } = loadPrograms();
  const kw = String(keyword || "").trim();
  if (!kw) return programs;
  return programs.filter((p) =>
    [p.name, p.agency, p.target, p.summary].join(" ").includes(kw),
  );
}

// 締切が近い公募を返す。deadline が "YYYY-MM-DD" のものだけが対象。
export function upcomingDeadlines(withinDays = 60, today = new Date()) {
  const { programs, updated_at } = loadPrograms();
  const limit = new Date(today.getTime() + withinDays * 86400000);
  const items = programs
    .filter((p) => p.deadline)
    .map((p) => ({ ...p, deadline_date: new Date(`${p.deadline}T23:59:59+09:00`) }))
    .filter((p) => p.deadline_date >= today && p.deadline_date <= limit)
    .sort((a, b) => a.deadline_date - b.deadline_date)
    .map(({ deadline_date, ...rest }) => rest);
  return { updated_at, within_days: withinDays, items };
}
