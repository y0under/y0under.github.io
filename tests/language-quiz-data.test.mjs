import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateBooks, validateQuiz } from "../others/language-quiz/js/validate.js";
import { getAmazonUrl, advertisingErrors, disclosureText } from "../others/language-quiz/js/amazon.js";

const read = name => JSON.parse(readFileSync(new URL(`../others/language-quiz/data/${name}.json`, import.meta.url)));
const quiz = read("questions");
const profiles = read("languages");
const catalog = read("recommendations");

test("question, profile, project, ISBN and three distinct works per language", () => {
    validateQuiz(quiz, profiles);
    validateBooks(catalog, profiles.languages);
    assert.deepEqual(advertisingErrors(catalog), []);
});

test("question text, hints and chapter labels do not name candidate languages", () => {
    const text = [
        ...quiz.questions.map(q => q.text),
        ...Object.values(quiz.hints),
        ...quiz.chapters.flatMap(chapter => [chapter.title, ...Object.values(chapter.axes)]),
    ].join("\n").normalize("NFKC").toLowerCase();
    for (const name of [...profiles.languages.map(language => language.name), "Lisp", "JVM"]) {
        assert.ok(!text.includes(name.toLowerCase()), name);
    }
});

test("bad data does not pass validation", () => {
    const bad = structuredClone(quiz);
    bad.questions[2].direction = 0;
    assert.throws(() => validateQuiz(bad, profiles), /方向/);
    const languages = structuredClone(profiles);
    languages.languages[1].profile.analysis = 1.2;
    assert.throws(() => validateQuiz(quiz, languages), /適合度/);
    for (const mutate of [
        c => c.books["python-intro"].isbn13 = "9780000000000",
        c => c.books["python-intro"].publisherUrl = "javascript:alert(1)",
        c => c.recommendations.go[1].role = "intro",
        c => c.recommendations.go[1].bookId = "missing",
        c => c.recommendations.go[1].bookId = "go-depth",
        c => c.recommendations.java.pop(),
    ]) {
        const copy = structuredClone(catalog);
        mutate(copy);
        assert.throws(() => validateBooks(copy, profiles.languages));
    }
});

const amazon = {
    enabled: true, operatorName: "テスト", associateTag: "test-22",
    disclosure: "Amazon のアソシエイトとして、{operatorName}は適格販売により収入を得ています。",
};
const book = { asin: "0123456AB9", verifiedOn: "2026-01-31", manualUrl: null };

test("advertising needs complete settings, disclosure and product verification", () => {
    assert.ok(disclosureText(amazon).includes("テストは"));
    for (const override of [{ enabled: false }, { associateTag: "" }, { operatorName: "  " },
        { disclosure: "" }, { disclosure: "{operatorName}" }, { disclosure: "広告" }]) {
        const config = { ...amazon, ...override };
        assert.equal(disclosureText(config), "");
        assert.equal(getAmazonUrl(book, config), null);
    }
    for (const override of [{ asin: null }, { asin: 1234567890 }, { asin: "123456789x" },
        { verifiedOn: null }, { verifiedOn: "2025-02-29" }, { verifiedOn: "2025-2-2" }]) {
        assert.equal(getAmazonUrl({ ...book, ...override }, amazon), null);
    }
});

test("leading zero is preserved, checked manual links take precedence", () => {
    assert.equal(getAmazonUrl(book, amazon), "https://www.amazon.co.jp/dp/0123456AB9/ref=nosim?tag=test-22");
    for (const path of ["gp/product", "book-title/dp", "dp"]) {
        const manualUrl = `https://www.amazon.co.jp/${path}/0123456AB9/ref=abc?tag=test-22&x=1`;
        assert.equal(getAmazonUrl({ ...book, manualUrl }, amazon), manualUrl);
    }
});

test("two different books cannot share the same Amazon product", () => {
    const copy = { ...book, manualUrl: `https://www.amazon.co.jp/dp/${book.asin}?tag=test-22` };
    const errors = advertisingErrors({ amazon, books: { intro: book, depth: copy } });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /depth: intro と ASIN 0123456AB9 が重複/);
});

test("untrusted or mismatched links suppress just that ad and report a reason", () => {
    const domain = "https://www.amazon.co.jp";
    const product = "/dp/0123456AB9?tag=test-22";
    for (const manualUrl of [
        "https://amzn.to/abcdef", "https://www.amazon.co.jp.invalid" + product,
        "https://somebody@www.amazon.co.jp" + product, domain + ":8000" + product,
        "http://www.amazon.co.jp" + product, domain + product + "&tag=test-22",
        domain + "/dp/0123456AB9", domain + "/dp/0123456AB9?tag=wrong",
        domain + "/dp/0123456AB8?tag=test-22", domain + "/gp/redirect.html?url=" + product,
        domain + "/dp/0123456AB9/redirect?tag=test-22",
    ]) {
        const invalid = { ...book, manualUrl };
        assert.equal(getAmazonUrl(invalid, amazon), null, manualUrl);
        const errors = advertisingErrors({ amazon, books: { invalid, valid: book } });
        assert.equal(errors.length, 1);
        assert.match(errors[0], /invalid: 手動URL/);
    }
});
