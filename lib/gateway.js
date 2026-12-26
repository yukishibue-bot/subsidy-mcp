// MCP土台の共通部品（3サーバー共通・同一コード）
// 役割: 無料キーの検証、上限のカウント（成功した tools/call のみ）、
// 利用ログ（入力値・出力値は残さない）、上限・無効キーの案内文。
// 保存先は Upstash Redis（Vercel Marketplace連携）の REST API。
// 環境変数 KV_REST_API_URL / KV_REST_API_TOKEN が無い環境では無効化され、
// すべての呼び出しをそのまま通す（ローカル開発・障害時の縮退）。
// 提供: Studio Nova

import { createHash, createHmac } from "node:crypto";

const KEYS_URL = "https://payroll-mcp.vercel.app/keys";
const KEY_MONTHLY_LIMIT = 100; // 仮置き（1キー・3サーバー合計・月）
const IP_DAILY_LIMIT = 10; // 仮置き（キーなし・IPごと・日）
const DEMO_DAILY_LIMIT = 200; // API Explorer 共有デモキー（全体・日）

const KV_URL = process.env.KV_REST_API_URL || "";
const KV_TOKEN = process.env.KV_REST_API_TOKEN || "";
export const gatewayEnabled = Boolean(KV_URL && KV_TOKEN);

function sha256hex(s) {
  return createHash("sha256").update(s).digest("hex");
}

function jstParts() {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = Object.fromEntries(fmt.formatToParts(new Date()).map((p) => [p.type, p.value]));
  return { ymd: `${parts.year}${parts.month}${parts.day}`, ym: `${parts.year}${parts.month}` };
}

async function kvPipeline(commands) {
  const res = await fetch(`${KV_URL}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${KV_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error(`kv pipeline ${res.status}`);
  return res.json();
}

async function kvGet(key) {
  const out = await kvPipeline([["GET", key]]);
  return out[0]?.result ?? null;
}

// リクエストヘッダーから呼び出し元を特定する。
// 戻り値: { kind: 'key'|'ip'|'demo'|'invalid', idHash, rawKey }
export function identify(headers = {}) {
  const auth = String(headers.authorization || headers.Authorization || "");
  const m = auth.match(/^Bearer\s+(.+)$/i);
  const token = m ? m[1].trim() : "";
  const demoKey = process.env.EXPLORER_DEMO_KEY || "";
  if (token && demoKey && token === demoKey) return { kind: "demo", idHash: "demo" };
  if (token.startsWith("lmcp_live_")) {
    return { kind: "key", idHash: sha256hex(token).slice(0, 16), keyHash: sha256hex(token) };
  }
  if (token) return { kind: "invalid", idHash: "invalid" };
  const ip =
    String(headers["x-forwarded-for"] || "").split(",")[0].trim() ||
    String(headers["x-real-ip"] || "unknown");
  const ipHash = createHmac("sha256", KV_TOKEN || "lmcp").update(ip).digest("hex").slice(0, 16);
  return { kind: "ip", idHash: ipHash };
}

function counterKey(ctx) {
  const { ymd, ym } = jstParts();
  if (ctx.kind === "key") return `cnt:key:${ctx.idHash}:${ym}`;
  if (ctx.kind === "demo") return `cnt:demo:${ymd}`;
  return `cnt:ip:${ctx.idHash}:${ymd}`;
}

function limitOf(ctx) {
  if (ctx.kind === "key") return KEY_MONTHLY_LIMIT;
  if (ctx.kind === "demo") return DEMO_DAILY_LIMIT;
  return IP_DAILY_LIMIT;
}

export const BLOCK_TEXTS = {
  ip_limit:
    `本日の無料利用の上限（キーなし・1日${IP_DAILY_LIMIT}回）に達しました。` +
    `GitHubログインで無料キーを発行すると、月${KEY_MONTHLY_LIMIT}回まで使えます: ${KEYS_URL} 。上限は日本時間の午前0時に戻ります。`,
  key_limit:
    `このキーの今月の無料枠（月${KEY_MONTHLY_LIMIT}回・3サーバー合計）に達しました。上限は日本時間の毎月1日午前0時に戻ります。`,
  demo_limit:
    `試用枠の本日の上限に達しました。GitHubログインで無料キーを発行すると、月${KEY_MONTHLY_LIMIT}回まで使えます: ${KEYS_URL} 。上限は日本時間の午前0時に戻ります。`,
  invalid:
    `APIキーが確認できませんでした。キーは ${KEYS_URL} で発行できます。キーは Authorization: Bearer <キー> の形で送ってください。キーなしでも1日${IP_DAILY_LIMIT}回まで使えます。`,
};

// 呼び出し前の確認。ブロックする場合は理由キーを返し、通す場合は null。
export async function precheck(ctx) {
  if (!gatewayEnabled) return null;
  if (ctx.kind === "invalid") return "invalid";
  try {
    if (ctx.kind === "key") {
      const rec = await kvGet(`key:${ctx.keyHash}`);
      if (!rec) return "invalid";
      const parsed = JSON.parse(rec);
      if (parsed.status !== "active") return "invalid";
    }
    const count = Number(await kvGet(counterKey(ctx))) || 0;
    if (count >= limitOf(ctx)) {
      return ctx.kind === "key" ? "key_limit" : ctx.kind === "demo" ? "demo_limit" : "ip_limit";
    }
    return null;
  } catch {
    return null; // 保存先の障害で本体を止めない
  }
}

// 呼び出し後の記録。成功したときだけ上限カウンターを増やす。
// ログには時刻・サーバー・ツール・キーIDまたはIPハッシュ・結果・処理時間だけを残す。
export async function record(ctx, server, tool, ok, ms, ua = "") {
  if (!gatewayEnabled) return;
  const { ymd } = jstParts();
  const entry = JSON.stringify({
    ts: new Date().toISOString(),
    server,
    tool,
    who: ctx.kind === "key" ? `key:${ctx.idHash}` : ctx.kind === "demo" ? "demo" : `ip:${ctx.idHash}`,
    result: ok ? "ok" : "error",
    ms,
    ua: String(ua || "").slice(0, 80),
  });
  const cmds = [
    ["LPUSH", `log:${ymd}`, entry],
    ["LTRIM", `log:${ymd}`, 0, 1999],
    ["EXPIRE", `log:${ymd}`, 2592000],
    ["INCR", `agg:${ymd}:${server}:${tool}:${ok ? "ok" : "err"}`],
    ["INCR", `agg:${ymd}:${server}:total`],
  ];
  if (ok && ctx.kind !== "invalid") cmds.push(["INCR", counterKey(ctx)]);
  try {
    await kvPipeline(cmds);
  } catch {
    // 記録の失敗で本体を止めない
  }
}

// tools/call を包む: 事前確認→実行→記録→出典の別項目を付ける。
export async function wrapToolCall(ctx, server, sourceNote, toolName, fn, toolResult) {
  const block = await precheck(ctx);
  if (block) {
    return toolResult({ error: block === "invalid" ? "invalid_api_key" : "rate_limited", detail: BLOCK_TEXTS[block] }, true);
  }
  const t0 = Date.now();
  const result = await fn();
  const ms = Date.now() - t0;
  const ok = !result?.isError;
  await record(ctx, server, toolName, ok, ms, ctx.ua);
  if (ok && sourceNote) {
    result.content = [...(result.content || []), { type: "text", text: sourceNote }];
  }
  return result;
}

// キー発行（/keys から使う）
export async function issueKey(githubId, githubLogin) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz123456789";
  const { randomBytes } = await import("node:crypto");
  const bytes = randomBytes(32);
  let suffix = "";
  for (let i = 0; i < 32; i++) suffix += alphabet[bytes[i] % alphabet.length];
  const rawKey = `lmcp_live_${suffix}`;
  const keyHash = sha256hex(rawKey);
  const prev = await kvGet(`ghkey:${githubId}`);
  const cmds = [];
  if (prev) cmds.push(["SET", `key:${prev}`, JSON.stringify({ status: "replaced" })]);
  cmds.push(
    ["SET", `key:${keyHash}`, JSON.stringify({ gh: githubId, login: githubLogin, created: new Date().toISOString(), status: "active" })],
    ["SET", `ghkey:${githubId}`, keyHash],
  );
  await kvPipeline(cmds);
  return rawKey;
}

export function requestContext(req) {
  const headers = req.headers || {};
  const ctx = identify(headers);
  ctx.ua = String(headers["user-agent"] || "");
  return ctx;
}
