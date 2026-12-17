import { seed, seedDate, fallbackEvidence } from "./seed.js";
import { createIndex } from "./search.js";
import {
    externalLink, frequencyLabel, indexEvidence, interval, resolveAvailability, validDate, validSymbol
} from "./availability.js";

export function validListing(item) {
    return item && validSymbol(item.id) && typeof item.ticker === "string"
        && item.id === item.marketId + ":" + item.ticker
        && typeof item.name === "string" && item.name.trim() !== ""
        && Array.isArray(item.aliases) && item.aliases.every(value => typeof value === "string")
        && ["stock", "adr"].includes(item.assetType)
        && (!item.providerSymbol || validSymbol(item.providerSymbol))
        && (!item.currency || /^[A-Z]{3}$/.test(item.currency))
        && (!item.externalUrl || externalLink(item) !== "");
}

export function countsFor(listings) {
    const counts = Object.create(null);
    for (const { marketId } of listings) counts[marketId] = (counts[marketId] ?? 0) + 1;
    return counts;
}

export function validateSymbols(data) {
    if (!validDate(data.updatedAt) || !data.symbols.every(validListing)) throw new Error("銘柄データが不正です");
    const ids = new Set(data.symbols.map(item => item.id));
    const counts = countsFor(data.symbols);
    if (ids.size !== data.symbols.length || !seed.every(({ id }) => ids.has(id))
        || Object.keys(counts).length !== Object.keys(data.counts).length
        || Object.keys(counts).some(key => counts[key] !== data.counts[key])) {
        throw new Error("銘柄の重複または欠落があります");
    }
    return data;
}

function validateMarkets(markets) {
    const keys = new Set();
    for (const market of markets) {
        const key = market.marketId + "/" + market.assetType;
        if (!market.marketId || !market.assetType || !market.provider || keys.has(key)
            || !Object.hasOwn(frequencyLabel, market.frequency) || typeof market.enabled !== "boolean") {
            throw new Error("市場設定が不正です");
        }
        keys.add(key);
    }
    return markets;
}

export function createCatalog(listings, markets, records) {
    const index = createIndex(listings);
    const settings = new Map(markets.map(m => [m.marketId + "/" + m.assetType, m]));
    const evidence = indexEvidence(records);
    function describe(id, reported = false) {
        const listing = index.byId.get(id);
        if (!listing) return null;
        const market = settings.get(listing.marketId + "/" + listing.assetType);
        const result = evidence.get([market?.provider, listing.providerSymbol, interval].join("/"));
        return {
            ...listing,
            ...resolveAvailability(listing, market, result, reported),
            externalUrl: externalLink(listing),
            provider: market?.provider,
            frequency: frequencyLabel[market?.frequency] ?? frequencyLabel.unknown,
            checkedAt: result?.checkedAt,
            marketDate: market?.checkedAt
        };
    }
    return { ...index, describe };
}

async function read(file, validate, fetcher) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
        const response = await fetcher(new URL("../data/" + file, import.meta.url), {
            signal: controller.signal, cache: "no-cache"
        });
        if (response.ok) return validate(await response.json());
    } catch {
        // Handle an unavailable file independently of the other two sources.
    } finally {
        clearTimeout(timeout);
    }
    return null;
}

export async function loadCatalog(fetcher = fetch) {
    const [data, markets, records] = await Promise.all([
        read("symbols.json", validateSymbols, fetcher),
        read("markets.json", validateMarkets, fetcher),
        read("availability.json", rows => {
            if (!Array.isArray(rows) || !rows.length) throw new Error("確認記録なし");
            indexEvidence(rows);
            return rows;
        }, fetcher)
    ]);
    const listings = data?.symbols ?? seed;
    return {
        ...createCatalog(listings, markets ?? [], records ?? fallbackEvidence),
        counts: countsFor(listings),
        updatedAt: data?.updatedAt ?? seedDate,
        basic: !data,
        missingMarkets: !markets?.length,
        fallbackEvidence: !records
    };
}
