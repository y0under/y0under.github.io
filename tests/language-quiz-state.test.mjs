import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyState, restore } from "../others/language-quiz/js/state.js";

const initial = emptyState(1, 3);
const questions = [{ id: "a" }, { id: "b" }, { id: "c" }];
const saved = { ...initial, screen: "question", current: 2, answers: { a: null, b: 0 } };
const load = data => restore(JSON.stringify(data), initial, questions);

test("restore distinguishes unknown, neutral and missing, including the review cursor", () => {
    assert.deepEqual(restore(null, initial, questions), initial);
    assert.deepEqual(load(saved), saved);
    const edit = { ...saved, current: 0, editing: true };
    assert.deepEqual(load(edit), edit);
    const result = { ...saved, screen: "result", answers: { a: null, b: 0, c: -1 } };
    assert.deepEqual(load(result), result);
});

test("reject invalid saves without mixing versions or unlocking partial results", () => {
    assert.throws(() => restore("broken", initial, questions), SyntaxError);
    for (const change of [
        { questionVersion: 2 }, { scoreVersion: 1 }, { current: 3 }, { current: -1 },
        { answers: { a: 3 } }, { answers: { z: 0 } }, { answers: { b: "1" } },
        { answers: [] }, { screen: "result" }, { screen: "other" }, { editing: 1 },
    ]) assert.throws(() => load({ ...saved, ...change }));
});
