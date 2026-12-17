export function normalize(value) {
    return value.normalize("NFKC").trim().toUpperCase()
        .replace(/[ぁ-ゖ]/g, char => String.fromCharCode(char.charCodeAt(0) + 0x60));
}

const compare = (a, b) => a === b ? 0 : a < b ? -1 : 1;

export function createIndex(listings) {
    const byId = new Map();
    const byTicker = new Map();
    const entries = listings.map(listing => {
        const { id, ticker, name, aliases } = listing;
        byId.set(id, listing);
        if (!byTicker.has(ticker)) byTicker.set(ticker, []);
        byTicker.get(ticker).push(id);
        return { id, ticker, names: [name, ...aliases].map(normalize) };
    });
    entries.sort((a, b) => compare(a.ticker, b.ticker) || compare(a.id, b.id));

    function search(input) {
        const query = normalize(input);
        const ranks = [[], [], [], [], [], []];
        for (const { id, ticker, names } of entries) {
            if (id === query) ranks[0].push(id);
            else if (ticker === query) ranks[1].push(id);
            else if (names.includes(query)) ranks[2].push(id);
            else if (ticker.startsWith(query)) ranks[3].push(id);
            else if (names.some(name => name.startsWith(query))) ranks[4].push(id);
            else if (names.some(name => name.includes(query))) ranks[5].push(id);
        }
        return ranks.flat();
    }

    return { byId, byTicker, search };
}
