export const roles = { intro: "最初の1冊", practice: "手を動かす1冊", depth: "理解を深める1冊" };

function requireData(ok, message) {
    if (!ok) throw new Error(message);
}
const filled = value => typeof value === "string" && value.trim().length > 0;
const unique = array => new Set(array).size === array.length;
function requireText(item, keys, id) {
    for (const key of keys) requireData(filled(item[key]), `${id}: ${key} が空です`);
}

function requireLink(value, id) {
    const url = new URL(value);
    requireData(url.protocol === "https:" && !url.username && !url.password
        && !/(^|\.)(amazon\.[a-z.]+|amzn\.to|amzn\.asia)$/.test(url.hostname), `${id}: リンクが不正です`);
}

export function validateQuiz(questionData, languageData) {
    const { questions, chapters } = questionData;
    const { languages } = languageData;
    for (const { version } of [questionData, languageData]) {
        requireData(Number.isInteger(version) && version > 0, "バージョンが不正です");
    }
    requireData(chapters.length === 10 && questions.length === 100, "章数または設問数が不正です");
    const axes = chapters.flatMap(({ title, axes }) => {
        requireData(filled(title) && Object.keys(axes).length === 2 && Object.values(axes).every(filled), "章の設定が不正です");
        return Object.keys(axes);
    });
    requireData(unique(axes) && unique(questions.map(q => q.id)) && unique(questions.map(q => q.text)), "軸・設問ID・設問文の重複");
    for (const [id, hint] of Object.entries(questionData.hints ?? {})) {
        requireData(questions.some(q => q.id === id) && filled(hint), `${id}: 補足が不正です`);
    }
    questions.forEach((q, i) => {
        requireText(q, ["id", "axis", "text"], i + 1);
        requireData(q.chapter === Math.floor(i / 10) + 1 && Object.hasOwn(chapters[q.chapter - 1].axes, q.axis)
            && [1, -1].includes(q.direction), `${q.id}: 章・軸・方向が不正です`);
    });
    for (const axis of axes) {
        requireData(questions.filter(q => q.axis === axis).length === 5, `${axis}: 5問必要です`);
    }
    requireData(languages.length >= 2 && unique(languages.map(l => l.id)), "言語数またはIDが不正です");
    for (const language of languages) {
        const { id, profile, reasons, project } = language;
        requireText(language, ["id", "name", "summary", "caution"], id);
        requireData(Object.keys(profile).length === axes.length, `${id}: 軸数が不正です`);
        for (const axis of axes) {
            const p = profile[axis];
            requireData(Number.isFinite(p) && p >= 0 && p <= 1, `${id}: ${axis} の適合度が不正です`);
        }
        requireData(Object.keys(reasons).length && Object.entries(reasons).every(([axis, text]) =>
            axes.includes(axis) && filled(text)), `${id}: 理由が不正です`);
        requireText(project, ["title", "input", "goal", "resource", "url"], id);
        requireLink(project.url, id);
    }
}

export function validateQuick({ version, questionIds }, questions) {
    requireData(Number.isInteger(version) && version > 0, "簡易版のバージョンが不正です");
    requireData(Array.isArray(questionIds) && questionIds.length === 10 && unique(questionIds),
        "簡易版には異なる設問が10問必要です");
    const byId = new Map(questions.map(q => [q.id, q]));
    return questionIds.map(id => {
        requireData(byId.has(id), `簡易版の設問IDが不正です: ${id}`);
        return byId.get(id);
    });
}

function validIsbn(value) {
    if (typeof value !== "string" || !/^97[89]\d{10}$/.test(value)) return false;
    return [...value].reduce((sum, n, i) => sum + Number(n) * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

export function validateBooks({ recommendations, books }, languages) {
    for (const [id, book] of Object.entries(books)) {
        requireText(book, ["title", "edition", "publisher", "publisherUrl", "prerequisite"], id);
        requireData(Array.isArray(book.authors) && book.authors.length && book.authors.every(filled), `${id}: 著者が不正です`);
        requireData(validIsbn(book.isbn13), `${id}: ISBN-13 が不正です`);
        requireLink(book.publisherUrl, id);
        if (book.contentsUrl) requireLink(book.contentsUrl, id);
        if (book.isbnSourceUrl) requireLink(book.isbnSourceUrl, id);
    }
    requireData(unique(Object.values(books).map(book => book.isbn13)), "同一ISBNの書誌は共有してください");
    requireData(Object.keys(recommendations).length === languages.length, "推薦の言語数が不正です");
    for (const { id } of languages) {
        const entries = recommendations[id];
        requireData(Array.isArray(entries) && entries.length === 3, `${id}: 推薦は3冊必要です`);
        entries.forEach((entry, i) => {
            requireText(entry, ["bookId", "why", "when"], id);
            requireData(entry.role === Object.keys(roles)[i] && Object.hasOwn(books, entry.bookId),
                `${id}: 役割または書籍IDが不正です`);
        });
        requireData(unique(entries.map(entry => books[entry.bookId].title)), `${id}: 同じ作品が重複しています`);
    }
}
