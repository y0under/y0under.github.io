// Run against the development build. No network, clipboard or clicks on real Amazon links.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { todayJST } from "../others/suitcase-selector/catalog.mjs";
import { recommend } from "../others/suitcase-selector/recommend.mjs";

const { chromium } = await import(process.argv[2] ? pathToFileURL(process.argv[2]) : "playwright-core");
const browser = await chromium.launch({ channel: "chrome" });
const root = "http://127.0.0.1/project/";
const url = root + "others/suitcase-selector/";
const site = new URL("../_site/", import.meta.url);
const read = file => JSON.parse(readFileSync(new URL("others/suitcase-selector/" + file, site)));
const checkedOn = "2026-12-29";
const published = read("config.json");
const config = { ...published, affiliate: { enabled: false } };
// Test products are independent of inventory changes, including an empty real catalog.
const catalog = [25, 35, 40, 42, 45, 55, 75].map(capacityL => ({
    id: "test-" + capacityL, brand: "テスト", model: "型番" + capacityL, enabled: true, emptyG: 2600,
    includesProtrusions: true, checkedOn, sourceUrl: "https://example.org/" + capacityL,
    states: [{ mode: "closed", capacityL, outerMm: capacityL <= 40 ? [550, 400, 200] : [590, 410, 240] }],
}));
const rules = read("data/cabin-rules.json").map(r => ({ ...r, checkedOn }));
let settings = config, products = catalog, cabin = rules;
let pendingCatalog;
const errors = [];

async function openPage(options) {
    const context = await browser.newContext({ locale: "ja-JP", ...options });
    await context.route("**/*", async route => {
        const request = route.request().url();
        if (!request.startsWith(root)) {
            errors.push("external request: " + request);
            return route.abort();
        }
        if (request === url + "data/products.json" && pendingCatalog) await pendingCatalog;
        const data = {
            [url + "config.json"]: settings,
            [url + "data/products.json"]: products,
            [url + "data/cabin-rules.json"]: cabin,
        };
        if (Object.hasOwn(data, request)) {
            return data[request] ? route.fulfill({ json: data[request] }) : route.fulfill({ status: 503 });
        }
        const path = fileURLToPath(new URL(request.slice(root.length) + (request.endsWith("/") ? "index.html" : ""), site));
        return existsSync(path) ? route.fulfill({ path }) : route.fulfill({ status: 404 });
    });
    const p = await context.newPage();
    p.on("pageerror", e => errors.push(e.message));
    p.setDefaultTimeout(5000);
    await p.clock.setFixedTime(new Date(checkedOn + "T12:00:00+09:00"));
    await p.addInitScript(() => {
        window.dataLayer = [];
        Object.defineProperty(navigator, "clipboard", { value: undefined });
        document.addEventListener("click", e => {
            if (e.target.closest(".offer")) e.preventDefault();
        }, true);
    });
    return p;
}

let page;
const el = selector => page.locator(selector);
const click = selector => el(selector).click();
const visible = async (selector, expected = true) => assert.equal(await el(selector).isVisible(), expected, selector);
const match = async (selector, pattern) => assert.match(await el(selector).innerText(), pattern, selector);
const count = async (selector, n) => assert.equal(await el(selector).count(), n, selector);
const input = async (id, value) => {
    await el("#" + id).fill(value);
    await el("#" + id).blur();
};
const choose = (name, value) => click('label:has(input[name="' + name + '"][value="' + value + '"])');
const select = (id, value) => el("#" + id).selectOption(value);
const events = () => page.evaluate(() => window.dataLayer);
const ready = async () => {
    await page.goto(url);
    await el("#conditions").waitFor();
};
async function layout() {
    const report = await page.evaluate(() => {
        const targets = document.querySelectorAll("button, .choices label, summary, select, input[inputmode], .offer");
        return {
            overflow: document.documentElement.scrollWidth - innerWidth,
            small: [...targets].filter(t => t.offsetHeight && t.offsetHeight < 44).map(t => t.outerHTML),
        };
    });
    assert.deepEqual(report, { overflow: 0, small: [] });
}

async function journey(width, height) {
    await page.setViewportSize({ width, height });
    await ready();
    await layout();
    if (width === 390 || width === 1280) {
        const button = await el("#calculate").boundingBox();
        assert.ok(button.y + button.height <= height);
    }
    await el("#calculate").press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.id), "heading");
    await match("#heading", /帰りは 40 L が目安/);
    await match("#out-liters", /35 L/);
    const bars = await page.evaluate(() => [...document.querySelectorAll(".bars i")].map(b => b.offsetWidth));
    assert.ok(Math.abs(bars[0] / bars[1] - 35 / 40) < 0.01);
    await visible("#comparison", false);
    await el("#own summary").press("Enter");
    await input("capacity", " ３５．０　");
    await match("#comparison", /行きの目安を満たします。帰りの目安まであと5 L/);
    await click("#wash");
    await match("#heading", /35 L/);
    await match("#out-liters", /30 L/);
    await match("#comparison", /往復とも/);
    await match("#product-heading", /別のケースも比較する/);
    await visible("#offers", false);
    await click("#wash");
    await match("#heading", /40 L/);
    await match("#comparison", /あと5 L/);

    await input("edge-1", "55");
    await input("edge-2", "４０");
    await input("edge-3", "20");
    await input("empty", "2.6");
    await el("#flight summary").press("Enter");
    await select("route", "domestic");
    await select("carrier", "JAL");
    await select("seats", "100-plus");
    await match("#cabin-check", /外寸は上限内.*115 cm/);
    await match("#cabin-check", /7.4 kg/);
    await input("contents", "６．４");
    await input("personal", "1");
    await match("#cabin-check", /重量は上限内.*10 kg/);
    await input("contents", "6.5");
    await match("#cabin-check", /0.1 kg超過/);
    await input("contents", "");
    await match("#cabin-check", /重量は未確認/);
    await click("#show-products");
    assert.equal(await page.evaluate(() => document.activeElement.id), "product-heading");
    await count(".model", 1);
    await match("#offers", /型番40.*40 L/);
    await select("seats", "under-100");
    await match("#cabin-check", /外寸超過/);
    await count(".model", 0);
    await match("#offers", /外寸が上限/);
    await click("#copy");
    assert.match(await el("#copy-text").inputValue(), /40 L.*\nJAL.*45 × 35 × 20 cm/);
    await layout();
    await select("seats", "100-plus");
    await input("edge-3", "25");
    await match("#cabin-check", /3辺の合計が5 cm超過/);
    await el("#outside").uncheck();
    await match("#cabin-check", /外寸未確認/);
    await select("route", "international");
    await match("#cabin-check", /機内条件は未確認/);
    await visible("#carrier", false);
    await count(".model", 0);
    await click("#capacity-only");
    await count(".model", 3);
    await count(".model .caution", 3);
    await select("route", "domestic");
    await count(".model", 1);
    await select("carrier", "other");
    await count(".model", 0);
    await click("#products .edit");
    assert.equal(await el("#capacity").inputValue(), "35");
    assert.equal(await page.evaluate(() => document.activeElement.id), "nights");
    await select("transport", "checked");
    await visible("#checked-note");
    await visible("#cabin-check", false);
    await count(".model", 3);
    await count(".model .caution", 0);
    await click("#start-over");
    await visible("#results", false);
    assert.equal(await el("#transport").inputValue(), "unsure");
    assert.equal(await el("#capacity").inputValue(), "");
    assert.deepEqual(await events(), []);
    console.log("✓", width, "px, keyboard, own case, carry-on, reset, no consent");
}

try {
    console.log(browser.browserType().name(), browser.version());
    page = await openPage({ isMobile: true, hasTouch: true });
    await page.goto(root);
    await click('.home-note a[href="others/suitcase-selector/"]');
    await click('nav a[href="../"]');
    await click('a[href="./suitcase-selector/"]');
    assert.equal(page.url(), url);
    for (const [width, height] of [[320, 568], [390, 844], [430, 932]]) await journey(width, height);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await click("#calculate");
    await click("#own summary");
    await click("#flight summary");
    await select("route", "domestic");
    await select("carrier", "ANA");
    await select("seats", "100-plus");
    await click("#show-products");
    await layout();
    assert.equal(await el(".intro img").isVisible(), false);
    assert.ok((await el("#edge-1").boundingBox()).width > 100);
    console.log("✓ 320px, 200% text");
    page = await openPage();
    await journey(1280, 800);
    await click("#calculate");
    await click("#show-products");
    await click("#own summary");
    await el("#capacity").fill("251");
    await visible("#capacity-error");
    await visible("#products", false);
    await visible("#comparison", false);
    await visible("#heading");
    await input("capacity", "40");
    await visible("#offers", false);
    await match("#comparison", /往復とも/);
    for (const value of ["0", "1.5", "31", ""]) {
        await input("nights", value);
        await visible("#nights-error");
        await visible("#results", false);
    }
    await input("nights", "３");
    await visible("#results");
    assert.equal(await el("#capacity").inputValue(), "40");
    await choose("souvenirs", "custom");
    await input("souvenirs-value", "1");
    await match("#target", /35 L/);
    await input("souvenirs-value", "51");
    await visible("#results", false);
    await choose("souvenirs", "5");
    await match("#target", /40 L/);
    await choose("interval", "custom");
    await input("interval-value", "4");
    await click("#wash");
    await click("#wash");
    assert.equal(await el("#interval-value").inputValue(), "4");
    await click("#extra summary");
    await input("extra-liters", "50");
    await choose("clothing", "heavy");
    await choose("interval", "0");
    await choose("souvenirs", "custom");
    await input("souvenirs-value", "50");
    await input("nights", "30");
    await match("#target", /440 L/);
    await match("#offers", /最大容量/);
    await click("#start-over");
    for (const row of await el("tbody tr").all()) {
        const [out, back] = await row.locator("td").allTextContents();
        await row.locator("button").click();
        assert.equal(await el("#out-liters").innerText(), out);
        assert.equal(await el("#back-liters").innerText(), back);
        assert.ok(await el(".model").count());
    }
    console.log("✓ invalid/hidden values, undo custom interval, large loads, all quick estimates");

    settings = null;
    await page.goto(url);
    await el("#failed").waitFor();
    await visible("#reference");
    await visible("#conditions", false);
    products = null;
    let release;
    pendingCatalog = new Promise(resolve => { release = resolve; });
    settings = config;
    await click("#retry");
    await page.evaluate(() => { window.suitcaseAnalyticsAllowed = true; });
    await click("#calculate");
    await click("#own summary");
    await input("capacity", "35");
    await visible("#loading");
    await match("#comparison", /あと5 L/);
    release();
    pendingCatalog = null;
    await click("#show-products");
    await match("#offers", /商品情報を読み込めません/);
    await match("#comparison", /あと5 L/);
    assert.ok(!(await events()).some(e => e.event === "suitcase_no_match"));
    products = [];
    await ready();
    await click("#calculate");
    await click("#show-products");
    await match("#offers", /登録されていません/);
    await match("#target", /40 L/);
    products = catalog;
    for (const data of [null, rules.map(r => ({ ...r, checkedOn: "2026-09-29" }))]) {
        cabin = data;
        await ready();
        await page.evaluate(() => { window.suitcaseAnalyticsAllowed = true; });
        await select("transport", "cabin");
        await click("#calculate");
        await select("route", "domestic");
        await select("carrier", "ANA");
        await select("seats", "100-plus");
        await click("#show-products");
        await match("#offers", /機内条件は未確認/);
        await count(".model", 0);
        assert.ok(!(await events()).some(e => e.event === "suitcase_no_match"));
        await click("#capacity-only");
        await count(".model .caution", 3);
    }
    cabin = rules;
    console.log("✓ settings retry, missing/empty catalog, unavailable and expired rules");

    const link = { asin: "B000000001", url: "https://www.amazon.co.jp/dp/B000000001?tag=example-22&ref=test",
        checkedOn: "2026-09-30" };
    const affiliate = { enabled: true, operatorName: "テスト", trackingId: "example-22",
        linksByProductId: { "test-40": link } };
    for (const change of [
        { enabled: false }, { operatorName: "" }, { trackingId: "other" },
        { linksByProductId: {} }, { linksByProductId: { "test-40": { ...link, checkedOn: "2026-09-29" } } },
    ]) {
        settings = { ...config, affiliate: { ...affiliate, ...change } };
        await ready();
        await click("#calculate");
        await click("#show-products");
        await count(".offer", 0);
        await count(".model", 3);
        assert.doesNotMatch(await el("#offers").innerText(), /アソシエイト/);
    }
    settings = { ...config, affiliate };
    await ready();
    await page.evaluate(() => { window.suitcaseAnalyticsAllowed = true; });
    await click("#calculate");
    assert.equal((await events()).length, 1);
    await click("#show-products");
    await match("#offers", /Amazon のアソシエイトとして、テストは適格販売により収入を得ています。/);
    await match(".offer", /40 L\s*Amazonで見る（広告）/);
    assert.equal(await el(".offer").getAttribute("rel"), "sponsored noopener");
    assert.equal(await el(".offer").getAttribute("href"), link.url);
    await el(".offer").scrollIntoViewIfNeeded();
    await page.waitForFunction(() => window.dataLayer.some(e => e.event === "suitcase_offer_view"));
    await click("#product-heading");
    await click("#show-products");
    await click(".offer");
    await page.clock.setFixedTime(new Date("2026-12-30T00:00:00+09:00"));
    await click("#calculate");
    await count(".offer", 0);
    await count(".model", 3);
    await click("#own summary");
    await input("capacity", "35");
    await click("#flight summary");
    await select("route", "domestic");
    await select("carrier", "JAL");
    await select("seats", "under-100");
    const log = await events();
    const ofType = name => log.filter(e => e.event === "suitcase_" + name);
    for (const type of ["offer_view", "offer_click"]) {
        assert.deepEqual(ofType(type), [{ event: "suitcase_" + type, product_id: "test-40", rank: 1 }]);
    }
    assert.equal(ofType("own_check")[0].outcome, "return_short");
    assert.equal(ofType("no_match").length, 1);
    assert.equal(ofType("no_match")[0].reason, "dimensions");
    assert.equal(ofType("result").filter(e => e.action === "initial").length, 1);
    assert.doesNotMatch(JSON.stringify(log), /amazon|example-22|JAL|domestic|35|https:/);
    await page.evaluate(() => { window.suitcaseAnalyticsAllowed = false; });
    await click("#more");
    assert.deepEqual(await events(), log);
    await page.clock.setFixedTime(new Date("2027-03-30T00:00:00+09:00"));
    await click("#calculate");
    await match("#cabin-check", /機内条件は未確認/);
    await count(".model", 0);
    console.log("✓ test-only ads, disclosure, view deduplication, attribution and opt-out");

    // Verify the built catalog separately. Only inspect destinations, even when ads are enabled.
    settings = published;
    products = read("data/products.json");
    cabin = read("data/cabin-rules.json");
    const now = new Date();
    await page.clock.setFixedTime(now);
    await page.setViewportSize({ width: 320, height: 568 });
    await ready();
    for (const nights of [3, 1, 2, 5, 7]) {
        await click(nights === 3 ? "#calculate" : 'button[data-nights="' + nights + '"]');
        await click("#show-products");
        const targetL = Number.parseInt(await el("#target").innerText(), 10);
        const { cards } = recommend(products, settings, { targetL }, todayJST(now));
        await count(".model", cards.length);
        if (cards.some(c => c.url)) {
            assert.equal(await el("#offers > .hint").innerText(),
                "Amazon のアソシエイトとして、" + settings.affiliate.operatorName + "は適格販売により収入を得ています。");
        } else await count("#offers > .hint", 0);
        for (const [index, { product, state, url }] of cards.entries()) {
            const card = el(".model").nth(index);
            assert.ok((await card.innerText()).includes(product.model));
            assert.equal(await card.locator("a:not(.offer)").getAttribute("href"), product.sourceUrl);
            const offer = card.locator(".offer");
            assert.equal(await offer.count(), url ? 1 : 0);
            if (!url) continue;
            assert.ok(await offer.isVisible());
            if (product.color) assert.ok((await card.innerText()).includes(product.color));
            assert.equal(await offer.getAttribute("href"), url);
            assert.equal(await offer.getAttribute("rel"), "sponsored noopener");
            assert.equal(await offer.getAttribute("data-product"), product.id);
            assert.equal(await offer.getAttribute("data-rank"), String(index + 1));
            const label = await offer.textContent();
            assert.ok(label.includes(state.capacityL + " L") && label.includes("広告"));
            if (state.mode === "expanded") assert.ok(label.includes("通常" + product.states[0].capacityL + " L・拡張時"));
        }
        await layout();
        if (nights === 3) {
            const largeText = await page.addStyleTag({ content: "html { font-size: 200% }" });
            await layout();
            await largeText.evaluate(style => style.remove());
        }
        assert.deepEqual(await events(), []);
    }
    console.log("✓ published models, colors, capacity labels and destinations without navigation");

    page = await openPage({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    await page.goto(url);
    await visible("#conditions", false);
    await count("tbody tr", 5);
    await visible("#reference");
    await match("#reference", /35 Lで3泊できる/);
    await match("#guide", /40 Lなら機内に持ち込める/);
    await match("#guide", /外寸の測り方/);
    await match("#guide", /5 L単位/);
    console.log("✓ static table, sizing guide and FAQ without JavaScript");
} finally {
    await browser.close();
}
assert.deepEqual(errors, []);
