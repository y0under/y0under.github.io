import { genres, moods, reserves, speeds, parseMinutes, minutes, duration, speedLabel, tripLabel, finishName, arrivalInfo,
    readConfig, recommend, suggestions, affiliateDisclosure } from "./recommend.mjs";
import { setShareResult } from "./share.mjs";

const byId = id => document.getElementById(id);
const form = byId("quiz");
const input = byId("minutes");
const results = byId("results");
const title = byId("heading");
const books = byId("books");
let config;
let active = false;
let rendered = "";
let reported = "";

function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

// Production GTM may enable these events only while analytics consent is granted.
function track(event, data) {
    if (window.audioQuizAnalyticsAllowed !== true || !Array.isArray(window.dataLayer) ||
        navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;
    window.dataLayer.push({ event, ...data });
}

function choices(name, options) {
    for (const [value, text] of options) {
        const label = element("label");
        const radio = element("input");
        Object.assign(radio, { type: "radio", name, value });
        label.append(radio, text);
        byId(name).append(label);
    }
}

choices("reserveMin", reserves.map(n => [n, n + "分"]));
choices("speed100", speeds.map(n => [n, speedLabel(n)]));
choices("genre", Object.entries(genres));
choices("mood", Object.entries(moods));

function setValues(values) {
    for (const [name, value] of Object.entries(values)) {
        if (["legMin", "legs", "speed100", "reserveMin", "genre", "mood"].includes(name)) {
            form.elements.namedItem(name).value = String(value);
        }
    }
}

function readForm() {
    const data = new FormData(form);
    return {
        legMin: parseMinutes(input.value), legs: Number(data.get("legs")),
        speed100: Number(data.get("speed100")), reserveMin: Number(data.get("reserveMin")),
        genre: data.get("genre"), mood: data.get("mood"),
    };
}

function showTime(q) {
    const { legMin, legs, reserveMin, speed100 } = q;
    for (const button of byId("presets").children) {
        button.setAttribute("aria-pressed", String(legMin === Number(button.dataset.min)));
    }
    byId("conversion").textContent = legMin >= 60 ? "＝ " + minutes(legMin) : "";
    byId("settings").textContent = "準備" + reserveMin + "分・" + speedLabel(speed100);
    const error = !legMin ? "片道の時間を1〜720の整数で入力してください。"
        : legMin <= reserveMin ? "準備時間を片道の移動時間より短くしてください。" : "";
    input.setAttribute("aria-invalid", String(Boolean(error)));
    byId("invalid").textContent = error;
    byId("invalid").hidden = !error;
    const notice = byId("availability");
    notice.replaceChildren();
    if (error) return false;
    const usable = legMin - reserveMin;
    const label = legs === 1 ? "聴ける時間は" : legs === 2 ? "片道" + usable + "分ずつ、合計"
        : legs === 10 ? "5日間の往復で合計" : "1日の往復で";
    notice.append(element("span", label), element("strong", minutes(usable * (legs || 2))));
    return true;
}

function showRoute(r, q, perLeg) {
    const route = element("div", undefined, "route");
    if (q.legs !== 1 && r.finishLeg === 1) route.append(element("p", "行きだけで聴き終わります"));
    function bar(label, used, spare) {
        const track = element("div", undefined, "track");
        track.setAttribute("aria-hidden", "true");
        const legend = element("div", undefined, "legend");
        for (const [key, text, seconds] of [["listen", "朗読", used], ["spare", "余り", spare],
            ["reserve", "降りる準備", q.reserveMin * 60]]) {
            if (seconds) {
                const part = element("i", undefined, key);
                part.style.flex = String(seconds);
                track.append(part);
            }
            legend.append(element("span", text + " " + duration(seconds), key));
        }
        route.append(element("b", label), track, legend);
    }
    // Identical full legs are grouped, even for a very short commute and a long book.
    if (r.finishLeg > 1) {
        bar(r.finishLeg === 2 ? "行き" : "最初の" + (r.finishLeg - 1) + "区間（各片道）", perLeg, 0);
    }
    bar(r.finishLeg === 1 ? "出発から到着まで" : finishName(r, q), r.used, r.spare);
    return route;
}

function bookCard(r, i, q, perLeg) {
    const b = r.book;
    const card = element("article", undefined, i ? "panel book" : "panel book best");
    const row = element("div", undefined, "meta");
    row.append(element("b", "おすすめ " + (i + 1)), genres[b.genre]);
    if (r.moodMatch) row.append(element("span", "✓ 気分に合う", "match"));
    card.append(row, element("h3", b.title), element("p", b.author, "author"),
        element("p", "朗読　" + b.reader, "hint"));
    const stats = element("div", undefined, "stats");
    const time = element("div");
    time.append(element("span", "通常 " + minutes(b.durationMin) + " → " + speedLabel(q.speed100)),
        element("strong", duration(r.listen)));
    const arrival = element("div");
    const { label, value } = arrivalInfo(r, q);
    arrival.append(element("span", label), element("strong", value));
    stats.append(time, arrival);
    card.append(stats);
    if (!i) card.append(showRoute(r, q, perLeg));
    const exact = element("details");
    exact.append(element("summary", "時間の詳細"), element("p", "朗読 " + duration(r.listen, true) +
        "（全" + r.finishLeg + "区間）／ 最後の区間の余り " + duration(r.spare, true) +
        " ／ 降りる準備 " + q.reserveMin + "分 ／ 到着まで " + duration(r.untilArrival, true)));
    const adUrl = config.bookAffiliateUrls[b.id];
    const link = element("a", adUrl ? "Amazonで作品の詳細を見る" : "Audibleで作品の詳細を見る", "book-link");
    if (adUrl) link.prepend(element("span", "PR", "pr"));
    link.href = adUrl || b.detailUrl;
    link.target = "_blank";
    link.rel = adUrl ? "sponsored noopener" : "noopener";
    link.addEventListener("click", () => track("audio_book_click", {
        edition_id: b.id, rank: i + 1, sponsored: Boolean(adUrl),
    }));
    card.append(exact, element("p", b.note, "note"), link);
    return card;
}

function clearResults() {
    rendered = "";
    results.hidden = true;
    byId("book-disclosure").hidden = true;
    byId("ad").hidden = true;
    byId("tools").hidden = true;
    byId("announcement").textContent = "";
    byId("suggestions").replaceChildren();
    books.replaceChildren();
    setShareResult(null);
}

function goTo(node) {
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: "start" });
}

function render(q) {
    const key = JSON.stringify(q);
    if (key === rendered) return;
    clearResults();
    const { results: items, limit, perLeg, hasMoodMatch } = recommend(config.books, q);
    const prefix = limit === null ? "期限を指定せずに選んだ" : duration(limit) + "以内に聴ける";
    title.textContent = items.length ? prefix + "おすすめ" + items.length + "作品" : "該当する作品は0件です";
    byId("conditions").textContent = [tripLabel(q), "準備" + q.reserveMin + "分",
        speedLabel(q.speed100), q.genre !== "any" && genres[q.genre], q.mood !== "any" && moods[q.mood]]
        .filter(Boolean).join(" ・ ");
    const message = byId("message");
    message.textContent = "";
    if (!items.length) {
        message.textContent = "今の条件に収まる作品は、掲載作品の中にありません。";
        for (const { label, patch } of suggestions(config.books, q)) {
            const button = element("button", label);
            button.addEventListener("click", () => {
                setValues(patch);
                update();
                title.focus({ preventScroll: true });
            });
            byId("suggestions").append(button);
        }
    } else {
        if (q.mood !== "any" && !hasMoodMatch) {
            message.textContent = "気分に一致する作品がないため、時間とジャンルで選びました。";
        }
        books.append(...items.map((r, i) => bookCard(r, i, q, perLeg)));
        byId("book-disclosure").hidden = !items.some(({ book }) => config.bookAffiliateUrls[book.id]);
        byId("tools").hidden = false;
        setShareResult(items[0], q, action => track("audio_share_action", { action }));
        if (config.affiliate) byId("ad").hidden = false;
    }
    results.hidden = false;
    byId("announcement").textContent = title.textContent;
    rendered = key;
}

// Update results on every keystroke, but count only committed input values.
function reportResult(q) {
    if (!rendered || rendered === reported) return;
    const bands = ["1-15", "16-30", "31-60", "61-120", "121+"];
    track("audio_quiz_result", {
        trip_range: bands[[15, 30, 60, 120, Infinity].findIndex(n => q.legMin <= n)],
        legs: q.legs, speed: q.speed100 / 100, genre: q.genre, shown: books.childElementCount,
        phase: reported ? "change" : "first", ad_shown: !byId("book-disclosure").hidden || !byId("ad").hidden,
    });
    reported = rendered;
}

function update(commit = true) {
    const q = readForm();
    if (!showTime(q)) {
        clearResults();
        return false;
    }
    if (active) {
        render(q);
        if (commit) reportResult(q);
    }
    return true;
}

function reset() {
    active = false;
    reported = "";
    clearResults();
    setValues(config.defaults);
    byId("options").open = false;
    byId("reset").parentElement.hidden = true;
    update();
}

form.addEventListener("input", event => update(event.target !== input));
input.addEventListener("change", () => {
    const value = parseMinutes(input.value);
    if (value) input.value = value;
    reportResult(readForm());
});
byId("presets").addEventListener("click", event => {
    const button = event.target.closest("button");
    if (button) {
        input.value = button.dataset.min;
        update();
    }
});
form.addEventListener("submit", event => {
    event.preventDefault();
    if (!update()) {
        input.focus();
        return;
    }
    if (!active) {
        active = true;
        byId("reset").parentElement.hidden = false;
        const q = readForm();
        render(q);
        reportResult(q);
    }
    goTo(title);
});
function editConditions() {
    const target = byId("presets").querySelector('[aria-pressed="true"]') || input;
    target.focus({ preventScroll: true });
    form.scrollIntoView({ block: "start" });
}

byId("adjust").addEventListener("click", editConditions);
byId("reset").addEventListener("click", () => {
    reset();
    editConditions();
});

async function load() {
    byId("loading").hidden = false;
    byId("failed").hidden = true;
    try {
        const response = await fetch("./config.json");
        if (!response.ok) throw new Error("HTTP " + response.status);
        config = readConfig(await response.json());
        if (config.affiliate) {
            const { operatorName, signupUrl } = config.affiliate;
            const link = byId("ad").querySelector("a");
            link.href = signupUrl;
            link.addEventListener("click", () => track("audio_signup_click", { placement: "below_results" }));
            byId("disclosure").textContent = affiliateDisclosure(operatorName);
        }
        reset();
        form.hidden = false;
    } catch {
        byId("failed").hidden = false;
    } finally {
        byId("loading").hidden = true;
    }
}

byId("retry").addEventListener("click", load);
load();
