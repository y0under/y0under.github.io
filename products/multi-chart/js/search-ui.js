import { normalize } from "./search.js";
import { statusLabel } from "./availability.js";
import { fullMessage, limit } from "./state.js";

const $ = selector => document.querySelector(selector);
const featured = ["NASDAQ:NVDA", "TSX:SHOP", "XETR:SAP", "SZSE:000001", "TSE:7203"];
const exchanges = { TSE: "東証", SSE: "上海", SZSE: "深圳" };

export function element(tag, className, text = "") {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
}

export function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS(svg.namespaceURI, "use");
    use.setAttribute("href", "#" + name + "-icon");
    svg.setAttribute("aria-hidden", "true");
    svg.append(use);
    return svg;
}

export function external(item) {
    const link = element("a", "external", "外部で開く");
    link.href = item.externalUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", item.id + " を外部で開く");
    link.append(icon("out"));
    return link;
}

function result(item) {
    const { ticker, marketId, currency, name, assetType, reason, status } = item;
    const market = exchanges[marketId] ? marketId + "・" + exchanges[marketId] : marketId;
    const content = element("span", "description");
    const code = element("span", "code", ticker);
    code.append(element("small", "", market));
    const company = element("span", "company", name || "TradingView");
    company.append(element("small", "", item.direct ? "シンボル指定" : [
        assetType === "adr" ? "米国預託証券（ADR）" : "株式", currency
    ].filter(Boolean).join(" ・ ")));
    const availability = element("span", "availability");
    availability.append(element("span", "badge " + status, statusLabel[status]), element("small", "", reason));
    content.append(code, company, availability);
    return content;
}

export function setupSearch(catalog, board, choose, announce, toggleReport) {
    const input = $("#query"), popup = $("#popup"), list = $("#options");
    const detail = $("#detail"), more = $("#more");
    const marketNames = Object.keys(catalog.counts);
    const total = catalog.byId.size.toLocaleString("ja-JP");
    for (const meta of document.querySelectorAll(".meta")) {
        const details = element("details", "");
        const count = catalog.basic ? "基本32銘柄で検索中" : `入力候補　${marketNames.length}市場 ・ ${total}銘柄`;
        details.append(element("summary", "", `${count}　${catalog.updatedAt} 更新`));
        details.append(element("span", "", marketNames.map(id => id + " " + catalog.counts[id]).join("　")));
        meta.append(details);
    }
    let ids = [], active = -1, shown = 10;
    function disabled(item) {
        return item.status === "blocked" || (board.ids.length >= limit && !board.ids.includes(item.id));
    }
    function action(item) {
        if (item.status === "blocked") return "";
        if (board.ids.includes(item.id)) return "表示中";
        if (board.ids.length >= limit) return "上限";
        return item.status === "verified" ? "追加" : "表示を試す";
    }
    function drawPicks() {
        const picks = $("#picks");
        picks.replaceChildren();
        for (const id of featured) {
            const item = board.describe(id);
            const row = element("div", "pick");
            const content = result(item);
            if (disabled(item)) {
                row.append(content);
                if (board.isReported(id)) row.append(resetButton(id));
                else if (item.externalUrl) row.append(external(item));
            } else {
                const button = element("button", "pick-button");
                const label = element("span", "add", action(item));
                label.prepend(icon("plus"));
                button.append(content, label);
                button.onclick = () => choose(id);
                row.append(button);
            }
            picks.append(row);
        }
    }
    function resetButton(id) {
        const button = element("button", "", "再確認");
        button.onclick = () => {
            if (!popup.hidden) input.focus();
            toggleReport(id);
        };
        return button;
    }
    function highlight(index) {
        list.children[active]?.setAttribute("aria-selected", "false");
        active = index;
        const option = list.children[active];
        detail.replaceChildren();
        if (!option) {
            input.removeAttribute("aria-activedescendant");
            detail.textContent = ids.length ? "複数の取引所に一致します。矢印キーまたはクリックで選択してください"
                : "入力候補にありません。「TradingViewで検索」で探すか、取引所付きコード（例 NASDAQ:COIN）を入力してください。";
            return;
        }
        input.setAttribute("aria-activedescendant", option.id);
        option.setAttribute("aria-selected", "true");
        const item = board.describe(ids[index]);
        const info = [item.id, item.provider ? "TradingView" : "配信元未設定", "日足"];
        if (item.checkedAt) info.push(item.checkedAt + " 確認");
        else if (item.marketDate) info.push("市場設定 " + item.marketDate);
        const detailText = element("span", "", info.join(" ・ "));
        if (board.ids.length >= limit) detailText.append(element("small", "", fullMessage));
        detail.append(detailText);
        if (item.externalUrl) detail.append(external(item));
        if (board.isReported(item.id)) detail.append(resetButton(item.id));
        option.scrollIntoView({ block: "nearest" });
    }
    function render() {
        list.replaceChildren();
        ids.slice(0, shown).forEach((id, i) => {
            const item = board.describe(id);
            const option = element("div", "option");
            option.id = "option-" + i;
            option.setAttribute("role", "option");
            option.setAttribute("aria-selected", "false");
            option.setAttribute("aria-disabled", String(disabled(item)));
            option.append(result(item), element("span", "action", action(item)));
            option.onmousedown = event => event.preventDefault();
            option.onclick = () => {
                highlight(i);
                if (!disabled(item)) choose(id);
                else announce(item.status === "blocked" ? item.reason : fullMessage);
            };
            list.append(option);
        });
        more.hidden = ids.length <= shown;
        highlight(active);
    }
    function open(selectFirst = true) {
        popup.hidden = false;
        input.setAttribute("aria-expanded", "true");
        const value = normalize(input.value);
        ids = catalog.search(value, board.ids);
        if (!value) ids = [...featured, ...ids.filter(id => !featured.includes(id))];
        const ambiguous = ids.length > 1 && board.describe(ids[1]).ticker === value;
        active = !selectFirst || !ids.length || ambiguous ? -1 : 0;
        shown = 10;
        $(".matches").scrollTop = 0;
        render();
    }
    function close(clear = false) {
        popup.hidden = true;
        input.setAttribute("aria-expanded", "false");
        input.removeAttribute("aria-activedescendant");
        if (clear) input.value = "";
    }
    more.onclick = () => {
        active = shown;
        shown += 10;
        input.focus();
        render();
    };
    input.disabled = false;
    input.oninput = () => open();
    input.onfocus = input.onclick = () => { if (popup.hidden) open(); };
    input.onkeydown = event => {
        if (event.isComposing || event.keyCode === 229) return;
        const down = event.key === "ArrowDown";
        if (down || event.key === "ArrowUp") {
            event.preventDefault();
            if (popup.hidden) open(false);
            if (!ids.length) return;
            const last = Math.min(shown, ids.length) - 1;
            highlight(down ? Math.min(active + 1, last) : active <= 0 ? last : active - 1);
        } else if (event.key === "Enter") {
            event.preventDefault();
            if (popup.hidden) open();
            else if (active >= 0) list.children[active].click();
            else announce(detail.textContent);
        }
    };
    $("#start").onclick = () => input.focus();
    $("#start").disabled = false;
    function outside(event) {
        if (!$("#search").contains(event.target)) close();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    function refresh() {
        if (!board.ids.length) drawPicks();
        if (!popup.hidden) render();
    }
    refresh();
    return { close, refresh, input, popup };
}
