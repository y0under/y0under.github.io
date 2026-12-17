export const provider = "tradingview-advanced-chart";
export const interval = "1D";
export const frequencyLabel = {
    realtime: "リアルタイム", delayed: "遅延", eod: "取引終了後更新", unknown: "配信頻度不明"
};
export const statusLabel = {
    blocked: "表示不可", verified: "表示確認済み", unverified: "未確認"
};

export const validSymbol = value => typeof value === "string"
    && /^[A-Z0-9_]{1,32}:[A-Z0-9][A-Z0-9_.&-]{0,63}!?$/.test(value);

export function externalLink({ externalUrl, providerSymbol, id }) {
    const symbol = providerSymbol || id;
    if (!validSymbol(symbol)) return "";
    const expected = `https://www.tradingview.com/symbols/${symbol.replace(":", "-")}/`;
    return externalUrl === expected ? expected : "";
}

export function validDate(value) {
    return typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value)
        && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
}

// A conflict on the newest date is inconclusive, regardless of file order.
export function indexEvidence(records) {
    const index = new Map();
    for (const record of records) {
        if (!validDate(record.checkedAt) || !record.provider || !record.interval || !record.method) {
            throw new Error("確認記録の形式が不正です");
        }
        let count = 0;
        for (const result of ["verified", "restricted", "needsReview"]) {
            const symbols = record[result] ?? [];
            if (!Array.isArray(symbols) || !symbols.every(validSymbol)) throw new Error("確認コードが不正です");
            count += symbols.length;
            for (const symbol of symbols) {
                const key = [record.provider, symbol, record.interval].join("/");
                const prior = index.get(key);
                if (!prior || record.checkedAt > prior.checkedAt) {
                    index.set(key, { result, checkedAt: record.checkedAt });
                } else if (record.checkedAt === prior.checkedAt && result !== prior.result) {
                    prior.result = "needsReview";
                }
            }
        }
        if (!count) throw new Error("確認記録が空です");
    }
    return index;
}

export function resolveAvailability(listing, market, evidence, reported = false) {
    const blocked = reason => ({ status: "blocked", reason });
    if (reported) return blocked("このタブで報告済み");
    if (evidence?.result === "restricted") return blocked("提供元が埋め込みを制限");
    if (!market?.enabled || market.provider !== provider) {
        return blocked(listing.marketId === "TSE" ? "東証株の配信元が未設定" : "配信元未設定");
    }
    if (!validSymbol(listing.providerSymbol)) return blocked("コード対応未確定");
    if (evidence?.result === "verified") {
        return { status: "verified", reason: frequencyLabel[market.frequency] };
    }
    return { status: "unverified", reason: evidence?.result === "needsReview"
        ? "個別の表示可否を再確認中" : "個別の表示可否を未検証" };
}
