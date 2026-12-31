const townLength = 10;
export const questionCount = 16;
const hasText = value => typeof value === "string" && value.trim().length > 0;

// Expand the ten shared genre answers once, independently of title or list order.
export function prepare({ questions: { version, questions }, catalog: { genres } }) {
    const genreIds = genres.map(g => g.id).sort().join("");
    if (!Number.isInteger(version) || !/^[A-T]{20}$/.test(genreIds) || new Set(genreIds).size !== 20 ||
        questions.length !== questionCount) throw new Error("設問数またはジャンルを確認してください");
    questions.forEach(({ prompt, choices }, i) => {
        if (!hasText(prompt) || choices.length !== 4 || new Set(choices.map(c => c.text)).size !== 4 ||
            choices.some(c => !hasText(c.text) || !hasText(c.hint)) ||
            (i < townLength && (choices.some(c => c.genres.length !== 5) ||
                choices.map(c => c.genres).join("").split("").sort().join("") !== genreIds))) {
            throw new Error(`問${i + 1}の選択肢を確認してください`);
        }
    });

    const byId = new Map();
    const profiles = new Set();
    const groups = genres.map(({ id, name, books }) => {
        if (!hasText(name) || books.length !== 5) throw new Error(`${id}の分類を確認してください`);
        const town = questions.slice(0, townLength).map(({ choices }) =>
            choices.findIndex(c => c.genres.includes(id)) + 1);
        return books.map(book => {
            const { key, title, author, description, profile } = book;
            if (!/^[A-T]0[1-5]$/.test(book.id) || book.id[0] !== id || byId.has(book.id) ||
                !Number.isInteger(key) || key < 0 || key > 0xffffffff || typeof profile !== "string" || !/^[1-4]{6}$/.test(profile) ||
                ![title, author, description].every(hasText)) throw new Error(`${book.id}の書誌情報を確認してください`);
            const target = town.concat(Array.from(profile, Number));
            const signature = target.join("");
            if (profiles.has(signature)) throw new Error(`${book.id}の回答列が重複しています`);
            profiles.add(signature);
            const entry = { ...book, genre: name, target };
            byId.set(book.id, entry);
            return entry;
        });
    });
    return { version, questions, groups, byId };
}

// Appendix C. Only break ties with the 16 answers and the fixed first-edition key.
function tieOrder(value) {
    value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
    value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
    return (value ^ (value >>> 16)) >>> 0;
}

function compare(a, b) {
    return b.score - a.score || b.order - a.order || a.book.key - b.book.key ||
        (a.book.id < b.book.id ? -1 : a.book.id > b.book.id ? 1 : 0);
}

export function recommend(groups, answers, excluded = []) {
    if (answers.length !== questionCount || answers.some(a => !Number.isInteger(a) || a < 1 || a > 4)) {
        throw new Error("16問すべてに回答してください");
    }
    const answerKey = answers.reduce((key, a) => (key << 2) | (a - 1), 0);
    const winners = [];
    for (const group of groups) {
        let best;
        for (const book of group) {
            if (excluded.includes(book.id)) continue;
            let score = 0;
            for (let i = 0; i < questionCount; i++) {
                if (answers[i] === book.target[i]) score++;
            }
            const entry = { book, score, order: tieOrder(book.key ^ answerKey) };
            if (!best || compare(entry, best) < 0) best = entry;
        }
        if (best) winners.push(best);
    }
    return winners.sort(compare).slice(0, 3);
}

// A matched, book-specific reading note comes first. Prefer scenes not shared by the other picks.
export function reasonsFor(book, results, answers, questions) {
    const matches = [];
    for (const [i, value] of answers.entries()) {
        if (book.target[i] !== value) continue;
        const choice = questions[i].choices[value - 1];
        const note = book.notes?.[i + 1];
        const shared = results.filter(r => r.book.target[i] === value).length;
        matches.push({ number: i + 1, quote: choice.text, feature: note || choice.hint, shared, note });
    }
    const later = matches.filter(m => m.number > townLength);
    return (later.length ? later : matches)
        .sort((a, b) => Boolean(b.note) - Boolean(a.note) || a.shared - b.shared)
        .slice(0, later.length ? 2 : 1);
}
