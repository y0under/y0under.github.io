import { loadCatalog } from "./catalog.js";
import { createBoard, fullMessage, limit, restore, shareUrl, storageMessage, stripParam } from "./state.js";
import { createGrid, gap } from "./layout.js";
import { createLoader, mountChart } from "./chart.js";
import { element, external, icon, setupSearch } from "./search-ui.js";
import { statusLabel } from "./availability.js";

const $ = selector => document.querySelector(selector);
const workspace = $("#workspace"), grid = $("#grid"), preview = $("#preview");
stripParam(location.href, "tvwidgetsymbol", history);
const subscribe = createLoader();
const catalog = await loadCatalog();
const restored = restore(location.href, catalog, () => window.localStorage);
let toastTimer, saveFailed = false;

function announce(message) {
    clearTimeout(toastTimer);
    $("#toast").textContent = message;
    toastTimer = setTimeout(() => { $("#toast").textContent = ""; }, 4000);
}

function showIssues() {
    const notice = $("#notice"), issues = $("#issues");
    for (const item of restored.issues) {
        const line = element("div", "", [item.id, item.reason].filter(Boolean).join("　"));
        if (item.externalUrl) line.append(external(item));
        issues.append(line);
    }
    if (catalog.basic) issues.append(element("div", "", "銘柄一覧を取得できません。基本32銘柄で検索中"));
    if (catalog.missingMarkets) issues.append(element("div", "", "市場設定を取得できません。外部リンクをご利用ください"));
    if (catalog.fallbackEvidence) issues.append(element("div", "", "同梱の確認記録を使用しています"));
    if (catalog.basic || catalog.missingMarkets || catalog.fallbackEvidence) {
        const retry = element("button", "", "一覧を再読み込み");
        retry.onclick = () => location.reload();
        issues.append(retry);
    }
    notice.hidden = !issues.childElementCount;
    notice.querySelector("button").onclick = () => { notice.hidden = true; };
    if (!notice.hidden) announce("銘柄の復元・読み込みについてお知らせがあります");
}

function networkNotice() {
    announce(navigator.onLine
        ? "オンラインに戻りました。表示されないチャートは「…」から再試行できます"
        : "オフラインです。接続が戻ったら「…」から再試行してください");
}
window.addEventListener("offline", networkNotice);
window.addEventListener("online", networkNotice);

const board = createBoard(catalog, restored.ids, ids => {
    saveFailed = !restored.save(ids);
    stripParam(location.href, "symbols", history);
});
const search = setupSearch(catalog, board, choose, announce, toggleReport);
const layout = createGrid(createTile, (rows, height) => {
    grid.style.gridTemplateRows = rows ? `repeat(${rows}, ${height}px)` : "";
});
grid.style.gap = gap + "px";

function update() {
    const count = board.ids.length;
    if ($("#count").textContent !== String(count)) $("#count").textContent = count;
    $("#share").disabled = !count;
    $("#discover").disabled = count >= limit || catalog.missingMarkets;
    $("#discover").title = count >= limit ? fullMessage : "TradingView のシンボル検索を開く";
    $("#empty").hidden = !!count;
    grid.hidden = !count;
    layout.update(board.ids, board.expanded, grid.clientWidth, grid.clientHeight);
}
let frame;
const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(update);
});
observer.observe(workspace);

function focusTile(id) {
    const node = layout.tiles.get(id)?.node ?? $("#start");
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: "nearest" });
}

function toggle(id) {
    board.toggle(id);
    update();
    focusTile(id);
}

function remove(id) {
    const i = board.ids.indexOf(id);
    board.remove(id);
    if (!board.ids.length) search.refresh();
    update();
    focusTile(board.ids[i] ?? board.ids[i - 1]);
    announce(id + " を削除しました" + (saveFailed ? "。" + storageMessage : ""));
}

function tileButton(label, name, click) {
    const button = element("button", "icon");
    button.title = label;
    button.setAttribute("aria-label", label);
    button.append(icon(name));
    button.onclick = click;
    return button;
}

function createTile(id) {
    const item = board.describe(id);
    const node = element("article", "tile");
    node.tabIndex = -1;
    node.dataset.id = id;
    node.setAttribute("aria-label", id + " " + item.name);
    const header = element("header", "tile-header");
    header.title = "アプリで選択した銘柄　" + id + "　" + item.name;
    const info = element("span", "tile-info");
    info.append(element("b", "", item.ticker), element("span", "", item.marketId));
    if (!item.direct) {
        const type = item.assetType === "adr" ? "ADR" : "株式";
        info.append(element("span", "", [type, item.currency].filter(Boolean).join(" ")));
    }
    info.append(element("span", "", item.frequency));
    const status = element("span", "tile-status", item.status === "unverified" ? "未確認" : "");
    info.append(status);
    const expand = tileButton("拡大", "expand", () => toggle(id));
    const host = element("div", "chart");
    const tools = tileButton("チャートの操作", "more", () => openTools(id));
    header.append(info, element("span", "tile-name", item.name), tools, expand,
        tileButton("削除", "close", () => remove(id)));
    header.ondblclick = event => {
        if (!event.target.closest("button")) toggle(id);
    };
    node.append(header, host);
    grid.append(node);
    let dispose = mountChart(host, item, subscribe);
    return {
        node,
        position(cell, expanded) {
            node.hidden = !cell;
            if (!cell) return;
            node.style.gridRow = cell.row + " / span " + cell.rowSpan;
            node.style.gridColumn = cell.column + " / span " + cell.columnSpan;
            const title = expanded ? "戻す" : "拡大";
            if (expand.title !== title) {
                expand.title = title;
                expand.setAttribute("aria-label", title);
                expand.replaceChildren(icon(expanded ? "restore" : "expand"));
            }
        },
        mark() {
            status.textContent = board.isReported(id) ? "表示不可" : item.status === "unverified" ? "未確認" : "";
        },
        retry() {
            dispose();
            dispose = mountChart(host, item, subscribe);
        },
        destroy() {
            dispose();
            node.remove();
        }
    };
}

function toggleReport(id) {
    if (board.isReported(id)) {
        board.reset(id);
        announce(id + " の報告を取り消しました");
    } else {
        board.report(id);
        announce(id + " をこのタブで表示不可にしました");
    }
    layout.tiles.get(id)?.mark();
    search.refresh();
}

function openTools(id) {
    const item = board.describe(id), dialog = $("#tools"), actions = $("#tools .actions");
    $("#tools-title").textContent = id + "　" + item.name;
    $("#tools p").textContent = "アプリで選択した銘柄を保存・共有します。日足 ・ " + item.reason;
    actions.replaceChildren();
    function action(text, fn) {
        const button = element("button", "", text);
        button.onclick = () => { dialog.close(); fn(); };
        actions.append(button);
    }
    if (item.externalUrl) actions.append(external(item));
    if (!board.isReported(id)) action("再試行", () => layout.tiles.get(id).retry());
    action(board.isReported(id) ? "再確認" : "表示不可だった", () => toggleReport(id));
    action("閉じる", () => {});
    dialog.showModal();
}

let disposePreview;
const selection = $("#selection");
function showSelection(item) {
    $("#report").disabled = !board.preview;
    $("#confirm").disabled = !board.preview;
    $("#confirm").textContent = board.ids.includes(item?.id) ? "表示中の枠へ" : "この銘柄を追加";
    selection.replaceChildren();
    if (!item) {
        selection.textContent = "コードが反映されない場合は、閉じて上部の検索欄に取引所付きコードを入力してください。";
        return;
    }
    selection.append(element("strong", "", item.id),
        element("span", item.status, statusLabel[item.status]), element("span", "", item.reason));
    if (item.externalUrl) selection.append(external(item));
}

$("#discover").onclick = () => {
    if (board.ids.length >= limit) return announce(fullMessage);
    const start = ["NASDAQ:NVDA", ...catalog.byId.keys()].find(id => board.describe(id).status === "verified");
    if (!start) return announce("検索用のチャートを開けません。取引所付きコードで検索してください");
    search.close();
    $("#preview-title").textContent = "TradingViewで検索";
    $("#preview-help").textContent = "左上の虫眼鏡で「株式」に絞り、候補から銘柄を選びます。取引所とコード、日足を確認してから追加してください。";
    selection.hidden = false;
    showSelection(null);
    preview.showModal();
    disposePreview = mountChart($("#preview .chart"), board.describe(start), subscribe, symbol => {
        const id = catalog.symbolId(symbol);
        showSelection(board.pick(id));
    });
};

function closePreview() {
    disposePreview?.();
    disposePreview = null;
    board.close();
    preview.close();
}
preview.oncancel = event => {
    event.preventDefault();
    closePreview();
};
$("#cancel").onclick = closePreview;
$("#report").onclick = () => {
    const id = board.preview;
    closePreview();
    toggleReport(id);
};
$("#confirm").onclick = () => choose(board.preview, true);

function choose(id, confirm = false) {
    const result = confirm ? board.confirm() : board.select(id);
    if (result === "blocked" || result === "closed") return;
    if (result === "full") return announce(fullMessage);
    if (result === "preview") {
        search.close();
        const item = board.describe(id);
        $("#preview-title").textContent = id + "　" + item.name;
        $("#preview-help").textContent = "未確認の銘柄です。銘柄と日足の表示を確認してください。";
        selection.hidden = true;
        showSelection(item);
        preview.showModal();
        disposePreview = mountChart($("#preview .chart"), item, subscribe);
        return;
    }
    if (confirm) closePreview();
    search.close(true);
    update();
    focusTile(id);
    if (result === "added") {
        const extra = [board.ids.length === limit && fullMessage, saveFailed && storageMessage].filter(Boolean);
        announce([id + " を追加しました", ...extra].join("。"));
    }
}

document.addEventListener("keydown", event => {
    if (event.isComposing || event.keyCode === 229 || document.querySelector("dialog[open]")) return;
    if (event.key === "Escape") {
        event.preventDefault();
        if (!search.popup.hidden) {
            search.input.focus();
            search.close();
        } else if (board.expanded) toggle(board.expanded);
    }
    if (event.key === "/" && !event.ctrlKey && !event.metaKey && document.activeElement !== search.input) {
        event.preventDefault();
        search.input.focus();
    }
});

$("#share").onclick = async () => {
    const url = shareUrl(location.href, board.ids);
    try {
        await navigator.clipboard.writeText(url);
        announce("アプリで選択した銘柄の共有URLをコピーしました");
    } catch {
        const input = $("#copy input");
        input.value = url;
        $("#copy").showModal();
        input.select();
    }
};
$("#copy button").onclick = () => $("#copy").close();

const full = $("#fullscreen");
full.onclick = async () => {
    try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
    } catch {
        announce("全画面に切り替えられません。通常表示で操作できます");
    }
};
document.addEventListener("fullscreenchange", () => {
    const on = !!document.fullscreenElement;
    full.replaceChildren(icon(on ? "restore" : "full"), element("span", "", on ? "全画面を終了" : "全画面"));
    full.setAttribute("aria-pressed", String(on));
});

update();
showIssues();
if (!navigator.onLine) networkNotice();
