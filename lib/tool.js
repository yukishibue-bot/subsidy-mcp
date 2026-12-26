// 無料Webツール（3-4）の絞り込み: 所在地・業種から、今月締切の公募と
// 次に近い公募を返す。地域・業種の一致の扱いはカレンダー（lib/calendar.js）と共通。
import { matchesFilters } from "./calendar.js";

function jstYearMonth(now) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}`;
}

function jstToday(now) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function filterProgramsForTool(programs, { region = "", industry = "", now = new Date() } = {}) {
  const ym = jstYearMonth(now);
  const today = jstToday(now);
  const matched = programs.filter((p) => matchesFilters(p, region, industry));
  const dated = matched
    .filter((p) => p.deadline && p.deadline >= today)
    .sort((a, b) => (a.deadline < b.deadline ? -1 : 1));
  const thisMonth = dated.filter((p) => p.deadline.startsWith(ym));
  const upcoming = dated.filter((p) => !p.deadline.startsWith(ym)).slice(0, 5);
  const undated = matched.filter((p) => !p.deadline);
  return { region, industry, this_month: thisMonth, upcoming, undated_count: undated.length };
}
