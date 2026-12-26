// 埋め込みウィジェット（3-5）に出す公募の選定。
// 締切が withinDays 日以内（過ぎたものは除く）の公募を近い順に返し、
// 地域・業種の絞り込み（lib/calendar.js と共通の扱い）をかける。
import { matchesFilters } from "./calendar.js";

export function selectWidgetItems(programs, { region = "", industry = "", withinDays = 90, now = new Date() } = {}) {
  const limit = new Date(now.getTime() + withinDays * 86400000);
  return programs
    .filter((p) => p.deadline)
    .filter((p) => matchesFilters(p, region, industry))
    .map((p) => ({ ...p, deadline_date: new Date(`${p.deadline}T23:59:59+09:00`) }))
    .filter((p) => p.deadline_date >= now && p.deadline_date <= limit)
    .sort((a, b) => a.deadline_date - b.deadline_date)
    .map(({ deadline_date, ...rest }) => rest);
}
