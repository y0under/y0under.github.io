import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { diagnose } from "../others/language-quiz/js/score.js";
import { answeredCount, emptyState, nextUnanswered, restore, transfer } from "../others/language-quiz/js/state.js";
import { validateQuick } from "../others/language-quiz/js/validate.js";

const read = name => JSON.parse(readFileSync(new URL(`../others/language-quiz/data/${name}.json`, import.meta.url)));
const quiz = read("questions"), profiles = read("languages"), config = read("quick");
const quick = validateQuick(config, quiz.questions);
const fresh = () => emptyState(quiz.version, profiles.version, config.version);
const answers = (value = 0) => Object.fromEntries(quick.map(q => [q.id, value]));
const score = overrides => diagnose(quick, profiles.languages, { ...answers(), ...overrides });
const copy = state => transfer(state, config.version, quick, quiz, profiles);

test("quick selection uses the original objects in order, with seven goals and three preferences", () => {
    assert.deepEqual(quick.map(q => q.axis), [
        "automation", "browser", "server", "ios", "android", "graphics", "symbols", "types", "interop", "binary",
    ]);
    assert.equal(new Set(quick.map(q => q.axis)).size, 10);
    quick.forEach((q, i) => {
        assert.equal(q, quiz.questions.find(item => item.id === config.questionIds[i]));
        assert.equal(q.chapter <= 5, i < 7);
    });
    const ids = config.questionIds;
    for (const questionIds of [null, ids.slice(1), [...ids, "q002"], [...ids.slice(1), ids[1]], [...ids.slice(1), "q999"]]) {
        assert.throws(() => validateQuick({ ...config, questionIds }, quiz.questions));
    }
    assert.throws(() => validateQuick({ ...config, version: 0 }, quiz.questions));
});

const examples = {
    python: { q001: 2 },
    javascript: { q001: 1, q011: 1 },
    typescript: { q011: 2, q016: 1, q061: 1 },
    java: { q016: 1, q087: 1 },
    csharp: { q016: 1, q036: 1, q087: 1 },
    cpp: { q036: 2 },
    rust: { q001: 1, q036: 1, q061: 1 },
    go: { q016: 1, q091: 1 },
    swift: { q021: 2 },
    kotlin: { q026: 2 },
    haskell: { q046: 1, q061: 1 },
    scala: { q016: 1, q046: 2, q087: 1 },
    "common-lisp": { q046: 2, q061: -1 },
};
for (const [language, values] of Object.entries(examples)) {
    test(`quick → ${language} wins outright`, () => {
        const result = score(values);
        assert.equal(result.language.id, language);
        assert.equal(result.tied, false);
    });
}

test("quick fallback counts unknowns and neutrals as answers", () => {
    for (const values of [answers(), answers(null), { ...answers(null), q011: 0 }]) {
        assert.equal(answeredCount(quick, { ...values, q999: 2 }), 10);
        const result = score(values);
        assert.ok(result.fallback);
        assert.equal(result.runner, null);
        assert.deepEqual(result.reasons, []);
    }
});

test("quick saves require exact versions, IDs, values and a complete result before transfer", () => {
    const saved = { ...fresh(), screen: "result", current: 9, answers: answers(null) };
    const { q001, ...partial } = saved.answers;
    for (const diff of [
        { questionVersion: 1, scoreVersion: 1 }, { quickVersion: 2 }, { quickVersion: undefined },
        { screen: "review" }, { current: 10 }, { history: [10] }, { answers: partial },
        { answers: { ...partial, q002: 1 } }, { answers: { ...partial, q001: 3 } },
    ]) assert.throws(() => copy({ ...saved, ...diff }));
    const edit = { ...saved, screen: "question", current: 3, editing: true };
    assert.deepEqual(restore(JSON.stringify(edit), fresh(), quick), edit);
});

test("use a genuine tie in the v2 profiles and keep the browser scores intact", () => {
    const result = score({ q001: 1, q036: 1 });
    assert.equal(result.language.id, "cpp");
    assert.equal(result.runner.id, "rust");
    assert.ok(result.tied);
    const browser = score({ q011: 2 });
    assert.equal(browser.language.id, "javascript");
    assert.equal(browser.runner, null);
});

test("transfer copies by ID, skips answered questions and scores the same 100 answers as direct entry", () => {
    const values = { ...answers(), q011: 2, q021: null };
    const state = { ...fresh(), screen: "result", answers: { ...values } };
    const full = copy(state);
    state.answers.q021 = 1;
    assert.deepEqual(full.answers, values);
    assert.equal(full.current, 1);
    const seen = [];
    for (let i = full.current; i >= 0; i = nextUnanswered(quiz.questions, full.answers, i)) {
        const { id } = quiz.questions[i];
        if (id === "q012") assert.equal(answeredCount(quiz.questions, full.answers), 19);
        assert.ok(!Object.hasOwn(full.answers, id));
        full.answers[id] = id === "q062" ? 2 : 0;
        seen.push(id);
    }
    assert.equal(seen.length, 90);
    assert.equal(seen[seen.indexOf("q010") + 1], "q012");
    assert.equal(seen[seen.indexOf("q090") + 1], "q092");
    const direct = Object.fromEntries(quiz.questions.map(q => [q.id, 0]));
    Object.assign(direct, values, { q062: 2 });
    const final = diagnose(quiz.questions, profiles.languages, full.answers);
    assert.equal(final.language.id, "typescript");
    assert.deepEqual(final, diagnose(quiz.questions, profiles.languages, direct));
    delete full.answers.q007;
    assert.equal(nextUnanswered(quiz.questions, full.answers, 99), 6);
});
