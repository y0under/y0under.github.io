import { interval } from "./availability.js";

const scriptUrl = "https://widgets.tradingview-widget.com/w/ja/tv-advanced-chart.js";
const tag = "tv-advanced-chart";

// This observes registration of the shared component only. The chart result is private.
export function createLoader({ registry = customElements, document: doc = document,
    schedule = setTimeout, cancel = clearTimeout } = {}) {
    let status = "idle";
    const listeners = new Set();
    function notify(next) {
        status = next;
        for (const listener of listeners) listener(status);
    }
    function start() {
        status = "loading";
        const timer = schedule(() => notify("slow"), 10000);
        registry.whenDefined(tag).then(() => {
            cancel(timer);
            notify("registered");
        });
        const script = doc.createElement("script");
        script.type = "module";
        script.src = scriptUrl;
        script.onerror = () => {
            cancel(timer);
            if (status !== "registered") notify("error");
        };
        doc.head.append(script);
    }
    return function subscribe(listener) {
        if (status === "idle") start();
        listeners.add(listener);
        listener(status);
        return () => listeners.delete(listener);
    };
}

export function mountChart(host, item, subscribe) {
    const widget = document.createElement(tag);
    widget.setAttribute("symbol", item.providerSymbol);
    widget.setAttribute("interval", interval);
    widget.setAttribute("chart-type", "candles");
    widget.setAttribute("theme", "dark");
    // allow-symbol-change is a boolean attribute. Its absence disables it.
    const notice = document.createElement("div");
    notice.className = "load-notice";
    notice.setAttribute("role", "status");
    host.append(widget, notice);
    const unsubscribe = subscribe(status => {
        host.dataset.load = status;
        notice.hidden = status === "registered";
        if (status === "error") {
            notice.textContent = "チャートの読み込みに失敗しました";
            const reload = document.createElement("button");
            reload.textContent = "ページを再読み込み";
            reload.onclick = () => location.reload();
            notice.append(reload);
        } else {
            notice.textContent = status === "slow" ? "読み込みに時間がかかっています" : "チャートを読み込み中…";
        }
    });
    return () => {
        unsubscribe();
        widget.remove();
        notice.remove();
    };
}
