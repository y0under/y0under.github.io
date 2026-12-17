import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { computeLayout, createGrid } from "../products/multi-chart/js/layout.js";
import { createBoard, restore, shareUrl, stripParam } from "../products/multi-chart/js/state.js";
import { createLoader } from "../products/multi-chart/js/chart.js";
import { createCatalog } from "../products/multi-chart/js/catalog.js";
import { seed, fallbackEvidence } from "../products/multi-chart/js/seed.js";

const markets = JSON.parse(await readFile(new URL("../products/multi-chart/data/markets.json", import.meta.url)));
const fixtures = Array.from({ length: 17 }, (_, i) => {
    const ticker = "TEST" + i, id = "NASDAQ:" + ticker;
    return { ...seed[0], id, ticker, name: ticker, providerSymbol: id, externalUrl: "" };
});
const ids = fixtures.map(item => item.id);
const catalog = createCatalog([...seed, ...fixtures], markets,
    [...fallbackEvidence, { ...fallbackEvidence[0], verified: ids, restricted: [] }]);
const base = "https://example.org/owner/app/index.html";
const key = "multi-chart:v1:/owner/app/";
const saved = symbols => JSON.stringify({ version: 1, symbols });
function storage(value = null) {
    return {
        getItem(id) { assert.equal(id, key); return value; },
        setItem(id, next) { assert.equal(id, key); value = next; }
    };
}

test("T01 0〜16件の全配置", () => {
    const expected = ["", "1", "2", "21", "22", "32", "33", "322", "332", "333",
        "433", "443", "444", "4333", "4433", "4443", "4444"];
    for (const [count, pattern] of expected.entries()) {
        const { rows, cells } = computeLayout(count, 1440, 800);
        assert.equal(cells.length, count);
        assert.equal(rows, pattern.length);
        for (let row = 1; row <= rows; row++) {
            const line = cells.filter(cell => cell.row === row);
            assert.equal(line.length, Number(pattern[row - 1]));
            if (count !== 3) assert.ok(line.every(cell => cell.columnSpan === 12 / line.length));
        }
    }
});

test("T02 境界幅と12列の占有、最小行高", () => {
    for (const width of [270, 320, 390, 601, 602, 903, 904, 1205, 1206, 1920]) {
        for (let n = 1; n <= 16; n++) {
            const { rows, rowHeight, cells } = computeLayout(n, width, 150);
            assert.equal(rowHeight, 210);
            assert.equal(cells.length, n);
            const cols = width < 602 ? 1 : width < 904 ? 2 : width < 1206 ? 3 : 4;
            assert.equal(rows, Math.ceil(n / Math.min(cols, Math.ceil(Math.sqrt(n)))));
            const grid = Array(rows * 12).fill(0);
            for (const { row, column, rowSpan, columnSpan } of cells) {
                assert.ok(column > 0 && column + columnSpan <= 13);
                for (let y = row - 1; y < row - 1 + rowSpan; y++) {
                    for (let x = column - 1; x < column - 1 + columnSpan; x++) grid[y * 12 + x]++;
                }
            }
            assert.ok(grid.every(value => value === 1));
        }
    }
    assert.equal(computeLayout(3, 390, 844).rows, 3);
});

test("T03 1440×800 の3件と4件", () => {
    for (const n of [3, 4]) {
        const { cells, rowHeight } = computeLayout(n, 1440, 800);
        assert.equal(rowHeight, 399);
        assert.deepEqual(cells.map(c => [c.row, c.column]), n === 3
            ? [[1, 1], [1, 7], [2, 7]] : [[1, 1], [1, 7], [2, 1], [2, 7]]);
        cells.forEach(({ columnSpan, rowSpan }, i) => {
            assert.equal((1440 + 2) * columnSpan / 12 - 2, 719);
            assert.equal((rowHeight + 2) * rowSpan - 2, n === 3 && !i ? 800 : 399);
        });
    }
});

test("T05 追加、削除、再選択、最後の削除", () => {
    const edits = [];
    const board = createBoard(catalog, [], next => edits.push(next));
    for (const id of ids.slice(0, 4)) board.select(id);
    board.toggle(ids[0]);
    board.remove(ids[1]);
    assert.equal(board.expanded, null);
    board.toggle(ids[0]);
    assert.equal(board.select(ids[2]), "focus");
    assert.equal(board.expanded, null);
    assert.deepEqual(board.ids, [ids[0], ids[2], ids[3]]);
    for (const id of board.ids) board.remove(id);
    assert.equal(edits.length, 8);
    assert.deepEqual(edits.at(-1), []);
});

test("T06 上限、未収録、不正入力、表示中の再選択", () => {
    const list = ids.slice(0, 16);
    const board = createBoard(catalog, list, assert.fail);
    for (const id of [ids[16], "NASDAQ:AAPL"]) assert.equal(board.select(id), "full");
    for (const id of ["UNKNOWN", "<script>alert(1)</script>"]) assert.equal(board.select(id), "blocked");
    assert.equal(board.select(ids[0]), "focus");
    assert.equal(board.preview, null);
    assert.deepEqual(board.ids, list);
    const input = ["TSE:7203", "<img src=x>", "SHOP", ...ids];
    const state = restore(shareUrl(base, input), catalog, () => storage());
    assert.deepEqual(state.ids, list);
    assert.ok(!JSON.stringify(state.issues).includes("<img"));
});

test("T07 保存形式、例外、基本データへの切替時の未解決ID保護", () => {
    const legacy = ["NASDAQ:NVDA", "NYSE:FCX", "NASDAQ:RMBS", "NASDAQ:AAPL"];
    const db = storage(saved(legacy));
    const load = () => restore(base, catalog, () => db);
    assert.deepEqual(load().ids, legacy);
    for (const list of [[], ids.slice(0, 3)]) {
        assert.ok(load().save(list));
        assert.deepEqual(load().ids, list);
    }
    for (const value of ["{", "null", '{"version":2,"symbols":[]}', saved([false])]) {
        assert.deepEqual(restore(base, catalog, () => storage(value)).ids, []);
    }
    const forbidden = restore(base, catalog, () => { throw new Error(); });
    assert.equal(forbidden.save(legacy), false);
    const full = restore(base, catalog, () => ({ getItem: () => null, setItem() { throw new Error(); } }));
    assert.equal(full.save([]), false);
    const original = saved(["NASDAQ:NVDA", "OTHER:XYZ"]);
    const backup = storage(original);
    const fallback = restore(base, { ...catalog, basic: true }, () => backup);
    assert.equal(fallback.save([]), false);
    assert.equal(backup.getItem(key), original);
});

test("T08 URL優先、理由別通知、全件無効、編集後のパラメータ除去", () => {
    const db = storage(saved([ids[1]]));
    const state = restore(base + "?symbols=FCX,SHOP,xxx,FCX,NVDA", catalog, () => db);
    assert.deepEqual(state.ids, ["NYSE:FCX", "NASDAQ:NVDA"]);
    assert.equal(state.issues.length, 3);
    assert.equal(db.getItem(key), saved([ids[1]]));
    assert.deepEqual(restore(base + "?symbols=SHOP", catalog, () => db).ids, [ids[1]]);
    const link = shareUrl(base + "?a=b#c", state.ids);
    assert.equal(link, "https://example.org/owner/app/?symbols=NYSE%3AFCX%2CNASDAQ%3ANVDA");
    assert.deepEqual(restore(link, catalog, () => db).ids, state.ids);
    let location = link + "&tvwidgetsymbol=NYSE:FCX";
    const history = { replaceState(_, __, url) { location = url.href; } };
    stripParam(location, "tvwidgetsymbol", history);
    assert.equal(location, link);
    stripParam(location, "symbols", history);
    assert.equal(location, "https://example.org/owner/app/");
});

test("T09 差分生成と破棄、リサイズ、拡大、復帰、削除後の遅い完了", async () => {
    let creates = 0, destroys = 0, positions = 0;
    const drawn = [];
    const grid = createGrid(id => {
        creates++;
        let active = true;
        Promise.resolve().then(() => { if (active) drawn.push(id); });
        return { position() { positions++; }, destroy() { active = false; destroys++; } };
    }, () => {});
    const update = (n, zoom, width = 1440) => grid.update(ids.slice(0, n), zoom, width, 800);
    update(2);
    const first = grid.tiles.get(ids[0]);
    update(2);
    assert.equal(positions, 2);
    update(3);
    update(3, null, 390);
    update(3, ids[1]);
    update(3);
    update(2);
    await Promise.resolve();
    assert.equal(grid.tiles.get(ids[0]), first);
    assert.deepEqual(drawn, ids.slice(0, 2));
    assert.deepEqual([creates, destroys], [3, 1]);
});

test("T12 同名ティッカーと市場指定", () => {
    const pair = ["NASDAQ:SHOP", "TSX:SHOP"];
    assert.deepEqual(catalog.search("SHOP"), pair);
    for (const id of pair) assert.deepEqual(catalog.search(id), [id]);
    assert.deepEqual(restore(base + "?symbols=SHOP", catalog, () => storage()).ids, []);
    const board = createBoard(catalog, [], () => {});
    pair.forEach(id => board.select(id));
    assert.deepEqual(board.ids, pair);
    assert.deepEqual(pair.map(id => board.describe(id).currency), ["USD", "CAD"]);
});

test("T13 先頭のゼロ、更新区分、順序を保存・共有・復元", () => {
    const pair = ["０００００１", "SSE:600519"].map(query => catalog.search(query)[0]);
    assert.deepEqual(pair, ["SZSE:000001", "SSE:600519"]);
    assert.ok(pair.every(id => catalog.describe(id).frequency === "取引終了後更新"));
    assert.deepEqual(restore(shareUrl(base, pair), catalog, () => storage()).ids, pair);
    assert.deepEqual(restore(base, catalog, () => storage(saved(pair))).ids, pair);
});

test("T14 制限銘柄はクリック、Enter、復元、直接指定でも追加不可", () => {
    const board = createBoard(catalog, [ids[0]], assert.fail);
    board.toggle(ids[0]);
    for (const id of ["TSE:7203", "TSE:7974"]) {
        assert.equal(board.select(id), "blocked");
        assert.deepEqual(board.ids, [ids[0]]);
        assert.equal(board.expanded, ids[0]);
        const state = restore(shareUrl(base, [id, ids[0]]), catalog, () => storage());
        assert.deepEqual(state.ids, [ids[0]]);
        assert.equal(state.issues[0].reason, board.describe(id).reason);
    }
});

test("T15 試行中は保存しない、報告・再確認はローカル", () => {
    const edits = [], id = "NASDAQ:AAPL";
    const board = createBoard(catalog, [], list => edits.push(list));
    board.select(id);
    board.close();
    assert.equal(board.confirm(), "closed");
    board.select(id);
    board.report(id);
    assert.equal(board.describe(id).status, "blocked");
    assert.equal(catalog.describe(id).status, "unverified");
    assert.equal(edits.length, 0);
    board.reset(id);
    assert.equal(board.select(id), "preview");
    assert.equal(board.confirm(), "added");
    board.report(id);
    assert.deepEqual(edits, [[id]]);
    assert.deepEqual(board.ids, [id]);
});

test("T16 遅延・失敗と登録完了は個別の検証に影響しない", async () => {
    const scripts = [], statuses = [];
    let ready, timeout;
    const subscribe = createLoader({
        registry: { whenDefined: () => new Promise(resolve => { ready = resolve; }) },
        document: { createElement: () => ({}), head: { append: script => scripts.push(script) } },
        schedule(callback, ms) { assert.equal(ms, 10000); timeout = callback; },
        cancel() {}
    });
    catalog.search("A").forEach(id => catalog.describe(id));
    assert.equal(scripts.length, 0);
    subscribe(state => statuses.push(state));
    const stop = subscribe(() => {});
    stop();
    assert.equal(scripts.length, 1);
    timeout();
    scripts[0].onerror();
    scripts[0].onload?.();
    assert.equal(statuses.at(-1), "error");
    ready();
    await Promise.resolve();
    assert.deepEqual(statuses, ["loading", "slow", "error", "registered"]);
    assert.equal(catalog.describe("NASDAQ:AAPL").status, "unverified");
    assert.equal(catalog.describe("NASDAQ:NVDA").status, "verified");
});

test("T21 公式検索は確認済み銘柄も確定まで保留し、制限とキャンセルを優先する", () => {
    const edits = [];
    const board = createBoard(catalog, [ids[0]], next => edits.push(next));
    board.toggle(ids[0]);
    board.pick("NASDAQ:NVDA");
    assert.equal(board.preview, "NASDAQ:NVDA");
    for (const value of ["TSE:7203", null, "<script>", "ANT"]) {
        board.pick(value);
        assert.equal(board.confirm(), "closed");
    }
    board.pick("NASDAQ:ANT");
    board.close();
    assert.equal(board.confirm(), "closed");
    assert.deepEqual(edits, []);
    assert.equal(board.expanded, ids[0]);
    board.pick("NASDAQ:ANT");
    board.pick("NASDAQ:COIN");
    assert.equal(board.confirm(), "added");
    assert.equal(board.expanded, null);
    assert.deepEqual(edits, [[ids[0], "NASDAQ:COIN"]]);
    board.pick("NASDAQ:COIN");
    assert.equal(board.confirm(), "focus");
    assert.equal(edits.length, 1);
});

test("T22 未収録の直接指定、報告、再確認、上限の適用", () => {
    const board = createBoard(catalog, ids.slice(0, 15), () => {});
    const id = "OTHER:000002";
    assert.equal(board.select(id), "preview");
    board.report(id);
    assert.equal(board.confirm(), "closed");
    assert.equal(board.pick(id).status, "blocked");
    assert.equal(board.select(id), "blocked");
    assert.equal(catalog.describe(id).status, "unverified");
    board.reset(id);
    assert.equal(board.select(id), "preview");
    assert.equal(board.confirm(), "added");
    assert.equal(board.ids.length, 16);
    board.pick("NASDAQ:COIN");
    assert.equal(board.preview, null);
    assert.equal(board.select("NASDAQ:COIN"), "full");
    assert.equal(board.select(id), "focus");
});

test("T23 一覧外の市場を含む保存・共有・再読込、拒否した入力の除外", () => {
    const db = storage(saved(["NYSE:FCX"]));
    const load = url => restore(url, catalog, () => db);
    const list = ["NASDAQ:ANT", "OTHER:000002", "TSX:SHOP", "NYSE:BRK.B"];
    const shared = load(shareUrl(base, [...list, list[0], "TSE:7203", "SHOP", "Q:<img>", "UNKNOWN"]));
    assert.deepEqual(shared.ids, list);
    assert.equal(shared.issues.length, 5);
    assert.deepEqual(load(base).ids, ["NYSE:FCX"]);
    assert.equal(shared.save(list), true);
    assert.deepEqual(load(base).ids, list);
    assert.deepEqual(JSON.parse(db.getItem(key)), { version: 1, symbols: list });
    assert.equal(catalog.describe(list[1]).status, "unverified");
});
