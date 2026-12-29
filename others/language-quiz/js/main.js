import { diagnose } from "./score.js";
import { answeredCount, nextUnanswered, transfer } from "./state.js";
import { quizStorage, session } from "./storage.js";
import { validateBooks, validateQuick, validateQuiz } from "./validate.js";
import { disclosureText } from "./amazon.js";
import { renderBooks, renderQuickResult, renderResult } from "./results.js";
import { renderQuestions } from "./questions.js";

const byId = id => document.getElementById(id);
const home = byId("home");
const activity = byId("activity");
const storage = quizStorage(new URL("./", location.href).pathname);
const noStorage = "このタブを閉じるか再読み込みすると回答が消えます";
const count = record => answeredCount(record.questions, record.state.answers);
const complete = record => count(record) === record.questions.length;
let quiz, profiles, catalog, labels;
let full, quick, active;
let bookSection, resultId;
let lastTap = -Infinity;

function notices(message = "") {
    const notice = byId("notice");
    notice.textContent = [message, full.error, quick?.error, full.revision, !storage.persistent && noStorage]
        .filter(Boolean).join(" ");
    notice.hidden = !notice.textContent;
    document.querySelector(".save-info").hidden = !storage.persistent;
}

// The existing GTM container may opt in only while analytics consent is granted.
function allowed() {
    return window.languageQuizAnalyticsAllowed === true && Array.isArray(window.dataLayer)
        && !navigator.globalPrivacyControl && navigator.doNotTrack !== "1";
}

// Record only the stage, once per eligible run. No answers or identifiers enter GTM.
function measure(record, milestone, event) {
    const send = event && allowed();
    record.state.milestone = send ? milestone : "excluded";
    record.save();
    if (send) {
        try {
            window.dataLayer.push({ event });
        } catch {
            // The quiz works independently of the container.
        }
    }
}

function navigate(screen, current = active.state.current, editing = false) {
    if (screen === "result" && !complete(active)) return;
    Object.assign(active.state, { screen, current, editing });
    active.save();
    storage.write("last", active.name);
    render();
}

function pause() {
    active = null;
    storage.write("last", "home");
    render();
}

function reset(record) {
    record.refresh();
    const label = record === quick ? "簡易版" : "通常版";
    if (!window.confirm(`${label}の回答と結果だけを消去して最初から始めますか？`)) return;
    if (record.refresh()) return changed();
    record.reset();
    active = record;
    if (record === quick) record.state.milestone = "excluded";
    navigate("question");
}

function erase() {
    if (!window.confirm("簡易版と通常版の回答・結果・再開位置をすべて消去しますか？")) return;
    byId("privacy").close();
    full.reset();
    if (quick) quick.reset();
    else storage.write("quick", null);
    storage.write("last", null);
    active = null;
    render();
}

function open(record) {
    if (!record) return;
    record.refresh();
    if (record.error) return reset(record);
    active = record;
    if (complete(record)) return navigate(record === full && record.state.screen !== "result" ? "review" : "result");
    const { screen, current, editing } = record.state;
    if (screen === "review") return navigate("review");
    navigate("question", current, editing);
}

function renderHome() {
    full.refresh();
    quick?.refresh();
    const fullCount = count(full);
    const preferFull = (fullCount > 0 && fullCount < 100) || (!quick && !byId("quick-error").hidden);
    const first = preferFull ? full : quick;
    const start = document.querySelector(".start");
    start.prepend(byId(preferFull ? "full-option" : "quick-option"));
    function option(record, label, button, restart, size) {
        const total = record ? count(record) : 0;
        button.disabled = !record;
        button.className = record === first ? "primary" : "secondary";
        if (record?.error) button.textContent = label + "を最初から";
        else if (total === size) {
            button.textContent = record === full && record.state.screen !== "result"
                ? "通常版の回答を見直す" : label + "の結果を見る";
        } else if (total) button.textContent = `${label}を再開（${total}/${size}問回答済み）`;
        else button.textContent = `${label}を始める（${size}問）`;
        restart.hidden = !total;
    }
    option(quick, "簡易版", byId("quick-start"), byId("quick-restart"), 10);
    option(full, "通常版", byId("start"), byId("restart"), 100);
    byId("transfer-tip").hidden = !quick || !complete(quick) || !!fullCount || !!full.error;
}

function changed() {
    if (active?.error || active?.state.screen === "home") active = null;
    render();
    notices("別のタブで保存内容が変わりました。もう一度操作を選んでください。");
}

function backToQuick() {
    quick?.refresh();
    if (!quick || !complete(quick)) return false;
    active = quick;
    navigate("result");
    return true;
}

function proceed(replace) {
    if (active !== quick || quick.state.screen !== "result") return;
    if (full.refresh() || quick.refresh()) return changed();
    const total = count(full);
    if (replace) {
        const target = full.error ? "復元できない通常版の保存データ" : `通常版の回答${total}件`;
        if (!window.confirm(`${target}を簡易版の10件で置き換えますか？以前の回答には戻せません。`)) return;
        if (full.refresh() || quick.refresh()) return changed();
    } else if (total) {
        active = full;
        if (complete(full)) return navigate("result");
        const { current, answers } = full.state;
        const next = Object.hasOwn(answers, full.questions[current].id)
            ? nextUnanswered(full.questions, answers, current) : current;
        return navigate("question", next);
    }
    const copied = transfer(quick.state, quick.quickVersion, quick.questions, quiz, profiles);
    const eligible = !replace && quick.state.milestone === "result";
    if (eligible && allowed()) copied.milestone = "continued";
    full.error = "";
    full.state = copied;
    active = full;
    navigate("question");
    if (eligible) measure(quick, "continued", "language_quick_continue");
}

function renderShort(result) {
    full.refresh();
    const total = count(full);
    if (quick.state.milestone === null) {
        if (total || full.error) measure(quick, "excluded");
        else measure(quick, "result", "language_quick_result");
    }
    return renderQuickResult(activity, result, { count: total, error: full.error }, {
        proceed, review: () => navigate("review"), home: pause, persistent: storage.persistent,
    });
}

function render(initial = false) {
    const screen = active?.state.screen ?? "home";
    home.hidden = screen !== "home";
    activity.hidden = !home.hidden;
    activity.className = screen === "result" && active === quick ? "quick-result" : screen;
    activity.replaceChildren();
    bookSection = null;
    byId("announcement").textContent = "";
    if (screen === "home") renderHome();
    else if (screen === "result") {
        const result = diagnose(active.questions, profiles.languages, active.state.answers);
        if (active === quick) bookSection = renderShort(result);
        else {
            bookSection = renderResult(activity, result, labels, () => navigate("review"), () => reset(full));
            if (full.state.milestone === "answered") measure(full, "complete", "language_full_complete");
        }
        resultId = result.language.id;
        renderBooks(bookSection, catalog, resultId, loadCatalog);
    } else {
        renderQuestions(activity, quiz, active, {
            navigate, pause, backToQuick,
            onFirstAnswer() {
                if (active === full && full.state.milestone === "continued") {
                    measure(full, "answered", "language_full_first_answer");
                }
            },
        });
    }
    notices();
    const title = (home.hidden ? activity : home).querySelector("h1");
    title.tabIndex = -1;
    if (!initial || home.hidden) {
        title.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }
}

// A second tap can land on another answer, the review controls or a transfer button.
activity.addEventListener("click", event => {
    if (event.detail === 0) return;
    const now = performance.now();
    if (now - lastTap < 380 && event.target.closest(".choice, .review, .quick-result")) {
        event.preventDefault();
        event.stopImmediatePropagation();
    } else if (event.target.closest(".choice, #continue-full, .replace")) lastTap = now;
}, true);
document.addEventListener("keydown", event => {
    if (event.repeat && ["Enter", " "].includes(event.key)) event.preventDefault();
});
window.addEventListener("storage", event => {
    if (!full || !storage.persistent) return;
    if (event.key === storage.keys.last) return;
    if (event.key && event.key !== storage.keys.full && event.key !== storage.keys.quick) return;
    const fullChanged = full.refresh();
    const quickChanged = quick?.refresh();
    if (!active) {
        renderHome();
        notices();
    } else if ((active === full && fullChanged) ||
        (active === quick && (quickChanged || (fullChanged && quick.state.screen === "result")))) changed();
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
    } catch (error) {
        console.warn(error);
        catalog = null;
    }
    if (bookSection) renderBooks(bookSection, catalog, resultId, loadCatalog);
}

async function loadQuick() {
    byId("quick-retry").disabled = true;
    try {
        const config = await readData("quick");
        const questions = validateQuick(config, quiz.questions);
        quick = session(storage, "quick", questions, quiz.version, profiles.version, config.version);
        byId("quick-error").hidden = true;
        if (!active && storage.read("last") === "quick" && quick.state.screen !== "home") active = quick;
    } catch (error) {
        console.warn(error);
        byId("quick-error").hidden = false;
    }
    byId("quick-retry").disabled = false;
    if (!active || active === quick) render(true);
    else notices();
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
    byId("count").textContent = profiles.languages.length;
    full = session(storage, "full", quiz.questions, quiz.version, profiles.version);
    const last = storage.read("last");
    if (last !== "quick" && last !== "home" && full.state.screen !== "home") active = full;
    byId("erase").disabled = false;
    render(true);
    loadQuick();
    loadCatalog();
}

for (const button of document.querySelectorAll("[data-dialog]")) {
    button.addEventListener("click", () => byId(button.dataset.dialog).showModal());
}
byId("start").addEventListener("click", () => open(full));
byId("quick-start").addEventListener("click", () => open(quick));
byId("restart").addEventListener("click", () => reset(full));
byId("quick-restart").addEventListener("click", () => reset(quick));
byId("erase").addEventListener("click", erase);
byId("retry").addEventListener("click", () => location.reload());
byId("quick-retry").addEventListener("click", loadQuick);
init();
