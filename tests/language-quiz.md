# プログラミング言語診断の採点メモと検証記録

2026年12月23日にローカルで検証。起動と再検証のコマンドは [README](../README.md) にあります。

## 採点の考え方

[初期プロフィール](../others/language-quiz/data/languages.json) の `profile` は言語の機能、主なライブラリ、開発環境を合わせた編集上の仮説です。各軸について、通常選びにくい場合を0、十分使える場合を0.5、主な用途や特に強い場合を1とし、標準機能や道具の充実度、準備の手間をもとに中間値を置いています。例えばブラウザで直接試せる JavaScript は1、事前の変換が必要な TypeScript は0.95です。数値は測定値や成功確率を表しません。

| 章 | 前半5問で重視したこと | 後半5問で重視したこと |
|---|---|---|
| 身近な作業 | ファイルや表を扱う標準機能、スクリプトの手軽さ。Python の pathlib や csv | 集計や可視化の選択肢。Python の pandas、Scala のコレクションとデータ処理基盤 |
| Web | ブラウザの画面を直接操作する JavaScript と、その型を扱える TypeScript | リクエスト処理や業務向けの部品。Go の net/http、Java の Spring など |
| スマホ | iPhone 向けに Xcode と SwiftUI で開発できる Swift | Android Studio と Jetpack Compose を組み合わせられる Kotlin |
| ゲームと映像 | ゲームエンジンで動きを組み立てる C# や C++ | 頂点や描画処理を直接扱える C++、Rust など |
| システム | OS や機器に近いデータを扱える C++ と Rust | 式を木で表して分解できる Haskell、式をリストとして読み書きできる Common Lisp |
| 作り始め方 | 入出力を型で分ける Haskell、変換をつなげる Scala | 実行中の環境で式を試しやすい Common Lisp と Python |
| 間違いの防ぎ方 | 値の種類や場合分けを実行前に調べる Rust と Haskell | 解放後の利用や同時書き込みも検査できる Rust。自動管理のある言語と手動管理の比重が大きい言語も区別 |
| 処理の効率 | ネイティブコードとコピーの制御を生かせる C++ と Rust | 連続した領域や構造体の配置を直接扱える C++ と Rust |
| チーム開発 | 静的な参照検索と一括変更を使いやすい Java、TypeScript など | 同じアプリの中で異なる言語のコードやデータを組み合わせる手間 |
| 配布と拡張 | 依存の少ないコマンドを単体配布しやすい Go と Rust | 式の変換を自分で定義できる Common Lisp のマクロ。Rust や Scala の構文拡張も考慮 |

第86〜90問では、機能の追加、計算部品の再利用、テストの引き継ぎ、データの受け渡し、チーム内の言語統一を尋ねます。特定の言語をすでに使っているとは仮定しません。異なる言語の部品を組み合わせる軸（`interop`）では、次の目安で適合度を設定しました。

- 1 は共通の実行環境で複数の言語の部品を直接使える場合です。[Kotlin と Java](https://kotlinlang.org/docs/java-to-kotlin-interop.html)、[Scala と Java](https://docs.scala-lang.org/scala3/book/interacting-with-java.html)、[C# などの .NET 言語](https://learn.microsoft.com/en-us/dotnet/standard/language-independence)が該当します。
- 0.9 は特定の組み合わせで既存のコードを段階的に取り込める場合です。[JavaScript と TypeScript](https://www.typescriptlang.org/docs/handbook/migrating-from-javascript.html)、[Swift と Objective-C](https://developer.apple.com/documentation/swift/importing-objective-c-into-swift)を想定しています。
- 0.5 は、[Python の ctypes](https://docs.python.org/3/library/ctypes.html) のような外部関数を呼び出す仕組みや、データを変換する処理を介して連携する想定です。

[採点処理](../others/language-quiz/js/score.js) では回答値に設問の向きを掛け、有効回答の平均を2で割った値を `x`、有効回答数を5で割った値を `c` とします。中立は有効、わからないは集計から外します。有効回答なしでは両方0です。

1. 目的群（1〜5章）と好み群（6〜10章）のそれぞれで、各軸の `c × x × (2p − 1)` を足し、群の `Σ(c × |x|)` で割ります。
2. 目的群に0.7、好み群に0.3の重みを使います。分母が0の群を除外して残りを正規化します。両群とも除外されたときは Python を入門候補とし、個別理由と次点を出しません。
3. 丸める前の最高得点との差が1e-9以内なら、下表の上から順に優先します。首位を除いて次点も同じ方法で求め、点差が0.05未満のときだけ次点を表示します。
4. 各軸の寄与には群の分母と重みを反映します。本人の希望が正で首位への寄与が次点を上回り、説明文がある軸を差の大きい順に3件まで使います。該当しなければ一般的な特徴と明示します。

## 13言語の回帰テスト

[自動テスト](language-quiz-score.test.mjs) では、下記の軸の全5問について順向きは「とてもそう思う」、逆向きは「まったくそう思わない」を選び、それ以外を中立とします。ブラウザでも同じ100件の回答を保存形式で読み込みました。各結果は第一候補の3冊だけを表示しました。

| 強く希望した軸 | 想定首位 | 実際の首位 |
|---|---|---|
| 自動化、データ分析 | Python | Python |
| ブラウザの画面 | JavaScript | JavaScript |
| ブラウザの画面、型検査、大規模な改修 | TypeScript | TypeScript |
| 異なる言語の連携、大規模な改修 | Java | Java |
| ゲーム制作 | C# | C# |
| 3D描画、メモリ配置 | C++ | C++ |
| OSに近い処理、メモリ安全性 | Rust | Rust |
| サーバー開発、単一ファイル配布 | Go | Go |
| iPhone向け開発 | Swift | Swift |
| Android向け開発 | Kotlin | Kotlin |
| 関数の合成と副作用の分離、型検査、記号変換 | Haskell | Haskell |
| 異なる言語の連携、関数の合成と副作用の分離、データ分析 | Scala | Scala |
| 独自構文、対話的な試行、記号変換 | Common Lisp | Common Lisp |

## 検証結果

| 環境・方法 | 確認した結果 |
|---|---|
| Node.js 26.13.1、`node tools/check-language-quiz.mjs` | 10章、100問、20軸、13言語、39冊の整合性とISBN-13のチェックディジットを確認。広告設定のエラーなし。 |
| `make test` | 52件合格。既存24件と診断28件。上記の例、全中立、全不明、逆向き、回答変更、片群だけの採点、同点・僅差、寄与の順、設問中の言語名の検出、旧版の回答の引き継ぎ、書誌・広告の異常系、書籍間のASIN重複を含む。 |
| `make build` | Jekyll の safe モードで成功。配信先のHTML、CSS、SVG、ES Modules、JSONと記事一覧を確認。`tests/` と `tools/` は生成対象外。 |
| Chrome 159.0.8154.113、Playwright Core 1.66.0 | [ブラウザテスト](language-quiz.browser.mjs) でビルド出力を `/project/` 配下に割り当てた。320px、390px、1360px幅で横スクロールなし。表示中のボタン高は44px以上。Others とトップの更新情報から診断に遷移でき、Articles に診断リンクがないことを確認。 |
| 100問の通し操作 | タッチ連打と Enter 長押しで二重回答なし。Tab、Enter、Esc、戻る、修正、章末案内、37問での再開と消去取消、99問時の結果ボタン無効、100問目の修正、結果、再診断と回答消去を確認。別キーは維持。 |
| 結果を見る前の表示と旧版からの再開 | 開始画面・診断方法・設問・見直しで候補の言語名を表示しないことを確認。旧版で全問回答済みの場合は95件を引き継ぎ、第86〜90問を回答して結果を表示できた。 |
| 結果と障害復帰 | 全不明時の案内、同点時の次点と一般的な特徴、コピーする3行を確認。破損・版違い・保存拒否から継続できた。言語と書籍の読込失敗を別々に再現。書籍だけの失敗では課題と結果が残り、再試行で書籍も復帰。 |
| 広告と通信 | 架空の設定で広告の有無による言語、理由、書籍順の一致、開示文、リンク属性を確認。未設定ID・運営者・ASIN、不正な日付、先頭0、自動生成、手動優先、tag不一致・重複、偽ホスト、短縮URL等は単体テストで確認。ブラウザテストで外部リクエスト0件。 |
| Python HTTP サーバー | `_site/` を 127.0.0.1 で配信。開始画面、設問、見直し、結果のレイアウトを確認。13例とも期待した言語と3冊を表示。 |

### 書誌と確認範囲

[書誌一覧](../others/language-quiz/data/recommendations.json) に39冊の出版社URLを記録し、書誌と目次を照合しました。英語は Scala 3 対応の3冊と Common Lisp の実践・発展向け2冊です。別ページも参照したものは、[C++入門書の目次](https://ebook.sbcr.jp/product/4797394634)、[Scala Cookbook のISBN記載箇所](https://www.oreilly.com/library/view/scala-cookbook-2nd/9781492051534/preface01.html)、[Scalaの関数型プログラミングの章別説明](https://livebook.manning.com/learn/functional-programming-in-scala-second-edition) をデータにも残しました。

2026年12月22日の手動確認結果から全39冊のASINと確認日を登録しました。商品URLに含まれる検索語や追跡用のパラメーターは保存せず、表示時にASINと設定IDからリンクを生成します。Chrome で13言語の診断結果を開き、全39冊で出版社名がテキストで表示され、書籍ごとのリンクが「Amazon.co.jpで見る」のみになることを確認しました。広告の説明とアソシエイトの開示文は書籍欄の冒頭に表示されます。

- Javaの3冊は[インプレスの第5版](https://book.impress.co.jp/category/series/sukkiri/index.php)に更新しました。[実践編](https://book.impress.co.jp/books/1125101175)は再確認した商品URLを使い、通常の入門書とASINが異なることを確認しました。
- Swiftの入門書は[『Coding Assistant対応 iPhoneアプリ開発集中講座』のiOS 27／Xcode 27対応版](https://www.socym.co.jp/book/1566)です。
- 『Haskellによる関数プログラミングの思考法』は[電子版](https://www.kadokawa.co.jp/product/302207000885/)のASINを使い、書誌用のISBNと目次は[紙版](https://www.kadokawa.co.jp/product/301701000339/)を参照しています。
- 『Practical Common Lisp』は確認した商品に合わせ、[ハードカバー版のISBN](https://link.springer.com/book/10.1007/978-1-4302-0017-8)を記録しました。

流通在庫の実査、実広告のクリック、スマートフォン実機やスクリーンリーダーでの読み上げ、公開後の検証は行っていません。画面幅とタッチ操作は Chrome のエミュレーションで確認しました。
