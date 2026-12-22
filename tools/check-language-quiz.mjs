import { readFileSync } from "node:fs";
import { validateBooks, validateQuiz } from "../others/language-quiz/js/validate.js";
import { advertisingErrors } from "../others/language-quiz/js/amazon.js";

const read = name => JSON.parse(readFileSync(new URL(`../others/language-quiz/data/${name}.json`, import.meta.url)));
const quiz = read("questions");
const profiles = read("languages");
const catalog = read("recommendations");
validateQuiz(quiz, profiles);
validateBooks(catalog, profiles.languages);
console.log(`${quiz.questions.length}問、${profiles.languages.length}言語、${Object.keys(catalog.books).length}冊の検証完了`);
const errors = advertisingErrors(catalog);
for (const error of errors) console.error(error);
if (errors.length) process.exitCode = 1;
