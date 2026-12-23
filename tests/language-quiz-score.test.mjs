import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { diagnose, measure } from "../others/language-quiz/js/score.js";

const data = name => JSON.parse(readFileSync(new URL(`../others/language-quiz/data/${name}.json`, import.meta.url)));
const { questions } = data("questions");
const { languages } = data("languages");
const score = answers => diagnose(questions, languages, answers);
function example(...axes) {
    return Object.fromEntries(questions.map(q => [q.id, axes.includes(q.axis) ? q.direction * 2 : 0]));
}

const examples = {
    python: ["automation", "analysis"],
    javascript: ["browser"],
    typescript: ["browser", "types", "refactor"],
    java: ["interop", "refactor"],
    csharp: ["game"],
    cpp: ["graphics", "layout"],
    rust: ["systems", "safety"],
    go: ["server", "binary"],
    swift: ["ios"],
    kotlin: ["android"],
    haskell: ["functional", "types", "symbols"],
    scala: ["interop", "functional", "analysis"],
    "common-lisp": ["syntax", "interactive", "symbols"],
};

test("profiles follow the documented tie priority and all have an example", () => {
    assert.deepEqual(languages.map(l => l.id), Object.keys(examples));
});
for (const [id, axes] of Object.entries(examples)) {
    test(`${axes.join(" + ")} → ${id}`, () => {
        const answers = Object.freeze(example(...axes));
        const result = score(answers);
        assert.equal(result.language.id, id);
        assert.deepEqual(score(answers), result);
        assert.ok(result.reasons.length >= 1 && result.reasons.length <= 3);
        for (const reason of result.reasons) {
            assert.ok(axes.includes(reason.axis) && reason.difference > 0 && reason.text);
        }
    });
}

test("neutral and unknown both fall back without individual reasons", () => {
    for (const v of [0, null]) {
        const answers = Object.fromEntries(questions.map(q => [q.id, v]));
        const result = score(answers);
        assert.equal(result.language.id, "python");
        assert.ok(result.fallback);
        assert.deepEqual(result.reasons, []);
        assert.equal(result.runner, null);
        assert.ok(measure(questions, answers).every(a => a.x === 0 && a.c === (v === 0 ? 1 : 0)));
    }
});

test("reverse, neutral, unknown and absent answers have separate meanings", () => {
    const answers = { q001: 2, q002: 0, q003: null, q004: -1 };
    const first = () => measure(questions, answers)[0];
    assert.equal(first().x, 0.5);
    assert.equal(first().c, 0.6);
    answers.q004 = 2;
    assert.equal(first().x, 0);
    assert.equal(score(answers).fallback, true);
    answers.q004 = 1;
    assert.equal(score(answers).language.id, "python");
    answers.q001 = -2;
    assert.deepEqual(score(answers).reasons, []);
});

function comparison(answers, ...values) {
    const profiles = values.map(([a, b = 0.5, f = 0.5], id) => ({
        id, reasons: { automation: "a", analysis: "b", functional: "f" },
        profile: { ...languages[0].profile, automation: a, analysis: b, functional: f },
    }));
    return diagnose(questions, profiles, answers);
}

test("groups normalize separately and reasons compare weighted contributions", () => {
    const run = answers => comparison(answers, [1, 0.5, 0.75], [0.9, 0.3, 0.4]);
    assert.equal(run(example("automation")).score, 1);
    assert.equal(run(example("functional")).score, 0.5);
    // Five strong automation answers vs one strong analysis answer in group 1.
    const result = run({ ...example("automation", "functional"), q006: 2 });
    assert.ok(Math.abs(result.score - (0.7 * 5 / 6 + 0.3 * 0.5)) < 1e-12);
    assert.deepEqual(result.reasons.map(r => r.axis), ["functional", "automation", "analysis"]);
    assert.ok(Math.abs(result.reasons[0].difference - 0.21) < 1e-12);
});

test("ties use priority, only a gap below 0.05 reveals the runner", () => {
    const run = delta => comparison(example("automation"), [0.5], [0.5 + delta]);
    assert.equal(run(0).language.id, 0);
    assert.equal(run(4e-10).language.id, 0);
    assert.equal(run(6e-10).language.id, 1);
    assert.equal(run(0.02499).runner.id, 0);
    assert.equal(run(0.025).runner, null);
    assert.equal(run(0.2).runner, null);
});
