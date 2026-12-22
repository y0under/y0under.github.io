import { diagnose } from "./score.js";
import { emptyState, options, restore } from "./state.js";
import { validateBooks, validateQuiz } from "./validate.js";
import { action, element } from "./dom.js";
import { disclosureText } from "./amazon.js";
import { renderBooks, renderResult } from "./results.js";

const byId = id => document.getElementById(id);
const home = byId("home");
const activity = byId("activity");
const storageKey = "language-quiz:" + new URL("./", location.href).pathname;
const noStorage = "このタブを閉じると回答が消えます";
let quiz, profiles, catalog, state, labels;
let bookSection, resultId;
let storage;
let lastAnswer = -Infinity;

function notice(message) {
    byId("notice").textContent = message;
    byId("notice").hidden = !message;
    document.querySelector(".save-info").hidden = !storage;
}

function fresh() {
    return emptyState(quiz.version, profiles.version);
}

function loadState() {
    state = fresh();
    let raw;
    try {
        storage = window.localStorage;
        raw = storage.getItem(storageKey);
        if (raw === null) {
            storage.setItem(storageKey, JSON.stringify(state));
            storage.removeItem(storageKey);
        }
    } catch {
        storage = null;
        notice(noStorage);
    }
    if (raw) {
        try {
            state = restore(raw, state, quiz.questions);
        } catch (error) {
            notice((error instanceof SyntaxError ? "保存データを読み取れませんでした。" : error.message)
                + (storage ? "" : noStorage));
        }
    }
}

function save(clear = false) {
    if (!storage && !clear) return;
    try {
        if (clear) window.localStorage.removeItem(storageKey);
        else storage.setItem(storageKey, JSON.stringify(state));
        notice(storage ? "" : noStorage);
    } catch {
        storage = null;
        notice(noStorage);
    }
}

function reset(start = true) {
    if (!window.confirm("この診断の回答と結果をすべて消去します。よろしいですか？")) return;
    byId("privacy").close();
    state = fresh();
    save(true);
    if (start) state.screen = "question";
    render();
}

const answered = q => Object.hasOwn(state.answers, q.id);
const count = () => Object.keys(state.answers).length;
const complete = () => quiz.questions.every(answered);

function navigate(screen, current = state.current, editing = false) {
    if (screen === "result" && !complete()) return;
    Object.assign(state, { screen, current, editing });
    save();
    render();
}

function review() {
    navigate("review");
}

function renderHome() {
    const total = count();
    byId("start").querySelector("span").textContent = total
        ? `続きから（回答済み${total}/100）` : "診断を始める";
    byId("restart").hidden = !total;
    byId("start").disabled = false;
}

function progress(title) {
    const meta = element("div", "meta");
    const total = count();
    meta.append(element("b", "", title), element("span", "", `回答済み ${total} / 100`));
    const bar = element("progress");
    bar.setAttribute("aria-label", "回答の進捗");
    bar.max = quiz.questions.length;
    bar.value = total;
    activity.append(meta, bar);
}

function answer(value, q) {
    const first = !answered(q);
    state.answers[q.id] = value;
    if (first) {
        if (complete() || state.current === quiz.questions.length - 1) return review();
        return navigate("question", state.current + 1, state.editing);
    }
    save();
    // Keep focus on the chosen button while revising an existing answer.
    updateChoices(q);
    byId("announcement").textContent = "回答を「" + options.get(value) + "」に変更しました。";
}

function updateChoices(q) {
    const buttons = activity.querySelectorAll(".choice");
    for (const [i, value] of [...options.keys()].entries()) {
        buttons[i].setAttribute("aria-pressed", state.answers[q.id] === value);
    }
    const next = byId("next");
    if (next) next.disabled = !answered(q);
}

function renderQuestion() {
    const { current, editing } = state;
    const q = quiz.questions[current];
    const chapter = quiz.chapters[q.chapter - 1];
    const following = quiz.questions[current + 1];
    progress(`第${q.chapter}章　${chapter.title}`);
    const heading = element("h1", "question");
    heading.append(element("span", "eyebrow", `第${current + 1}問`), document.createTextNode(q.text));
    heading.id = "question";
    const choices = element("div", "choices");
    choices.setAttribute("role", "group");
    choices.setAttribute("aria-labelledby", "question");
    for (const [value, label] of options) {
        const button = action(label, () => {
            lastAnswer = performance.now();
            answer(value, q);
        }, "choice" + (value === null ? " unknown" : ""));
        choices.append(button);
    }
    const note = element("p", "muted", "「わからない」は採点から外れます。");
    if (following && following.chapter !== q.chapter) {
        note.append(element("span", "next-chapter", `次は第${q.chapter + 1}章「${quiz.chapters[q.chapter].title}」`));
    }
    const controls = element("div", "actions controls");
    controls.append(action("← 戻る", () => {
        if (current === 0) return navigate("home");
        navigate("question", current - 1, editing);
    }, "link"));
    controls.append(action(editing ? "見直しに戻る" : "回答一覧", review, "link"));
    if (editing || answered(q)) {
        const next = action(following ? "次へ →" : "見直しへ →",
            () => following ? navigate("question", current + 1, editing) : review());
        next.id = "next";
        controls.append(next);
    }
    activity.append(heading);
    if (quiz.hints?.[q.id]) {
        const hint = element("p", "muted", quiz.hints[q.id]);
        hint.id = "hint";
        heading.setAttribute("aria-describedby", hint.id);
        activity.append(hint);
    }
    activity.append(choices, note, controls, action("中断して開始画面へ", () => navigate("home"), "pause link"));
    updateChoices(q);
}

function renderReview() {
    progress("全10章");
    const controls = element("div", "actions");
    const result = action("結果を見る →", () => navigate("result"), "primary");
    result.disabled = !complete();
    controls.append(result);
    if (!complete()) {
        controls.append(action("未回答の設問へ", () => navigate("question", quiz.questions.findIndex(q => !answered(q)))));
    }
    activity.append(element("h1", "", "回答の見直し"),
        element("p", "muted", "章を開いて、変更したい設問を選んでください。"), controls);
    quiz.chapters.forEach((chapter, i) => {
        const group = element("details");
        const summary = element("summary", "", `第${i + 1}章　${chapter.title}`);
        const items = quiz.questions.filter(q => q.chapter === i + 1);
        summary.append(element("span", "", `${items.filter(answered).length} / 10`));
        group.open = i + 1 === quiz.questions[state.current].chapter;
        group.append(summary);
        items.forEach((q, j) => {
            const index = i * 10 + j;
            const edit = action("", () => navigate("question", index, true), "review-item");
            edit.append(element("span", "", `${index + 1}. ${q.text}`),
                element("b", "", answered(q) ? options.get(state.answers[q.id]) : "未回答"));
            group.append(edit);
        });
        activity.append(group);
    });
    activity.append(action("中断して開始画面へ", () => navigate("home"), "pause link"));
}

function render(initial = false) {
    const { screen } = state;
    home.hidden = screen !== "home";
    activity.hidden = !home.hidden;
    activity.className = screen;
    activity.replaceChildren();
    bookSection = null;
    byId("announcement").textContent = "";
    if (screen === "home") renderHome();
    if (screen === "question") renderQuestion();
    if (screen === "review") renderReview();
    if (screen === "result") {
        const result = diagnose(quiz.questions, profiles.languages, state.answers);
        bookSection = renderResult(activity, result, labels, review, reset);
        resultId = result.language.id;
        renderBooks(bookSection, catalog, resultId, loadCatalog);
    }
    const title = (home.hidden ? activity : home).querySelector("h1");
    title.tabIndex = -1;
    if (!initial || home.hidden) {
        title.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }
}

// A second tap can land on a new question or on the review controls.
activity.addEventListener("click", event => {
    if (event.detail > 0 && event.target.closest(".choice, .review") && performance.now() - lastAnswer < 380) {
        event.preventDefault();
        event.stopImmediatePropagation();
    }
}, true);
document.addEventListener("keydown", event => {
    if (event.repeat && ["Enter", " "].includes(event.key)) event.preventDefault();
});

async function readData(name) {
    const response = await fetch(`./data/${name}.json`);
    if (!response.ok) throw new Error(`${name} HTTP ${response.status}`);
    return response.json();
}

async function loadCatalog() {
    try {
        const data = await readData("recommendations");
        validateBooks(data, profiles.languages);
        catalog = data;
        const disclosure = disclosureText(data.amazon);
        byId("disclosure").textContent = disclosure;
        byId("disclosure").hidden = !disclosure;
        const [first] = data.recommendations[profiles.languages[0].id];
        byId("sample-books").textContent = `『${data.books[first.bookId].title}』ほか2冊`;
    } catch (error) {
        console.warn(error);
        catalog = null;
    }
    if (bookSection) renderBooks(bookSection, catalog, resultId, loadCatalog);
}

async function init() {
    try {
        [quiz, profiles] = await Promise.all([readData("questions"), readData("languages")]);
        validateQuiz(quiz, profiles);
    } catch (error) {
        console.warn(error);
        byId("failed").hidden = false;
        home.hidden = true;
        return;
    }
    labels = Object.assign({}, ...quiz.chapters.map(chapter => chapter.axes));
    const sample = profiles.languages[0];
    byId("sample-language").textContent = sample.name;
    byId("sample-project").textContent = sample.project.title;
    byId("count").textContent = profiles.languages.length;
    byId("candidates").textContent = profiles.languages.map(l => l.name).join("、");
    loadState();
    byId("erase").disabled = false;
    render(true);
    loadCatalog();
}

for (const button of document.querySelectorAll("[data-dialog]")) {
    button.addEventListener("click", () => byId(button.dataset.dialog).showModal());
}
byId("start").addEventListener("click", () => navigate(complete() ? "review" : "question"));
byId("restart").addEventListener("click", () => reset());
byId("erase").addEventListener("click", () => reset(false));
byId("retry").addEventListener("click", () => location.reload());
init();
