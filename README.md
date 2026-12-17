# .github.io

## 記事を追加する

`_articles/hello.md` のように Markdown を1ファイル追加します。ファイル名が記事の URL になり、この例では `/articles/hello/` に本文が表示されます。

```markdown
---
title: "記事のタイトル"
description: "一覧に表示する概要"
published_on: "2026-12-09"
---

## はじめに

ここに本文を書きます。
```

日付が未定なら `published_on` を空欄にできます。Jekyll が記事ページと記事一覧用の `articles/index.json` を生成します。

## ローカルでプレビューする

最初に Ruby と Bundler を使って依存関係をインストールします。

```sh
bundle config set --local path vendor/bundle
bundle install
make preview
```

`make preview` はサイトをビルドしてブラウザを開きます。プレビュー中に Markdown を保存すると、Jekyll がサイトを再生成します。
サーバーを起動せずに生成を確認するには `make build` を実行します。出力先は `_site/` です。
ポート8000を使用中なら、`make preview PORT=8001` のように空いているポートを指定できます。

## Multi-Stock Charts

`make serve` で起動し、[Products](http://127.0.0.1:8000/products/) から [Multi-Stock Charts](http://127.0.0.1:8000/products/multi-chart/) を開きます。
個人向け・非商用の静的アプリです。ES Modules と JSON を使うため、ローカルでも HTTP で配信します。

```sh
make test
make build
make serve
```

- `make test` は `node --test tests/*.test.mjs` を実行します。外部通信や npm パッケージのインストールは不要です。従来のブラウザを開くプレビューは `make preview` で使えます。
- アプリ単体は `python3 -m http.server 8011 --bind 127.0.0.1 --directory products/multi-chart` と [ルートURL](http://127.0.0.1:8011/) で確認できます。
- 動作確認に使った環境は Node.js 26.13.1、Python 3.15.2、Ruby 3.3.14、Bundler 4.1.0、Jekyll 3.10.0、Chrome 159.0.8154.60、Playwright Core 1.66.0 の WebKit 27.2 です。[確認項目と結果](tests/multi-chart.md)を参照してください。

### 操作と保存

銘柄の追加には次の方法があります。

- **名前から探す**　`/` で上部の検索欄に移動します。同梱の入力候補を会社名、別名、コードで検索できます。例えば `Anthropic`、`アンソロピック`、`ANT` で `NASDAQ:ANT` が見つかります。同じティッカーが複数の市場にある場合は矢印キーかクリックで市場を選びます。
- **TradingViewで検索**　上部のボタンで検索用チャートを開き、左上の虫眼鏡から「株式」に絞って検索します。候補を選び、下に表示された取引所付きコードと日足を確認して「この銘柄を追加」を押します。一覧にない銘柄も独立したチャートとして追加できます。「閉じる」なら元の配置と保存内容を維持します。
- **取引所付きコードを直接入力**　コードが分かる場合や公式検索の結果が反映されない場合は、上部の検索欄に `NASDAQ:COIN` のように入力できます。未確認の銘柄は「表示を試す」で日足を確認し、追加を確定します。

TradingView の検索結果には、埋め込み制限のある銘柄も含まれます。取引所付きコードの形式だけでは、銘柄の存在や日足の表示可否は確認できません。
「表示不可」の理由と利用可能な外部リンクは検索時に表示します。別市場の株式や預託証券への自動置換は行いません。

最大16枚を選択順に並べます。見出しの拡大ボタンかダブルクリックで1枚を拡大し、「戻す」か Esc で復帰します。
チャートの「…」から個別の再試行、外部表示、表示不可の報告ができます。報告はそのページを開いている間だけ有効で、「再確認」で取り消せます。

アプリで選択した取引所付きIDと順序を、追加・削除のたびに `localStorage` の `multi-chart:v1:<アプリのディレクトリパス>` に保存します。
[共有URLの例](http://127.0.0.1:8000/products/multi-chart/?symbols=NASDAQ:NVDA,TSX:SHOP,XETR:SAP,SZSE:000001)を開くだけでは保存内容は変わりません。最初の追加・削除で現在の組み合わせを保存し、URLから `symbols` を除去します。
入力候補にない取引所付きIDも保存・共有できます。銘柄一覧の取得に失敗したら入力候補を基本32銘柄に切り替えます。基本データだけで保存済みの銘柄情報を取得できない間は元の保存内容を保護します。再読み込みでタブ内だけの変更は失われます。

### チャートと配信設定

上部の検索欄は同梱データと表示中のコードを使います。初めて「TradingViewで検索」を開くとき、またはチャートの表示・試行時に [TradingView Advanced Real-Time Chart](https://www.tradingview.com/widget-docs/widgets/charts/advanced-chart/) の日本語モジュールを取得します。公式検索と各チャートは外部サービスに接続します。初期表示は日足ローソク足です。
検索用チャートだけで銘柄変更を有効にし、Web コンポーネントの `symbol` 属性に反映されたコードを読み取ります。ウィジェット内部の画面や非公開APIにはアクセスしません。
株価をアプリ側で抽出・保存・再配信する処理はありません。提供元のロゴと帰属リンクは残してください。[ウィジェットのデータに関するFAQ](https://www.tradingview.com/widget-docs/faq/data/)と[利用条件](https://www.tradingview.com/policies/)も確認してください。

| 市場と商品 | アプリの配信設定 |
|---|---|
| NASDAQ、NYSE、TSX、ASX の株式、NYSE の ADR | 遅延 |
| XETR、SSE、SZSE の株式 | 取引終了後更新 |
| TSE の株式 | 埋め込み無効。確認済みのリンクがあれば外部表示 |

入力候補にないコードは、配信制限や市場の無効設定を確認したうえで試行できます。銘柄情報がない場合は商品区分や通貨を推定せず、配信頻度は不明と表示します。

以下のファイルは `products/multi-chart/` からの相対パスです。

1. `data/markets.json` は `marketId` と `assetType` の組ごとに追加します。[配信市場一覧](https://www.tradingview.com/widget-docs/markets/)で株式や ADR の配信対象、更新頻度を確認し、出典と確認日を更新します。指数や先物だけの市場では株式を有効にしません。
2. 公開前と配信条件の変更時に公式設定画面で取引所、銘柄、会社名を照合し、日足を目視します。`data/availability.json` に `provider`、`interval`、`checkedAt`、`method` を含む日付別の記録を追記します。正しいローソク足を確認した `providerSymbol` は `verified`、明示的な制限は `restricted`、要再確認は `needsReview` の配列に入れます。
3. 同じ提供元・シンボル・時間足の最新日を採用し、同日の矛盾は保留します。通信エラーや要素登録、フレームの読み込みだけで判定を変更しません。確認後に `js/seed.js` の `fallbackEvidence` も同じ内容に更新し、`make test` で照合します。

### 入力候補の銘柄一覧を更新する

開発時に取得したファイルをリポジトリ外に保存し、ルートから実行します。各オプションは単独・併用・複数回指定が可能です。

```sh
node tools/build-symbols.mjs --sec ../company_tickers_exchange.json --listings ../listings.csv
node tools/build-symbols.mjs --wikidata ../tse.json --wikidata ../world.json
make test
git diff -- products/multi-chart/data/symbols.json
```

出力先は `products/multi-chart/data/symbols.json` です。入力のない市場と既存IDを維持し、同じIDでは基本32件、手動CSV、Wikidata、SECの順に優先します。基本データの変更は `js/seed.js` を編集し、引数なしで再生成できます。
削除は自動で行いません。上場廃止や名称・コード変更は出典と照合して差分を確認してください。入力が破損した場合は書き換え前に停止します。除外・衝突の件数と市場別の変更数を標準出力で確認できます。

- **SEC**　[取引所付き一覧](https://www.sec.gov/files/company_tickers_exchange.json)の `fields` と `data` から Nasdaq・NYSE を変換します。[取得方法](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data)を確認してください。初版では直接取得が HTTP 403 だったため、参照できた先頭330行を `--partial-sec` 付きで取り込みました。全件取得できたら通常の `--sec` で統合します。SEC の銘柄一覧には証券種別の列がないため、ADR や種類株の対応は別途照合し手動CSVで補正してください。
- **Wikidata**　[CC0の構造化データ](https://www.wikidata.org/wiki/Wikidata:Data_access)を[クエリサービス](https://query.wikidata.org/)から SPARQL Results JSON で保存します。下の例は東証です。`VALUES` の組を入れ替えれば別市場を取得できます。上場取引所とコードは同じステートメントから選び、非推奨と終了済みを除きます。上場終了日などの情報が欠落している場合があります。
- **手動CSV**　UTF-8 でヘッダーを付け、別名はセル内で `;` 区切りにします。コードは文字列のまま扱います。提供元との対応が曖昧な場合は `providerSymbol` を空欄にします。`externalUrl` には同一シンボルの確認済み TradingView HTTPS リンクだけを入れます。

```csv
marketId,ticker,name,aliases,assetType,currency,providerSymbol,externalUrl
SZSE,000001,平安銀行,平安银行;Ping An Bank,stock,CNY,SZSE:000001,https://www.tradingview.com/symbols/SZSE-000001/
```

```sparql
SELECT ?marketId ?ticker ?nameJa ?nameEn WHERE {
  VALUES (?exchange ?marketId) { (wd:Q217475 "TSE") }
  ?company p:P414 ?listing .
  ?listing ps:P414 ?exchange ; pq:P249 ?ticker ; wikibase:rank ?rank .
  FILTER(?rank != wikibase:DeprecatedRank)
  FILTER NOT EXISTS { ?listing pq:P582 ?end . FILTER (?end <= NOW()) }
  OPTIONAL { ?company rdfs:label ?nameJa . FILTER (LANG(?nameJa) = "ja") }
  OPTIONAL { ?company rdfs:label ?nameEn . FILTER (LANG(?nameEn) = "en") }
}
```

他市場の指定例は `(wd:Q818723 "TSX")`、`(wd:Q732670 "ASX")`、`(wd:Q819468 "XETR")`、`(wd:Q739514 "SSE")`、`(wd:Q517750 "SZSE")` です。
収録範囲は全上場銘柄を網羅していません。追加するデータの再配布条件を確認してください。[JPXの利用条件](https://www.jpx.co.jp/term-of-use/index.html)に基づき、JPX の一覧を無許可で転載する運用は行いません。

### GitHub Pages への配置

このリポジトリの既存の Jekyll 公開元を維持します。サイト全体を `make build` し、`_site/products/multi-chart/` に HTML、CSS、JS、JSON が揃うことを確認します。`_config.yml` で変換ツールとテストは生成対象から除外しています。
公開するときは通常のサイト更新と同じ手順で[現在の公開元](https://docs.github.com/ja/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)に反映します。
配信後は Products からの遷移、サブパスへの直接アクセス、共有クエリ付き再読み込み、相対パスの取得、実チャートと帰属表示を確認してください。秘密鍵や取得元ファイルは配置しません。
