// Run after make build. The site is mounted under /project/ and all external requests are blocked.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const { chromium, webkit } = await import(process.argv[2] ? pathToFileURL(process.argv[2]) : "playwright-core");
const browser = process.argv[3] === "webkit" ? await webkit.launch() : await chromium.launch({ channel: "chrome" });
const root = "http://127.0.0.1/project/";
const url = root + "others/audiobook-quiz/";
const site = new URL("../_site/", import.meta.url);
const catalog = {
    ...JSON.parse(readFileSync(new URL("others/audiobook-quiz/config.json", site))),
    affiliate: { enabled: false }, bookAffiliateUrls: {},
};
const forbidden = [];
const errors = [];
let data = catalog;
const context = await browser.newContext({ locale: "ja-JP", isMobile: true, hasTouch: true });
await context.route("**/*", route => {
    const request = route.request().url();
    // In WebKit the browser's own preview blob can pass through the route handler.
    if (request.startsWith("blob:" + new URL(root).origin + "/")) return route.continue();
    if (!request.startsWith(root)) {
        forbidden.push(request);
        return route.abort();
    }
    if (request === url + "config.json") {
        return data ? route.fulfill({ json: data }) : route.fulfill({ status: 503 });
    }
    const path = fileURLToPath(new URL(request.slice(root.length) + (request.endsWith("/") ? "index.html" : ""), site));
    return existsSync(path) ? route.fulfill({ path }) : route.fulfill({ status: 404 });
});
const page = await context.newPage();
page.on("pageerror", e => errors.push(e.message));
page.setDefaultTimeout(5000);
const el = selector => page.locator(selector);
const titles = () => el("#books h3").allTextContents();
const choose = (name, value) => el('label:has(input[name="' + name + '"][value="' + value + '"])').click();
const layout = async () => {
    const [width, scroll, small] = await page.evaluate(() => [
        innerWidth, document.documentElement.scrollWidth,
        [...document.querySelectorAll("button, .choices label, summary")].filter(b => b.offsetHeight &&
            (b.offsetHeight < 44 || b.offsetWidth < 44)).map(b => b.textContent),
    ]);
    assert.equal(scroll, width);
    assert.deepEqual(small, []);
};

try {
    console.log(browser.browserType().name(), browser.version());
    await page.addInitScript(() => {
        Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    });
    await page.goto(root);
    await el('.home-note a[href="others/audiobook-quiz/"]').click();
    await el('nav a[href="../"]').click();
    await el('a[href="./audiobook-quiz/"]').click();
    assert.equal(page.url(), url);
    for (const [width, height] of [[320, 568], [375, 667], [390, 844], [768, 1024], [1280, 800]]) {
        await page.setViewportSize({ width, height });
        await page.reload();
        await el("#quiz").waitFor();
        assert.equal(await el("#minutes").inputValue(), "30");
        assert.equal(await el(".periods label").count(), 4);
        await layout();
        const button = await el("#quiz .primary").boundingBox();
        assert.ok(button.y + button.height <= height, width + "px viewport, button bottom " + (button.y + button.height));
        await el("#quiz .primary").press("Enter");
        assert.equal(await page.evaluate(() => document.activeElement.id), "heading");
        assert.deepEqual(await titles(), ["どんぐりと山猫", "よだかの星", "桃太郎"]);
        assert.equal(await el("#ad").isVisible(), false);
        assert.equal(await el("#book-disclosure").isVisible(), false);
        assert.equal(await el(".book-link[rel='noopener']").count(), 3);
        assert.match(await el(".best .stats").textContent(), /残り7分/);
        await layout();
        await el("#adjust").click();
        await el("#options summary").press("Enter");
        await layout();
        await el('.periods input[value="1"]').press("ArrowRight");
        assert.equal((await titles())[0], "走れメロス");
        assert.equal(await el(".track").count(), 2);
        await choose("legs", 10);
        await choose("genre", "money");
        assert.match(await el("#heading").textContent(), /4時間10分/);
        assert.match(await el(".best .stats").textContent(), /日目/);
        await choose("legs", 0);
        await choose("mood", "learn");
        assert.equal(await el(".match").count(), 3);
        await layout();
        console.log("✓", width, "px, 4 periods, keyboard & layout");
    }

    await el("#reset").click();
    assert.equal(await el("#results").isVisible(), false);
    await el("#minutes").fill("　３０ ");
    await el("#quiz .primary").click();
    assert.equal(await el("#minutes").inputValue(), "30");
    await el("#share").click();
    assert.match(await el("#copy").inputValue(), /どんぐりと山猫.*\nhttps:\/\/y0under.github.io\/others\/audiobook-quiz\/$/);
    await el("#save:enabled").click();
    await page.waitForFunction(() => document.querySelector("#preview").naturalWidth > 0);
    assert.deepEqual(await el("#preview").evaluate(img => [img.naturalWidth, img.naturalHeight]), [1200, 630]);
    for (const invalid of ["5", "", "1.2", "-4", "721", "1e2"]) {
        await el("#minutes").fill(invalid);
        assert.equal(await el("#results").isVisible(), false);
        assert.equal(await el(".book-link").count(), 0);
        assert.equal(await el("#preview").getAttribute("src"), null);
        assert.equal(await el("#invalid").isVisible(), true);
    }
    await el("#minutes").fill("10");
    assert.equal(await el("#tools").isVisible(), false);
    assert.equal(await el("#suggestions button").count(), 2);
    await el("#suggestions button").last().click();
    assert.equal(await el("#minutes").inputValue(), "11");
    assert.equal((await titles()).length, 1);
    await el('[data-min="150"]').click();
    await el("#options summary").click();
    await choose("genre", "mystery");
    await choose("speed100", 120);
    assert.equal((await titles())[0], "誰かが私を殺した");
    assert.match(await el(".best details").textContent(), /2時間19分10秒/);
    await choose("speed100", 100);
    assert.equal((await titles())[0], "桂文我 怪噺 二十一");
    await choose("mood", "easy");
    assert.match(await el("#message").textContent(), /気分に一致する作品がない/);
    console.log("✓ validation, recovery, text sharing, PNG and recalculation");

    const [a, b, c] = ["donguri", "yodaka", "momo"].map(work => catalog.books.find(book => book.workId === work));
    const urlA = "https://www.amazon.co.jp/dp/" + a.id + "/ref=nosim?tag=books-22";
    const urlC = "https://amzn.to/abc123";
    data = { ...catalog, bookAffiliateUrls: { [a.id]: urlA, [b.id]: "javascript:alert(1)", [c.id]: urlC } };
    await page.reload();
    await page.evaluate(() => {
        window.dataLayer = [];
        window.audioQuizAnalyticsAllowed = true;
    });
    await page.setViewportSize({ width: 320, height: 568 });
    await el("#quiz .primary").click();
    assert.deepEqual(await titles(), [a.title, b.title, c.title]);
    assert.equal(await el("#book-disclosure").isVisible(), true);
    assert.match(await el("#book-disclosure").textContent(), /Amazon のアソシエイトとして、y0_は/);
    assert.equal(await el("#ad").isVisible(), false);
    const links = el("#books .book-link");
    assert.deepEqual(await links.evaluateAll(nodes => nodes.map(n => n.getAttribute("href"))), [urlA, b.detailUrl, urlC]);
    assert.equal(await el(".book-link[rel='sponsored noopener'] .pr").count(), 2);
    assert.equal(await links.nth(1).textContent(), "Audibleで作品の詳細を見る");
    assert.equal(await links.nth(1).getAttribute("rel"), "noopener");
    await layout();
    await el("#share").click();
    assert.doesNotMatch(await el("#copy").inputValue(), /amazon|amzn|books-22/);
    await links.first().evaluate(link => {
        link.addEventListener("click", event => event.preventDefault(), { once: true });
        link.click();
    });
    const events = await page.evaluate(() => window.dataLayer);
    assert.equal(events[0].ad_shown, true);
    assert.equal(events.at(-1).sponsored, true);
    assert.doesNotMatch(JSON.stringify(events), /amazon|amzn|books-22/);
    await el('[data-min="15"]').click();
    assert.equal(await el("#book-disclosure").isVisible(), false);
    assert.equal(await el(".book-link[rel='sponsored noopener']").count(), 0);
    assert.equal(await page.evaluate(() => window.dataLayer.at(-1).ad_shown), false);
    console.log("✓ per-book links, disclosure, fallback, recalculation and sharing without advertising data");

    data = null;
    await page.reload();
    await el("#failed").waitFor();
    data = { ...catalog, books: [{}] };
    await el("#retry").click();
    await el("#failed").waitFor();
    const first = { ...catalog.books[0], title: "<i>本</i>".repeat(55) };
    data = { ...catalog, books: [null, first], affiliate: { enabled: true, operatorName: "掲載者",
        signupUrl: "https://www.amazon.co.jp/b/ref=demo?node=123&tag=demo-22" } };
    await el("#retry").click();
    await el("#quiz").waitFor();
    await page.evaluate(() => {
        window.dataLayer = [];
        Object.defineProperty(navigator, "canShare", { value: () => true });
        Object.defineProperty(navigator, "share", { value: async payload => {
            window.shared = payload;
            throw new DOMException("cancel", "AbortError");
        } });
    });
    await el("#quiz .primary").click();
    assert.deepEqual(await titles(), [first.title]);
    assert.equal(await el("#ad a[rel='sponsored noopener']").isVisible(), true);
    assert.equal(await el("#ad a").getAttribute("href"), data.affiliate.signupUrl);
    assert.equal(await el("#disclosure").textContent(), "Amazon のアソシエイトとして、掲載者は適格販売により収入を得ています。");
    assert.equal(await page.evaluate(() => window.dataLayer.length), 0);
    await el("#save:enabled").waitFor();
    await el("#share").click();
    assert.equal(await page.evaluate(() => window.shared.files[0].type), "image/png");
    assert.equal(await el("#copy").isVisible(), false);
    await layout();
    await page.evaluate(() => { window.audioQuizAnalyticsAllowed = true; });
    await el('[data-min="60"]').click();
    await el('[data-min="60"]').click();
    assert.equal(await page.evaluate(() => window.dataLayer.length), 1);
    assert.ok(!JSON.stringify(await page.evaluate(() => window.dataLayer)).includes("demo-22"));
    await el("#minutes").fill("12");
    await el("#minutes").fill("120");
    assert.equal(await page.evaluate(() => window.dataLayer.length), 1);
    await el("#minutes").press("Tab");
    assert.deepEqual(await page.evaluate(() => window.dataLayer.map(e => e.trip_range)), ["31-60", "61-120"]);
    await page.evaluate(() => { HTMLCanvasElement.prototype.toBlob = callback => callback(null); });
    await el('[data-min="45"]').click();
    assert.equal(await el("#save").isDisabled(), true);
    assert.equal((await titles()).length, 1);
    await el("#minutes").fill("10");
    assert.equal(await el("#ad").isVisible(), false);
    assert.deepEqual(errors, []);
    assert.deepEqual(forbidden, []);
    console.log("✓ loading errors, retry, long title, share cancellation, canvas failure, consent and PR");
} finally {
    await browser.close();
}
