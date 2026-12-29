// The editor and the public quiz validate the same URLs. Never expand short links or add a tag.
export function checkBookUrl(value) {
    if (typeof value !== "string" || value.length > 4096 || /[\\\s\x00-\x1f#]/.test(value)) {
        return { error: "広告URLを確認してください。空白や改行は使えません。" };
    }
    if (/^https:\/\/(?:amzn\.to\/|amzn\.asia\/d\/)[a-z0-9_-]+\/?$/i.test(value)) {
        return { url: value, asin: null };
    }
    if (!/^https:\/\/(?:www\.)?amazon\.co\.jp(?::443)?\//i.test(value)) {
        return { error: "Amazon.co.jpのHTTPS商品リンク、または短縮リンクを入力してください。" };
    }
    const url = new URL(value);
    const product = url.pathname.match(/^\/(?:[^/]+\/)?(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:\/ref=[^/]+)?\/?$/);
    if (!product || /%2f|%5c/i.test(url.pathname)) {
        return { error: "商品ページのURLを入力してください。検索結果や会員登録用のURLは使えません。" };
    }
    const tags = url.searchParams.getAll("tag");
    if (tags.length !== 1 || !/^[a-z0-9_-]+$/i.test(tags[0]) || /^(AssociateTrackingID|test-22)$/i.test(tags[0])) {
        return { error: "ご自身のトラッキングIDを示す tag が1つ入った広告URLを入力してください。" };
    }
    return { url: value, asin: product[1] };
}
