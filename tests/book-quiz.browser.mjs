// Use the development build at a nested URL. Never visit an external site or touch the real clipboard.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { prepare, recommend } from "../book-quiz/recommend.mjs";

const { chromium, webkit } = await import(process.argv[2] ? pathToFileURL(process.argv[2]) : "playwright-core");
const browser = process.argv[3] === "webkit" ? await webkit.launch() : await chromium.launch({ channel: "chrome" });
const site = new URL("../_site/", import.meta.url);
const root = "http://127.0.0.1/project/";
const url = root + "book-quiz/";
const key = "book-quiz:/project/book-quiz/";
const pageHTML = readFileSync(new URL("book-quiz/index.html", site), "utf8");
const embedded = pageHTML.match(/id="quiz-data">(.*?)<\/script>/s)[1];
const data = JSON.parse(embedded);
const { groups, byId, version } = prepare(data);
const target = byId.get("D03").target;
const errors = [];

async function open(options) {
    const context = await browser.newContext({ locale: "ja-JP", reducedMotion: "reduce", ...options });
    await context.route("**/*", route => {
        const request = route.request().url();
        if (!request.startsWith(root)) {
            errors.push(request);
            return route.abort();
        }
        const path = new URL(request).pathname.slice(new URL(root).pathname.length);
        const file = fileURLToPath(new URL(path + (path.endsWith("/") || !path ? "index.html" : ""), site));
        if (!existsSync(file)) errors.push(path);
        return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(4500);
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => {
        window.dataLayer = [];
        Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    });
    return page;
}

let page;
const el = selector => page.locator(selector);
const click = selector => el(selector).click();
const match = async (selector, pattern) => assert.match(await el(selector).innerText(), pattern, selector);
const visible = async (selector, expected = true) => assert.equal(await el(selector).isVisible(), expected, selector);
const state = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
const titles = () => el(".book-title").allTextContents();
const selected = () => el("#choices [aria-pressed=true]").innerText();
const answer = async values => {
    for (const value of values) await el("#choices button").nth(value - 1).press("Enter");
};
const seed = async value => {
    await page.evaluate(([key, raw]) => localStorage.setItem(key, raw), [key, value]);
    await page.reload();
};

async function layout() {
    const actual = await page.evaluate(() => {
        const items = document.querySelectorAll("button, summary, nav a, .identity, input, select, .primary");
        const panel = document.querySelector("dialog[open]");
        return {
            width: document.documentElement.scrollWidth - innerWidth,
            dialog: panel ? panel.scrollWidth - panel.clientWidth : 0,
            small: [...items].filter(i => i.offsetHeight && i.offsetHeight < 44).map(i => i.outerHTML),
        };
    });
    assert.deepEqual(actual, { width: 0, dialog: 0, small: [] });
}

async function checkDisclosure(aboutOpen = false) {
    const { amazon } = data.catalog;
    const text = await el("body").innerText();
    assert.doesNotMatch(text, /\bPR\b/);
    if (aboutOpen && amazon.enabled) {
        const expected = amazon.disclosure.replace("{operatorName}", amazon.operatorName);
        assert.equal(await el("dialog[open] .disclosure").innerText(), expected);
        assert.equal(text.split(expected).length - 1, 1);
    } else {
        assert.doesNotMatch(text, /Amazon のアソシエイト/);
    }
}

async function checkOffers(selector, books) {
    const { amazon } = data.catalog;
    const count = books.filter(book => book.asin).length;
    if (!amazon.enabled || !count) {
        assert.equal(await el(selector + " .offer").count(), 0);
        return;
    }
    await el(selector + " a.offer").nth(count - 1).waitFor({ state: "attached" });
    await checkDisclosure();
    assert.doesNotMatch((await el(selector).allTextContents()).join("\n"), /\bPR\b|Amazon のアソシエイト/);
    const actual = await el(selector).evaluateAll(items => items.map(item => {
        const link = item.querySelector("a.offer");
        if (!link) return null;
        return {
            text: link.textContent, label: link.getAttribute("aria-label"), href: link.href,
            sponsored: link.relList.contains("sponsored") && link.relList.contains("noopener"),
            newTab: link.target === "_blank",
        };
    }));
    assert.deepEqual(actual, books.map(book => !book.asin ? null : ({
        text: "Amazonで見る", label: `Amazonで見る（『${book.title}』、新しいタブ）`,
        href: book.manualUrl || `https://www.amazon.co.jp/dp/${book.asin}/ref=nosim?tag=${amazon.associateTag}`,
        sponsored: true, newTab: true,
    })));
}

async function checkShelf() {
    await el("#shelf input").waitFor();
    await checkOffers("#shelf details", [...byId.values()]);
    await match(".filters [role=status]", /100冊/);
    await el("#shelf input").fill("海街ＤＩＡＲＹ");
    await match(".filters [role=status]", /^1冊/);
    await match("#shelf details:visible", /海街diary/);
    await el("#shelf input").fill("ﾌﾟﾛｼﾞｪｸﾄ");
    await match("#shelf details:visible", /プロジェクト・ヘイル・メアリー 上/);
    await el("#shelf input").fill("こころ夏目");
    await match(".filters [role=status]", /^0冊/);
    await el("#shelf input").fill("星新一");
    await el("#shelf select").selectOption("D");
    await click("#book-D03 summary");
    await match("#book-D03 [itemprop=description]", /人間そっくり/);
    await visible("#book-D03 a.offer", data.catalog.amazon.enabled && !!byId.get("D03").asin);
    await layout();
    await el("#shelf select").selectOption("G");
    await match(".filters [role=status]", /^0冊/);
    await layout();
    await click(".filters button");
    assert.equal(await el("#shelf details:visible").count(), 100);
    await el("#shelf select").selectOption("J");
    assert.equal(await el("#shelf details:visible").count(), 5);
    await click(".filters button");
    await layout();
}

try {
    console.log(browser.browserType().name(), browser.version());
    page = await open({ isMobile: true, hasTouch: true });
    await page.goto(root);
    await click('.home-note a[href="book-quiz/"]');
    assert.equal(page.url(), url);
    await el("#start:enabled").waitFor();
    await checkDisclosure();
    await click("#info");
    await checkDisclosure(true);
    await page.keyboard.press("Escape");
    await el("#about-slot #about").waitFor();
    await checkDisclosure();
    for (const [width, height] of [[320, 568], [375, 667], [390, 844], [768, 1024], [1280, 800]]) {
        await page.setViewportSize({ width, height });
        await layout();
        const start = await el("#start").boundingBox();
        assert.ok(start.y + start.height <= height, width + "px start below fold");
        const image = await el(".reading").evaluate(async image => {
            await image.decode();
            return [image.naturalWidth, image.naturalHeight, Math.round(100 * image.width / image.height)];
        });
        assert.deepEqual(image.slice(0, 2), [1536, 1024]);
        assert.ok(Math.abs(image[2] - 150) <= 1);
        await el("#start").tap();
        await visible("#hint");
        await match("#question h1", /知らない駅/);
        assert.equal(await el(".offer:visible").count(), 0);
        await layout();
        await click("#back");
        await visible("#home");
    }
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => document.documentElement.style.fontSize = "200%");
    await layout();
    await page.reload();
    await page.goto(root + "others/");
    await click('a[href="../book-quiz/"]');
    await el("#start:enabled").press("Enter");
    await el("#choices button").first().dblclick();
    await match("#current", /^2$/);
    assert.deepEqual((await state()).answers, [1]);
    await click("#back");
    assert.match(await selected(), /古い写真/);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await match("#current", /^2$/);
    assert.deepEqual((await state()).answers, [2]);
    await visible("#hint", false);
    assert.equal(await page.evaluate(() => document.activeElement.matches("#question h1")), true);
    console.log("✓ responsive layout, heading focus, touch, double clicks and key repeats");

    await answer(target.slice(1, 7));
    await click("#back");
    await click("#back");
    const before = await state();
    assert.equal(before.index, 5);
    assert.deepEqual(before.answers, target.slice(0, 7));
    await el("#browse").press("Enter");
    await checkShelf();
    await page.keyboard.press("Escape");
    await click("#info");
    await checkDisclosure(true);
    await click("dialog details:first-of-type summary");
    await match("dialog", /20ジャンル/);
    await click("dialog button[autofocus]");
    await checkDisclosure();
    assert.deepEqual(await state(), before);
    await match("#current", /^6$/);
    assert.match(await selected(), /水の底/);
    await click("#pause");
    await match("#start", /続きから（7問回答済み）/);
    await page.reload();
    await el("#start:enabled").press("Enter");
    await match("#current", /^6$/);
    await click("#pause");
    page.once("dialog", d => d.dismiss());
    await click("#fresh");
    assert.deepEqual(await state(), before);
    await el("#start:enabled").press("Enter");
    await answer([2]);
    assert.equal((await state()).answers[6], target[6]);
    await click("#back");
    await answer(target.slice(5));
    assert.deepEqual((await state()).answers, target);
    const expected = recommend(groups, target).map(r => r.book.title);
    assert.deepEqual(await titles(), expected);
    await match("#primary-book dt:first-child", /味の想像がつかない一粒/);
    await match("#primary-book", /すぐに一周できる小さな庭/);
    await checkOffers("#result .pick", recommend(groups, target).map(r => r.book));
    await click("#info");
    await checkDisclosure(true);
    await click("dialog button[autofocus]");
    await click("#browse");
    await el("#shelf input").waitFor();
    await checkDisclosure();
    await page.keyboard.press("Escape");
    await layout();
    assert.equal(page.url(), url);
    assert.deepEqual(await page.evaluate(() => dataLayer), []);
    console.log("✓ shelf normalization & filtering, panels, saved cursor, correction and 16 answers");

    await click("#copy");
    const share = await el("#share-text").inputValue();
    assert.equal(share, ["次に読む本診断", ...recommend(groups, target).map(({ book }) =>
        `『${book.title}』 ${book.author}`), url].join("\n"));
    await click("#primary-book .read");
    await visible("#share-text", false);
    assert.ok(!(await titles()).includes(expected[0]));
    await checkOffers("#result .pick", recommend(groups, target, ["D03"]).map(r => r.book));
    await click("#undo");
    assert.deepEqual(await titles(), expected);
    await click("#alternatives .pick:first-child .read");
    const excluded = (await state()).excluded;
    await page.reload();
    await match("#start", /前回の結果を見る/);
    await click("#start");
    await click("#review");
    assert.equal(await el("#answers li").count(), 16);
    await layout();
    await click("#answers li:first-child button");
    await answer([4]);
    const edited = [4, ...target.slice(1)];
    assert.deepEqual(await state(), { version, index: 16, answers: edited, excluded });
    assert.deepEqual(await titles(), recommend(groups, edited, excluded).map(r => r.book.title));
    await checkOffers("#result .pick", recommend(groups, edited, excluded).map(r => r.book));
    await click("#excluded summary");
    await click("#excluded li button");
    assert.deepEqual((await state()).excluded, []);
    await page.evaluate(() => localStorage.setItem("keep", "other quiz"));
    page.once("dialog", d => d.dismiss());
    await click("#restart");
    await visible("#result");
    page.once("dialog", d => d.accept());
    await click("#restart");
    await match("#current", /^1$/);
    assert.equal(await state(), null);
    await answer([2]);
    await click("#info");
    await click("dialog details:last-of-type summary");
    page.once("dialog", d => d.accept());
    await click("#clear");
    await visible("#home");
    assert.equal(await state(), null);
    assert.equal(await page.evaluate(() => localStorage.getItem("keep")), "other quiz");
    console.log("✓ copy fallback, undo, review, confirmation and isolated reset");

    const completed = { version, answers: Array(16).fill(1), index: 16, excluded: [] };
    for (const raw of ["{", JSON.stringify({ ...completed, version: version - 1 }),
        JSON.stringify({ ...completed, index: 17 })]) {
        await seed(raw);
        await match("#start", /診断をはじめる/);
        await match("#storage-notice", /読み込めません/);
    }
    await seed(JSON.stringify(completed));
    await click("#start");
    assert.equal(await el(".tie:visible").count(), 2);
    for (const remaining of [2, 1, 0]) {
        await seed(JSON.stringify({ ...completed, excluded: [...byId.keys()].slice(remaining * 5) }));
        await click("#start");
        assert.equal((await titles()).length, remaining);
        await layout();
    }
    await match("#result h1", /候補がすべて既読/);
    await visible("#copy", false);
    await el("#excluded li button").first().click();
    assert.deepEqual(await titles(), ["こころ"]);
    console.log("✓ corrupt saves, incompatible versions, ties and two, one or zero genres");
    await page.context().close();

    page = await open();
    await page.addInitScript(() => {
        Object.defineProperty(window, "localStorage", { get: () => { throw new Error("blocked"); } });
        Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { window.copied = text; } } });
    });
    await page.goto(url + "?source=test");
    await match("#storage-notice", /保存できません/);
    await el("#start:enabled").press("Enter");
    await answer(target.slice(0, 4));
    await click("#browse");
    await el("#shelf input").waitFor();
    await page.keyboard.press("Escape");
    await answer(target.slice(4));
    assert.deepEqual(await titles(), expected);
    await click("#copy");
    assert.equal(await page.evaluate(() => window.copied), share);
    await layout();
    await page.goto(url + "books/");
    await checkShelf();
    await page.context().close();

    page = await open({ javaScriptEnabled: false });
    await page.goto(url);
    await click("#browse");
    assert.equal(page.url(), url + "books/");
    assert.equal(await el("#shelf details").count(), 100);
    await click("#book-D03 summary");
    await visible("#book-D03 p");
    await page.context().close();
    console.log("✓ denied storage, clean clipboard text, standalone bookshelf with and without JavaScript");

    page = await open();
    const mock = structuredClone(data);
    mock.catalog.amazon.enabled = true;
    mock.catalog.amazon.associateTag = "test-22";
    for (const book of mock.catalog.genres.flatMap(genre => genre.books)) {
        Object.assign(book, { asin: null, verifiedOn: null, manualUrl: null });
        if (book.id === "D03") Object.assign(book, { asin: "TEST000003", verifiedOn: "2026-12-31" });
    }
    await page.route(url, route => route.fulfill({
        contentType: "text/html", body: pageHTML.replace(embedded, JSON.stringify(mock)),
    }));
    await page.goto(url);
    await seed(JSON.stringify({ ...completed, answers: target }));
    await click("#start");
    assert.deepEqual(await titles(), expected);
    await el(".offer").waitFor();
    assert.equal(await el(".offer").count(), 1);
    await match("#primary-book a.offer", /^Amazonで見る$/);
    await checkDisclosure();
    await click("#copy");
    assert.equal(await el("#share-text").inputValue(), share);
    await page.route(root + "others/language-quiz/js/amazon.js", route => route.fulfill({ status: 503 }));
    await page.reload();
    await click("#start");
    assert.deepEqual(await titles(), expected);
    assert.equal(await el(".offer").count(), 0);
    mock.questions.questions[0].choices.pop();
    await page.reload();
    await visible("#failure");
    await visible("#start", false);
    await click("#browse");
    await el("#shelf input").waitFor();
    assert.deepEqual(errors, []);
    console.log("✓ isolated mock advertising, damaged quiz data, no external requests or uncaught errors");
} finally {
    await browser.close();
}
