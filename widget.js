// 補助金・締切ウィジェットの埋め込みローダー（Studio Nova）
// 貼り方: 次の1行を、表示したい場所に貼るだけです。
// <script src="https://subsidy-mcp.vercel.app/widget.js" async></script>
// 地域・業種を絞る場合は data-region / data-industry を付けます。
// 例: <script src="https://subsidy-mcp.vercel.app/widget.js" data-region="東京都" data-industry="飲食" async></script>
// 撤去は、この1行を消すだけです。
(function () {
  var script = document.currentScript;
  if (!script) return;
  var region = script.getAttribute("data-region") || "";
  var industry = script.getAttribute("data-industry") || "";
  var src = "https://subsidy-mcp.vercel.app/widget?region=" + encodeURIComponent(region) + "&industry=" + encodeURIComponent(industry);
  var iframe = document.createElement("iframe");
  iframe.src = src;
  iframe.title = "補助金・助成金の締切（提供: Studio Nova）";
  iframe.loading = "lazy";
  iframe.setAttribute("sandbox", "allow-scripts");
  iframe.style.width = "100%";
  iframe.style.maxWidth = "560px";
  iframe.style.height = "430px";
  iframe.style.border = "1px solid #e3e6ea";
  iframe.style.borderRadius = "10px";
  iframe.style.background = "#ffffff";
  script.parentNode.insertBefore(iframe, script.nextSibling);
})();
