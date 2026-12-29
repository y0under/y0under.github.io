import { offerUrl, reviewStatus, validProduct, validRule } from "./catalog.mjs";

export function selectRule(rules, { route, carrier, seats }, days, today) {
    if (!Array.isArray(rules) || route !== "domestic") return null;
    const matches = rules.filter(r => r?.enabled === true && r.route === route &&
        r.carrier === carrier && r.seats === seats);
    const [rule] = matches;
    return matches.length === 1 && validRule(rule) && reviewStatus(rule.checkedOn, days, today) === "valid"
        ? rule : null;
}

export function checkSize(rule, outerMm, includesProtrusions) {
    if (includesProtrusions !== true || outerMm?.length !== 3 ||
        !outerMm.every(n => Number.isInteger(n) && n > 0)) return { status: "unknown" };
    const sorted = [...outerMm].sort((a, b) => b - a);
    const sumMm = sorted.reduce((a, b) => a + b);
    const overMm = sorted.map((mm, i) => Math.max(0, mm - rule.maxEdgesMm[i]));
    overMm.push(Math.max(0, sumMm - rule.maxSumMm));
    return { status: overMm.some(Boolean) ? "over" : "ok", sumMm, overMm };
}

export function checkWeight(rule, emptyG, contentsG, personalG) {
    const weights = [emptyG, contentsG, personalG];
    const knownG = weights.reduce((sum, g) => sum + (g ?? 0), 0);
    const excessG = Math.max(0, knownG - rule.maxCombinedG);
    const status = excessG ? "over" : weights.includes(null) || weights.includes(undefined) ? "unknown" : "ok";
    return { status, knownG, excessG, allowanceG: emptyG == null ? null : rule.maxCombinedG - emptyG };
}

function compare(a, b) {
    return a.state.capacityL - b.state.capacityL || a.product.emptyG - b.product.emptyG ||
        (a.product.id < b.product.id ? -1 : a.product.id > b.product.id ? 1 : 0);
}

export function recommend(products, config, request, today) {
    const { targetL, wantsCabin, capacityOnly, contentsG, personalG } = request;
    const rule = wantsCabin ? request.rule : null;
    const empty = reason => ({ cards: [], reason });
    if (wantsCabin && !rule && !capacityOnly) return empty("waiting");
    if (!Array.isArray(products)) return empty("error");
    if (!products.length) return empty("empty");

    const { maxExtraL, maxCards } = config.selection;
    const inRange = liters => targetL <= liters && liters <= targetL + maxExtraL;
    const available = products.filter(p => p?.enabled === true && validProduct(p) &&
        reviewStatus(p.checkedOn, config.reviewDays.product, today) === "valid");
    const choices = new Map();
    const failures = new Set();
    let largest = 0;
    for (const product of available) {
        const key = product.brand + "/" + product.model;
        for (const state of product.states) {
            largest = Math.max(largest, state.capacityL);
            if (!inRange(state.capacityL)) continue;
            const size = rule && checkSize(rule, state.outerMm, product.includesProtrusions);
            const weight = rule && checkWeight(rule, product.emptyG, contentsG, personalG);
            if (size && size.status !== "ok") failures.add("dimensions");
            if (weight?.status === "over") failures.add("weight");
            if ((size && size.status !== "ok") || weight?.status === "over") continue;
            const item = { product, state, size, weight };
            const previous = choices.get(key);
            if (!previous || (previous.state.mode === state.mode ? compare(item, previous) < 0 : state.mode === "closed")) {
                choices.set(key, item);
            }
        }
    }
    if (!choices.size) {
        if (failures.size) return empty(failures.size > 1 ? "multiple" : [...failures][0]);
        if (!available.length || products.some(p => p?.enabled && !available.includes(p) &&
            Array.isArray(p.states) && p.states.some(s => inRange(s?.capacityL)))) return empty("unverified");
        return empty(targetL > largest ? "too_large" : "capacity");
    }
    // Attach offers only after ranking. A missing offer never changes the shortlist.
    const cards = [...choices.values()].sort(compare).slice(0, maxCards)
        .map(item => ({ ...item, url: offerUrl(config, item.product.id, today) }));
    return { cards, reason: null };
}
