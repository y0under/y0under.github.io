import { test } from "node:test";
import assert from "node:assert/strict";
import { quizStorage, session } from "../others/language-quiz/js/storage.js";

function fixture() {
    const data = new Map();
    const backend = {
        getItem: key => data.get(key) ?? null,
        setItem: (key, value) => data.set(key, value),
        removeItem: key => data.delete(key),
    };
    const store = quizStorage("/project/", () => backend);
    const questions = [{ id: "q001" }, { id: "q002" }];
    const full = session(store, "full", questions, 2, 2);
    const quick = session(store, "quick", questions, 2, 2, 1);
    return { data, backend, store, full, quick };
}

test("sessions are independent, detect other tabs and isolate corrupted data", () => {
    const { data, store, full, quick } = fixture();
    assert.equal(store.keys.full, "language-quiz:/project/");
    assert.equal(store.keys.quick, "language-quiz:quick:/project/");
    quick.state.answers.q001 = 0;
    quick.save();
    const changed = { ...full.state, answers: { q002: null } };
    data.set(store.keys.full, JSON.stringify(changed));
    assert.ok(full.refresh());
    assert.deepEqual(full.state, changed);
    assert.equal(full.refresh(), false);
    data.set(store.keys.full, "{");
    assert.ok(full.refresh());
    assert.match(full.error, /通常版/);
    assert.throws(() => full.save());
    assert.equal(data.get(store.keys.full), "{");
    full.reset();
    assert.equal(data.has(store.keys.full), false);
    assert.deepEqual(JSON.parse(data.get(store.keys.quick)).answers, { q001: 0 });
    data.set(store.keys.quick, JSON.stringify({ ...quick.state, quickVersion: 9 }));
    assert.ok(quick.refresh());
    assert.match(quick.error, /簡易版/);
    assert.ok(!full.error);
});

test("a failed write keeps both active sessions in memory without clearing older saves", () => {
    const { store, full, quick, data, backend } = fixture();
    full.state.answers.q001 = -1;
    full.save();
    backend.setItem = () => { throw new Error("quota"); };
    quick.state.answers.q002 = null;
    quick.save();
    assert.equal(store.persistent, false);
    assert.equal(quick.refresh(), false);
    assert.deepEqual(JSON.parse(store.read("quick")).answers, { q002: null });
    assert.deepEqual(JSON.parse(data.get(store.keys.full)).answers, { q001: -1 });
    full.reset();
    assert.equal(data.has(store.keys.full), false);
});
