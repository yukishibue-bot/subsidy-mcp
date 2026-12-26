// 締切カレンダーの購読用エンドポイント。
// GET /calendar.ics（vercel.json の rewrite で /api/calendar へ）
// 絞り込み: ?region=東京都 ?industry=飲食 （どちらも任意、併用可）
import { loadPrograms } from "../lib/programs.js";
import { buildCalendarICS } from "../lib/calendar.js";

export default function handler(req, res) {
  if (req.method !== "GET") {
    res.statusCode = 405;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Method Not Allowed");
    return;
  }
  const url = new URL(req.url, "https://subsidy-mcp.vercel.app");
  const region = url.searchParams.get("region") || "";
  const industry = url.searchParams.get("industry") || "";
  const { programs } = loadPrograms();
  const ics = buildCalendarICS(programs, { region, industry });
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Content-Disposition", 'inline; filename="subsidy-deadlines.ics"');
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.end(ics);
}
