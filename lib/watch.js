// 無料Webツールの「監視リスト」: 無料キーの確認と、地域・業種の組み合わせの保存。
// 保存先は土台共通の Upstash Redis（lib/gateway.js と同じ環境変数）。
// キーの保存形式（key:<sha256> に {status:"active", ...}）は gateway と共通で、
// ここでは読み取りと watch: の保存だけを行う。
import { createHash } from "node:crypto";

const KV_URL = process.env.KV_REST_API_URL || "";
const KV_TOKEN = process.env.KV_REST_API_TOKEN || "";
export const watchEnabled = Boolean(KV_URL && KV_TOKEN);

function sha256hex(s) {
  return createHash("sha256").update(s).digest("hex");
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

// キーが実在し、有効（active）かだけを確かめる。利用回数は数えない。
export async function isValidKey(rawKey) {
  if (!watchEnabled) return { enabled: false, valid: false };
  const token = String(rawKey || "").trim();
  if (!token.startsWith("lmcp_live_")) return { enabled: true, valid: false };
  try {
    const out = await kvPipeline([["GET", `key:${sha256hex(token)}`]]);
    const rec = out[0]?.result;
    if (!rec) return { enabled: true, valid: false };
    return { enabled: true, valid: JSON.parse(rec).status === "active" };
  } catch {
    return { enabled: true, valid: false };
  }
}

export async function saveWatch(rawKey, { region = "", industry = "" } = {}) {
  if (!watchEnabled) return false;
  const keyHash = sha256hex(String(rawKey || "").trim()).slice(0, 16);
  const value = JSON.stringify({ region, industry, updated_at: new Date().toISOString() });
  try {
    await kvPipeline([["SET", `watch:subsidy:${keyHash}`, value]]);
    return true;
  } catch {
    return false;
  }
}
