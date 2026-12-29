# スーツケース選定ツール

[選定ページ](index.html)は既存の Jekyll サイトの `/others/suitcase-selector/` にあります。計算はブラウザ内で完結します。旅行条件を URL やストレージに保存しません。商品 API、専用サーバー、広告の設定は不要です。

## 起動と検証

Ruby と Bundler は[サイトの手順](../../README.md#ローカルでプレビューする)に沿って準備し、リポジトリのルートで実行します。

```sh
make test
node tools/check-suitcase.mjs
make build
make serve
```

[ローカルで開く](http://127.0.0.1:8000/others/suitcase-selector/)。`make test` には[計算・判定・設定のテスト](../../tests/suitcase-selector.test.mjs)が含まれます。`make build` は本番・開発用の GTM タグの出し分け、正規 URL、SNS メタデータ、WebApplication、パンくず、トップと Others からのリンク、XML とテキストのサイトマップを検査します。

[ブラウザテスト](../../tests/suitcase-selector.browser.mjs)は開発用の `make build` の後、Google Chrome と Playwright Core で実行します。ローカルの生成物をサブパスに割り当て、外部通信を遮断します。テスト用の広告は配信ファイルに含めません。

```sh
quiz_tools=$(mktemp -d)
npm install --prefix "$quiz_tools" playwright-core
node tests/suitcase-selector.browser.mjs "$quiz_tools/node_modules/playwright-core/index.mjs"
```

イラストや共有タイトルを変えたときは `node tools/render-social-cards.mjs "$quiz_tools/node_modules/playwright-core/index.mjs" suitcase-selector` で[共有画像](../../assets/images/social/suitcase-selector.png)を再生成してからビルドします。

## 初版の確認記録

2026年12月29日に[メーカーの仕様と出典](data/products.json)を12型番、[国内線の規定](data/cabin-rules.json)を4区分確認しました。Amazon の発行済みリンクは未登録で、広告と独自イベントは初期状態で無効です。

標準の服、洗濯なし、追加0 L、お土産5 Lの結果です。最後の列は ANA・JAL ともに100席以上、荷物の重量は未入力で、外寸を満たす件数です。100席未満では表の5条件すべてで該当商品はありません。

| 日程 | 行き | 帰り | 容量で選んだ表示順の型番 | 100席以上 |
| --- | ---: | ---: | --- | ---: |
| 1泊2日 | 20 L | 25 L | 06701、05431、09331 | 3件 |
| 2泊3日 | 30 L | 35 L | 09331、09161、06701（拡張） | 3件 |
| 3泊4日 | 35 L | 40 L | 01471、09161（拡張）、01631（拡張） | 1件 |
| 5泊6日 | 50 L | 55 L | 05052、05892 | 0件 |
| 7泊8日 | 70 L | 75 L | 05892（拡張）、05113、01633 | 0件 |

- `make test` と `make build` を実行し、仕様書の C01〜C07、A01〜A07、P01〜P06 と早見表の一致を確認しました。
- Chrome の 320、390、430、1280 px 幅で入力、手持ちの比較、洗濯の変更と復元、対象便の切り替え、候補、条件変更、リセットを確認しました。320 px での文字200%表示、キーボード操作も検査しました。
- 同意なし、JavaScript 無効、設定の再試行、商品未登録・取得失敗、規定の期限切れ、広告の名義・リンク・確認期限、模擬イベントの重複防止を検証しました。既存の言語診断・オーディオブック診断と一覧のブラウザテストも通過しました。

## 計算とデータの更新

[設定](config.json)の `estimate` を[容量計算](estimate.mjs)が使います。固定分と着替え、往復共通の追加分を足し、丸める前の行きにお土産を加えます。行きと帰りをそれぞれ切り上げます。係数は独自の仮定です。変更時は `version` を上げ、初期 HTML の早見表、計算例、FAQ、テストの期待値をまとめて更新します。

1. **商品を追加する**　[data/products.json](data/products.json) にサイズごとに一意の `id`、ブランド、シリーズ、文字列の型番、重量 `emptyG`（整数の g）を登録します。メーカー仕様で[突起を含む総外寸の表記](https://store.ace.jp/shop/pages/help_size.aspx)を照合し、`includesProtrusions` を設定します。各出典の `sourceUrl` にサイズが分かる公式ページを、`checkedOn` に確認した日を記入します。色違いは同じブランドと型番でまとめます。
2. **拡張機能を確認する**　`states` は通常の `closed` を先頭に置き、拡張できる場合は `expanded` を続けます。それぞれの `capacityL`（公称 L）と `outerMm`（高さ・幅・奥行き、整数の mm）をセットで確認します。外寸の積から容量を推定したり、通常の外寸を拡張時に流用したりしません。未確認なら `enabled: false` にします。
3. **規定を更新する**　[ANA国内線](https://www.ana.co.jp/ja/jp/guide/boarding-procedures/baggage/domestic/carry-rule/)と[JAL国内線](https://www.jal.co.jp/jp/ja/dom/baggage/inflight/)で適用会社、機材、各辺と合計の上限、身の回り品込みの重量を確認します。該当の会社・座席数だけを更新し、`maxEdgesMm` は長い順、合計は mm、重量は g で記載します。例外や改定予定で判定を止める場合は対象レコードの `enabled` を `false` にします。
4. **検査する**　[検査コマンド](../../tools/check-suitcase.mjs)は重複 ID、単位、出典、広告の参照先や確認日のエラーで失敗します。基準日は日本時間の当日です。`node tools/check-suitcase.mjs 2027-03-30` のように日付を固定できます。期限切れは ID 付きの警告です。日付だけを自動更新せず、再確認したレコードだけ変更します。

確認日には `YYYY-MM-DD` を使い、欠落、不正な日付、未来の日付は無効です。日本時間の暦日差が `reviewDays` の日数を超えた翌回の判定から対象を外します。商品は180日、規定と広告は90日まで有効です。日数はサイトの再確認間隔です。規定が古い場合は自動判定を停止し、利用者が希望した場合に限り容量だけで候補を示します。商品が古ければその型番を、リンクだけが古ければ広告ボタンだけを除きます。商品を空配列にしても容量と手持ちの比較は動きます。

[選定処理](recommend.mjs)は大きい方の目安から `selection.maxExtraL` までを対象に、通常時を優先して同一型番を1件にまとめます。容量、重量、商品 ID の順に並べ、`selection.maxCards` 件まで表示します。これらの値を変えたときは FAQ と表示件数の検査も更新します。

## 任意の広告と計測

- 広告を使う場合は [Amazon の開示要件](https://affiliate.amazon.co.jp/help/node/topic/GPXFHVYZMTGPUMPE)、[運営規約](https://affiliate.amazon.co.jp/help/operating/agreement)、[プログラムポリシー](https://affiliate.amazon.co.jp/help/operating/policies)、[GitHub Pages の利用制限](https://docs.github.com/ja/pages/getting-started-with-github-pages/github-pages-limits)とサイトの登録状況を確認します。商取引の促進を主目的にする場合は商用利用に適した配信先を選びます。
- `affiliate.enabled` を `false` にしてから、公開用の `operatorName` と発行済みの `trackingId` を設定します。メーカーと Amazon.co.jp の型番、容量、色、拡張条件を照合できた商品だけ、`linksByProductId` の商品 ID をキーに `asin`、`url`、`checkedOn` のオブジェクトを追加します。`https://www.amazon.co.jp/dp/<ASIN>?tag=<発行済みID>` 形式の特別リンクを追加パラメータも含めてそのまま使います。秘密鍵は置きません。
- `enabled` を `true` にして検証とビルドを再実行し、開示文と広告ボタンの容量・リンク先・`rel` を確認します。対象を確認できないときは該当リンクを外します。メーカーの仕様リンク、件数、順位は広告に依存しません。
- 既存の GTM 経由で計測する場合は同意がある間だけ `window.suitcaseAnalyticsAllowed = true` にし、撤回時には `false` に戻します。GPC または DNT が有効な場合も独自イベントを止めます。`suitcase_result` は初回・変更、容量帯、表示件数、`suitcase_own_check` は比較結果、`suitcase_no_match` は理由、`suitcase_offer_view` と `suitcase_offer_click` は商品 ID と順位だけを送ります。生の回答、広告 URL、タグを送らないよう GTM や GA4 自動計測の設定も点検します。

## 公開前後の確認

- 公開前に短期・長期、服の厚さ、洗濯の有無を変えて実際に荷造りし、予測と公称容量、過不足を記録して係数を調整します。端末実機での確認と運航会社・メーカーの最新情報の再確認も残っています。今回の変更では公開や外部サービスの設定変更は行っていません。
- 公開後は[正規 URL](https://y0under.github.io/others/suitcase-selector/)の HTTP 200 とサイトマップを確認し、Search Console で URL 検査と検索語別流入を確認します。結果まで進んだ訪問の割合、候補0件の理由、広告を見た訪問のうちクリックした割合を順に確認します。商品別の集計は同じ商品 ID の分母・分子をそれぞれ訪問単位で重複排除します。
- 紹介料は専用 ID があれば Amazon のレポートで切り分け、共用 ID の成果は単独の実績に含めません。初月の目標3万円は公開日を含む30日間の確定紹介料から追加費用を引いて評価し、未確定分、作業時間、入金日を別々に記録します。
