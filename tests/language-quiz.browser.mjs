// Optional integration suite. See README for the Playwright Core setup.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const { chromium } = await import(process.argv[2] ? pathToFileURL(process.argv[2]) : "playwright-core");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const root = "http://127.0.0.1/project/";
const url = root + "others/language-quiz/";
const key = "language-quiz:/project/others/language-quiz/";
const site = new URL("../_site/", import.meta.url);
const read = file => JSON.parse(readFileSync(new URL("others/language-quiz/data/" + file + ".json", site)));
const { questions } = read("questions");
const candidates = read("languages").languages.map(language => language.name);
const noAds = read("recommendations");
noAds.amazon.enabled = false;
const testCatalog = structuredClone(noAds);
for (const book of Object.values(testCatalog.books)) {
    Object.assign(book, { asin: null, verifiedOn: null, manualUrl: null });
}
Object.assign(testCatalog.amazon, { enabled: true, associateTag: "test-22", operatorName: "テスト運営" });
Object.assign(testCatalog.books["python-intro"], { asin: "0123456AB9", verifiedOn: "2026-01-31" });

const external = [];
const errors = [];
let blocked = "";
let ads = false;
const context = await browser.newContext({ viewport: { width: 320, height: 760 }, hasTouch: true });
await context.route("**/*", async route => {
    const request = route.request().url();
    if (!request.startsWith(root)) {
        external.push(request);
        return route.abort();
    }
    let file = request.slice(root.length).split("?")[0];
    if (file.endsWith("/") || !file) file += "index.html";
    if (blocked && file.endsWith(blocked)) return route.fulfill({ status: 503 });
    if (file.endsWith("recommendations.json")) return route.fulfill({ json: ads ? testCatalog : noAds });
    const path = new URL(file, site).pathname;
    return existsSync(path) ? route.fulfill({ path }) : route.fulfill({ status: 404 });
});
const page = await context.newPage();
page.setDefaultTimeout(5000);
page.on("pageerror", error => errors.push(error.message));
const find = selector => page.locator(selector);
const button = name => page.getByRole("button", { name, exact: true });
const press = name => button(name).press("Enter");
const saved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
const put = value => page.evaluate(([k, raw]) => localStorage.setItem(k, raw), [key, value]);
const answer = i => find(".choice").nth(i).press("Enter");
const checkWidth = async () => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("button")]
        .filter(b => b.offsetHeight > 0 && b.offsetHeight < 44).map(b => b.textContent)), []);
};
const books = () => find(".book h3").allTextContents();
async function checkNoLanguageNames() {
    const text = await find("body").innerText();
    for (const name of candidates) assert.ok(!text.includes(name), `Premature language name: ${name}`);
}
const done = label => console.log("✓", label);

try {
    console.log("Chrome", browser.version());
    await page.goto(root);
    assert.deepEqual(await find(".home-grid .card h2").allTextContents(), ["Articles", "Products", "Others"]);
    await find('.home-grid .card[href="others/"]').click();
    await find('a[href="./language-quiz/"]').click();
    await find("#start:enabled").waitFor();
    assert.equal(page.url(), url);
    await find("footer a").click();
    assert.equal(page.url(), root + "others/");
    await page.goto(root + "articles/");
    assert.equal(await find('a[href*="language-quiz/"]').count(), 0);
    await find(".home-link").click();
    await find('.home-note a[href="others/language-quiz/"]').click();
    await find("#start:enabled").waitFor();
    await checkWidth();
    await checkNoLanguageNames();
    await press("診断方法");
    await find("#method[open]").waitFor();
    await checkNoLanguageNames();
    await page.keyboard.press("Escape");
    await press("プライバシー");
    await press("閉じる");
    done("project subpath, quiz in Others and home notes only, dialogs, 320px");

    await page.evaluate(() => localStorage.setItem("unrelated", "keep"));
    await find("#start").press("Enter");
    await checkWidth();
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "まったくそう思わない");
    const pt = await button("とてもそう思う").boundingBox();
    for (let i = 0; i < 2; i++) await page.touchscreen.tap(pt.x + 25, pt.y + 15);
    assert.equal((await saved()).current, 1);
    await button("とてもそう思う").focus();
    await page.keyboard.down("Enter");
    await button("とてもそう思う").focus();
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    assert.equal((await saved()).current, 2);
    await press("← 戻る");
    await answer(2);
    assert.equal((await saved()).current, 1);
    assert.equal((await saved()).answers.q002, 0);
    await press("次へ →");
    done("tap twice, key repeat, keyboard focus, back and change");

    for (let i = 2; i < 99; i++) {
        if (i >= 85 && i < 90) await checkNoLanguageNames();
        if (i === 9) assert.match(await find(".next-chapter").innerText(), /Web/);
        if (i === 37) {
            await page.reload();
            await find("h1.question").waitFor();
            assert.match(await find("h1.question").innerText(), /第38問/);
            await press("中断して開始画面へ");
            await page.reload();
            await find("#start:enabled").waitFor();
            assert.match(await find("#start").innerText(), /37\/100/);
            page.once("dialog", dialog => dialog.dismiss());
            await press("最初から");
            assert.equal((await saved()).current, 37);
            await find("#start").press("Enter");
        }
        await answer(i < 10 ? (questions[i].direction === 1 ? 4 : 0) : 5);
    }
    await press("回答一覧");
    await checkNoLanguageNames();
    assert.ok(await button("結果を見る →").isDisabled());
    assert.equal(Object.keys((await saved()).answers).length, 99);
    await checkWidth();
    await press("未回答の設問へ");
    await answer(5);
    assert.ok(await button("結果を見る →").isEnabled());
    await find(".review-item").last().press("Enter");
    await answer(2);
    assert.equal((await saved()).answers.q100, 0);
    await page.reload();
    await press("見直しに戻る");
    await press("結果を見る →");
    assert.equal(await find(".result h1").innerText(), "Python");
    await find(".book").first().waitFor();
    const titles = await books();
    assert.equal(new Set(titles).size, 3);
    assert.equal(await find('a[href*="amazon"]').count(), 0);
    assert.equal(await find(".ad-info").count(), 0);
    assert.equal(await find(".book a").count(), 0);
    assert.ok((await find(".book .byline").first().innerText()).includes(noAds.books["python-intro"].publisher));
    await checkWidth();
    done("100 questions, resume at 37, 99 locked, edit #100, result and 3 books");

    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", {
        value: { writeText: value => { window.copied = value; } },
    }));
    await press("結果をコピー");
    const copied = await page.evaluate(() => window.copied);
    assert.deepEqual(copied.split("\n"), ["Python", await find(".summary").innerText(), url]);
    const complete = await saved();
    const resultText = await find(".reasoning").innerText();
    ads = true;
    await page.setViewportSize({ width: 1360, height: 900 });
    await page.reload();
    await find("a[rel~=sponsored]").waitFor();
    assert.deepEqual(await books(), titles);
    assert.equal(await find(".result h1").innerText(), "Python");
    assert.equal(await find(".reasoning").innerText(), resultText);
    assert.equal(await find(".ad-info").count(), 2);
    assert.match(await find(".ad-info").first().innerText(), /^広告｜/);
    assert.deepEqual(await find(".book a").allTextContents(), ["Amazon.co.jpで見る"]);
    assert.ok(await find("#disclosure").isVisible());
    assert.match(await find("#disclosure").innerText(), /テスト運営/);
    assert.equal(await find("a[rel~=sponsored]").getAttribute("rel"), "sponsored nofollow noopener");
    assert.deepEqual(await saved(), complete);
    await checkWidth();
    await page.goto(root);
    await find(".site-disclosure").waitFor();
    ads = false;
    done("copy payload, ads on and off, identical recommendations, disclosure, desktop");

    blocked = "recommendations.json";
    await page.goto(url);
    await button("書籍を再読み込み").waitFor();
    assert.ok(await find(".task").isVisible());
    blocked = "";
    await press("書籍を再読み込み");
    await find(".book").first().waitFor();
    assert.deepEqual(await books(), titles);
    blocked = "languages.json";
    await page.reload();
    await find("#failed").waitFor();
    assert.deepEqual(await saved(), complete);
    blocked = "";
    await press("再試行");
    await find(".book").first().waitFor();
    assert.deepEqual(await saved(), complete);
    done("catalog-only error, mandatory data error and retry without losing answers");

    await press("回答を見直す");
    assert.equal(await find(".review-item").count(), 100);
    await press("結果を見る →");
    page.once("dialog", dialog => dialog.accept());
    await press("もう一度診断する");
    assert.match(await find("h1.question").innerText(), /第1問/);
    assert.equal(await saved(), null);
    assert.equal(await page.evaluate(() => localStorage.getItem("unrelated")), "keep");
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [axis, expected, runner] of [[null, "Python", ""], ["interop", "Java", "C#"]]) {
        const answers = Object.fromEntries(questions.map(q => [q.id, q.axis === axis ? q.direction * 2 : null]));
        await put(JSON.stringify({ ...complete, answers }));
        await page.reload();
        await find(".book").first().waitFor();
        await checkWidth();
        assert.equal(await find(".result h1").innerText(), expected);
        assert.equal(await find(".book").count(), 3);
        assert.equal(await find(".reasoning li").count(), 0);
        if (runner) {
            assert.ok((await find(".runner").innerText()).includes(runner));
            assert.match(await find(".summary").innerText(), /一般的な特徴/);
        } else {
            assert.match(await find(".fallback").innerText(), /回答から好みを絞れなかったため、入門候補としてPythonを紹介します/);
            assert.equal(await find(".runner").count(), 0);
        }
    }
    await press("保存と回答の消去");
    page.once("dialog", dialog => dialog.accept());
    await press("回答を消去");
    assert.equal(await saved(), null);
    assert.equal(await page.evaluate(() => localStorage.getItem("unrelated")), "keep");
    done("all unknown, close runner, privacy controls and 390px results");
    await put(JSON.stringify({ ...complete, questionVersion: 1, scoreVersion: 1 }));
    await page.reload();
    await button("未回答の設問へ").waitFor();
    assert.match(await find("#notice").innerText(), /第86〜90問/);
    assert.equal(await find("progress").getAttribute("value"), "95");
    assert.ok(await button("結果を見る →").isDisabled());
    await press("未回答の設問へ");
    for (let n = 86; n <= 90; n++) {
        assert.ok((await find("h1.question").innerText()).includes(`第${n}問`));
        await answer(5);
    }
    assert.deepEqual((await saved()).answers, complete.answers);
    await press("結果を見る →");
    assert.equal(await find(".result h1").innerText(), "Python");
    done("no language names before results, 95 saved answers restored from v1");
    for (const raw of ["{", JSON.stringify({ ...complete, scoreVersion: 0 })]) {
        await put(raw);
        await page.reload();
        await find("#start:enabled").waitFor();
        assert.ok(await find("#notice").isVisible());
        await find("#start").press("Enter");
        assert.equal((await saved()).current, 0);
    }
    await page.addInitScript(() => Object.defineProperty(window, "localStorage", {
        get() { throw new DOMException("Storage blocked", "SecurityError"); },
    }));
    await page.reload();
    await find("#start:enabled").waitFor();
    assert.match(await find("#notice").innerText(), /このタブを閉じると回答が消えます/);
    await find("#start").press("Enter");
    await answer(5);
    assert.match(await find("h1.question").innerText(), /第2問/);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    done("restart, isolated storage, corrupt/old/blocked saves, zero external requests");
} finally {
    await browser.close();
}
