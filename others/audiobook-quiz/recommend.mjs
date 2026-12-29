import { checkBookUrl } from "./book-links.mjs";

export const genres = {
    any: "指定なし", literature: "小説・文学", mystery: "ミステリー・怪談",
    fantasy: "SF・童話", learning: "教養・実用・ビジネス", money: "お金・資産形成",
};
export const moods = {
    any: "指定なし", easy: "気軽に楽しむ", thrill: "ハラハラしたい",
    reflect: "余韻に浸る", learn: "発見がほしい",
};
const periods = { 1: "片道", 2: "今日の往復", 10: "1週間の通勤", 0: "期限なし" };
export const speeds = [100, 120, 150, 200];
export const reserves = [0, 5, 10, 15];

export function parseMinutes(text) {
    const value = text.trim().replace(/[０-９]/g, d => String(d.charCodeAt(0) - 0xff10));
    const n = Number(value);
    return /^[0-9]+$/.test(value) && n >= 1 && n <= 720 ? n : null;
}

function validDefaults(q) {
    return q && Number.isInteger(q.legMin) && q.legMin <= 720 && q.legMin > q.reserveMin &&
        reserves.includes(q.reserveMin) && speeds.includes(q.speed100) &&
        Number.isInteger(q.legs) && Object.hasOwn(periods, q.legs) &&
        typeof q.genre === "string" && Object.hasOwn(genres, q.genre) &&
        typeof q.mood === "string" && Object.hasOwn(moods, q.mood);
}

function validDate(date) {
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const time = Date.parse(date);
    return Number.isFinite(time) && new Date(time).toISOString().startsWith(date);
}

const filled = value => typeof value === "string" && value.trim().length > 0;

function validBook(b) {
    if (!b || ![b.id, b.workId, b.title, b.author, b.reader, b.note, b.detailUrl].every(filled) ||
        !/^[A-Z0-9]{10}$/.test(b.id) || !/^[a-z0-9-]+$/.test(b.workId) ||
        !Number.isInteger(b.durationMin) || b.durationMin <= 0 || !Number.isSafeInteger(b.durationMin * 6000) ||
        !filled(b.genre) || b.genre === "any" || !Object.hasOwn(genres, b.genre) ||
        !Array.isArray(b.moods) || !b.moods.length || new Set(b.moods).size !== b.moods.length ||
        !b.moods.every(m => typeof m === "string" && m !== "any" && Object.hasOwn(moods, m)) ||
        (b.enabled !== undefined && typeof b.enabled !== "boolean") ||
        (b.checkedOn !== undefined && !validDate(b.checkedOn))) return false;
    if (!/^https:\/\/www\.audible\.co\.jp\/pd\/[^/?#\\\x00-\x20]+\/[A-Z0-9]{10}$/.test(b.detailUrl)) return false;
    const url = new URL(b.detailUrl);
    return url.pathname.startsWith("/pd/") && url.pathname.endsWith("/" + b.id);
}

export function affiliateSettings(data) {
    if (data?.enabled !== true || !filled(data.operatorName) || !filled(data.signupUrl) ||
        !/^https:\/\/www\.amazon\.co\.jp\/b\/[^#\\\s]*$/.test(data.signupUrl)) return null;
    const url = new URL(data.signupUrl);
    const params = url.searchParams;
    const keys = [...params.keys()];
    const tag = params.get("tag");
    if (!url.pathname.startsWith("/b/") || !/^\d+$/.test(params.get("node")) ||
        new Set(keys).size !== keys.length || !filled(tag) || /^(AssociateTrackingID|test-22)$/i.test(tag.trim())) return null;
    return { operatorName: data.operatorName.trim(), signupUrl: url.href };
}

export function affiliateDisclosure(operatorName) {
    return `Amazon のアソシエイトとして、${operatorName}は適格販売により収入を得ています。`;
}

export function readConfig(data, { strict = false } = {}) {
    if (data?.schemaVersion !== 1 || !validDate(data.catalogCheckedOn) ||
        !validDefaults(data.defaults) || !Array.isArray(data.books)) throw new Error("診断設定が不正です");
    const ids = new Set();
    const books = data.books.filter(b => {
        if (!validBook(b) || ids.has(b.id)) {
            if (strict) throw new Error("作品データが不正または重複しています " + b?.id);
            return false;
        }
        ids.add(b.id);
        return b.enabled !== false;
    });
    if (!books.length) throw new Error("有効な作品がありません");
    // An invalid advertisement must never remove a book or change its rank.
    const bookAffiliateUrls = {};
    for (const [id, value] of Object.entries(data.bookAffiliateUrls ?? {})) {
        const { url } = checkBookUrl(value);
        if (ids.has(id) && url) bookAffiliateUrls[id] = url;
        else if (strict) throw new Error("書籍の広告URLまたは版IDが不正です " + id);
    }
    return { books, defaults: data.defaults, bookAffiliateUrls, affiliate: affiliateSettings(data.affiliate) };
}

export function minutes(n) {
    const hours = Math.floor(n / 60);
    return (hours ? hours + "時間" : "") + (n % 60 || !hours ? n % 60 + "分" : "");
}

export function duration(seconds, exact = false) {
    if (seconds % 60 === 0) return minutes(seconds / 60);
    if (exact) return (seconds >= 60 ? minutes(Math.floor(seconds / 60)) : "") + seconds % 60 + "秒";
    return seconds < 60 ? "1分未満" : "約" + minutes(Math.round(seconds / 60));
}

export function speedLabel(speed100) {
    return (speed100 / 100).toFixed(1) + "倍速";
}

export function tripLabel(q) {
    return "片道" + q.legMin + "分" + (q.legs === 1 ? "" : " ・ " + periods[q.legs]);
}

export function finishName(r, q) {
    if (q.legs === 1) return "";
    const day = q.legs === 2 ? "" : Math.ceil(r.finishLeg / 2) + "日目の";
    return day + (r.finishLeg % 2 ? "行き" : "帰り");
}

export function arrivalInfo(r, q) {
    const leg = finishName(r, q);
    return {
        label: (leg ? leg + "の" : "") + "到着まで",
        value: r.untilArrival ? "残り" + duration(r.untilArrival) : "到着と同時に終了",
    };
}

const listenTime = (book, q) => Math.ceil(book.durationMin * 6000 / q.speed100);
const byTime = (a, b) => b.score - a.score || b.listen - a.listen ||
    (a.book.id < b.book.id ? -1 : a.book.id > b.book.id ? 1 : 0);

// With no deadline, offer different lengths rather than always returning the longest books.
function varied(items) {
    const band = r => r.finishLeg <= 2 ? 1 : r.finishLeg <= 10 ? 2 : 3;
    const selected = [];
    const seen = new Set();
    for (const match of [true, false]) {
        const group = items.filter(r => r.moodMatch === match);
        for (const r of group) {
            if (!seen.has(band(r))) {
                selected.push(r);
                seen.add(band(r));
            }
        }
        for (const r of group) {
            if (!selected.includes(r)) selected.push(r);
            if (selected.length >= 3) break;
        }
        if (selected.length >= 3) break;
    }
    return selected.slice(0, 3);
}

export function recommend(books, q) {
    const perLeg = (q.legMin - q.reserveMin) * 60;
    const limit = q.legs ? perLeg * q.legs : null;
    const ranked = [];
    for (const book of books) {
        if (book.enabled === false || (q.genre !== "any" && book.genre !== q.genre)) continue;
        const listen = listenTime(book, q);
        if (limit !== null && listen > limit) continue;
        const finishLeg = Math.ceil(listen / perLeg);
        const used = listen - (finishLeg - 1) * perLeg;
        const spare = perLeg - used;
        const moodMatch = q.mood !== "any" && book.moods.includes(q.mood);
        // The open-ended group above one week starts with the most accessible title.
        const score = limit === null ? (finishLeg > 10 ? -listen : listen)
            : 10 * listen + (moodMatch ? limit : 0);
        ranked.push({ book, listen, finishLeg, used, spare, untilArrival: spare + q.reserveMin * 60,
            moodMatch, score });
    }
    ranked.sort(limit === null ? (a, b) => Number(b.moodMatch) - Number(a.moodMatch) || byTime(a, b) : byTime);
    const unique = new Map();
    for (const r of ranked) if (!unique.has(r.book.workId)) unique.set(r.book.workId, r);
    const items = [...unique.values()];
    return { perLeg, limit, count: items.length, hasMoodMatch: items.some(r => r.moodMatch),
        results: limit === null ? varied(items) : items.slice(0, 3) };
}

export function suggestions(books, q) {
    const options = [];
    function add(label, patch) {
        if (recommend(books, { ...q, ...patch }).count) options.push({ label, patch });
    }
    const pool = books.filter(b => b.enabled !== false && (q.genre === "any" || q.genre === b.genre));
    if (q.legs === 1) add("往復で探す", { legs: 2 });
    if (!options.length && q.legs && q.legs < 10 && q.genre !== "any") {
        add("1週間の通勤で探す", { legs: 10 });
    }
    if (q.genre !== "any") add("ジャンルを解除する", { genre: "any" });
    if (q.legs && pool.length) {
        const min = Math.min(...pool.map(b => listenTime(b, q)));
        const legMin = q.reserveMin + Math.ceil(min / (60 * q.legs));
        if (legMin > q.legMin && legMin <= 720) add("片道を" + legMin + "分にする", { legMin });
        if (q.legs < 10 && q.genre === "any") add("1週間の通勤で探す", { legs: 10 });
        add("期限を指定せずに探す", { legs: 0 });
    }
    return options.slice(0, 2);
}
