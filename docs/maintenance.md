# Technical Notes の更新・運用手順

特に指定がない限り、コマンドはリポジトリのルートで実行します。

## 記事を追加する

`_articles/hello.md` のように Markdown を1ファイル追加します。ファイル名が記事の URL になり、この例では `/articles/hello/` に本文が表示されます。

```markdown
---
title: "記事のタイトル"
description: "記事の内容と、読者が学べることをまとめた説明文"
published_on: "2026-12-09"
---

## はじめに

ここに本文を書きます。
```

公開日は `"YYYY-MM-DD"` の形式にそろえます。日付が未定なら `published_on` を空欄にできます。Jekyll が記事ページと[記事一覧](../articles/index.html)を生成し、公開日の新しい順にリンクを並べます。既存の `articles/index.json` も引き続き出力します。著者を明記する場合は `author` に表示名を指定すると、記事と構造化データの両方に反映されます。

## ページを追加する

新しい HTML や Markdown のページには、ファイルの先頭に `---` で囲んだフロントマターを置き、続けて本文を書きます。例えば `others/example/index.html` は次のように作成できます。

```html
---
title: "ページのタイトル"
description: "このページで何ができるのかを具体的に説明します。"
lang: ja
---
<main>
    <h1>ページのタイトル</h1>
</main>
```

[`_config.yml`](../_config.yml) の既定値によって [共通レイアウト](../_layouts/default.html) が適用されます。記事も [記事レイアウト](../_layouts/article.html) を通して共通レイアウトを使います。新しいレイアウトにも `layout: default` を指定してください。各ページに `<head>` や計測タグを書く必要はありません。フロントマターのない HTML は Jekyll がそのままコピーするため、`make build` のタグ検査で検出します。

通常は `assets/css/common.css` が読み込まれます。独自の CSS を使う場合は、フロントマターに `stylesheets: [./styles.css]` のように出力ページからの相対パスを指定します。ページ内にアクセス解析の説明を置くときは `inline_privacy: true` を指定し、表示場所に `{% include analytics-notice.html %}` を追加します。JSON など HTML 以外のファイルを Liquid で生成する場合は `layout: null` を指定します。

### 検索結果とSNSでの表示

[`_includes/seo.html`](../_includes/seo.html) が `title` にサイト名を付け、`description` をページの説明に使います。ページごとに内容の分かる固有のタイトルと説明を書いてください。記事の原題を残して題材や比較対象を補いたいときは、フロントマターの `seo_title` で `<title>` と共有用のタイトルを指定できます。記事の見出し、一覧、パンくず、構造化データの `headline` には原題を使います。内部リンクは `/others/` のように、ディレクトリの末尾に `/` を付けます。

- 正規URL、OGP、Xのカード、[構造化データ](../_includes/structured-data.html)は共通レイアウトから出力します。サイトを移転する場合は [`_config.yml`](../_config.yml) の `url` を更新します。
- [XML版](../sitemap.xml)と[テキスト版](../sitemap.txt)のサイトマップには、HTMLページと記事の正規URLが自動で入ります。テキスト版は1行に1件のURLを出力します。検索結果に載せたくない公開ページに `noindex: true` を設定すると、検索除外用のメタタグが付き、両方のサイトマップから外れます。URLを知っている人は引き続き閲覧できます。
- 共有画像は[サイト共通のPNG](../assets/images/social/technical-notes.png)を使います。個別に指定する場合は `social_image` に `/assets/images/social/language-quiz.png` のようなサイト内のパス、`social_image_alt` に画像の説明を書きます。全画像を再生成するには、診断のブラウザテストと同じChromeとPlaywright Coreで `node tools/render-social-cards.mjs "$quiz_tools/node_modules/playwright-core/index.mjs"` を実行し、更新したPNGをコミットします。末尾に `audiobook-quiz` を付けるとオーディオブック診断だけを生成できます。
- `make build` は生成したHTMLの正規URL、メタデータ、共有画像、JSON-LD、主要な内部リンク、サイトマップと `robots.txt` の整合性を検査します。

### Google Search Console

1. [Search Console](https://search.google.com/search-console/) で `https://y0under.github.io/` のURLプレフィックスプロパティを選択します。未登録なら追加します。
2. [所有権の確認](https://support.google.com/webmasters/answer/9008080?hl=ja)で「HTML ファイル」を選び、[公開先の確認ファイル](https://y0under.github.io/google877a02535384491b.html)をログインなしで開けることを確認してから「確認」を押します。確認後もリポジトリ直下のファイルを残してください。フロントマターは付けず、Googleが発行したファイル名と内容を維持します。`make build` で出力内容を検査します。
3. 公開後に [sitemap.xml](https://y0under.github.io/sitemap.xml) が開けることを確認し、[サイトマップ レポート](https://support.google.com/webmasters/answer/7451001?hl=ja)から送信します。
4. 並行して検証する場合は、XML版の登録を残したまま [sitemap.txt](https://y0under.github.io/sitemap.txt) の内容を確認し、「新しいサイトマップの追加」から `sitemap.txt` を送信します。`robots.txt` 経由で検出されただけのサイトマップはレポートに表示されません。両方の「ステータス」「最終読み込み日時」「検出されたページ数」を比較し、各ページの登録状況は[URL検査](https://support.google.com/webmasters/answer/9012289?hl=ja)で確認します。

別の所有者が「HTML タグ」方式を使う場合は、Googleが発行したタグの `content` の値を `_config.yml` の `google_site_verification` に指定すると、本番のトップページに確認タグが出力されます。

### Google タグ マネージャー

コンテナ ID は [`_config.yml`](../_config.yml) の `gtm_id` で管理します。[`_includes/analytics.html`](../_includes/analytics.html) は `JEKYLL_ENV=production` のビルド時だけ、各ページの `<head>` に [GTM のタグ](https://support.google.com/tagmanager/answer/14847097?hl=ja) を出力します。通常の `make preview` と `make serve` では読み込みません。`make build` は開発用と本番用の両方の HTML を検査し、もう一方の環境の出力には一時ディレクトリを使います。

GTM 管理画面で [Google アナリティクスの送信先とトリガー](https://support.google.com/tagmanager/answer/9442095?hl=ja) を設定して公開します。プログラミング言語診断の回答や結果はデータレイヤーに送りません。オーディオブック診断の独自イベントも初期状態では無効です。チャートの共有に使う `symbols` と `tvwidgetsymbol` は、計測用のページ URL と参照元 URL から取り除きます。追加のタグや自動計測での取り扱いも管理画面で確認してください。GA4 側でも [クエリパラメータのデータ除去](https://support.google.com/analytics/answer/13544947?hl=ja) を設定できます。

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

## 次に読む本診断

`make serve` で[診断](http://127.0.0.1:8000/book-quiz/)と[100冊の本棚](http://127.0.0.1:8000/book-quiz/books/)を開けます。診断中は本棚と説明をダイアログで開き、閉じると元の問いに戻ります。本棚には Jekyll が全作品の書名・著者・紹介文を出力するため、JavaScript を無効にしても閲覧できます。

### 選書と設定の更新

- [設問と配点](../_data/book_quiz/questions.json)の `questions` は表示順に16問、各4択です。前半10問では各選択肢の `genres` に5つのジャンル記号を書き、毎問 A〜T を1回ずつ使います。`hint` は回答と一致したときの短い手がかりです。
- [書籍台帳](../_data/book_quiz/catalog.json)の `genres[].books` に各ジャンル5冊を置きます。`title`、`author`、`description` が本棚と結果の共通原稿です。`profile` は問11〜16の選択肢番号をつないだ6桁の文字列です。`notes` には、このうち作品の特徴を説明しやすい2問の番号と読みどころを書きます。例えば D03 の問13は「味の想像がつかない一粒」と「予想を裏切る最後のひとひねり」の組み合わせです。
- [採点処理](../book-quiz/recommend.mjs)は一致ごとに1点を加え、ジャンルごとの最高得点の作品から上位3冊を選びます。並べ替えや書名の修正で、作品の `id` と同点順に使う初版の `key` を変えないでください。選択肢の意味や順番、配点を変えるときは設問ファイルの `version` を上げます。紹介文やリンクだけの修正では版を維持します。
- [保存処理](../book-quiz/storage.mjs)は `localStorage` の `book-quiz:` に設置先のパスを付けたキーに、版・回答・位置・既読の作品IDを保存します。「診断について」の「途中でやめたら？　回答を消すには？」から削除できます。回答や既読をURL、共有文、独自の計測イベントに含めません。

### 書籍ごとのAmazonアソシエイト広告

診断結果と本棚の作品詳細に「Amazonで見る」を表示します。アソシエイトの開示文は「診断について」を押して開くダイアログにのみ表示します。サイト共通の紹介ID `ynattu003-22` を使います。広告は採点に使わず、共有文にもリンクを入れません。

2027年1月1日に全100冊について、ブクログの書誌と各ページの「Amazon詳細ページへ」のリンク先を照合しました。確認元は `https://booklog.jp/item/1/{ASIN}` です。例えば[『ボッコちゃん』の書誌](https://booklog.jp/item/1/4101098018)で確認できます。B01 の表示名は選んだ[中公文庫『高慢と偏見』](https://www.chuko.co.jp/bunko/2017/12/206506.html)に合わせました。初版の `key` は維持しています。Amazon 商品ページでの在庫や販売状況は確認していません。

更新時は[書籍台帳](../_data/book_quiz/catalog.json)で、書名・著者・版・巻と商品リンクを照合した本に `asin` と `verifiedOn`（YYYY-MM-DD）を記載します。任意の `manualUrl` も[共通の検査](../others/language-quiz/js/amazon.js)を通った場合だけ使います。個別の掲載を取り下げるにはこの3項目を `null` に、全件を止めるには `amazon.enabled` を `false` にします。`node tools/check-book-quiz.mjs` でリンクの表示対象数と設定の不備、ASINの重複を確認できます。

### 画像と検索表示

[透過PNGの原画](../book-quiz/_artwork/reading.png)はビルド対象外です。配信用の画像を作り直すには `cwebp -q 89 -m 6 book-quiz/_artwork/reading.png -o book-quiz/reading.webp` を実行します。下記のブラウザテストと同じ環境で `node tools/render-social-cards.mjs "$quiz_tools/node_modules/playwright-core/index.mjs" book-quiz` を実行すると、[共有用PNG](../assets/images/social/book-quiz.png)だけを再生成できます。

[診断ページ](../book-quiz/index.html)と[本棚](../book-quiz/books/index.html)のフロントマターでタイトル・説明・共有画像を管理します。トップと Others から診断へ、診断から本棚へリンクしています。`make build` で正規URL、共有画像、WebApplication、パンくず、本棚の全100冊、内部リンク、両サイトマップを検査します。

### 確認方法と初版の結果

```sh
make test
node tools/check-book-quiz.mjs
make build
quiz_tools=$(mktemp -d)
npm install --prefix "$quiz_tools" --no-audit --no-fund playwright-core@1.66.0
node tests/book-quiz.browser.mjs "$quiz_tools/node_modules/playwright-core/index.mjs"
```

- [単体テスト](../tests/book-quiz.test.mjs)で全100冊がそれぞれ単独16点で首位になり、台帳を逆順にしても結果が一致することを確認しました。[50万回の試算](../tools/check-book-quiz.mjs)は仕様書付録Cの全20ジャンルの首位回数と一致しました。割合は4.835〜5.261％、作品ごとの首位回数は3,436〜6,961回です。試算は採点の偏りを点検するために使います。
- [ブラウザテスト](../tests/book-quiz.browser.mjs)では Chrome で開発用の生成物をサブディレクトリに配置し、外部通信を遮断します。幅320・375・390・768・1280pxで初回画面と第1問を確認しました。途中再開、選び直し、既読解除、全冊既読、コピー、保存不可、破損したデータ、JavaScript 無効時の本棚も検証しています。
- 公開前には実機での操作性と、実際の読者が選びにくい問いや推薦に納得した理由を確認します。公開後のインデックス状況は Search Console で確認できます。

## スーツケースの容量計算と機内持ち込みの確認

`make serve` で[選定ツール](http://127.0.0.1:8000/others/suitcase-selector/)を開けます。行きと帰りの容量、手持ちとの差、国内線の外寸と重量を個別に確認できます。`node tools/check-suitcase.mjs` で商品の仕様・機内規定・広告リンクの設定と確認期限を検査します。[検証結果と更新手順](../others/suitcase-selector/README.md)にデータの出典、ブラウザテスト、広告と独自イベントの有効化手順をまとめています。

## 移動時間で選ぶオーディオブック診断

[診断ページ](../others/audiobook-quiz/index.html)は `make serve` で[ローカル表示](http://127.0.0.1:8000/others/audiobook-quiz/)できます。片道は1区間、往復は2区間、1週間は5日分の10区間として、毎回降りる準備の時間を引きます。「指定しない」は期限を設けず、往復換算で1日以内、2〜5日、6日以上から候補を選びます。気分の一致を優先し、足りない枠を他の候補で補います。

### 作品の更新と確認

1. [config.json](../others/audiobook-quiz/config.json) の `books` に朗読版ごとに1件追加します。Audibleの日本語版で書名、著者、朗読者、全編の等速再生時間（分）、配信状況を照合します。`detailUrl` はパラメータのない個別URL、`id` は末尾のASINです。同じ作品の異なる朗読版には同じ `workId` を使います。
2. [recommend.mjs](../others/audiobook-quiz/recommend.mjs) の `genres` と `moods` から `any` を除いて分類し、自分の言葉で短い紹介文を付けます。予約中・配信終了・未確認の版は `enabled: false` とし、配信を確認できたら有効にします。個別の確認日は `checkedOn` に記録し、全件を確認したときだけ `catalogCheckedOn` を更新します。
3. `make test` で重複・所要時間・順位を、`make build` で生成結果を確認します。作品や `defaults` の変更時は入力例と [テストの期待値](../tests/audiobook-quiz.test.mjs) も確認します。ブラウザ検証には言語診断と同じPlaywright Coreで `node tests/audiobook-quiz.browser.mjs "$quiz_tools/node_modules/playwright-core/index.mjs"` を実行します。WebKitを導入済みなら末尾に `webkit` を追加して実行できます。
4. トップページのNotesの日付を公開日に合わせます。公開後は[正規URL](https://y0under.github.io/others/audiobook-quiz/)のHTTP 200、クロール可否、サイトマップ、Search ConsoleのURL検査を確認します。iPhoneとAndroidで共有シートや画像の保存も確認します。

### 書籍ごとのAmazonアソシエイト広告

`make audiobook-affiliate` を実行して[手元の設定画面](http://127.0.0.1:8791/)を開きます。Node.jsで動作し、追加パッケージは不要です。終了は Ctrl+C です。ポートを変える場合は `make audiobook-affiliate AFFILIATE_PORT=8792` のように指定します。設定画面はGitHub Pagesの公開対象外です。

1. [GitHub Pagesの利用制限](https://docs.github.com/ja/pages/getting-started-with-github-pages/github-pages-limits)、[Amazonの運営規約](https://affiliate.amazon.co.jp/help/operating/agreement)、登録サイトと[商品リンクの作り方](https://affiliate.amazon.co.jp/help/node/topic/GP38PJ6EUR6PFBEC)を確認します。
2. 書名・著者・朗読者・ASINで絞り込みます。書名からAudibleのページ、「商品を確認」から紹介タグのないAmazonのページを開けます。同じ朗読版でも両者のIDが異なることがあるため、朗読者と再生時間を照合します。
3. 保存済みの紹介タグが1種類のときは、Amazonの商品ASIN（10文字）かタグなし商品URLを入力すると `https://www.amazon.co.jp/dp/{ASIN}/ref=nosim?tag={アソシエイトID}` の形式に変換します。完成済みの広告URLと短縮URL（`amzn.to` または `amzn.asia/d/`）はそのまま保存します。短縮URLの遷移先と紹介タグは自分で確認してください。URLは公開されます。秘密鍵やトークンは入力しないでください。
4. 保存ボタンを押すと、絞り込みで非表示の変更もまとめて手元の [config.json](../others/audiobook-quiz/config.json) の `bookAffiliateUrls` に版IDごとに保存されます。広告を外す場合はその行を空欄にして保存します。作品を削除するときも先にその版の広告を外してください。
5. `make test` と `make build` を実行し、診断結果を確認してから通常の手順で公開します。広告を設定した作品には「PR」とAmazonへのリンクが表示され、開示文には `_config.yml` の `publisher` を使います。空欄や不正なURLの場合は従来のAudibleリンクが表示されます。掲載停止中の版は広告URLを保存しても診断結果に出ません。

書籍ごとの広告は推薦順位や共有内容に影響しません。会員紹介用の `affiliate.enabled` は書籍の広告とは独立しており、初期状態は無効です。

設定画面のブラウザテストは `node tests/audiobook-affiliate.browser.mjs "$quiz_tools/node_modules/playwright-core/index.mjs"` で実行できます。保存先には一時ファイルを使います。

### 任意の計測

- GA4と同意管理を設定済みの場合だけ、計測許可中に `window.audioQuizAnalyticsAllowed` を `true` にし、拒否・撤回時は `false` にします。既存のGTMで `audio_quiz_result`、`audio_book_click`、`audio_signup_click`、`audio_share_action` を扱えます。自動計測との重複、外部リンクのURLや紹介タグが送信されていないかを点検します。
- `audio_quiz_result` の `ad_shown` は結果に広告が含まれるかを示します。`audio_book_click` の `sponsored` はクリックした作品に広告URLが設定されているかを示します。確定紹介料はAmazonのレポートで確認します。

## Multi-Stock Charts

`make serve` で起動し、[Products](http://127.0.0.1:8000/products/) から [Multi-Stock Charts](http://127.0.0.1:8000/products/multi-chart/) を開きます。
個人向け・非商用の静的アプリです。ES Modules と JSON を使うため、ローカルでも HTTP で配信します。

```sh
make test
make build
make serve
```

- `make test` は `node --test tests/*.test.mjs` を実行します。外部通信や npm パッケージのインストールは不要です。従来のブラウザを開くプレビューは `make preview` で使えます。
- アプリ単体は `make build` 後に `python3 -m http.server 8011 --bind 127.0.0.1 --directory _site/products/multi-chart` と [ルートURL](http://127.0.0.1:8011/) で確認できます。
- 動作確認に使った環境は Node.js 26.13.1、Python 3.15.2、Ruby 3.3.14、Bundler 4.1.0、Jekyll 3.10.0、Chrome 159.0.8154.60、Playwright Core 1.66.0 の WebKit 27.2 です。[確認項目と結果](../tests/multi-chart.md)を参照してください。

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

## プログラミング言語診断（簡易版10問・通常版100問）

[診断本体](../others/language-quiz/index.html) は `others/language-quiz/` にあります。Others とトップページの更新情報から開けます。既存の Jekyll の公開元とビルド方法を使います。

簡易版は10問目の回答後に候補と短い理由を表示します。通常版は全10章の回答を見直してから、詳しい理由、注意点、週末の制作課題を表示します。どちらも同じ[採点処理](../others/language-quiz/js/score.js)とプロフィールを使います。両方の結果で、第一候補が同じなら学習本3冊と読む順番も同じです。Amazonリンクと広告の開示には共通の設定を使います。

### 起動と検証

リポジトリのルートで実行します。通常のデータ検証と単体テストには Node.js だけを使います。

```sh
node tools/check-language-quiz.mjs
make test
make build
make serve
```

[診断を開く](http://127.0.0.1:8000/others/language-quiz/)。`make build` 後に `python3 -m http.server 8000 --bind 127.0.0.1 --directory _site` でも同じ URL から開けます。

ブラウザテストは `make build` 後に Google Chrome と Playwright Core で実行します。次の例では実行用のパッケージを一時ディレクトリに入れます。アプリの配信には不要です。

```sh
quiz_tools=$(mktemp -d)
npm install --prefix "$quiz_tools" --no-audit --no-fund playwright-core@1.66.0
node tests/language-quiz.browser.mjs "$quiz_tools/node_modules/playwright-core/index.mjs"
```

`_site/` のファイルをブラウザ内でサブパスに割り当てるため、テスト用のサーバー起動は不要です。架空の広告設定は公開対象外の `tests/` 内だけで使い、外部通信があればテストが失敗します。[13通りの回答例、採点の根拠と検証記録](../tests/language-quiz.md) を参照してください。

### 簡易版の設問を入れ替える

1. [quick.json](../others/language-quiz/data/quick.json) の `questionIds` に、[questions.json](../others/language-quiz/data/questions.json) にある異なる10件のIDを出題順に並べます。前半は作りたいものから7問、後半は作業の好みから3問です。観点が重ならないように選びます。設問文・補足・章・採点軸・方向は元データから読み込みます。
2. 選択や順序を変えたら `quick.json` の `version` を上げます。簡易版の変更だけなら通常版の設問版・採点版は据え置きます。既存の簡易版データと版が合わない場合は、再開できないことを案内します。
3. [簡易版の採点例](../tests/language-quiz-quick.test.mjs) と[ブラウザテスト](../tests/language-quiz.browser.mjs)の対象ID・遷移先を見直し、上記の検証を実行します。簡易版だけの読込・検証エラーなら、通常版を利用しながら「再試行」で設定を再取得できます。

### 通常版への引き継ぎ

開始画面の「通常版を始める」は100問を直接開始します。10問を引き継ぐときは簡易結果のボタンを使います。

| 通常版の保存分 | 簡易結果からの操作 |
|---|---|
| 0件 | 「通常版に進む」で10件を設問IDごとにコピーし、最初の未回答から開始。現在の設定では `q002` から残り90問です。 |
| 1〜99件 | 既存の通常版を再開。簡易回答は追加しません。 |
| 100件 | 保存済みの通常結果を表示します。 |
| 復元不可 | そのまま保持し、明示的にやり直しを確認した場合だけ置き換えます。 |

置き換えは「この10問で通常版をやり直す」で確認後に実行します。別タブで通常版の保存内容が変わると案内を更新します。コピー後は両方を独立して編集できます。回答済みの設問は自動的に飛ばします。通常結果は100件を使って再計算するので、簡易結果から候補が変わることがあります。

### 回答の保存と設定の更新

同じブラウザの `localStorage` に、設問版・採点版・設問ID別の回答・設問位置と履歴・画面・見直し状態・引き継ぎの進み具合を保存します。中立は `0`、わからないは `null` で、どちらも回答済みです。未回答にはキーがありません。

| キーの末尾に診断のディレクトリパスを付けます | 保存内容 |
|---|---|
| `language-quiz:` | 通常版の進捗。以前のキーを維持します。 |
| `language-quiz:quick:` | 簡易版の進捗と簡易版設定の版 |
| `language-quiz:last:` | 最後に開いた版または開始画面。未記録なら従来の通常版を復元します。 |

再読み込みで最後の画面に戻ります。「中断して開始画面へ」で中断し、版ごとに再開できます。保存が使えない環境では、同じタブで再読み込みするまで引き継ぎも動作します。「最初から」は選んだ版だけに適用されます。「保存と回答の消去」から「回答を消去」を選んで確認すると、両方の保存分と最後の画面を消去します。

- [questions.json](../others/language-quiz/data/questions.json) で章、設問、用語の補足を編集します。設問は章順で各10件、1軸5件です。具体的な言語名は結果画面で初めて表示し、設問では作りたいものや作業の好みを尋ねます。回答の意味や設問IDを変えたら `version` を上げます。
- 設問版・採点版がともに1から2に変わるときは、[回答の復元処理](../others/language-quiz/js/state.js) で第86〜90問だけを未回答に戻します。ほかの回答は引き継ぎます。
- [languages.json](../others/language-quiz/data/languages.json) で言語ごとの20軸の適合度、理由、注意点、週末の課題を編集します。配列の先頭が判断材料のない場合の候補で、配列順が同点時の優先順です。採点基準を変えたらこのファイルの `version` を上げます。言語を増やすときはプロフィール、推薦3枠、[テストの回答例](../tests/language-quiz-score.test.mjs) を追加します。
- **書籍と広告の変更は [recommendations.json](../others/language-quiz/data/recommendations.json) だけで行います。** 変更しても設問版・採点版は上げません。書籍を読み込めないときも診断結果と課題は残ります。必須データの読み込みに失敗したらファイルを修復して「再試行」を押してください。復旧のために保存回答を消す必要はありません。

### 簡易版から通常版への移動の計測（任意）

初期状態では独自イベントを送りません。運営者が有効化する場合は既存のGTMで下記のカスタムイベントを設定し、計測への同意がある間だけ `window.languageQuizAnalyticsAllowed = true` とします。拒否・撤回時は `false` に戻します。GPC または Do Not Track が有効な場合は送信しません。診断コードは新しい計測タグを読み込みません。

| イベント名 | 同じ診断で一度だけ記録する時点 |
|---|---|
| `language_quick_result` | 通常版の回答が0件で、初めて簡易結果を表示 |
| `language_quick_continue` | その結果から10件を引き継いで最初の未回答を表示 |
| `language_full_first_answer` | 追加の未回答に初めて回答 |
| `language_full_complete` | その通常版の100問を終え、初めて結果を表示 |

データレイヤーにはイベント名だけを渡します。回答・設問ID・言語名・得点・個人識別子は含めません。通常版への直接入場、既存回答の再開、やり直しは対象外です。記録済みの段階は画面を開き直しても再送しません。

同一期間内で表の順に到達したセッション数を確認します。回答開始率は「追加の1問に回答したセッション数 ÷ 対象の簡易結果を表示したセッション数」です。分母が0件なら算出しません。ボタンを押した段階と回答を始めた段階を分け、後日別セッションで完了した分は別に扱います。書籍欄は簡易版・通常版の両方にあります。上の4イベントだけでは書籍欄の閲覧数は分かりません。

### 書籍を入れ替える

1. 出版社の書誌と目次で書名、版、著者、出版社、ISBN-13、対象読者を人が照合します。版表示がない本は刊行年を記載します。英語の本は言語と難易度を明示します。
2. `books` に書籍IDごとに書誌を格納します。`publisherUrl` には出版社の書誌ページを入れます。目次やISBNの根拠が別ページなら `contentsUrl` や `isbnSourceUrl` も記録できます。同じ本を別言語で使う場合は同じ書籍IDを参照します。版や形式を変更したら、以前の `asin`、`verifiedOn`、`manualUrl` はすべて `null` に戻します。
3. `recommendations` の言語IDごとに `intro`、`practice`、`depth` の順で異なる3作品を指定します。版違い・形式違いの重複がないか目視して、それぞれの推薦理由を `why`、読む時期を `when` に書きます。紹介料、在庫や広告設定は選書と順位に使いません。
4. `node tools/check-language-quiz.mjs` で設問とプロフィールの整合性、書誌、ISBNのチェックディジット、役割順、リンクの形式を検証します。書誌の実在やリンク先の内容は自動検証の対象外です。

### Amazonの商品URLを一覧で確認する

次のコマンドで現在の推薦書籍を1冊1行にした入力用HTMLを作成します。生成したファイルはブラウザで直接開けます。

```sh
node tools/amazon-review.mjs > "$TMPDIR/amazon-review.html"
open "$TMPDIR/amazon-review.html"
```

「Amazonで検索」で書名・版・形式を確認し、商品URLを貼り付けると「あり」が選択されます。見つからなければ「なし」、保留する場合は「未確認」を選びます。入力は同じブラウザの同じファイルで再開できます。「確認結果を保存」で途中の入力も含めて `amazon-review.json` をダウンロードできます。URLの形式に問題がある行は確認日が空になります。

この一覧はローカル作業用です。公開用の `recommendations.json` は自動更新されません。

### 公開と任意のAmazon広告

広告設定は有効で、公開用IDと運営者名を設定済みです。書籍ごとに確認済みのASINと確認日が揃うと広告リンクが表示されます。`node tools/check-language-quiz.mjs` で設定の状態とリンク表示対象の冊数を確認できます。

無料の診断、推薦理由、制作課題、書籍の解説を中心に運営してください。公開前に [GitHub Pages の制限](https://docs.github.com/ja/pages/getting-started-with-github-pages/github-pages-limits) と [GitHub での広告に関する規定](https://docs.github.com/ja/site-policy/acceptable-use-policies/github-acceptable-use-policies#10-github-での広告) を確認します。広告収益や商取引の促進を主目的にする場合は、用途に合うホスティング先を選びます。独自ドメインだけではホストの条件は変わりません。

1. 広告を使う場合、実際の公開URLを Amazon アソシエイト側の登録サイトに反映します。ドメインやパスの変更時も見直してください。[運営規約](https://affiliate.amazon.co.jp/help/operating/agreement) と [申請の審査](https://affiliate.amazon.co.jp/help/node/topic/G7MJTPEP9NC3YKMG) で掲載可否や申請要件を確認します。この診断1ページで審査に通る保証はありません。
2. 運営者やIDを変更するときは一度 `amazon.enabled` を `false` にします。`operatorName` に公開用の運営者名、`associateTag` に発行された公開リンク用IDを入力し、[開示の案内](https://affiliate.amazon.co.jp/help/node/topic/GHQNZAU6669EZS98) とプライバシー表示を確認します。`disclosure` の `{operatorName}` は表示時に置換されます。規約の文言が変わった場合は `js/amazon.js` の検証条件とテストも見直します。公開JSONに秘密鍵や認証情報を置かないでください。
3. 各商品の Amazon.co.jp 商品詳細ページで書名・版・紙か電子かを人が照合します。確認できた本だけ `asin` に半角英大文字と数字で10文字の文字列を、`verifiedOn` に確認日を `YYYY-MM-DD` で入れます。先頭の0を保持し、ISBNからの推測はしません。
4. 通常は `manualUrl` を `null` にして [テキストリンクの形式](https://affiliate.amazon.co.jp/help/node/topic/GP38PJ6EUR6PFBEC) で自動生成します。個別指定にはリンク作成ツールの長い商品URLを使えます。HTTPS、厳密に `www.amazon.co.jp`、認証情報・非標準ポートなし、`dp/` または `gp/product/` 直後のASINが一致し、設定したIDの `tag` が1個のURLに限ります。短縮・転送URLは使えません。手動URLが不正な場合はその本の広告だけが消えます。検証コマンドに書籍IDと原因が出ます。
5. `amazon.enabled` を `true` にして上記の検証・テスト・ビルドを再実行します。ローカルで書籍欄の広告表示、運営者名、リンク先と `rel` 属性を確認します。広告リンクは結果画面の書籍欄だけに表示します。診断の全画面とサイトのトップ、Others、Articles のフッターにも開示文が表示されます。実広告はテストでクリックしません。停止するには `enabled` を `false` に戻します。
