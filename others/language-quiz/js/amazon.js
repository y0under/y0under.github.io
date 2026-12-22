export function disclosureText(amazon) {
    const { enabled, associateTag, operatorName, disclosure } = amazon ?? {};
    if (enabled !== true || typeof associateTag !== "string" || !/^[A-Za-z0-9_-]+$/.test(associateTag)
        || typeof operatorName !== "string" || !operatorName.trim()
        || typeof disclosure !== "string"
        || !/^Amazon\s*のアソシエイトとして、\{operatorName\}は適格販売により収入を得ています。$/.test(disclosure.trim())) {
        return "";
    }
    return disclosure.replace("{operatorName}", () => operatorName.trim());
}

function checkProduct(book, amazon) {
    const { asin, verifiedOn, manualUrl } = book;
    if (typeof asin !== "string" || !/^[A-Z0-9]{10}$/.test(asin)) {
        return { error: "ASIN は半角英大文字・数字10文字の文字列で指定してください" };
    }
    if (typeof verifiedOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(verifiedOn)
        || !Number.isFinite(Date.parse(verifiedOn)) || new Date(verifiedOn).toISOString().slice(0, 10) !== verifiedOn) {
        return { error: "確認日は実在する日付を YYYY-MM-DD で指定してください" };
    }
    if (manualUrl == null || manualUrl === "") {
        const url = new URL(`https://www.amazon.co.jp/dp/${asin}/ref=nosim`);
        url.searchParams.set("tag", amazon.associateTag);
        return { url: url.href };
    }

    // Accept a product slug and the optional ref segment, never a redirect endpoint.
    if (typeof manualUrl !== "string" || !/^https:\/\/www\.amazon\.co\.jp(?::443)?\//i.test(manualUrl)
        || /[\\\s]/.test(manualUrl)) {
        return { error: "手動URLは認証情報や独自ポートのない https://www.amazon.co.jp/ が必要です" };
    }
    let url;
    try {
        url = new URL(manualUrl);
    } catch {
        return { error: "手動URLを解析できません" };
    }
    const match = url.pathname.match(/^\/(?:[^/]+\/)?(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/ref=[^/]+)?\/?$/);
    if (!match || match[1] !== asin || /%2f|%5c/i.test(url.pathname)) {
        return { error: "手動URLの商品パスまたは ASIN が一致しません" };
    }
    const tags = url.searchParams.getAll("tag");
    if (tags.length !== 1 || tags[0] !== amazon.associateTag) {
        return { error: "手動URLの tag を設定IDと同じ値で1つだけ指定してください" };
    }
    return { url: url.href };
}

export function getAmazonUrl(book, amazon) {
    if (!disclosureText(amazon)) return null;
    return checkProduct(book, amazon).url ?? null;
}

// Keep advertising errors separate from bibliographic validation.
export function advertisingErrors({ amazon, books }) {
    const errors = [];
    const byAsin = new Map();
    if (amazon?.enabled && !disclosureText(amazon)) errors.push("広告ID、運営者名、開示文を確認してください");
    for (const [id, book] of Object.entries(books)) {
        if (book.asin === null && book.verifiedOn === null && book.manualUrl == null) continue;
        const { error } = checkProduct(book, amazon ?? {});
        if (error) {
            errors.push(`${id}: ${error}`);
        } else if (byAsin.has(book.asin)) {
            errors.push(`${id}: ${byAsin.get(book.asin)} と ASIN ${book.asin} が重複しています`);
        } else {
            byAsin.set(book.asin, id);
        }
    }
    return errors;
}
