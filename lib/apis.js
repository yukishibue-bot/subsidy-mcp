// gBizINFO クライアント（補助金・調達・表彰の実績）。
// トークンは法人ファクト照合MCPと共通の申請で取得する想定で、
// 環境変数 GBIZINFO_TOKEN のみから読む。コードに認証情報を書かない。
// APIの形は接続済みコネクタのクライアント（v1前提）を土台にし、
// 現行v2のベースURLへは GBIZ_BASE_URL で差し替え可能にしてある。
// トークン取得時に実仕様で疎通確認すること（README参照）。

export class ApiKeyMissingError extends Error {
  constructor(api, envVar) {
    super(`${api} のAPIキーが未設定です（環境変数 ${envVar}）`);
    this.api = api;
    this.envVar = envVar;
  }
}

function requireEnv(name, api) {
  const v = process.env[name];
  if (!v) throw new ApiKeyMissingError(api, name);
  return v;
}

const GBIZ_BASE = process.env.GBIZ_BASE_URL || "https://api.info.gbiz.go.jp/hojin/v2/hojin";

export async function fetchGbizInfo(corporateNumber) {
  const token = requireEnv("GBIZINFO_TOKEN", "gbizinfo");
  const res = await fetch(`${GBIZ_BASE}/${corporateNumber}`, {
    headers: { "X-hojinInfo-api-token": token },
  });
  if (!res.ok) throw new Error(`gBizINFO HTTP ${res.status}`);
  return res.json();
}

// gBizINFOの応答から、補助金の実績だけを抜き出す。
export function summarizeSubsidies(json) {
  const infos = json?.["hojin-infos"] || [];
  if (!infos.length) return { found: false, subsidies: [] };
  const info = infos[0];
  const list = (info.subsidy || []).map((s) => ({
    title: s.title || "",
    government: s.government_departments || "",
    date: s.date_of_approval || s.date || "",
    amount: s.amount || "",
    target: s.target || "",
  }));
  return {
    found: true,
    name: info.name || "",
    corporate_number: info.corporate_number || "",
    subsidies: list,
    subsidy_count: list.length,
  };
}
