import { checkBookUrl } from "./book-links.mjs";

const byId = id => document.getElementById(id);
const query = byId("query");
const filters = [...document.querySelectorAll("[data-filter]")];
const save = byId("save");
let rows = [];
let filter = "all";
let saving = false;
let savedTag = "";

function feedback(message, state = "") {
    byId("feedback").textContent = message;
    byId("feedback").className = state;
}

function normalize(text) {
    return text.normalize("NFKC").toLowerCase().replaceAll("&", "アンド").replace(/\s/g, "");
}

// Only use a tag already shared by the saved product links. Never infer an Amazon ASIN from the Audible ID.
function setSavedTag(links) {
    const tags = new Set(links.filter(link => checkBookUrl(link).asin)
        .map(link => new URL(link).searchParams.get("tag")));
    savedTag = tags.size === 1 ? [...tags][0] : "";
    byId("format").hidden = !savedTag;
}

function productLink(input) {
    const value = input.trim();
    if (!value || !savedTag) return value;
    let asin = value.toUpperCase();
    if (!/^[A-Z0-9]{10}$/.test(asin)) {
        if (!/^https:\/\/(?:www\.)?amazon\.co\.jp\//i.test(value) || /[\\\s#]/.test(value)) return value;
        const url = new URL(value);
        if (url.searchParams.has("tag")) return value;
        url.searchParams.set("tag", savedTag);
        asin = checkBookUrl(url.href).asin;
        if (!asin) return value;
    }
    return "https://www.amazon.co.jp/dp/" + asin + "/ref=nosim?tag=" + savedTag;
}

function updateRow(row) {
    const { book, input, tr } = row;
    const value = productLink(input.value);
    row.url = value;
    const { error, asin } = value ? checkBookUrl(value) : {};
    row.changed = value !== book.url;
    row.error = error;
    input.placeholder = savedTag ? "Amazonの商品ASIN または URL" : "広告URL";
    input.setAttribute("aria-invalid", Boolean(error));
    tr.querySelector(".clear").hidden = !input.value;
    tr.querySelector(".undo").hidden = !row.changed;
    const state = tr.querySelector(".state");
    const action = row.changed ? (value ? "未保存" : "削除予定") : (value ? "設定済み" : "未設定");
    const hint = asin === null ? "　短縮URLの遷移先をご確認ください" :
        asin ? "　Amazon商品ASIN " + asin : "";
    const preview = tr.querySelector(".product");
    preview.hidden = !asin;
    if (asin) preview.href = "https://www.amazon.co.jp/dp/" + asin;
    else preview.removeAttribute("href");
    state.textContent = error || action + hint;
    state.className = "state " + (error ? "error" : row.changed ? "dirty" : value ? "set" : "empty");
}

function updateSummary() {
    const count = rows.filter(row => row.changed).length;
    const errors = rows.filter(row => row.error).length;
    const shown = rows.filter(row => !row.tr.hidden).length;
    save.disabled = !count || !!errors || saving;
    save.textContent = count ? count + "件を保存" : "変更を保存";
    byId("review").hidden = !errors;
    if (saving) feedback("保存しています…");
    else if (errors) feedback(errors + "件の広告URLを確認してください。", "error");
    else if (count) feedback("未保存の変更が" + count + "件あります。絞り込みで非表示の変更も保存します。");
    else feedback(shown + "件を表示中　保存先は手元のconfig.jsonです。");
}

// Filter by saved state so that a row stays in place while its URL is being edited.
function display(next = filter) {
    filter = next;
    const terms = query.value.trim().split(/\s+/).map(normalize);
    const set = rows.filter(row => row.book.url).length;
    const counts = { all: rows.length, set, empty: rows.length - set };
    for (const button of filters) {
        button.setAttribute("aria-pressed", button.dataset.filter === filter);
        button.querySelector("b").textContent = counts[button.dataset.filter];
    }
    for (const row of rows) {
        const matches = filter === "all" || (filter === "set") === Boolean(row.book.url);
        const search = row.search + " " + (checkBookUrl(row.book.url).asin ?? "").toLowerCase();
        row.tr.hidden = !matches || !terms.every(term => search.includes(term));
    }
    byId("empty").hidden = rows.some(row => !row.tr.hidden);
    updateSummary();
}

function makeRow(book) {
    const tr = byId("book-row").content.firstElementChild.cloneNode(true);
    const part = selector => tr.querySelector(selector);
    const input = part("input");
    const row = { book, tr, input, search: normalize([book.title, book.author, book.reader, book.id].join(" ")) };
    tr.dataset.id = book.id;
    part(".title").textContent = book.title;
    part(".title").href = book.detailUrl;
    part(".title").title = "Audibleで朗読版を確認";
    part(".author").textContent = book.author + "　朗読 " + book.reader;
    part(".id").textContent = "Audible " + book.id;
    part(".amazon").href = "https://www.amazon.co.jp/s?k=" + encodeURIComponent(book.title + " " + book.author + " Audible");
    part(".off").hidden = book.enabled;
    part(".state").id = "state-" + book.id;
    input.setAttribute("aria-describedby", part(".state").id);
    input.setAttribute("aria-label", book.title + "（" + book.id + "）の広告URL");
    input.value = book.url;
    input.addEventListener("input", () => {
        updateRow(row);
        updateSummary();
    });
    input.addEventListener("change", () => {
        if (!row.error) input.value = row.url;
    });
    function replace(value) {
        input.value = value;
        updateRow(row);
        updateSummary();
        input.focus();
    }
    part(".clear").setAttribute("aria-label", book.title + "の広告URLを消去");
    part(".clear").addEventListener("click", () => replace(""));
    part(".undo").addEventListener("click", () => replace(book.url));
    updateRow(row);
    return row;
}

async function request(options) {
    const response = await fetch("/settings", options);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "設定を処理できませんでした。");
    return result;
}

query.addEventListener("input", () => display());
for (const button of filters) button.addEventListener("click", () => display(button.dataset.filter));
function showAll() {
    query.value = "";
    display("all");
}
byId("show-all").addEventListener("click", () => {
    showAll();
    query.focus();
});
byId("review").addEventListener("click", () => {
    showAll();
    rows.find(row => row.error)?.input.focus();
});
window.addEventListener("beforeunload", event => {
    if (rows.some(row => row.changed)) {
        event.preventDefault();
        event.returnValue = true;
    }
});

save.addEventListener("click", async () => {
    const changes = rows.filter(row => row.changed).map(({ book, url }) => ({
        id: book.id, previous: book.url, url,
    }));
    if (saving || !changes.length || rows.some(row => row.error)) return;
    saving = true;
    byId("rows").inert = true;
    updateSummary();
    let message, state;
    try {
        const { urls } = await request({
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ changes }),
        });
        setSavedTag(Object.values(urls));
        for (const row of rows) {
            row.book.url = urls[row.book.id] ?? "";
            row.input.value = row.book.url;
            updateRow(row);
        }
        message = changes.length + "件を保存しました。公開にはconfig.jsonのコミットとプッシュが必要です。";
        state = "success";
    } catch (error) {
        message = error.message;
        state = "error";
    } finally {
        saving = false;
        byId("rows").inert = false;
        display();
        feedback(message, state);
    }
});

try {
    const { books } = await request();
    setSavedTag(books.map(book => book.url));
    rows = books.map(makeRow);
    byId("rows").replaceChildren(...rows.map(row => row.tr));
    query.disabled = false;
    display();
} catch (error) {
    feedback("書籍を読み込めませんでした。" + error.message, "error");
}
