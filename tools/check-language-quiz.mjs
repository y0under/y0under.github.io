import { readFileSync } from "node:fs";
import { validateBooks, validateQuick, validateQuiz } from "../others/language-quiz/js/validate.js";
import { advertisingErrors, getAmazonUrl } from "../others/language-quiz/js/amazon.js";

const read = name => JSON.parse(readFileSync(new URL(`../others/language-quiz/data/${name}.json`, import.meta.url)));
const quiz = read("questions");
const profiles = read("languages");
const catalog = read("recommendations");
validateQuiz(quiz, profiles);
const quick = validateQuick(read("quick"), quiz.questions);
validateBooks(catalog, profiles.languages);
console.log(`簡易版${quick.length}問、通常版${quiz.questions.length}問、${profiles.languages.length}言語、${Object.keys(catalog.books).length}冊の検証完了`);
const errors = advertisingErrors(catalog);
const linked = Object.values(catalog.books).filter(book => getAmazonUrl(book, catalog.amazon));
console.log(`Amazon広告設定 ${catalog.amazon?.enabled === true ? "ON" : "OFF"}、リンク表示対象 ${linked.length}冊`);
for (const error of errors) console.error(error);
if (errors.length) process.exitCode = 1;
