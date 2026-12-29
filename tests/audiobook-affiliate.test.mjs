import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkBookUrl } from "../others/audiobook-quiz/book-links.mjs";
import { readConfig, recommend } from "../others/audiobook-quiz/recommend.mjs";
import { saveBookLinks } from "../tools/audiobook-affiliate.mjs";

const source = readFileSync(new URL("../others/audiobook-quiz/config.json", import.meta.url), "utf8");
const catalog = { ...JSON.parse(source), bookAffiliateUrls: {} };
const [a, b, c] = catalog.books;
const url = "https://www.amazon.co.jp/dp/" + a.id + "/ref=nosim?tag=books-22&linkCode=ll1";
const short = "https://amzn.to/abc123";
const first = { id: a.id, url, previous: "" };
const second = { id: b.id, url: short, previous: "" };

test("商品リンクと短縮リンクを改変しない。誤ったURLは保存も公開もしない", () => {
    assert.deepEqual(checkBookUrl(url), { url, asin: a.id });
    for (const valid of [short, "https://amzn.asia/d/xY123", url.replace("/dp/", "/書名/dp/"),
        url.replace("/dp/", "/gp/product/"), url.replace("/dp/", "/gp/aw/d/")]) {
        assert.equal(checkBookUrl(valid).url, valid);
    }
    for (const invalid of [null, 42, "", "javascript:alert(1)", "https://example.org/", a.detailUrl,
        url.replace("https:", "http:"), url.replace("www.", "user@www."), url.replace(".jp", ".jp.example.net"),
        url.replace(".jp", ".jp:8000"), url.replace("/dp/", "/b/"), url.replace(a.id, "123"),
        url.replace("books-22", "test-22"), url.replace("?tag", "?q"), url + "&tag=other-22",
        short + "/x", short.replace(".to", ".to.example.net")]) {
        assert.ok(checkBookUrl(invalid).error, String(invalid));
        const data = { ...catalog, bookAffiliateUrls: { [a.id]: invalid, [b.id]: short } };
        const shown = readConfig(data);
        assert.deepEqual(shown.bookAffiliateUrls, { [b.id]: short });
        assert.ok(shown.books.includes(a));
        assert.throws(() => readConfig(data, { strict: true }));
    }
});

function fixture(t) {
    const dir = mkdtempSync(join(tmpdir(), "audiobook-affiliate-"));
    t.after(() => rmSync(dir, { recursive: true }));
    const file = join(dir, "config.json");
    writeFileSync(file, JSON.stringify(catalog));
    return { file, read: () => readFileSync(file, "utf8") };
}

test("版IDごとに広告をまとめて設定・変更・削除。作品や推薦順は変えない", t => {
    const { file, read } = fixture(t);
    const expected = { [a.id]: url, [b.id]: short };
    const before = read();
    const saved = saveBookLinks(file, [second, { ...first, url: "  " + url + "  ", title: "変更しない" }]);
    assert.deepEqual(saved, { status: 200, urls: expected });
    assert.deepEqual(JSON.parse(read()), { ...catalog, bookAffiliateUrls: expected });
    assert.equal(read().slice(read().indexOf('"books"')), before.slice(before.indexOf('"books"')));
    const after = readConfig(JSON.parse(read()), { strict: true });
    assert.deepEqual(after.bookAffiliateUrls, expected);
    assert.deepEqual(recommend(after.books, after.defaults), recommend(readConfig(catalog).books, catalog.defaults));
    const next = url.replace("books-22", "revised-22");
    assert.equal(saveBookLinks(file, [{ id: a.id, previous: url, url: next }, { id: b.id, previous: short, url: "" }]).status, 200);
    assert.deepEqual(JSON.parse(read()).bookAffiliateUrls, { [a.id]: next });
    assert.equal(saveBookLinks(file, [{ id: a.id, previous: next, url: "" }]).status, 200);
    assert.deepEqual(JSON.parse(read()), catalog);
});

test("別の本への並行変更は保持し、不正な行、重複や更新の競合があれば全行を保存しない", t => {
    const { file, read } = fixture(t);
    assert.equal(saveBookLinks(file, [first]).status, 200);
    assert.equal(saveBookLinks(file, [second]).status, 200);
    const before = read();
    assert.deepEqual(JSON.parse(before).bookAffiliateUrls, { [a.id]: url, [b.id]: short });
    const extra = { ...first, id: c.id };
    for (const changes of [[], null, [extra, null], [extra, extra], [extra, { ...first, id: "UNKNOWN" }],
        [extra, { id: a.id, previous: url, url: "https://example.org" }]]) {
        assert.equal(saveBookLinks(file, changes).status, 400);
    }
    assert.equal(saveBookLinks(file, [extra, first]).status, 409);
    assert.equal(read(), before);
});
