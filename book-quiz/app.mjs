import { prepare, questionCount, recommend, reasonsFor } from "./recommend.mjs";
import { storage } from "./storage.mjs";
import { addOffer, setupShelf } from "./shelf.mjs";

const $ = selector => document.querySelector(selector);
const dialog = $("dialog");
const panel = $("#panel-content");

function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
}

function show(id) {
    for (const screen of document.querySelectorAll("main > section")) screen.hidden = screen.id !== id;
    window.scrollTo(0, 0);
    $(`#${id} h1`).focus({ preventScroll: true });
}

function isPlainClick(event) {
    return !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
}

// Read exactly the same static bookshelf as a visitor without JavaScript.
// Leaving the current screen mounted also works when browser storage is blocked.
function setupPanels() {
    const about = $("#about");
    let shelf;
    function openPanel(title, content) {
        $("#panel-title").textContent = title;
        panel.replaceChildren(content);
        dialog.showModal();
        dialog.scrollTop = 0;
    }
    dialog.addEventListener("close", () => {
        if (!panel.contains(about)) return;
        $("#about-slot").append(about);
        panel.replaceChildren();
    });
    $("#info").addEventListener("click", event => {
        if (!isPlainClick(event)) return;
        event.preventDefault();
        openPanel("診断について", about);
        const disclosure = $("#about-disclosure");
        if (disclosure) panel.append(disclosure.content.cloneNode(true));
    });
    $("#browse").addEventListener("click", async event => {
        if (!isPlainClick(event)) return;
        event.preventDefault();
        const loading = element("p", "本棚を開いています。");
        openPanel("100冊の本棚", shelf || loading);
        if (shelf) return;
        try {
            const response = await fetch($("#browse").href);
            if (!response.ok) throw new Error("本棚を取得できませんでした");
            const doc = new DOMParser().parseFromString(await response.text(), "text/html");
            const content = doc.querySelector("#shelf");
            setupShelf(content);
            shelf = content;
            loading.replaceWith(shelf);
        } catch {
            loading.textContent = "本棚を開けませんでした。いったん閉じて、もう一度お試しください。";
            loading.setAttribute("role", "alert");
        }
    });
}

function startQuiz(data) {
    const quiz = prepare(data);
    const { questions, groups, byId } = quiz;
    const saved = storage(quiz, message => {
        $("#storage-notice").textContent = message;
        $("#storage-notice").hidden = !message;
    });
    let state = saved.load();
    let results = [];
    let lastAdvance = -Infinity;

    function home(focus = true) {
        const count = state.answers.length;
        $("#start span").textContent = count === questionCount ? "前回の結果を見る" :
            count ? `続きから（${count}問回答済み）` : "診断をはじめる";
        $("#fresh").hidden = !count;
        if (focus) show("home");
    }

    function ask(index, editing = false) {
        const { prompt, choices } = questions[index];
        $("#current").textContent = index + 1;
        $("#chapter").textContent = index < 10 ? "町を歩く" : "帰り道";
        $("progress").value = index + 1;
        const heading = $("#question h1");
        heading.textContent = prompt;
        heading.setAttribute("aria-label", `第${index + 1}問　${prompt}`);
        $("#hint").hidden = index !== 0 || editing;
        if ($("#hint").hidden) heading.removeAttribute("aria-describedby");
        else heading.setAttribute("aria-describedby", "hint");
        $("#back").textContent = editing ? "回答一覧に戻る" : "ひとつ戻る";
        $("#back").onclick = () => {
            if (editing) return review(index);
            if (index === 0) return home();
            state.index = index - 1;
            saved.save(state);
            ask(state.index);
        };
        $("#pause").textContent = editing ? "変更せず結果に戻る" : "中断してトップへ";
        $("#pause").onclick = () => editing ? displayResults() : home();
        $("#choices").replaceChildren(...choices.map(({ text }, i) => {
            const selected = state.answers[index] === i + 1;
            const button = element("button");
            button.setAttribute("aria-pressed", String(selected));
            const letter = element("span", selected ? "✓" : "ABCD"[i]);
            letter.setAttribute("aria-hidden", "true");
            button.append(letter, text);
            button.addEventListener("click", event => {
                if (event.detail && performance.now() - lastAdvance < 320) return;
                lastAdvance = performance.now();
                state.answers[index] = i + 1;
                state.index = editing ? questionCount : index + 1;
                saved.save(state);
                if (state.index === questionCount) displayResults();
                else ask(state.index);
            });
            return button;
        }));
        show("question");
    }

    function review(index) {
        $("#answers ol").replaceChildren(...questions.map(({ prompt, choices }, i) => {
            const item = element("li");
            const button = element("button");
            button.append(element("span", `${i + 1}. ${prompt}`), element("b", "変更"),
                choices[state.answers[i] - 1].text);
            button.onclick = () => ask(i, true);
            item.append(button);
            return item;
        }));
        show("answers");
        if (index != null) $("#answers ol").children[index].firstChild.focus();
    }

    function restore(id) {
        state.excluded = state.excluded.filter(value => value !== id);
        saved.save(state);
        displayResults();
    }

    function card({ book, score }) {
        const first = book === results[0].book;
        const node = $("#pick").content.firstElementChild.cloneNode(true);
        node.querySelector(".genre span").textContent = book.genre;
        node.querySelector(".tie").hidden = !results.some(r => r.book !== book && r.score === score);
        node.querySelector(".genre").after(element(first ? "h2" : "h3", book.title, "book-title"));
        node.querySelector(".author").textContent = book.author;
        node.querySelector(".description").textContent = book.description;
        const reasons = reasonsFor(book, results, state.answers, questions);
        node.querySelector(".reasons").hidden = !reasons.length;
        const label = reasons[0]?.number <= 10 ? "選書の手がかり" : "この本を選んだ理由";
        node.querySelector(".reasons").prepend(element(first ? "h3" : "h4", label));
        for (const { quote, feature } of reasons) {
            node.querySelector("dl").append(element("dt", `「${quote}」`), element("dd", feature));
        }
        const read = node.querySelector(".read");
        read.setAttribute("aria-label", `『${book.title}』はもう読んだ`);
        read.onclick = () => {
            state.excluded.push(book.id);
            saved.save(state);
            displayResults(book);
        };
        addOffer(node, book, data.catalog.amazon);
        return node;
    }

    function displayResults(removed) {
        results = recommend(groups, state.answers, state.excluded);
        $("#result h1").textContent = results.length ? "今のあなたに、まずこの一冊。" : "候補がすべて既読になりました";
        $("#primary-book").replaceChildren(...results.slice(0, 1).map(card));
        $("#also").hidden = results.length < 2;
        $("#also").textContent = results.length > 1 ? `別のジャンルから、あと${results.length - 1}冊` : "";
        $("#alternatives").replaceChildren(...results.slice(1).map(card));
        $("#copy").hidden = !results.length;
        $("#share-text").hidden = true;
        $("#share-text").value = "";
        $("#copy-status").textContent = "";
        $("#undo-bar").hidden = !removed;
        if (removed) {
            $("#undo-bar span").textContent = `『${removed.title}』を既読にしました。`;
            $("#undo").onclick = () => restore(removed.id);
        }
        $("#excluded").hidden = !state.excluded.length;
        $("#excluded").open = !results.length;
        $("#excluded summary").textContent = `既読の本（${state.excluded.length}冊）`;
        $("#excluded ul").replaceChildren(...state.excluded.map(id => {
            const item = element("li", null, "row");
            const title = byId.get(id).title;
            const button = element("button", "既読を解除", "quiet");
            button.setAttribute("aria-label", `『${title}』の既読を解除`);
            button.onclick = () => restore(id);
            item.append(element("span", title), button);
            return item;
        }));
        show("result");
    }

    $("#copy").onclick = async () => {
        const picks = results;
        const list = picks.map(({ book }) => `『${book.title}』 ${book.author}`);
        const text = ["次に読む本診断", ...list, new URL("./", location.href).href].join("\n");
        try {
            await navigator.clipboard.writeText(text);
            if (picks === results) $("#copy-status").textContent = "結果をコピーしました。";
        } catch {
            if (picks !== results || $("#result").hidden) return;
            $("#copy-status").textContent = "下のテキストを選択してコピーしてください。";
            const field = $("#share-text");
            field.value = text;
            field.hidden = false;
            field.focus();
            field.select();
        }
    };

    function reset(restart) {
        const action = restart ? "削除して、最初から診断しますか？" : "削除しますか？";
        if (!window.confirm("この診断の回答と既読の記録を" + action)) return;
        if (dialog.open) dialog.close();
        state = saved.clear();
        if (restart) ask(0);
        else home();
    }

    $("#start").onclick = event => {
        if (event.detail) lastAdvance = performance.now();
        if (state.answers.length === questionCount) displayResults();
        else ask(state.index);
    };
    $("#fresh").onclick = $("#restart").onclick = () => reset(true);
    $("#clear").onclick = () => reset(false);
    $("#clear").hidden = false;
    $("#review").onclick = () => review();
    $("#to-result").onclick = () => displayResults();
    $(".identity").onclick = event => {
        if (!isPlainClick(event)) return;
        event.preventDefault();
        home();
    };
    document.addEventListener("keydown", event => {
        if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
    });
    home(false);
    $("#start").disabled = false;
}

setupPanels();
try {
    startQuiz(JSON.parse($("#quiz-data").textContent));
} catch (error) {
    $("#start").hidden = true;
    $("#failure").hidden = false;
    console.error("診断を準備できませんでした。", error);
}
