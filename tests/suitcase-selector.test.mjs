import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estimate, compareOwn, laundryOption, parseNumber } from "../others/suitcase-selector/estimate.mjs";
import { audit, offerUrl, reviewStatus, todayJST } from "../others/suitcase-selector/catalog.mjs";
import { checkSize, checkWeight, selectRule, recommend } from "../others/suitcase-selector/recommend.mjs";

const root = new URL("../others/suitcase-selector/", import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, root)));
const published = read("config.json");
const config = { ...published, affiliate: { enabled: false, linksByProductId: {} } };
const products = read("data/products.json");
const cabin = read("data/cabin-rules.json");
const date = "2026-12-29";
const rules = cabin.map(r => ({ ...r, checkedOn: date }));
const basic = { nights: 3, clothing: "regular", interval: 0, extraL: 0, souvenirsL: 5 };
const calculate = changes => estimate({ ...basic, ...changes }, config.estimate);
const flight = { route: "domestic", carrier: "ANA", seats: "100-plus" };
const select = (changes, data = rules) => selectRule(data, { ...flight, ...changes }, 90, date);
const rule = select();
const find = (data, request = {}, settings = config) =>
    recommend(data, settings, { targetL: 40, ...request }, date);
const carry = { wantsCabin: true, rule };
const state = (capacityL, outerMm = [550, 400, 200], mode = "closed") => ({ mode, capacityL, outerMm });
const sample = (id, liters = 40, emptyG = 2600) => ({
    id, brand: "テスト", model: id, enabled: true, includesProtrusions: true, emptyG,
    states: [state(liters)], sourceUrl: "https://example.org/" + id, checkedOn: date,
});
const ad = {
    asin: "B000000001", url: "https://www.amazon.co.jp/dp/B000000001?tag=example-22&linkCode=test", checkedOn: date,
};
const settingsWith = (link = ad, changes) => ({
    ...config, affiliate: { enabled: true, operatorName: "テスト", trackingId: "example-22",
        linksByProductId: { a: link }, ...changes },
});

test("C01/C02 compare each leg, try two-night laundry without mutating the trip, then undo", () => {
    const first = calculate();
    assert.deepEqual([first.outboundL, first.returnL], [35, 40]);
    assert.deepEqual(compareOwn(first, 35), { outbound: 0, inbound: 5, status: "return_short" });
    assert.equal(compareOwn(first, 34.9).outbound, 0.1);
    assert.equal(compareOwn(first, null), null);
    const next = laundryOption(basic, config.estimate, first);
    assert.deepEqual([next.outboundL, next.returnL, next.savedL], [30, 35, 5]);
    assert.equal(compareOwn(next, 35).status, "fits");
    assert.deepEqual(calculate(), first);
    assert.equal(laundryOption(basic, config.estimate, next), null);
});

test("C03–C06 independent rounding, long trips and short trips", () => {
    for (const [changes, expected] of [
        [{ nights: 7, clothing: "heavy", souvenirsL: 15 }, [7, 90, 105]],
        [{ nights: 1, clothing: "light", interval: 3, souvenirsL: 0 }, [1, 20, 20]],
        [{ souvenirsL: 1 }, [3, 35, 35]],
        [{ nights: 30, clothing: "heavy", extraL: 50, souvenirsL: 50 }, [30, 390, 440]],
    ]) {
        const { outfits, outboundL, returnL, targetL } = calculate(changes);
        assert.deepEqual([outfits, outboundL, returnL], expected);
        assert.equal(targetL, returnL);
    }
    const { outboundRaw, returnRaw } = calculate({ souvenirsL: 1 });
    assert.deepEqual([outboundRaw, returnRaw], [34, 35]);
    assert.equal(find([sample("a")], { targetL: 440 }).reason, "too_large");
});

test("C07 strict full-width normalization, integer and decimal bounds and explicit zero", () => {
    const nights = { min: 1, max: 30 };
    const kilos = { min: 0, max: 50, decimal: true, optional: true };
    for (const n of ["0", "31", "1.5", " ", "2e1", "３．０", "-1"]) assert.ok(Number.isNaN(parseNumber(n, nights)));
    assert.equal(parseNumber("　３ ", nights), 3);
    assert.equal(parseNumber(" ６ ．４", kilos), 6.4);
    assert.equal(parseNumber("", kilos), null);
    assert.equal(parseNumber("０", kilos), 0);
    for (const n of ["6.40", "50.1", "-0.1", "1."]) assert.ok(Number.isNaN(parseNumber(n, kilos)));
});

test("the static table uses the calculator's five examples and each has a reviewed model", () => {
    const html = readFileSync(new URL("index.html", root), "utf8");
    const rows = html.match(/assign examples = "([^"]+)"/)[1].split(",");
    assert.deepEqual(rows, ["1/20/25", "2/30/35", "3/35/40", "5/50/55", "7/70/75"]);
    const reviewed = products.filter(p => p.enabled).map(p => ({ ...p, checkedOn: date }));
    for (const row of rows) {
        const [nights, out, back] = row.split("/").map(Number);
        const { outboundL, returnL } = calculate({ nights });
        assert.deepEqual([outboundL, returnL], [out, back]);
        if (reviewed.length) assert.ok(find(reviewed, { targetL: back }).cards.length, row);
    }
});

test("A01–A04 compare all sorted edges, sum and integer grams independently", () => {
    assert.deepEqual(checkSize(rule, [400, 200, 550], true), { status: "ok", sumMm: 1150, overMm: [0, 0, 0, 0] });
    assert.equal(checkSize(rule, [400, null, 550], true).status, "unknown");
    assert.equal(checkSize(rule, [400, 200, 550], false).status, "unknown");
    for (const [dims, over] of [
        [[550, 400, 250], [0, 0, 0, 50]], [[551, 350, 200], [1, 0, 0, 0]],
    ]) {
        assert.deepEqual(checkSize(rule, dims, true).overMm, over);
        assert.equal(find([{ ...sample("a"), states: [state(40, dims)] }], carry).reason, "dimensions");
    }
    assert.deepEqual(checkWeight(rule, 2600, 6400, 1000),
        { status: "ok", knownG: 10000, allowanceG: 7400, excessG: 0 });
    assert.equal(checkWeight(rule, 2600, 6500, 1000).excessG, 100);
    assert.equal(checkWeight(rule, 2600, null, 1000).status, "unknown");
    assert.equal(checkWeight(rule, null, 10100, null).status, "over");
    assert.equal(find([sample("a")], { ...carry, contentsG: 7500 }).reason, "weight");
    assert.equal(find([sample("a")], carry).cards[0].weight.status, "unknown");
});

test("A05–A07 respect the operating scope, seat count and explicit capacity-only opt-in", () => {
    const small = select({ seats: "under-100" });
    assert.equal(checkSize(small, [450, 350, 200], true).status, "ok");
    assert.equal(checkSize(small, [451, 350, 200], true).status, "over");
    for (const alt of [{ seats: "" }, { route: "international" }, { carrier: "other" }]) assert.equal(select(alt), null);
    for (const changes of [{ checkedOn: "2026-09-29" }, { enabled: false }, { maxSumMm: 115 }]) {
        assert.equal(select({}, [{ ...rule, ...changes }]), null);
    }
    assert.equal(find([sample("a")], { wantsCabin: true }).reason, "waiting");
    assert.equal(find([sample("a")], { wantsCabin: true, capacityOnly: true }).cards.length, 1);
    for (const [seats, count] of [["100-plus", 1], ["under-100", 0]]) {
        const jal = select({ carrier: "JAL", seats });
        assert.equal(jal.carrier, "JAL");
        assert.equal(find([sample("a")], { ...carry, rule: jal }).cards.length, count);
    }
});

test("P01 use the exact expanded dimensions, never fill missing data from the closed state", () => {
    const b = { ...sample("b", 35, 2800), states: [state(35, [540, 360, 230]), state(42, [540, 360, 270], "expanded")] };
    assert.equal(find([b]).cards[0].state.mode, "expanded");
    assert.equal(find([b], carry).reason, "dimensions");
    assert.deepEqual(checkSize(rule, b.states[1].outerMm, true).overMm, [0, 0, 20, 20]);
    b.states[1].outerMm = null;
    assert.equal(find([b], carry).reason, "unverified");
});

test("P02–P03 inclusive range and stable ordering independent of ads", () => {
    const ids = list => list.cards.map(c => c.product.id);
    assert.deepEqual(ids(find([39, 50, 40, 51].map(n => sample(String(n), n)))), ["40", "50"]);
    const cases = [sample("a"), sample("c", 40, 2300), sample("b", 40, 2300)];
    for (const settings of [config, settingsWith()]) assert.deepEqual(ids(find(cases, {}, settings)), ["b", "c", "a"]);
});

test("P04–P05 missing catalog, unavailable offer, strict host, ASIN, tag and day boundaries", () => {
    assert.equal(find([]).reason, "empty");
    assert.equal(find(null).reason, "error");
    assert.equal(find([sample("a", 55)]).reason, "capacity");
    const current = settingsWith({ ...ad, checkedOn: "2026-09-30" });
    assert.equal(offerUrl(current, "a", date), ad.url);
    assert.equal(offerUrl(current, "a", "2026-12-30"), null);
    assert.equal(find([sample("a")], {}, settingsWith({ ...ad, checkedOn: "2026-09-29" })).cards[0].url, null);
    for (const changes of [{ enabled: false }, { operatorName: " " }, { trackingId: "" }, { trackingId: "wrong" }]) {
        assert.equal(offerUrl(settingsWith(ad, changes), "a", date), null);
    }
    for (const url of [ad.url + "&tag=example-22", ad.url.replace("jp", "jp.example.com"),
        ad.url.replace("001", "002"), ad.url.replace("https", "http"), ad.url.replace("dp/", "s/"), ""]) {
        assert.equal(offerUrl(settingsWith({ ...ad, url }), "a", date), null);
    }
});

test("P06 collapse colors and modes before limiting results", () => {
    const a = { ...sample("a"), states: [state(40), state(42, [550, 400, 230], "expanded")] };
    const result = find([sample("d", 46), sample("c", 43), a, { ...a, id: "a-red" }, sample("b", 42)]);
    assert.deepEqual(result.cards.map(c => [c.product.id, c.state.mode]), [["a", "closed"], ["b", "closed"], ["c", "closed"]]);
});

test("review periods count Japanese calendar days and expire independently", () => {
    assert.equal(todayJST(new Date("2026-12-28T14:59:59Z")), "2026-12-28");
    assert.equal(todayJST(new Date("2026-12-28T15:00:00Z")), date);
    for (const d of [null, "", "2026-2-3", "2026-02-29", "2026-12-30"]) assert.equal(reviewStatus(d, 90, date), "invalid");
    assert.equal(reviewStatus("2026-07-02", 180, date), "valid");
    const old = { ...sample("a"), checkedOn: "2026-07-01" };
    assert.equal(find([old]).reason, "unverified");
    assert.equal(audit(config, [old], rules, date).warnings.length, 1);
});

test("audit enabled data, units, provenance, references, duplicates and actual catalog", () => {
    const { errors, warnings } = audit(published, products, cabin);
    for (const warning of warnings) console.warn(warning);
    assert.deepEqual(errors, []);
    const a = sample("a");
    assert.deepEqual(audit(settingsWith(), [a], rules, date), { errors: [], warnings: [] });
    for (const invalid of [{ checkedOn: null }, { sourceUrl: "" }, { includesProtrusions: false },
        { emptyG: 3 }, { states: [state(40, [55, 40, 20])] }, { model: "" }, { states: [state(0)] }]) {
        assert.ok(audit(config, [{ ...a, ...invalid }], rules, date).errors.length);
    }
    assert.ok(audit(config, [a, a], rules, date).errors.length);
    assert.ok(audit(settingsWith(), [], rules, date).errors.length);
    const duplicate = settingsWith(ad, { linksByProductId: { a: ad, b: ad } });
    assert.match(audit(duplicate, [a, sample("b", 55)], rules, date).errors[0], /ASIN/);
    assert.ok(audit(config, [], [{ ...rule, maxCombinedG: 10 }], date).errors.length);
    assert.ok(audit({ ...config, estimate: {} }, [], [], date).errors.length);
});
