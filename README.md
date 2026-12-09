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
make test
```

`make test` はサイトをビルドしてブラウザを開きます。プレビュー中に Markdown を保存すると、Jekyll がサイトを再生成します。
サーバーを起動せずに生成を確認するには `make build` を実行します。出力先は `_site/` です。
ポート8000を使用中なら、`make test PORT=8001` のように空いているポートを指定できます。
