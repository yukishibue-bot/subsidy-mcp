// ローカルテスト: 実APIには接続しない。
// プロトコルの往復、公募データセットの検索・締切、
// キー未設定時の構造化エラーを確認する。
import assert from "node:assert/strict";
import handler, { handleRpc } from "../api/mcp.js";
import { setPrograms, searchPrograms, upcomingDeadlines } from "../lib/programs.js";

function fakeRes() {
  return {
    statusCode: 0,
    headers: {},
    body: "",
    setHeader(k, v) { this.headers[k] = v; },
    end(s) { this.body = s || ""; },
  };
}
async function fakeReq(payload) {
  const chunks = [Buffer.from(JSON.stringify(payload))];
  return { method: "POST", async *[Symbol.asyncIterator]() { yield* chunks; } };
}
async function rpc(payload) {
  const res = fakeRes();
  await handler(await fakeReq(payload), res);
  return res.body ? JSON.parse(res.body) : null;
}

setPrograms({
  updated_at: "2026-12-26",
  programs: [
    { name: "テスト補助金A", agency: "テスト省", target: "中小企業", summary: "IT導入を支援", max_amount: "450万円", deadline: "2027-01-31", url: "https://example.com/a", checked_at: "2026-12-26" },
    { name: "テスト補助金B", agency: "テスト県", target: "小規模事業者", summary: "販路開拓を支援", max_amount: "50万円", deadline: "2027-06-30", url: "https://example.com/b", checked_at: "2026-12-26" },
    { name: "テスト補助金C", agency: "テスト市", target: "中小企業", summary: "設備投資を支援", max_amount: "", deadline: "", url: "https://example.com/c", checked_at: "2026-12-26" },
  ],
});

assert.equal(searchPrograms("IT導入").length, 1);
assert.equal(searchPrograms("").length, 3);
const dl = upcomingDeadlines(60, new Date("2026-12-26T00:00:00+09:00"));
assert.equal(dl.items.length, 1);
assert.equal(dl.items[0].name, "テスト補助金A");
console.log("programs search/deadlines: OK");

const init = await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
assert.equal(init.result.serverInfo.name, "subsidy-mcp");
console.log("initialize: OK");

const list = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
assert.deepEqual(list.result.tools.map((t) => t.name), [
  "search_subsidies",
  "check_deadlines",
  "lookup_company_subsidies",
]);
console.log("tools/list: OK");

const search = await rpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "search_subsidies", arguments: { keyword: "販路" } } });
const searchBody = JSON.parse(search.result.content[0].text);
assert.equal(searchBody.count, 1);
console.log("tools/call search_subsidies: OK");

delete process.env.GBIZINFO_TOKEN;
const call = await rpc({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "lookup_company_subsidies", arguments: { corporate_number: "3010001261843" } } });
const body = JSON.parse(call.result.content[0].text);
assert.equal(body.error, "api_key_not_configured");
console.log("tools/call (key missing -> structured error): OK");

const bad = await rpc({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "lookup_company_subsidies", arguments: { corporate_number: "123" } } });
assert.equal(JSON.parse(bad.result.content[0].text).error, "invalid_argument");
console.log("tools/call (invalid argument): OK");

// 締切カレンダー（.ics）: 締切のある公募だけが終日イベントになる。
import { buildCalendarICS } from "../lib/calendar.js";
const ics = buildCalendarICS(
  [
    { name: "テスト補助金A", agency: "テスト省", target: "中小企業", summary: "IT導入を支援", deadline: "2027-01-31", url: "https://example.com/a", checked_at: "2026-12-26" },
    { name: "テスト補助金B", agency: "テスト県", target: "小規模事業者", summary: "販路開拓を支援", deadline: "2027-06-30", url: "https://example.com/b", checked_at: "2026-12-26" },
    { name: "テスト補助金C", agency: "テスト市", target: "中小企業", summary: "設備投資を支援", deadline: "", url: "https://example.com/c", checked_at: "2026-12-26" },
  ],
  { now: new Date("2026-12-27T00:00:00Z") },
);
assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
assert.ok(ics.includes("DTSTART;VALUE=DATE:20270131"));
assert.ok(ics.includes("【締切】テスト補助金A"));
assert.ok(ics.includes("\r\n"));
const icsIndustry = buildCalendarICS(
  [{ name: "テスト補助金A", agency: "テスト省", target: "中小企業", summary: "IT導入を支援", deadline: "2027-01-31", url: "https://example.com/a", checked_at: "2026-12-26" }],
  { industry: "飲食" },
);
assert.equal((icsIndustry.match(/BEGIN:VEVENT/g) || []).length, 0);
console.log("calendar ics: OK");

// 無料Webツール（3-4）の絞り込み: 今月締切と次に近い公募に分かれる。
import { filterProgramsForTool } from "../lib/tool.js";
const toolOut = filterProgramsForTool(
  [
    { name: "今月締切", agency: "テスト省", target: "中小企業", summary: "設備投資", deadline: "2026-12-31", url: "https://example.com/a", checked_at: "2026-12-26" },
    { name: "来月締切", agency: "テスト省", target: "中小企業", summary: "設備投資", deadline: "2027-01-07", url: "https://example.com/b", checked_at: "2026-12-26" },
    { name: "締切なし", agency: "テスト省", target: "中小企業", summary: "設備投資", deadline: "", url: "https://example.com/c", checked_at: "2026-12-26" },
    { name: "業種ちがい", agency: "テスト省", target: "中小企業", summary: "医療向け", deadline: "2026-12-31", url: "https://example.com/d", checked_at: "2026-12-26" },
  ],
  { industry: "設備", now: new Date("2026-12-27T00:00:00+09:00") },
);
assert.equal(toolOut.this_month.length, 1);
assert.equal(toolOut.this_month[0].name, "今月締切");
assert.equal(toolOut.upcoming.length, 1);
assert.equal(toolOut.upcoming[0].name, "来月締切");
assert.equal(toolOut.undated_count, 1);
console.log("web tool filter: OK");

// 埋め込みウィジェット（3-5）の選定: 90日以内の締切だけが近い順に出る。
import { selectWidgetItems } from "../lib/widget.js";
const wItems = selectWidgetItems(
  [
    { name: "近い", agency: "a", target: "t", summary: "s", deadline: "2027-01-07", url: "https://example.com/1", checked_at: "2026-12-26" },
    { name: "遠い", agency: "a", target: "t", summary: "s", deadline: "2027-06-30", url: "https://example.com/2", checked_at: "2026-12-26" },
    { name: "過ぎた", agency: "a", target: "t", summary: "s", deadline: "2026-12-01", url: "https://example.com/3", checked_at: "2026-12-26" },
    { name: "なし", agency: "a", target: "t", summary: "s", deadline: "", url: "https://example.com/4", checked_at: "2026-12-26" },
  ],
  { now: new Date("2026-12-27T00:00:00+09:00") },
);
assert.equal(wItems.length, 1);
assert.equal(wItems[0].name, "近い");
console.log("widget items: OK");

console.log("ALL TESTS PASSED");
