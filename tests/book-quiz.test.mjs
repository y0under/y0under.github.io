import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepare, recommend, reasonsFor } from "../book-quiz/recommend.mjs";
import { parseState } from "../book-quiz/storage.mjs";
import { advertisingErrors, getAmazonUrl } from "../others/language-quiz/js/amazon.js";

const read = name => JSON.parse(readFileSync(new URL(`../_data/book_quiz/${name}.json`, import.meta.url)));
const data = { catalog: read("catalog"), questions: read("questions") };
const { questions, groups, byId } = prepare(data);

test("16 unique prompts, four choices and one balanced partition per town scene", () => {
    assert.equal(questions.length, 16);
    assert.equal(new Set(questions.map(q => q.prompt)).size, 16);
    for (const [i, question] of questions.entries()) {
        assert.equal(question.choices.length, 4);
        assert.equal(new Set(question.choices.map(c => c.text)).size, 4);
        if (i >= 10) continue;
        assert.ok(question.choices.every(c => c.genres.length === 5));
        assert.equal(question.choices.flatMap(c => [...c.genres]).sort().join(""), "ABCDEFGHIJKLMNOPQRST");
    }
    const broken = structuredClone(data);
    broken.questions.questions[0].choices[0].genres = "ABCDE";
    assert.throws(() => prepare(broken), /問1/);
});

test("100 unique 16-point winners, with independent scoring and matched reading notes", () => {
    assert.equal(groups.length, 20);
    assert.ok(groups.every(g => g.length === 5));
    assert.equal(byId.size, 100);
    assert.equal(new Set(Array.from(byId.values(), b => b.target.join(""))).size, 100);
    for (const book of byId.values()) {
        const answers = book.target;
        assert.match(answers.join(""), /^[1-4]{16}$/);
        const results = recommend(groups, answers);
        assert.equal(results[0].book.id, book.id);
        assert.equal(results[0].score, 16);
        assert.ok(results[1].score < 16);
        assert.equal(new Set(results.map(r => r.book.genre)).size, 3);
        for (const pick of results) {
            const matches = pick.book.target.filter((a, i) => answers[i] === a).length;
            assert.equal(pick.score, matches);
            const reasons = reasonsFor(pick.book, results, answers, questions);
            assert.ok(reasons.length > 0 && reasons.length <= 2);
            for (const { number, quote, feature } of reasons) {
                const i = number - 1;
                assert.equal(pick.book.target[i], answers[i]);
                assert.equal(quote, questions[i].choices[answers[i] - 1].text);
                assert.ok(feature.trim());
            }
        }
        assert.deepEqual(reasonsFor(book, results, answers, questions).map(r => r.feature).sort(),
            Object.values(book.notes).sort());
    }
    assert.throws(() => recommend(groups, [1, 2, 3]));
    assert.throws(() => recommend(groups, Array(16).fill(0)));
});

test("appendix examples, including different destinations from the same first choice", () => {
    for (const [id, answers] of Object.entries({
        D03: "2424211312244114", I01: "1342432221212121", Q01: "4212331323242132",
        C01: "4332221413424323", P01: "4222114333312422", T01: "3224134114143434",
    })) {
        const result = recommend(groups, Array.from(answers, Number))[0];
        assert.deepEqual([result.book.id, result.score], [id, 16]);
    }
    const book = byId.get("D03");
    const answers = book.target.map((n, i) => i < 10 ? n : n % 4 + 1);
    const clues = reasonsFor(book, recommend(groups, answers), answers, questions);
    assert.equal(clues.length, 1);
    assert.ok(clues[0].number <= 10);
    assert.deepEqual(reasonsFor(book, [], answers.map((v, i) => book.target[i] % 4 + 1), questions), []);
});

test("ties survive reordering, advertising, corrected titles and exclusions", () => {
    const other = structuredClone(data);
    other.catalog.amazon.enabled = !data.catalog.amazon.enabled;
    for (const group of other.catalog.genres.reverse()) {
        for (const book of group.books.reverse()) book.title += "（改題）";
    }
    const reversed = prepare(other).groups;
    const answers = Array(16).fill(1);
    const picks = (source, excluded) => recommend(source, answers, excluded).map(r => [r.book.id, r.score]);
    assert.deepEqual(picks(groups), [["N01", 9], ["M03", 9], ["T05", 7]]);
    for (const excluded of [[], ["N01"], ["M03", "N01"], [...byId.keys()].slice(10)]) {
        assert.deepEqual(picks(groups, excluded), picks(reversed, excluded));
        assert.ok(picks(groups, excluded).every(([id]) => !excluded.includes(id)));
    }
    assert.equal(picks(groups, ["T05"])[0][0], "N01");
    assert.equal(picks(groups, ["N01"])[0][0], "M03");
    const all = [...byId.keys()];
    for (const n of [0, 1, 2]) assert.equal(picks(groups, all.slice(5 * n)).length, n);
    assert.deepEqual(picks(groups, []), picks(groups));
});

test("each linked book has its own verified Amazon Japan product and one tracking tag", () => {
    const { amazon } = data.catalog;
    const off = { ...amazon, enabled: false };
    assert.deepEqual(advertisingErrors({ amazon, books: Object.fromEntries(byId) }), []);
    const links = new Set();
    for (const book of byId.values()) {
        const href = getAmazonUrl(book, amazon);
        assert.equal(getAmazonUrl(book, off), null);
        assert.equal(getAmazonUrl({ ...book, verifiedOn: null }, amazon), null);
        assert.equal(getAmazonUrl({ ...book, asin: null }, amazon), null);
        if (!amazon.enabled || book.asin === null) {
            assert.equal(href, null);
            continue;
        }
        assert.equal(href, book.manualUrl || `https://www.amazon.co.jp/dp/${book.asin}/ref=nosim?tag=${amazon.associateTag}`, book.id);
        links.add(href);
    }
    assert.equal(links.size, amazon.enabled ? [...byId.values()].filter(book => book.asin).length : 0);
});

test("saved state is scoped to the scoring version, not editorial changes", () => {
    const quiz = prepare(data);
    const partial = { version: quiz.version, answers: [2, 4, 2, 4], index: 2, excluded: [] };
    const complete = { ...partial, index: 16, answers: byId.get("D03").target, excluded: ["D03"] };
    const revised = structuredClone(data);
    revised.catalog.genres[0].books[0].description += "追記";
    const edited = prepare(revised);
    for (const state of [partial, complete]) {
        assert.deepEqual(parseState(JSON.stringify(state), edited), state);
    }
    for (const changes of [
        { version: quiz.version + 1 }, { index: 5 }, { index: -1 }, { index: 1.5 },
        { answers: [1, 2, 3, 5] }, { answers: ["2", 4, 2] }, { answers: Array(17).fill(1) },
        { excluded: ["D03"] }, { answers: complete.answers, excluded: ["Z01"] },
        { answers: complete.answers, excluded: ["A01", "A01"] },
    ]) assert.throws(() => parseState(JSON.stringify({ ...partial, ...changes }), quiz));
    assert.throws(() => parseState("{", quiz));
});
