// Reproduce the initial 500,000 trials, using the actual quiz ranking function.
import { readFileSync } from "node:fs";
import { prepare, recommend } from "../book-quiz/recommend.mjs";
import { advertisingErrors, getAmazonUrl } from "../others/language-quiz/js/amazon.js";

const read = name => JSON.parse(readFileSync(new URL(`../_data/book_quiz/${name}.json`, import.meta.url)));
const catalog = read("catalog");
const { groups, byId } = prepare({ questions: read("questions"), catalog });
const books = Object.fromEntries([...byId].filter(([, b]) => b.asin || b.verifiedOn || b.manualUrl));
const errors = advertisingErrors({ amazon: catalog.amazon, books });
const linked = [...byId.values()].filter(book => getAmazonUrl(book, catalog.amazon));
console.log(`Amazonリンク表示対象 ${linked.length}冊 / ${byId.size}冊`);
for (const error of errors) console.error(error);
if (errors.length) process.exitCode = 1;

const baseline = [
    24802, 24905, 24976, 25209, 25370, 24433, 24528, 24942, 24175, 24310,
    25820, 25163, 26307, 25211, 24655, 24704, 25530, 24673, 25047, 25240,
];
const counts = new Map(Array.from(byId.keys(), id => [id, 0]));
let seed = 246802469;
for (let trial = 0; trial < 500000; trial++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const answers = [];
    for (let i = 0; i < 16; i++) answers.push(((seed >>> (i * 2)) & 3) + 1);
    const [{ book }] = recommend(groups, answers);
    counts.set(book.id, counts.get(book.id) + 1);
}

const rows = catalog.genres.map(({ id, name, books }) => {
    const total = books.reduce((sum, book) => sum + counts.get(book.id), 0);
    return { id, name, total, percent: (total / 5000).toFixed(3), delta: total - baseline[id.charCodeAt(0) - 65] };
});
console.table(rows);
const min = Math.min(...counts.values()), max = Math.max(...counts.values());
console.log(`作品別の首位回数　最少 ${min}、最多 ${max}`);
if (!min || rows.some(r => r.delta) || min !== 3436 || max !== 6961) {
    console.error("初版の試算と異なります。配点とジャンルごとの偏りを確認してください。");
    process.exitCode = 1;
}
