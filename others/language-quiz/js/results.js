import { action, descriptions, element, link } from "./dom.js";
import { disclosureText, getAmazonUrl } from "./amazon.js";
import { roles } from "./validate.js";

export function renderQuickResult(container, result, full, { proceed, review, home, persistent }) {
    const { name, summary } = result.language;
    const title = element("h1");
    container.append(element("p", "eyebrow", "簡易版の結果　10問回答済み"), title);
    if (result.fallback) {
        title.textContent = "10問では候補を絞れませんでした";
        container.append(element("p", "summary", `入門候補として ${name} を参考にしてください。${summary}`));
        container.append(element("p", "comparison", "通常版では、ゲーム制作やデータ分析など、ほかの興味も探れます。"));
    } else {
        title.append("第一候補は ", element("strong", "", name), " です");
        const reason = result.reasons[0];
        container.append(element("p", "summary", reason ? reason.text : "この言語の特徴　" + summary));
        if (result.runner) {
            const difference = result.tied ? "同点" : "僅差";
            container.append(element("p", "comparison",
                `${name} と ${result.runner.name} が${difference}です。通常版では、開発の進め方や間違いの防ぎ方も詳しく聞きます。`));
        }
    }

    const panel = element("section", "continue");
    panel.append(element("h2", "", "最初の週末に何を作る？"),
        element("p", "", "通常版では、学ぶときの注意点と、週末に試せる制作課題を具体例つきで紹介します。"));
    let label;
    if (full.error) {
        panel.append(element("p", "", "通常版の保存データを読み取れません。やり直すと、復元できない保存分を置き換えます。"));
        label = "この10問で通常版をやり直す";
    } else if (full.count) {
        panel.append(element("p", "", "通常版の回答をそのまま使います。今回の簡易版の回答は追加されません。"));
        label = full.count === 100 ? "通常版の結果を見る" : `通常版を再開（残り${100 - full.count}問）`;
    } else {
        panel.append(element("p", "", "この10問は回答済みです。" + (persistent ? "途中で中断しても再開できます。" : "")));
        label = "通常版に進む（残り90問）";
    }
    const primary = action(label, () => proceed(Boolean(full.error)), "primary");
    primary.id = "continue-full";
    panel.append(primary);
    if (full.count < 100) panel.append(element("p", "muted", "追加の回答で候補が変わることがあります。"));
    if (full.count) panel.append(action("この10問で通常版をやり直す", () => proceed(true), "link replace"));
    const actions = element("div", "actions");
    actions.append(action("簡易版の回答を見直す", review, "link"), action("開始画面へ", home, "link"));
    const books = element("section", "books");
    container.append(panel, actions, books);
    return books;
}

export function renderBooks(section, catalog, id, retry) {
    section.replaceChildren(element("h2", "", "学習を進める3冊"));
    if (catalog === undefined) {
        section.append(element("p", "muted", "書籍データを読み込んでいます…"));
        return;
    }
    if (!catalog) {
        const message = element("p", "notice", "書籍データを読み込めませんでした。");
        message.append(action("書籍を再読み込み", retry, "link"));
        section.append(message);
        return;
    }
    const { recommendations, books, amazon } = catalog;
    const list = element("div", "reading-list");
    let hasAds = false;
    for (const { bookId, role, why, when } of recommendations[id]) {
        const book = books[bookId];
        const card = element("article", "book");
        card.append(
            element("span", "eyebrow", roles[role]),
            element("h3", "", book.title),
            element("p", "edition", book.edition),
            element("p", "byline", book.authors.join("、") + " 著 ／ " + book.publisher),
            element("p", "why", why),
            descriptions([["前提知識", book.prerequisite], ["読む時期", when]]),
        );
        const url = getAmazonUrl(book, amazon);
        if (url) {
            hasAds = true;
            const ad = link("Amazon.co.jpで見る", url);
            ad.rel = "sponsored nofollow noopener";
            card.append(ad);
        }
        list.append(card);
    }
    if (hasAds) {
        section.append(element("p", "ad-info", "広告｜以下のAmazonリンクから購入すると、当サイトに紹介料が入る場合があります。"),
            element("p", "ad-info", disclosureText(amazon)));
    }
    section.append(element("p", "", "3冊を一度に買う必要はありません。今の自分に合う1冊から始めましょう。"), list);
}

function copyButton({ name, summary }) {
    const area = element("div", "copy");
    const message = element("p", "muted");
    message.setAttribute("role", "status");
    const value = [name, summary, new URL("./", location.href).href].join("\n");
    const copy = action("結果をコピー", async () => {
        try {
            await navigator.clipboard.writeText(value);
            message.textContent = "結果をコピーしました。";
        } catch {
            message.textContent = "次のテキストを選択してコピーしてください。";
            const field = element("textarea");
            field.value = value;
            field.readOnly = true;
            field.rows = 4;
            field.setAttribute("aria-label", "共有用テキスト");
            message.append(field);
            field.select();
        }
    });
    area.append(copy, message);
    return area;
}

export function renderResult(container, result, labels, review, restart) {
    const { language, reasons, fallback, runner } = result;
    const { project, name, summary, caution } = language;
    const top = element("section", "result-top");
    top.append(element("p", "eyebrow", "次に学ぶ、おすすめの言語"), element("h1", "", name));
    if (fallback) {
        top.append(element("p", "fallback", `回答から好みを絞れなかったため、入門候補として${name}を紹介します`));
    }
    top.append(element("p", "summary", summary), copyButton(language));
    const info = element("section", "reasoning");
    if (reasons.length) {
        info.append(element("h2", "", "回答から見えたおすすめの理由"));
        const list = element("ul");
        for (const { axis, text } of reasons) {
            const item = element("li");
            item.append(element("b", "", labels[axis]), document.createTextNode(text));
            list.append(item);
        }
        info.append(list);
    } else if (!fallback) {
        top.querySelector(".summary").prepend("一般的な特徴　");
    }
    const note = element("p", "caution");
    note.append(element("b", "", "学ぶときの注意点"), document.createTextNode(caution));
    info.append(note);
    if (runner) info.append(element("p", "runner", `僅差の次点は${runner.name}。${runner.summary}`));

    const task = element("section", "task");
    task.append(element("h2", "", "最初の週末に作ってみよう"), element("h3", "", project.title),
        descriptions([["入力例", project.input], ["完成条件", project.goal]]),
        link("無料で学ぶ　" + project.resource + " ↗", project.url));
    const books = element("section", "books");
    const actions = element("div", "actions end");
    actions.append(action("回答を見直す", review), action("もう一度診断する", () => restart(), "link"));
    container.append(top, info, task, books, actions);
    return books;
}
