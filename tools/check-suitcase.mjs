import { readFileSync } from "node:fs";
import { audit, todayJST } from "../others/suitcase-selector/catalog.mjs";

const root = new URL("../others/suitcase-selector/", import.meta.url);
const read = file => JSON.parse(readFileSync(new URL(file, root), "utf8"));
const today = process.argv[2] ?? todayJST();
const products = read("data/products.json");
const rules = read("data/cabin-rules.json");
const { errors, warnings } = audit(read("config.json"), products, rules, today);
for (const warning of warnings) console.warn("警告", warning);
for (const error of errors) console.error("エラー", error);
if (errors.length) process.exitCode = 1;
else console.log(today, "商品", products.length, "件・機内規定", rules.length, "件を検証しました");
