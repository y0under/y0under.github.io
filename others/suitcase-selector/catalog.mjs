const integer = (n, min, max) => Number.isSafeInteger(n) && min <= n && n <= max;
const present = value => typeof value === "string" && value.trim().length > 0;
const validId = id => present(id) && /^[a-z0-9][a-z0-9-]*$/.test(id);
const object = value => value != null && typeof value === "object" && !Array.isArray(value);
const edges = values => Array.isArray(values) && values.length === 3 &&
    values.every(mm => integer(mm, 100, 2000));

export function todayJST(now = new Date()) {
    return new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10);
}

// Both dates are Japanese calendar dates. UTC here simply numbers consecutive days.
function day(date) {
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
    const ms = Date.parse(date);
    return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(date) ? ms / 86400000 : NaN;
}

export function reviewStatus(checkedOn, days, today) {
    const age = day(today) - day(checkedOn);
    if (!(age >= 0) || !integer(days, 0, 3650)) return "invalid";
    return age > days ? "expired" : "valid";
}

export function validSettings(config) {
    const e = config?.estimate;
    return integer(config?.version, 1, 9999) && integer(e?.fixedL, 0, 250) &&
        ["light", "regular", "heavy"].every(key => integer(e.clothingL?.[key], 1, 50)) &&
        integer(e.roundUpL, 1, 50) && integer(config.selection?.maxExtraL, 0, 250) &&
        integer(config.selection.maxCards, 1, 3) &&
        ["product", "cabin", "link"].every(key => integer(config.reviewDays?.[key], 0, 3650));
}

function validSource(url, host) {
    if (!present(url)) return false;
    try {
        const source = new URL(url);
        return source.protocol === "https:" && !source.username && !source.password &&
            (!host || source.host === host);
    } catch {
        return false;
    }
}

export function validProduct(p) {
    if (!validId(p?.id) || !present(p.brand) || !present(p.model) || !validSource(p.sourceUrl) ||
        !integer(p.emptyG, 100, 30000) || p.includesProtrusions !== true || !Array.isArray(p.states)) return false;
    const [closed, expanded] = p.states;
    return p.states.length <= 2 && closed?.mode === "closed" &&
        (p.states.length === 1 || (expanded?.mode === "expanded" && expanded.capacityL > closed.capacityL)) &&
        p.states.every(state => Number.isFinite(state.capacityL) && state.capacityL >= 1 &&
            state.capacityL <= 250 && edges(state.outerMm));
}

export function validRule(rule) {
    return validId(rule?.id) && ["ANA", "JAL"].includes(rule.carrier) && rule.route === "domestic" &&
        validSource(rule.sourceUrl, "www." + rule.carrier.toLowerCase() + ".co.jp") &&
        ["100-plus", "under-100"].includes(rule.seats) && edges(rule.maxEdgesMm) &&
        rule.maxEdgesMm.every((mm, i, all) => !i || mm <= all[i - 1]) &&
        integer(rule.maxSumMm, rule.maxEdgesMm[0], rule.maxEdgesMm.reduce((a, b) => a + b)) &&
        integer(rule.maxCombinedG, 1000, 50000);
}

function validLink(link, trackingId) {
    if (!present(trackingId) || !/^[A-Za-z0-9_-]+$/.test(trackingId) ||
        !present(link?.asin) || !/^[A-Z0-9]{10}$/.test(link.asin) || !present(link.url) ||
        !link.url.startsWith("https://www.amazon.co.jp/dp/" + link.asin + "?") || /[\s#]/.test(link.url)) return false;
    const tags = new URL(link.url).searchParams.getAll("tag");
    return tags.length === 1 && tags[0] === trackingId;
}

export function offerUrl(config, id, today) {
    const a = config.affiliate;
    const link = a?.linksByProductId?.[id];
    if (a?.enabled !== true || !present(a.operatorName) || !validLink(link, a.trackingId) ||
        reviewStatus(link.checkedOn, config.reviewDays.link, today) !== "valid") return null;
    return link.url;
}

export function audit(config, products, rules, today = todayJST()) {
    const errors = [];
    const warnings = [];
    const ids = new Set();
    const scopes = new Set();
    if (!validSettings(config)) errors.push("設定の係数・件数・期限・版を確認してください");
    if (!Number.isFinite(day(today))) errors.push("基準日を YYYY-MM-DD で指定してください");

    function checkDate(id, date, key) {
        const status = reviewStatus(date, config?.reviewDays?.[key], today);
        if (status === "invalid") errors.push(id + " 確認日が未設定・不正・未来です");
        if (status === "expired") warnings.push(id + " 確認期限を過ぎています");
    }

    function checkRecords(records, key, valid) {
        if (!Array.isArray(records)) {
            errors.push(key + " は配列で指定してください");
            return;
        }
        for (const r of records) {
            if (!validId(r?.id) || typeof r.enabled !== "boolean") {
                errors.push(key + " の ID または掲載フラグが不正です");
                continue;
            }
            if (ids.has(r.id)) errors.push(r.id + " ID が重複しています");
            ids.add(r.id);
            if (!r.enabled) continue;
            if (!valid(r)) errors.push(r.id + " 仕様・単位・出典を確認してください");
            checkDate(r.id, r.checkedOn, key);
            if (key === "cabin") {
                const scope = [r.carrier, r.route, r.seats].join("/");
                if (scopes.has(scope)) errors.push(r.id + " 適用区分が重複しています");
                scopes.add(scope);
            }
        }
    }
    checkRecords(products, "product", validProduct);
    checkRecords(rules, "cabin", validRule);
    const a = config?.affiliate;
    if (a && (typeof a.enabled !== "boolean" || !object(a.linksByProductId) ||
        (a.enabled && (!present(a.operatorName) || !present(a.trackingId))))) {
        errors.push("広告の設定・名義・ID を確認してください");
    }
    const asins = new Map();
    for (const [id, link] of Object.entries(a?.linksByProductId ?? {})) {
        if (!Array.isArray(products) || !products.some(p => p?.id === id)) errors.push(id + " 参照先の商品がありません");
        if (!validLink(link, a.trackingId)) errors.push(id + " 広告リンクが不正です");
        else if (asins.has(link.asin)) errors.push(id + " と " + asins.get(link.asin) + " で ASIN が重複しています");
        else asins.set(link.asin, id);
        checkDate(id + " 広告", link?.checkedOn, "link");
    }
    return { errors, warnings };
}
