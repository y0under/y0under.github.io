// Generate one local HTML file from the same book records as the quiz.
import { readFileSync } from "node:fs";
import { validateBooks } from "../others/language-quiz/js/validate.js";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const data = "../others/language-quiz/data/";
const catalog = JSON.parse(read(data + "recommendations.json"));
const { languages } = JSON.parse(read(data + "languages.json"));
validateBooks(catalog, languages);

const books = new Map();
for (const { id, name } of languages) {
    for (const { bookId } of catalog.recommendations[id]) {
        if (books.has(bookId)) continue;
        const { title, edition, authors, publisher, publisherUrl, isbn13 } = catalog.books[bookId];
        books.set(bookId, { bookId, language: name, title, edition, authors, publisher, publisherUrl, isbn13 });
    }
}

const template = read("amazon-review/index.html");
const json = JSON.stringify([...books.values()]).replaceAll("<", "\\u003c");
process.stdout.write(template.replace("@@BOOKS@@", () => json));
