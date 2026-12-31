import { readFile, writeFile, rename } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { countsFor, validListing, validateSymbols } from "../products/multi-chart/js/catalog.js";
import { seed, seedDate } from "../products/multi-chart/js/seed.js";

const destination = fileURLToPath(new URL("../products/multi-chart/data/symbols.json", import.meta.url));
const columns = ["marketId", "ticker", "name", "aliases", "assetType", "currency", "providerSymbol", "externalUrl"];
const currencies = new Map(seed.map(item => [item.marketId, item.currency]));
// The SEC ticker file itself has no security type. Keep known depositary receipts distinct.
const receipts = new Set(("SKHY NVS AZN HSBC SHEL TM SAP BABA MUFG BHP NVO TTE ARM SAN BUD HDB SONY UL IBN "
    + "SMFG SNY PDD BTI RIO BBVA BP MFG GSK PBR EQNR NGG ING AMX ITUB ARGX RELX TAK NTES E BCS ASX LYG NWG DEO INFY").split(" "));

function csvRows(text) {
    const rows = [];
    let row = [], cell = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (char === '"') {
            if (quoted && text[i + 1] === '"') {
                cell += '"';
                i++;
            } else {
                quoted = !quoted;
            }
        } else if (!quoted && (char === "," || char === "\n")) {
            row.push(cell.trim());
            cell = "";
            if (char === "\n") {
                if (row.some(Boolean)) rows.push(row);
                row = [];
            }
        } else {
            cell += char;
        }
    }
    if (quoted) throw new Error("CSV の引用符が閉じていません");
    if (row.length || cell.trim()) rows.push([...row, cell.trim()]);
    return rows;
}

function byColumn(fields, rows, required) {
    if (!Array.isArray(fields) || !required.every(key => fields.includes(key))
        || new Set(fields).size !== fields.length || !Array.isArray(rows)) {
        throw new Error("入力列の不足または重複");
    }
    return rows.map(row => Array.isArray(row) && row.length === fields.length
        ? Object.fromEntries(fields.map((name, i) => [name, row[i]])) : {});
}

function readRows(kind, text) {
    if (kind === "listings") {
        const [fields, ...data] = csvRows(text);
        return byColumn(fields, data, columns);
    }
    const input = JSON.parse(text);
    if (kind === "sec") {
        return byColumn(input.fields, input.data, ["exchange", "name", "ticker"]);
    }
    // SPARQL binds ps:P414 and pq:P249 on the same statement (see docs/maintenance.md).
    return input.results.bindings.map(binding => Object.fromEntries(
        Object.entries(binding).map(([key, term]) => [key, term.value])
    ));
}

export function convert(kind, text, date) {
    const symbols = new Map(), conflicts = new Set(), excluded = {};
    const skip = reason => { excluded[reason] = (excluded[reason] ?? 0) + 1; };
    for (const row of readRows(kind, text.replace(/^\uFEFF/, ""))) {
        const ticker = row.ticker?.trim?.();
        let { marketId, name, providerSymbol = "", externalUrl = "", assetType = "stock" } = row;
        let aliases = [];
        if (kind === "sec") {
            marketId = row.exchange?.toUpperCase?.();
            if (!["NASDAQ", "NYSE"].includes(marketId)) {
                skip("SEC exchange not mapped");
                continue;
            }
            if (receipts.has(ticker) || /\bADR\b/i.test(name)) assetType = "adr";
        } else if (kind === "wikidata") {
            if (row.rank?.endsWith("DeprecatedRank") || (row.end && row.end.slice(0, 10) <= date)) {
                skip("ended or deprecated");
                continue;
            }
            name = row.nameJa || row.nameEn;
            if (row.nameEn && row.nameEn !== name) aliases.push(row.nameEn);
        } else {
            aliases = (row.aliases ?? "").split(";").map(s => s.trim()).filter(Boolean);
        }
        const id = marketId + ":" + ticker;
        if (kind !== "listings") {
            if (/\b(index|etf|fund|warrant|units?)\b|指数|aktienfonds/i.test([name, ...aliases].join(" "))) {
                skip("non-stock instrument");
                continue;
            }
            // Leave class codes and unfamiliar exchange mappings for manual review.
            if (currencies.has(marketId) && /^[A-Z0-9]+$/.test(ticker)) providerSymbol = id;
        }
        const item = {
            id, marketId, ticker, name, aliases, assetType,
            currency: row.currency ?? currencies.get(marketId) ?? "",
            providerSymbol, externalUrl, source: kind
        };
        if (!validListing(item)) {
            skip("missing or invalid field");
            continue;
        }
        if (conflicts.has(id) || (symbols.has(id) && symbols.get(id).name !== name)) {
            symbols.delete(id);
            conflicts.add(id);
            skip("conflicting ID");
        } else if (symbols.has(id)) {
            skip("duplicate ID");
        } else {
            symbols.set(id, item);
        }
    }
    if (!symbols.size) throw new Error("有効な行がありません " + JSON.stringify(excluded));
    return { symbols: [...symbols.values()], excluded, conflicts: [...conflicts] };
}

export async function build(inputs, target = destination, date = new Date().toISOString().slice(0, 10)) {
    let previous = { symbols: [], sources: [] };
    try {
        previous = validateSymbols(JSON.parse(await readFile(target, "utf8")));
    } catch (error) {
        if (error.code !== "ENOENT") throw error;
    }
    const merged = new Map(previous.symbols.map(item => [item.id, item]));
    const sources = [...previous.sources.filter(s => s.kind !== "seed")];
    const priority = { seed: 3, listings: 2, wikidata: 1, sec: 0 };
    const order = item => priority[item.source] ?? priority.seed;
    for (const item of seed) merged.set(item.id, item);
    sources.unshift({ kind: "seed", acquiredAt: seedDate, counts: countsFor(seed) });
    for (const { kind, path, partial } of inputs) {
        const { symbols, excluded, conflicts } = convert(kind, await readFile(path, "utf8"), date);
        const changes = new Map();
        for (const item of symbols) {
            const prev = merged.get(item.id);
            const diff = changes.get(item.marketId) ?? { added: 0, updated: 0, kept: 0 };
            changes.set(item.marketId, diff);
            if (prev && order(prev) > order(item)) {
                diff.kept++;
                continue;
            }
            if (prev) {
                if (JSON.stringify(prev) === JSON.stringify(item)) continue;
                diff.updated++;
            } else {
                diff.added++;
            }
            merged.set(item.id, item);
        }
        console.log(kind, Object.fromEntries(changes), { excluded, conflicts });
        sources.push({ kind, acquiredAt: date, partial, counts: countsFor(symbols), excluded });
    }
    const symbols = [...merged.values()].sort((a, b) => a.id.localeCompare(b.id, "en"));
    const meta = { updatedAt: date, counts: countsFor(symbols), sources };
    validateSymbols({ ...meta, symbols });
    // A failed import never truncates the last usable file. Keep one listing per line.
    const head = JSON.stringify(meta, null, 2).slice(0, -2);
    const body = symbols.map(row => "    " + JSON.stringify(row)).join(",\n");
    const tmp = target + "." + process.pid + ".tmp";
    await writeFile(tmp, head + ',\n  "symbols": [\n' + body + "\n  ]\n}\n");
    await rename(tmp, target);
    return { ...meta, symbols };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const file = { type: "string", multiple: true };
    const { values } = parseArgs({ options: {
        sec: file, wikidata: file, listings: file, "partial-sec": { type: "boolean" }
    } });
    const inputs = ["sec", "wikidata", "listings"].flatMap(kind =>
        (values[kind] ?? []).map(path => ({ kind, path, partial: kind === "sec" && values["partial-sec"] || undefined }))
    );
    const result = await build(inputs);
    console.log("Total", result.counts);
}
