import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { checkBookUrl } from "../others/audiobook-quiz/book-links.mjs";

const config = fileURLToPath(new URL("../others/audiobook-quiz/config.json", import.meta.url));
const read = file => readFileSync(file, "utf8");
const assets = new Map([
    ["/", "audiobook-affiliate/index.html"],
    ["/editor.mjs", "audiobook-affiliate/editor.mjs"],
    ["/book-links.mjs", "../others/audiobook-quiz/book-links.mjs"],
]);

function rows({ books, bookAffiliateUrls }) {
    return books.map(({ id, title, author, reader, detailUrl, enabled }) => ({
        id, title, author, reader, detailUrl, enabled: enabled !== false, url: bookAffiliateUrls[id] ?? "",
    }));
}

export function saveBookLinks(file, changes) {
    const source = read(file);
    const current = JSON.parse(source);
    const urls = { ...current.bookAffiliateUrls };
    const ids = new Set(current.books.map(book => book.id));
    if (!Array.isArray(changes) || !changes.length || changes.length > ids.size) {
        return { status: 400, error: "変更内容を確認してください。" };
    }
    for (const change of changes) {
        const { id, previous, url } = change ?? {};
        if (!ids.delete(id) || typeof url !== "string") {
            return { status: 400, error: "書籍のIDが不正または重複しています。再読み込みしてください。" };
        }
        if ((urls[id] ?? "") !== previous) {
            return { status: 409, error: id + " の広告URLは別の画面で変更されました。入力内容を控えて再読み込みしてください。" };
        }
        const value = url.trim();
        if (!value) {
            delete urls[id];
        } else {
            const { error } = checkBookUrl(value);
            if (error) return { status: 400, error: id + "　" + error };
            urls[id] = value;
        }
    }

    // Touch only the URL map. Preserve formatting and unrelated catalog edits.
    const block = /("bookAffiliateUrls"\s*:\s*)\{(?:[^"{}]|"(?:\\.|[^"\\])*")*\}/;
    const updated = source.replace(block, (_, key) => key + JSON.stringify(urls, null, 2).replaceAll("\n", "\n  "));
    if (!isDeepStrictEqual(JSON.parse(updated), { ...current, bookAffiliateUrls: urls })) {
        throw new Error("bookAffiliateUrls の更新範囲を確認できません。");
    }
    const temporary = file + "." + process.pid + ".tmp";
    writeFileSync(temporary, updated, { flag: "wx" });
    renameSync(temporary, file);
    return { status: 200, urls };
}

export function createEditor(file = config) {
    const server = createServer(async (req, res) => {
        const host = "127.0.0.1:" + server.address().port;
        const json = (status, data) => {
            res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify(data));
        };
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Content-Security-Policy", "default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
        res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        res.setHeader("X-Content-Type-Options", "nosniff");
        if (req.headers.host !== host) return json(403, {});
        try {
            if (req.method === "GET" && assets.has(req.url)) {
                const body = read(new URL(assets.get(req.url), import.meta.url));
                res.setHeader("Content-Type", req.url === "/" ? "text/html; charset=utf-8" : "text/javascript; charset=utf-8");
                return res.end(body);
            }
            if (req.url !== "/settings") return json(404, {});
            if (req.method === "GET") {
                return json(200, { books: rows(JSON.parse(read(file))) });
            }
            if (req.method !== "POST" || req.headers.origin !== "http://" + host ||
                req.headers["content-type"] !== "application/json") return json(403, {});
            let body = "";
            for await (const part of req.setEncoding("utf8")) {
                body += part;
                if (body.length > 1024 * 1024) return json(413, { error: "入力が長すぎます。" });
            }
            let data;
            try {
                data = JSON.parse(body);
            } catch {
                return json(400, { error: "入力を読み取れません。" });
            }
            const { status, ...result } = saveBookLinks(file, data?.changes);
            json(status, result);
        } catch (error) {
            console.error(error.message);
            json(500, { error: "config.json の内容とファイルの読み書き権限を確認してください。" });
        }
    });
    return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const server = createEditor();
    server.listen(Number(process.argv[2] ?? 8791), "127.0.0.1", () => {
        console.log("書籍ごとの広告URL  http://127.0.0.1:" + server.address().port + "/  （終了は Ctrl+C）");
    });
}
