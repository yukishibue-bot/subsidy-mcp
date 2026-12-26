// 補助金・助成金 横断検索＋締切監視 MCP サーバー
// MCP Streamable HTTP（ステートレスJSON-RPC）。
// データ源は2つ: (1) 公式の公募ページで確認した公募データセット
// （出典URL・確認日つき）、(2) gBizINFO（法人の補助金実績。トークンは
// 法人ファクト照合MCPと共通の申請で取得し、環境変数でのみ渡す）。

import { fetchGbizInfo, summarizeSubsidies, ApiKeyMissingError } from "../lib/apis.js";
import { wrapToolCall, requestContext } from "../lib/gateway.js";
import { searchPrograms, upcomingDeadlines, loadPrograms } from "../lib/programs.js";

const SERVER_INFO = { name: "subsidy-mcp", version: "0.1.0" };
const PROTOCOL_VERSION = "2025-03-26";
const SOURCE_NOTE =
  "出典: 中小企業庁などの公募公式ページ（データセットの確認日つき）、経済産業省 gBizINFO。提供: Studio Nova";

const TOOLS = [
  {
    name: "search_subsidies",
    description:
      "補助金・助成金の公募をキーワードで横断検索します。使うとき: 自社で使えそうな公募を探すとき、締切や上限額を比べるとき。使わないとき: 申請の可否の最終判断（要件は公式ページで確認してください）。入力例: {\"keyword\": \"デジタル化\"}（省略時は全件）。返す項目: 名称・実施機関・対象・締切・上限額・出典URLと、データセットの最終確認日。出典: 中小企業庁などの公募公式ページ。",
    inputSchema: {
      type: "object",
      properties: {
        keyword: { type: "string", description: "検索キーワード（例: IT導入、設備投資、販路開拓）。省略時は全件" },
      },
    },
  },
  {
    name: "check_deadlines",
    description:
      "締切が近い公募を、近い順に返します。使うとき: 申請の締切を落とさないように直近の公募を確認するとき。使わないとき: 締切のない（随時受付の）制度の確認。入力例: {\"within_days\": 30}（既定60日）。返す項目: 締切の近い順の公募と残り日数、データセットの最終確認日。出典: 中小企業庁などの公募公式ページ。",
    inputSchema: {
      type: "object",
      properties: {
        within_days: { type: "number", description: "何日以内の締切を見るか（既定60日）" },
      },
    },
  },
  {
    name: "lookup_company_subsidies",
    description:
      "法人番号13桁で、その法人がこれまでに受けた補助金・助成金の実績を返します。使うとき: 同業他社がどの補助金を使っているかの下調べ、自社の実績の確認をするとき。使わないとき: 個人事業主の実績の確認（法人番号を持たないため）。入力例: {\"corporate_number\": \"3010001261843\"}。返す項目: 補助金の実績の一覧と件数。出典: 経済産業省 gBizINFO。",
    inputSchema: {
      type: "object",
      properties: {
        corporate_number: { type: "string", description: "法人番号（13桁の数字）" },
      },
      required: ["corporate_number"],
    },
  },
];

function toolResult(obj, isError = false) {
  return {
    content: [{ type: "text", text: JSON.stringify(obj, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

async function callTool(name, args = {}) {
  try {
    switch (name) {
      case "search_subsidies": {
        const items = searchPrograms(args.keyword || "");
        const { updated_at } = loadPrograms();
        return toolResult({ dataset_updated_at: updated_at, count: items.length, items });
      }
      case "check_deadlines": {
        const days = Number.isFinite(args.within_days) ? args.within_days : 60;
        return toolResult(upcomingDeadlines(days));
      }
      case "lookup_company_subsidies": {
        const num = String(args.corporate_number || "");
        if (!/^\d{13}$/.test(num)) {
          return toolResult({ error: "invalid_argument", detail: "corporate_number は13桁の数字で指定してください" }, true);
        }
        const json = await fetchGbizInfo(num);
        return toolResult(summarizeSubsidies(json));
      }
      default:
        return toolResult({ error: "unknown_tool", detail: `ツール ${name} はありません` }, true);
    }
  } catch (e) {
    if (e instanceof ApiKeyMissingError) {
      return toolResult(
        { error: "api_key_not_configured", api: e.api, detail: "このデータ源のAPIキーが未設定のため、まだ実データを返せません" },
        true,
      );
    }
    return toolResult({ error: "upstream_error", detail: String(e.message || e) }, true);
  }
}

async function handleRpc(msg, ctx) {
  const { id, method, params } = msg || {};
  switch (method) {
    case "initialize":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      };
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
    case "tools/call": {
      const result = await wrapToolCall(ctx, SERVER_INFO.name, SOURCE_NOTE, params?.name, () => callTool(params?.name, params?.arguments || {}), toolResult);
      return { jsonrpc: "2.0", id, result };
    }
    case "notifications/initialized":
    case "notifications/cancelled":
      return null;
    default:
      if (id === undefined || id === null) return null;
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
  }
}

export default async function handler(req, res) {
  if (req.method === "GET") {
    res.statusCode = 200;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ ...SERVER_INFO, transport: "streamable-http", status: "ok" }));
    return;
  }
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.end("Method Not Allowed");
    return;
  }
  let body = "";
  for await (const chunk of req) body += chunk;
  let msg;
  try {
    msg = JSON.parse(body);
  } catch {
    res.statusCode = 400;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }));
    return;
  }
  const out = await handleRpc(msg, requestContext(req));
  if (out === null) {
    res.statusCode = 202;
    res.end();
    return;
  }
  res.statusCode = 200;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.end(JSON.stringify(out));
}

export { handleRpc, TOOLS };
