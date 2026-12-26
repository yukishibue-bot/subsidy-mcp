// 埋め込みウィジェット（3-5）のデータエンドポイント。
// GET /api/widget?region=&industry= → 締切が近い公募のJSON。
import { loadPrograms } from "../lib/programs.js";
import { selectWidgetItems } from "../lib/widget.js";

export default function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "public, max-age=3600");
  if (req.method !== "GET") {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: "method_not_allowed" }));
    return;
  }
  const url = new URL(req.url, "https://subsidy-mcp.vercel.app");
  const region = url.searchParams.get("region") || "";
  const industry = url.searchParams.get("industry") || "";
  const { programs, updated_at } = loadPrograms();
  const items = selectWidgetItems(programs, { region, industry });
  res.statusCode = 200;
  res.end(JSON.stringify({ updated_at, region, industry, items }));
}
