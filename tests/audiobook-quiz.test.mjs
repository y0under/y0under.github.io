import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { affiliateSettings, readConfig, recommend, suggestions, parseMinutes, duration, minutes,
    genres, moods, speeds, reserves } from "../others/audiobook-quiz/recommend.mjs";

const raw = JSON.parse(readFileSync(new URL("../others/audiobook-quiz/config.json", import.meta.url)));
const { defaults, books } = readConfig(raw, { strict: true });
const find = (options = {}, pool = books) => recommend(pool, { ...defaults, ...options });
const sample = (durationMin, id = "A000000001", extra = {}) =>
    ({ ...books[0], durationMin, id, workId: id.toLowerCase(), ...extra });
const keys = result => result.results.map(r => r.book.workId);

test("初期値と掲載作品。全版の識別子、分類、確認日、リンクを検証する", () => {
    assert.deepEqual(defaults, { legMin: 30, reserveMin: 5, legs: 1, speed100: 100, genre: "any", mood: "any" });
    assert.deepEqual([...new Set(books.map(b => b.genre))].sort(), Object.keys(genres).filter(g => g !== "any").sort());
    assert.ok(books.length >= 100);
    assert.equal(find().limit, 1500);
    assert.equal(find().count, 13);
    assert.deepEqual(keys(find()), ["donguri", "yodaka", "momo"]);
    assert.deepEqual(keys(find({ genre: "learning" })), ["chawan", "kagaku", "maguro"]);
    assert.deepEqual(keys(find({ genre: "mystery" })), ["yuki-onna", "hakuchumu", "masayume"]);
    assert.equal(keys(find({ legs: 0, genre: "money" })).length, 3);
});

test("新幹線での1.2倍と等速。実際の秒数と丸めた表示を区別する", () => {
    const query = { legMin: 150, genre: "mystery" };
    const [a] = find({ ...query, speed100: 120 }).results;
    assert.equal(a.book.workId, "dareka");
    assert.deepEqual([a.listen, a.spare, a.untilArrival], [8350, 350, 650]);
    assert.equal(duration(a.listen), "約2時間19分");
    assert.equal(duration(a.listen, true), "2時間19分10秒");
    assert.equal(duration(a.untilArrival), "約11分");
    assert.equal(keys(find(query))[0], "kaibanashi-21");
    assert.ok(!keys(find(query)).includes("dareka"));
    assert.equal(duration(59), "1分未満");
    assert.equal(duration(59, true), "59秒");
    assert.equal(minutes(120), "2時間");
});

test("行きで終了する境界と帰りの余り", () => {
    const [a] = find({ legs: 2 }).results;
    assert.equal(a.book.workId, "melos");
    assert.deepEqual([a.finishLeg, a.used, a.untilArrival], [2, 600, 1200]);
    const [b] = find({ legs: 2 }, [sample(25)]).results;
    assert.deepEqual([b.finishLeg, b.used, b.untilArrival], [1, 1500, 300]);
    assert.equal(find({ speed100: 120 }, [sample(30)]).results[0].listen, 1500);
    assert.equal(find({ legMin: 59, speed100: 120 }, [sample(65)]).count, 0);
    assert.equal(find({ reserveMin: 0 }, [sample(30)]).results[0].untilArrival, 0);
    assert.equal(find({ reserveMin: 0, speed100: 120 }, [sample(35)]).results[0].untilArrival, 50);
});

test("5日間の往復は10区間。期限なしは全件から日数の異なる作品を選ぶ", () => {
    const pool = [25, 26, 105, 250, 251, 800].map((n, i) => sample(n, "A00000000" + i));
    const week = find({ legs: 10 }, pool);
    assert.equal(week.limit, 250 * 60);
    assert.equal(week.count, 4);
    assert.deepEqual(week.results.map(r => r.finishLeg), [10, 5, 2]);
    assert.equal(week.results[0].untilArrival, 300);
    const open = find({ legs: 0 }, pool);
    assert.equal(open.limit, null);
    assert.equal(open.count, pool.length);
    assert.deepEqual(open.results.map(r => r.finishLeg).sort((a,b) => a - b), [2, 10, 11]);
    const [long] = find({ legs: 0, speed100: 150 }, [sample(620)]).results;
    assert.deepEqual([long.finishLeg, long.used, long.untilArrival], [17, 800, 1000]);
    const match = sample(800, "B000000000", { moods: ["learn"] });
    assert.equal(find({ legs: 0, mood: "learn" }, [...pool, match]).results[0].book, match);
    const [fast] = find({ legMin: 60, legs: 10, speed100: 150, genre: "learning" }).results;
    assert.deepEqual([fast.book.workId, fast.finishLeg], ["fast-slow-1", 10]);
    const [jason] = find({ legs: 10 }, books.filter(b => b.workId === "jason")).results;
    assert.equal(Math.ceil(jason.finishLeg / 2), 4);
});

test("ジャンルは必須、気分は10%の加点、同点は時間と版IDで決まる", () => {
    const pool = [sample(23), sample(22, "B000000001", { moods: ["learn"] })];
    assert.equal(find({}, pool).results[0].book.durationMin, 23);
    assert.equal(find({ mood: "learn" }, pool).results[0].book.durationMin, 22);
    assert.equal(find({ mood: "easy" }, pool).hasMoodMatch, false);
    assert.equal(find({ genre: "money" }, pool).count, 0);
    assert.equal(find({ legMin: 35, mood: "learn" }, [sample(25), pool[1]]).results[0].book.durationMin, 25);
    const variants = [sample(20, "B000000000"), sample(23, "C000000000", { enabled: false }),
        sample(20), sample(17, "D000000000", { workId: "a000000001" })];
    assert.deepEqual(keys(find({}, variants)), ["a000000001", "b000000000"]);
    assert.deepEqual(find({}, variants), find({}, variants.reverse()));
});

test("0件で提案するのは個別に効果のある変更のみ", () => {
    const q = { ...defaults, legMin: 10 };
    assert.equal(find(q).count, 0);
    assert.deepEqual(suggestions(books, q).map(o => o.patch), [{ legs: 2 }, { legMin: 11 }]);
    assert.deepEqual(keys(find({ legMin: 11 })), ["fig-tree"]);
    assert.deepEqual(suggestions(books, { ...defaults, genre: "money" })[0].patch, { legs: 10 });
    assert.deepEqual(suggestions([], q), []);
    assert.deepEqual(suggestions([sample(1500)], q).map(o => o.patch), [{ legs: 0 }]);
    assert.deepEqual(suggestions([sample(31)], { ...q, legMin: 6, legs: 2, speed100: 120 })[0].patch, { legMin: 18 });
});

test("全角、空白と分数の制限", () => {
    assert.equal(parseMinutes("　３０ "), 30);
    assert.equal(parseMinutes("７20"), 720);
    assert.equal(parseMinutes("1"), 1);
    for (const text of ["", " ", "0", "+1", "-1", "1.0", "1e2", "0x10", "2 3", "30分", "７２１"])
        assert.equal(parseMinutes(text), null, text);
});

test("設定の破損を検出し、公開時は不正な版だけ除外する", () => {
    const first = raw.books[0];
    for (const patch of [{ id: "bad" }, { title: " " }, { genre: "other" }, { moods: ["easy", "easy"] },
        { moods: ["any"] }, { durationMin: -1 }, { durationMin: 1.5 }, { checkedOn: "2026-02-29" },
        { detailUrl: raw.books[1].detailUrl }, { detailUrl: first.detailUrl + "?x" },
        { detailUrl: first.detailUrl.replace("www.", "other@www.") }, { detailUrl: first.detailUrl + "#" }]) {
        const data = { ...raw, books: [{ ...first, ...patch }, raw.books[1]] };
        assert.throws(() => readConfig(data, { strict: true }));
        assert.deepEqual(readConfig(data).books, [raw.books[1]]);
    }
    assert.throws(() => readConfig({ ...raw, books: [first, first] }, { strict: true }));
    assert.throws(() => readConfig({ ...raw, books: [{ ...first, enabled: false }] }));
    assert.throws(() => readConfig({ ...raw, books: [null, {}] }));
    assert.throws(() => readConfig({ ...raw, schemaVersion: 2 }));
    assert.throws(() => readConfig({ ...raw, defaults: { ...defaults, legMin: 5 } }));
});

test("広告設定は単独で検証し、表示可否は順位に影響しない", () => {
    const signupUrl = "https://www.amazon.co.jp/b/ref=demo?node=123&tag=demo-22";
    const ad = { enabled: true, operatorName: "運営者", signupUrl };
    assert.deepEqual(affiliateSettings(ad), { signupUrl, operatorName: ad.operatorName });
    assert.equal(affiliateSettings({ ...ad, enabled: false }), null);
    assert.equal(affiliateSettings({ ...ad, operatorName: "" }), null);
    for (const url of ["", signupUrl.replace("www.", "wrong."), signupUrl.replace("demo-22", "test-22"),
        signupUrl.replace("demo-22", "AssociateTrackingID"), signupUrl.replace("123", "abc"),
        signupUrl + "&node=4", signupUrl + "&tag=ok", signupUrl.replace("www.", "user@www.")]) {
        assert.equal(affiliateSettings({ ...ad, signupUrl: url }), null);
    }
    assert.deepEqual(find({}, readConfig({ ...raw, affiliate: ad }).books), find());
});

test("全プリセット・期間・準備・倍速・ジャンル・気分に時間超過や重複がない", () => {
    for (const legMin of [15, 30, 45, 60, 90, 150]) for (const legs of [1, 2, 10, 0])
    for (const reserveMin of reserves.filter(n => n < legMin)) for (const speed100 of speeds)
    for (const genre of Object.keys(genres)) for (const mood of Object.keys(moods)) {
        const q = { legMin, legs, reserveMin, speed100, genre, mood };
        const { count, results, perLeg } = find(q);
        assert.equal(results.length, Math.min(3, count));
        assert.equal(new Set(results.map(r => r.book.workId)).size, results.length);
        for (const r of results) {
            assert.ok(!legs || r.listen <= perLeg * legs);
            assert.ok(r.used > 0 && r.used <= perLeg && r.spare >= 0);
            assert.equal(r.used + r.untilArrival, legMin * 60);
            assert.ok(genre === "any" || genre === r.book.genre);
            assert.equal(r.moodMatch, r.book.moods.includes(mood));
        }
        if (!count) for (const { patch } of suggestions(books, q))
            assert.ok(find({ ...q, ...patch }).count > 0);
    }
});
