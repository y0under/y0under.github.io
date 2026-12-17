import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../tools/build-symbols.mjs";
import { createCatalog, loadCatalog } from "../products/multi-chart/js/catalog.js";
import { seed, fallbackEvidence } from "../products/multi-chart/js/seed.js";
import { externalLink } from "../products/multi-chart/js/availability.js";

const read = file => readFile(new URL("../products/multi-chart/data/" + file, import.meta.url), "utf8");
const markets = JSON.parse(await read("markets.json"));
const records = JSON.parse(await read("availability.json"));
const catalog = createCatalog(seed, markets, records);

test("T04 正規化・別名・完全一致の順位", () => {
    for (const [query, id] of [
        [" nvda ", "NASDAQ:NVDA"], ["ＮＶＤＡ", "NASDAQ:NVDA"], ["えぬびでぃあ", "NASDAQ:NVDA"],
        ["エヌヴィディア", "NASDAQ:NVDA"], ["McMoRan", "NYSE:FCX"], ["らんばす", "NASDAQ:RMBS"]
    ]) assert.equal(catalog.search(query)[0], id);
    const extra = { ...seed[0], id: "NYSE:NV", marketId: "NYSE", ticker: "NV", name: "AA" };
    const index = createCatalog([...seed, extra], markets, records);
    assert.deepEqual(index.search("nv"), ["NYSE:NV", "NASDAQ:NVDA"]);
    assert.deepEqual(index.search("AA").slice(0, 2), ["NYSE:NV", "NASDAQ:AAPL"]);
});

test("T10 列順、同名コード、欠損、終了済み、CSV の引用符、失敗時の保護", async t => {
    const dir = await mkdtemp(join(tmpdir(), "chart-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const target = join(dir, "symbols.json");
    async function add(kind, input) {
        const path = join(dir, kind);
        await writeFile(path, input);
        return build([{ kind, path }], target, "2026-12-17");
    }
    await add("sec", JSON.stringify({ fields: ["ticker", "exchange", "name"], data: [
        ["ABC", "Nasdaq", "A"], ["ABC", "NYSE", "B"], ["NVDA", "Nasdaq", "C"], ["BAD"]
    ] }));
    const binding = (ticker, rank, end) => ({
        marketId: { value: "TSX" }, ticker: { value: ticker }, nameJa: { value: "テスト" },
        nameEn: { value: "Test" }, rank: { value: rank }, end: { value: end }
    });
    await add("wikidata", JSON.stringify({ results: { bindings: [
        binding("ABC"), binding("OLD", "", "2010-01-01"), binding("BAD", "DeprecatedRank")
    ] } }));
    const { symbols } = await add("listings",
        'name,marketId,ticker,aliases,assetType,currency,providerSymbol,externalUrl\r\n'
        + '"A, ""Test""",SSE,000012,a;b,stock,CNY,SSE:000012,\r\n');
    const lookup = id => symbols.find(item => item.id === id);
    assert.equal(lookup("NASDAQ:ABC").name, "A");
    assert.equal(lookup("NYSE:ABC").name, "B");
    assert.deepEqual(lookup("TSX:ABC").aliases, ["Test"]);
    assert.equal(lookup("TSX:BAD"), undefined);
    assert.equal(lookup("TSX:OLD"), undefined);
    assert.deepEqual(lookup("SSE:000012").aliases, ["a", "b"]);
    assert.equal(lookup("SSE:000012").name, 'A, "Test"');
    assert.equal(lookup("NASDAQ:NVDA").name, "NVIDIA");
    const before = await readFile(target, "utf8");
    for (const kind of ["sec", "wikidata", "listings"]) {
        await assert.rejects(add(kind, "broken"));
        assert.equal(await readFile(target, "utf8"), before);
    }
});

test("T11 東証と預託証券の区別、外部リンクの制限", () => {
    for (const query of ["７２０３", "ソニー", "２８５ａ"]) {
        const item = catalog.describe(catalog.search(query)[0]);
        assert.equal(item.reason, "提供元が埋め込みを制限");
        assert.equal(item.status, "blocked");
        assert.equal(externalLink(item), "https://www.tradingview.com/symbols/TSE-" + item.ticker + "/");
        for (const externalUrl of ["javascript:alert(1)", item.externalUrl + "../", item.externalUrl.replace("TSE", "NYSE")]) {
            assert.equal(externalLink({ ...item, externalUrl }), "");
        }
    }
    assert.deepEqual(catalog.search("トヨタ"), ["TSE:7203", "NYSE:TM"]);
    assert.deepEqual(catalog.search("7203"), ["TSE:7203"]);
    assert.equal(catalog.describe("NYSE:TM").assetType, "adr");
});

test("T17 基本32件と配布版の確認記録・取得失敗時の代替", async () => {
    const counts = {};
    for (const item of seed) {
        const { status, reason } = catalog.describe(item.id);
        const key = status === "blocked" ? reason : status;
        counts[key] = (counts[key] ?? 0) + 1;
    }
    assert.deepEqual(counts, { verified: 11, "提供元が埋め込みを制限": 3, "東証株の配信元が未設定": 5, unverified: 13 });
    assert.equal(catalog.byId.has("NONE:XYZ"), false);
    assert.equal(catalog.describe("NONE:XYZ").status, "unverified");
    assert.deepEqual(records, fallbackEvidence);
    const online = await loadCatalog(async url => new Response(await readFile(url)));
    assert.ok(!online.basic && online.byId.size >= 32);
    const offline = await loadCatalog(async url => url.pathname.endsWith("markets.json")
        ? new Response(await readFile(url)) : new Response("broken"));
    assert.ok(offline.basic && offline.fallbackEvidence);
    assert.equal(offline.describe("NASDAQ:NVDA").status, "verified");
    assert.equal(offline.describe("NASDAQ:AAPL").status, "unverified");
    const missing = await loadCatalog(async () => { throw new Error(); });
    assert.equal(missing.describe("NASDAQ:NVDA").status, "blocked");
});

test("T18 市場と商品区分の分離、確認結果の日付・矛盾・保留・時間足", () => {
    const listing = { ...seed[0], id: "NEW:ABC", marketId: "NEW", ticker: "ABC", providerSymbol: "XYZ:ABC" };
    const market = { ...markets[0], marketId: "NEW" };
    const record = { ...records[0], verified: ["XYZ:ABC"], restricted: [] };
    function status(evidence, settings = [market]) {
        const index = createCatalog([listing], settings, evidence);
        assert.deepEqual(index.search("ABC"), ["NEW:ABC"]);
        return index.describe("NEW:ABC").status;
    }
    assert.equal(status([], []), "blocked");
    assert.equal(status([record], [{ ...market, assetType: "index" }]), "blocked");
    assert.equal(status([]), "unverified");
    assert.equal(status([record]), "verified");
    assert.equal(status([{ ...record, interval: "1H" }]), "unverified");
    assert.equal(status([{ ...record, provider: "another" }]), "unverified");
    assert.equal(status([{ ...record, verified: ["NEW:ABC"] }]), "unverified");
    const restriction = { ...record, verified: [], restricted: ["XYZ:ABC"] };
    assert.equal(status([restriction, record]), "unverified");
    assert.equal(status([record, restriction]), "unverified");
    assert.equal(status([{ ...record, checkedAt: "2026-12-18", needsReview: ["XYZ:ABC"] }, record]), "unverified");
    assert.equal(status([record, { ...restriction, checkedAt: "2026-12-18" }]), "blocked");
});

test("T19 取引所付きシンボルの直接指定は候補一覧や市場数に依存しない", () => {
    const direct = catalog.search(" ｎａｓｄａｑ：ｃｏｉｎ ");
    assert.deepEqual(direct, ["NASDAQ:COIN"]);
    for (const id of [...direct, "NEWEX:TEST", "HKEX:0007", "NYSE:BRK.B", "CME_MINI:ES1!"]) {
        const item = catalog.describe(id);
        assert.equal(item.providerSymbol, id);
        assert.equal(item.status, "unverified");
        assert.equal(item.direct, true);
        assert.equal(item.currency, undefined);
        assert.equal(item.assetType, undefined);
        assert.equal(item.frequency, "配信頻度不明");
        assert.equal(item.externalUrl, "");
        assert.equal(catalog.byId.has(id), false);
    }
    assert.equal(catalog.describe("TSE:9999").status, "blocked");
    assert.equal(catalog.describe("TSE:7203").reason, "提供元が埋め込みを制限");
    assert.equal(catalog.describe("NYSE:TM").assetType, "adr");
    assert.deepEqual(catalog.search("COIN", direct), direct);
    assert.equal(catalog.describe("ANT"), null);
    assert.equal(catalog.describe("SHOP"), null);
    const restricted = createCatalog([], markets, [{ ...records[0], restricted: ["NEWEX:TEST"] }]);
    assert.equal(restricted.describe("NEWEX:TEST").reason, "提供元が埋め込みを制限");
    assert.deepEqual(restricted.search("nasdaq:coin"), direct);
    assert.equal(restricted.describe(direct[0]).status, "unverified");
    assert.equal(createCatalog([], [], []).describe("NEWEX:TEST").status, "blocked");
});

test("T20 外部シンボルの明示的な対応を優先し、不正な指定を拒否する", () => {
    const entry = { ...seed[0], providerSymbol: "XNAS:NVDA" };
    const index = createCatalog([entry], markets, []);
    assert.equal(index.symbolId("XNAS:NVDA"), entry.id);
    assert.deepEqual(index.search("XNAS:NVDA"), [entry.id]);
    for (const raw of [null, "", "ANT", "NYSE:", "A:B:C", "X:../", "A:SPY,A:ABC",
        "A:ABC?z=x", "A:<img>", "A:ABC\" onload=1", "https://example.com", "X:" + "A".repeat(1000)]) {
        assert.equal(index.symbolId(raw), null);
        assert.equal(index.describe(raw), null);
    }
});

test("T24 配布版の和英別名とティッカー、候補を外しても使える取引所付きコード", async () => {
    const online = await loadCatalog(async url => new Response(await readFile(url)));
    for (const term of ["Anthropic", "アンソロピック", "あんすろぴっく", "ANT"]) {
        assert.equal(online.search(term)[0], "NASDAQ:ANT");
    }
    assert.equal(online.describe("NASDAQ:ANT").status, "verified");
    assert.equal(catalog.byId.has("NASDAQ:ANT"), false);
    assert.equal(catalog.describe("NASDAQ:ANT").status, "verified");
});
