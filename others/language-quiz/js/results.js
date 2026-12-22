import { action, descriptions, element, link } from "./dom.js";
import { disclosureText, getAmazonUrl } from "./amazon.js";
import { roles } from "./validate.js";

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
        const links = element("div", "actions");
        links.append(link("出版社で見る ↗", book.publisherUrl));
        const url = getAmazonUrl(book, amazon);
        if (url) {
            hasAds = true;
            const ad = link("Amazon.co.jpで見る（広告）", url);
            ad.rel = "sponsored nofollow noopener";
            links.append(ad);
        }
        card.append(
            element("span", "eyebrow", roles[role]),
            element("h3", "", book.title),
            element("p", "edition", book.edition),
            element("p", "byline", book.authors.join("、") + " 著 ／ " + book.publisher),
            element("p", "why", why),
            descriptions([["前提知識", book.prerequisite], ["読む時期", when]]),
            links,
        );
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
