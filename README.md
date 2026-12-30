# subsidy-mcp（補助金の締切監視（日本））

Glama掲載: [https://glama.ai/mcp/connectors/io.github.yukishibue-bot/subsidy-mcp](https://glama.ai/mcp/connectors/io.github.yukishibue-bot/subsidy-mcp)（ブラウザ上のInspectorでそのまま試せます）

補助金・助成金の公募は数が多く、締切を見落としがちです。subsidy-mcp は、日本の公募を検索して締切の近いものを返し、法人ごとの公的な実績も照会できます。キーなしで1日10回、GitHubで無料キーを取ると月100回まで使えます。

提供: Studio Nova

## ツール

| ツール | 内容 |
|---|---|
| `search_subsidies` | 公募データセットをキーワードで横断検索。締切・出典URLつきで返す |
| `check_deadlines` | 指定日数以内に締切を迎える公募を近い順に返す |
| `lookup_company_subsidies` | 法人番号で、その法人の補助金実績（gBizINFO）を返す |

## 接続方法

MCPエンドポイント: `https://subsidy-mcp.vercel.app/mcp`（Streamable HTTP）

Claude Desktop / Cursor / Cline などのMCPクライアントの設定に、次の形で登録してください。

```json
{
  "mcpServers": {
    "subsidy-mcp": {
      "url": "https://subsidy-mcp.vercel.app/mcp"
    }
  }
}
```

無料キーを使う場合は、リクエストヘッダーに `Authorization: Bearer <キー>` を付けてください。キーの発行はこちら（3サーバー共通）: https://payroll-mcp.vercel.app/keys

## 締切カレンダー（.ics）

締切のある公募は、カレンダーアプリで購読できます（GoogleカレンダーやOutlookの「URLで追加」に貼るだけです）。公募データの更新は自動で反映されます。

- すべて: https://subsidy-mcp.vercel.app/calendar.ics
- 地域別（例）: https://subsidy-mcp.vercel.app/calendar.ics?region=東京都
- 業種別（例）: https://subsidy-mcp.vercel.app/calendar.ics?industry=飲食

いまの公募データは全国対象のみのため、地域で絞っても全国分はすべて入ります。業種は公募の本文にその語が含まれるものだけに絞ります。

## 無料Webツール

所在地と業種を入れるだけで、今月締切の公募が出る無料Webツール: https://subsidy-mcp.vercel.app/tool
無料キーを入れると、入れた条件が監視リストに登録され、その条件の締切カレンダー（購読URL）が返ります。

## 埋め込みウィジェット

パートナーサイト向けに、締切情報をそのまま貼れるウィジェットがあります。貼るのは1行だけで、更新は自動です。

```html
<script src="https://subsidy-mcp.vercel.app/widget.js" async></script>
```

地域・業種の絞り込みは `data-region` / `data-industry` で指定します。表示見本: https://subsidy-mcp.vercel.app/sample （架空の税理士事務所のページ）

## 使い方の例

プロンプト例: 「デジタル化の補助金で、締切が近いものを教えて」

`search_subsidies` が該当する公募を、締切と公式ページへのリンクつきで返します。

## データの持ち方

- 公募データセット（`data/programs.json`）: 公式の公募ページで確認した項目だけを、出典URLと確認日つきで保持します。推測や未確認の締切は載せません。
- 補助金実績: gBizINFO のAPIから照会の都度取得します（利用できます）。トークンは環境変数 `GBIZINFO_TOKEN` でのみ渡します。

## 出典

- 中小企業庁などの公募公式ページ（データセットの確認日つき）、経済産業省 gBizINFO

## 使わないほうがよい場面

- 申請書の作成や採択の見込みの判断（申請支援の専門家に確認してください）

## 関連ツール

- [houjin-fact-mcp](https://houjin-fact-mcp.vercel.app/)（取引先の確認）: 取引先が実在するか、公的な実績があるかを公式データで照合します
- [payroll-mcp](https://payroll-mcp.vercel.app/)（給与・社会保険の確定計算）: 源泉所得税と社会保険料を確定計算します

## 開発

```bash
npm test   # ローカルテスト（実APIには接続しません）
```

## ライセンス

MIT License（[LICENSE](LICENSE) 参照）
