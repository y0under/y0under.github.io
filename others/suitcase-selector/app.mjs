import { estimate, compareOwn, laundryOption, parseNumber } from "./estimate.mjs";
import { todayJST, validSettings } from "./catalog.mjs";
import { selectRule, recommend, checkSize, checkWeight } from "./recommend.mjs";
import { copyConditions, ownText, renderFlight, renderProducts } from "./display.mjs";

const byId = id => document.getElementById(id);
const form = byId("calculator");
const controls = form.elements;
const fields = [...form.querySelectorAll("[data-min]")];
const conditions = byId("conditions");
const results = byId("results");
const products = byId("products");
const flight = byId("flight");
let config, catalog, rules;
let loading = true;
let active = false;
let previousInterval = null;
let capacityOnly = false;
let copyText = "";
let committed = "";
let rendered = "";
let lastTrip;
const seenOffers = new Set();

// Mirror the site's quiz opt-in. No answers, URLs or event queue before consent.
function track(event, data) {
    if (window.suitcaseAnalyticsAllowed !== true || !Array.isArray(window.dataLayer) ||
        navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;
    try {
        window.dataLayer.push({ event: "suitcase_" + event, ...data });
    } catch {
        // Analytics must not interrupt the calculator.
    }
}

const offerData = link => ({ product_id: link.dataset.product, rank: Number(link.dataset.rank) });
const observer = window.IntersectionObserver && new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
        if (!isIntersecting || !target.isConnected || !products.open || products.hidden) continue;
        const id = target.dataset.product;
        if (!seenOffers.has(id)) {
            track("offer_view", offerData(target));
            seenOffers.add(id);
        }
        observer.unobserve(target);
    }
});

function announce(trip, current, comparison, found, wantsCabin) {
    const { targetL, outboundL } = current;
    const band = targetL <= 30 ? "small" : targetL <= 50 ? "medium" : targetL <= 80 ? "large" : "xl";
    track("result", { action: committed ? "change" : "initial", capacity_band: band, count: found.cards.length });
    if (comparison) track("own_check", { outcome: comparison.status });
    if (["empty", "capacity", "too_large", "dimensions", "weight", "multiple"].includes(found.reason)) {
        track("no_match", { reason: found.reason });
    }
    if (lastTrip) {
        const delta = targetL - lastTrip.targetL;
        const change = delta ? "前回より" + Math.abs(delta) + " L" + (delta > 0 ? "増加。" : "減少。") : "";
        byId("announcement").textContent = [
            "行き" + outboundL + " L、帰り" + targetL + " L。", change,
            comparison ? ownText(trip.capacity, comparison) : "",
            wantsCabin ? byId("cabin-check").innerText : "",
            found.reason ? byId("offers").querySelector(".range + p")?.textContent : "商品候補" + found.cards.length + "件。",
        ].join(" ");
    }
    lastTrip = current;
}

function focusAt(element) {
    element.focus({ preventScroll: true });
    element.scrollIntoView({ block: "start" });
}

function syncControls() {
    const cabin = byId("transport").value === "cabin";
    byId("checked-note").hidden = byId("transport").value !== "checked";
    for (const name of ["interval", "souvenirs"]) {
        const custom = controls[name].value === "custom";
        byId(name + "-row").hidden = !custom;
        byId(name + "-value").disabled = !custom;
    }
    const domestic = cabin && byId("route").value === "domestic";
    const known = domestic && ["ANA", "JAL"].includes(byId("carrier").value);
    byId("domestic").hidden = !domestic;
    byId("seat-row").hidden = !known;
    byId("contents").disabled = byId("personal").disabled = !cabin;
    if (!cabin) flight.open = false;
}

for (const input of fields) {
    const unit = input.closest(".unit");
    if (unit) {
        input.setAttribute("aria-label", input.labels[0].textContent + "（" + unit.textContent.trim() + "）");
    }
    const error = document.createElement("p");
    error.id = input.id + "-error";
    error.className = "error";
    error.setAttribute("role", "alert");
    error.hidden = true;
    input.setAttribute("aria-describedby", [input.getAttribute("aria-describedby"), error.id].filter(Boolean).join(" "));
    (input.closest(".line") ?? unit).after(error);
}

function readField(input, normalize) {
    const min = Number(input.dataset.min);
    const max = Number(input.dataset.max);
    const decimal = input.inputMode === "decimal";
    const value = input.disabled ? null : parseNumber(input.value, { min, max, decimal, optional: !input.required });
    const invalid = Number.isNaN(value);
    const error = byId(input.id + "-error");
    if (invalid && error.hidden) {
        error.textContent = min + "〜" + max + (decimal ? "の数値を小数1桁まで" : "の整数") +
            "で入力してください（例 " + (decimal ? "1.5" : "3") + "）。";
    }
    error.hidden = !invalid;
    input.setAttribute("aria-invalid", String(invalid));
    if (normalize && !input.disabled && !invalid) input.value = value ?? "";
    return value;
}

function readInputs(normalize) {
    const values = Object.fromEntries(fields.map(input => [input.id, readField(input, normalize)]));
    const n = values.nights;
    byId("less").disabled = !(n > 1);
    byId("more").disabled = !(n < 30);
    byId("days").textContent = Number.isNaN(n) ? "" : (n + 1) + "日";
    const choice = name => controls[name].value === "custom" ? values[name + "-value"] : Number(controls[name].value);
    const transport = byId("transport").value;
    const cabin = transport === "cabin";
    // Inputs have at most one decimal place. Convert tenths of kg to integer grams.
    const grams = id => values[id] == null ? null : values[id] * 10 * 100;
    return {
        nights: n, clothing: controls.clothing.value, interval: choice("interval"),
        extraL: values["extra-liters"], souvenirsL: choice("souvenirs"), transport,
        capacity: values.capacity, emptyG: grams("empty"),
        outerMm: [1, 2, 3].map(i => values["edge-" + i] == null ? null : values["edge-" + i] * 10),
        includesProtrusions: byId("outside").checked,
        route: cabin ? byId("route").value : "",
        carrier: byId("domestic").hidden ? "" : byId("carrier").value,
        seats: byId("seat-row").hidden ? "" : byId("seats").value,
        contentsG: grams("contents"), personalG: grams("personal"),
    };
}

function renderEstimate(trip, current, comparison) {
    const { outfits, perNightL, outboundRaw, returnRaw, outboundL, returnL } = current;
    const diff = returnL - outboundL;
    byId("target").textContent = returnL + " L";
    byId("summary").textContent = "行きは" + outboundL + " L。帰りは" +
        (diff ? "お土産などで" + diff + " L増えます。" : "行きと同じ目安です。");
    byId("out-liters").textContent = outboundL + " L";
    byId("back-liters").textContent = returnL + " L";
    byId("out-bar").style.width = outboundL / returnL * 100 + "%";
    const { fixedL, roundUpL } = config.estimate;
    byId("breakdown").textContent = "固定分 " + fixedL + " L ＋ 着替え " + perNightL * outfits +
        " L（" + outfits + "泊分）＋ 追加 " + trip.extraL + " L ＋ 帰りのみ " + trip.souvenirsL + " L";
    byId("equation").textContent = "行きは " + fixedL + " ＋ " + perNightL + " × " + outfits +
        " ＋ " + trip.extraL + " ＝ " + outboundRaw + " L。帰りは " + outboundRaw + " ＋ " +
        trip.souvenirsL + " ＝ " + returnRaw + " L。各区間を別々に" + roundUpL + " L単位で切り上げます。";

    const own = comparison ? ownText(trip.capacity, comparison) : "";
    byId("comparison").hidden = !comparison;
    byId("comparison").textContent = own;
    byId("own-feedback").textContent = own && own + "形状や仕切りで入る量は変わります。";

    const next = laundryOption(trip, config.estimate, current);
    byId("tip").hidden = !next && previousInterval === null;
    if (next) {
        const after = comparison && compareOwn(next, trip.capacity);
        byId("alternative").textContent = "2泊ごとに洗濯できれば、帰りは" + next.savedL +
            " L減って" + next.returnL + " Lになります。" + (after ? ownText(trip.capacity, after) : "");
        byId("wash").textContent = "洗濯ありで試す";
    } else if (previousInterval !== null) {
        byId("alternative").textContent = "2泊ごとに洗濯する条件で計算しています。";
        byId("wash").textContent = "元の条件に戻す";
    }
}

function update(commit = true) {
    syncControls();
    const trip = readInputs(commit);
    const invalid = fields.filter(field => field.getAttribute("aria-invalid") === "true");
    results.hidden = !active || invalid.some(field => conditions.contains(field));
    if (results.hidden) {
        rendered = "";
        return;
    }
    const today = todayJST();
    const key = JSON.stringify([trip, capacityOnly]);
    const stamp = today + key;
    const current = estimate(trip, config.estimate);
    const comparison = Number.isNaN(trip.capacity) ? null : compareOwn(current, trip.capacity);
    const wantsCabin = trip.transport === "cabin";
    const rule = wantsCabin && selectRule(rules, trip, config.reviewDays.cabin, today);
    const hasOwn = trip.capacity != null || trip.emptyG != null || trip.outerMm.some(mm => mm != null);
    const size = hasOwn && rule && checkSize(rule, trip.outerMm, trip.includesProtrusions);
    const weight = hasOwn && rule && checkWeight(rule, trip.emptyG, trip.contentsG, trip.personalG);
    const exceeded = size?.status === "over" || weight?.status === "over";
    const collapse = comparison?.status === "fits" && !exceeded;
    const request = { targetL: current.targetL, rule, wantsCabin, capacityOnly,
        contentsG: trip.contentsG, personalG: trip.personalG };
    const cabinCheck = byId("cabin-check");
    const show = byId("show-products");
    byId("loading").hidden = !loading;
    products.hidden = show.hidden = loading || invalid.length > 0;
    cabinCheck.hidden = !wantsCabin || products.hidden;
    if (invalid.length || rendered !== stamp) {
        renderEstimate(trip, current, comparison);
        byId("copy-text").hidden = true;
        byId("copied").textContent = "";
        observer?.disconnect();
        rendered = "";
        if (products.hidden) return;
        if (wantsCabin) renderFlight(cabinCheck, rule, size, weight);
    }
    const found = recommend(catalog, config, request, today);
    if (rendered !== stamp) {
        show.textContent = collapse ? "別のケースも比較する" : "合う商品を見る";
        byId("product-heading").textContent = (collapse ? "別のケースも比較する" : "商品候補") +
            (found.cards.length ? "（" + found.cards.length + "件）" : "");
        if (collapse) products.open = false;
        if (exceeded || found.reason === "too_large") products.open = true;
        copyText = copyConditions(current.targetL, wantsCabin, rule);
        renderProducts(byId("offers"), found, request, config);
        rendered = stamp;
    }
    if (commit && key !== committed) {
        seenOffers.clear();
        announce(trip, current, comparison, found, wantsCabin);
        committed = key;
    }
    if (commit) products.querySelectorAll(".offer").forEach(a => observer?.observe(a));
}

function submit() {
    active = true;
    update();
    const invalid = form.querySelector('[aria-invalid="true"]');
    if (invalid) {
        const section = invalid.closest("details");
        if (section) section.open = true;
        focusAt(invalid);
    } else {
        focusAt(byId("heading"));
    }
}

function edit() {
    byId("nights").focus({ preventScroll: true });
    conditions.scrollIntoView({ block: "start" });
}

form.addEventListener("submit", event => {
    event.preventDefault();
    submit();
});
form.addEventListener("input", event => {
    if (event.target.matches("[data-min]")) update(false);
});
form.addEventListener("change", ({ target }) => {
    if (target.name === "interval") previousInterval = null;
    if (["transport", "route", "carrier", "seats"].includes(target.id)) capacityOnly = false;
    if (target.id === "transport" && target.value === "cabin") flight.open = true;
    update();
});
// Set the mode during activation, before the native details element opens.
flight.querySelector("summary").addEventListener("click", () => {
    if (!flight.open && byId("transport").value !== "cabin") {
        byId("transport").value = "cabin";
        capacityOnly = false;
        update();
    }
});
for (const [id, delta] of [["less", -1], ["more", 1]]) {
    byId(id).addEventListener("click", () => {
        byId("nights").value = Number(byId("nights").value) + delta;
        update();
    });
}
byId("wash").addEventListener("click", () => {
    if (previousInterval === null) {
        previousInterval = controls.interval.value;
        controls.interval.value = "2";
    } else {
        controls.interval.value = previousInterval;
        previousInterval = null;
    }
    update();
    focusAt(byId("heading"));
});
byId("reference").addEventListener("click", event => {
    const nights = event.target.dataset.nights;
    if (!nights) return;
    byId("nights").value = nights;
    controls.clothing.value = "regular";
    controls.interval.value = "0";
    controls.souvenirs.value = "5";
    byId("extra-liters").value = "0";
    previousInterval = null;
    submit();
});
document.querySelectorAll(".edit").forEach(button => button.addEventListener("click", edit));
byId("show-products").addEventListener("click", () => {
    update();
    products.open = true;
    focusAt(byId("product-heading"));
});
products.querySelector("summary").addEventListener("click", () => {
    if (!products.open) update();
});
products.addEventListener("click", event => {
    if (event.target.id === "capacity-only") {
        capacityOnly = true;
        update();
        products.open = true;
        focusAt(byId("product-heading"));
    }
    const offer = event.target.closest(".offer");
    if (offer) track("offer_click", offerData(offer));
});
byId("copy").addEventListener("click", async () => {
    try {
        await navigator.clipboard.writeText(copyText);
        byId("copied").textContent = "条件をコピーしました。";
    } catch {
        const text = byId("copy-text");
        text.hidden = false;
        text.value = copyText;
        text.select();
        byId("copied").textContent = "選択した条件をコピーしてください。";
    }
});
byId("start-over").addEventListener("click", () => {
    form.reset();
    form.querySelectorAll("details").forEach(d => { d.open = false; });
    active = capacityOnly = false;
    committed = rendered = "";
    lastTrip = previousInterval = null;
    observer?.disconnect();
    byId("offers").replaceChildren();
    byId("announcement").textContent = "";
    update();
    edit();
});
document.addEventListener("visibilitychange", () => {
    if (!document.hidden && active) update();
});

async function load(path) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
        const response = await fetch(path, { cache: "no-cache", signal: controller.signal });
        if (response.ok) return await response.json();
    } catch {
        // Each missing resource has an independent fallback.
    } finally {
        clearTimeout(timer);
    }
    return null;
}

async function start() {
    byId("retry").disabled = true;
    const references = Promise.all([load("./data/products.json"), load("./data/cabin-rules.json")]);
    config = await load("./config.json");
    const ready = validSettings(config);
    byId("retry").disabled = false;
    byId("failed").hidden = ready;
    if (!ready) return;
    conditions.hidden = false;
    document.querySelectorAll(".try").forEach(el => { el.hidden = false; });
    update();
    // Never block the estimate on optional downloads.
    [catalog, rules] = await references;
    loading = false;
    if (active) update();
}

byId("retry").addEventListener("click", start);
start();
