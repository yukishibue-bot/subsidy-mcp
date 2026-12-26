// 無料Webツール（3-4）の検索エンドポイント。
// POST /api/tool { region, industry, api_key? }
// - キーなし: 所在地・業種から、今月締切の公募と次に近い公募を返す。
// - キーあり: キーを確認し、地域・業種の組み合わせを監視リストへ保存して、
//   その条件の締切カレンダー（購読URL）を返す。
import { loadPrograms } from "../lib/programs.js";
import { filterProgramsForTool } from "../lib/tool.js";
import { isValidKey, saveWatch } from "../lib/watch.js";

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return {};
  }
}

export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: "method_not_allowed" }));
    return;
  }
  const body = await readBody(req);
  const region = String(body.region || "").slice(0, 40);
  const industry = String(body.industry || "").slice(0, 40);
  const { programs, updated_at } = loadPrograms();
  const result = filterProgramsForTool(programs, { region, industry });
  const out = { updated_at, ...result };

  const apiKey = String(body.api_key || "").trim();
  if (apiKey) {
    const check = await isValidKey(apiKey);
    if (!check.enabled) {
      out.watch = { status: "unavailable", detail: "監視リストの保存先が未設定のため、登録できませんでした。検索結果はそのまま使えます。" };
    } else if (!check.valid) {
      out.watch = { status: "invalid_key", detail: "キーが確認できませんでした。キーは https://payroll-mcp.vercel.app/keys で発行できます。" };
    } else {
      const saved = await saveWatch(apiKey, { region, industry });
      const params = new URLSearchParams();
      if (region) params.set("region", region);
      if (industry) params.set("industry", industry);
      const qs = params.toString();
      out.watch = {
        status: saved ? "registered" : "unavailable",
        detail: saved
          ? "監視リストに登録しました。締切は下のカレンダーURLをカレンダーアプリで購読すると届きます。"
          : "登録の保存に失敗しました。時間をおいてお試しください。",
        calendar_url: `https://subsidy-mcp.vercel.app/calendar.ics${qs ? `?${qs}` : ""}`,
      };
    }
  }
  res.statusCode = 200;
  res.end(JSON.stringify(out));
}
