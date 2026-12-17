import { normalize } from "./search.js";
import { validSymbol } from "./availability.js";

export const limit = 16;
export const fullMessage = "最大16銘柄です。1銘柄削除してから追加してください";
const unknownMessage = "銘柄を特定できません。取引所付きコードを指定してください";
export const storageMessage = "このタブでのみ変更を保持します";

export function shareUrl(location, symbols) {
    const url = new URL("./", location);
    url.searchParams.set("symbols", symbols.join(","));
    return url.href;
}

export function stripParam(location, key, history) {
    const url = new URL(location);
    if (!url.searchParams.has(key)) return;
    url.searchParams.delete(key);
    history.replaceState(history.state, "", url);
}

function resolveIds(values, catalog, allowTicker) {
    const ids = [], issues = [], seen = new Set();
    let unresolved = 0;
    for (const value of values) {
        let id = normalize(value);
        if (allowTicker && !id.includes(":")) {
            const matches = catalog.byTicker.get(id) ?? [];
            if (matches.length > 1) {
                issues.push({ id, reason: "取引所を選択してください" });
                continue;
            }
            if (matches.length) id = matches[0];
        }
        if (!catalog.byId.has(id)) id = catalog.symbolId(id) ?? id;
        const item = catalog.describe(id);
        if (!item) {
            issues.push({ id: /^[A-Z0-9_.:&-]{1,48}$/.test(id) ? id : "", reason: unknownMessage });
            unresolved++;
        } else if (seen.has(id)) {
            issues.push({ id, reason: "重複のため先頭のみ採用" });
        } else if (item.status === "blocked") {
            issues.push({ id, reason: item.reason, externalUrl: item.externalUrl });
        } else if (ids.length === limit) {
            issues.push({ id, reason: fullMessage });
        } else {
            ids.push(id);
            if (catalog.basic && item.direct) unresolved++;
        }
        seen.add(id);
    }
    return { ids, issues, unresolved };
}

export function restore(location, catalog, getStorage) {
    const url = new URL(location);
    const key = "multi-chart:v1:" + new URL("./", url).pathname;
    let saved = [];
    const issues = [];
    try {
        const value = getStorage().getItem(key);
        if (value !== null) {
            const data = JSON.parse(value);
            if (data?.version !== 1 || !Array.isArray(data.symbols) || !data.symbols.every(validSymbol)) {
                throw new Error();
            }
            saved = data.symbols;
        }
    } catch {
        issues.push({ reason: "保存内容を読み込めませんでした" });
    }
    const shared = resolveIds(url.searchParams.getAll("symbols").flatMap(s => s.split(",")), catalog, true);
    const local = resolveIds(saved, catalog, false);
    issues.push(...shared.issues);
    if (!shared.ids.length) issues.push(...local.issues);
    const protect = (catalog.basic && local.unresolved > 0) || (catalog.missingMarkets && saved.length > 0);
    if (protect) {
        const count = catalog.missingMarkets ? saved.length : local.unresolved;
        issues.push({ reason: `保存した${count}件の銘柄情報を取得できません。${storageMessage}` });
    }
    return {
        ids: shared.ids.length ? shared.ids : local.ids,
        issues,
        save(symbols) {
            if (protect) return false;
            try {
                getStorage().setItem(key, JSON.stringify({ version: 1, symbols }));
                return true;
            } catch {
                return false;
            }
        }
    };
}

export function createBoard(catalog, initial, onEdit) {
    const reported = new Set();
    let ids = initial.slice(), expanded = null, preview = null;
    function describe(id) {
        return catalog.describe(id, reported.has(id));
    }
    function edit(next) {
        ids = next;
        expanded = null;
        onEdit(ids);
    }
    // The external picker is a preview even for previously verified symbols.
    function pick(id) {
        const item = describe(id);
        preview = item && item.status !== "blocked" && (ids.includes(id) || ids.length < limit) ? id : null;
        return item;
    }
    function select(id, confirm = false) {
        const item = describe(id);
        if (!item || item.status === "blocked") return "blocked";
        if (ids.includes(id)) {
            expanded = null;
            preview = null;
            return "focus";
        }
        if (ids.length >= limit) return "full";
        if (item.status === "unverified" && !(confirm && preview === id)) {
            preview = id;
            return "preview";
        }
        preview = null;
        edit([...ids, id]);
        return "added";
    }
    return {
        get ids() { return ids; },
        get expanded() { return expanded; },
        get preview() { return preview; },
        describe, select, pick,
        confirm() { return preview ? select(preview, true) : "closed"; },
        close() { preview = null; },
        report(id) {
            if (describe(id)) reported.add(id);
            if (id === preview) preview = null;
        },
        reset(id) { reported.delete(id); },
        isReported(id) { return reported.has(id); },
        remove(id) {
            if (ids.includes(id)) edit(ids.filter(key => key !== id));
        },
        toggle(id) { expanded = expanded !== id && ids.includes(id) ? id : null; }
    };
}
