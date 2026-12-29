import { duration, tripLabel, speedLabel, arrivalInfo } from "./recommend.mjs";

const share = document.getElementById("share");
const save = document.getElementById("save");
const notice = document.getElementById("share-notice");
const copy = document.getElementById("copy");
const preview = document.getElementById("preview");
const canonical = document.querySelector('link[rel="canonical"]').href;
const brand = document.querySelector('meta[property="og:site_name"]').content;
let current;

function lines(ctx, text, width, max) {
    const rows = [""];
    for (const char of text) {
        const i = rows.length - 1;
        if (ctx.measureText(rows[i] + char).width <= width) {
            rows[i] += char;
        } else if (rows.length < max) {
            rows.push(char);
        } else {
            const last = Array.from(rows[i]);
            while (last.length && ctx.measureText(last.join("") + "…").width > width) last.pop();
            rows[i] = last.join("") + "…";
            break;
        }
    }
    return rows;
}

function drawCard(data) {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext("2d");
    const ink = "#122e46";
    const teal = "#00766d";
    function write(text, x, y, size, color = ink, width = 1072) {
        ctx.font = "bold " + size + "px system-ui, 'Hiragino Sans', sans-serif";
        ctx.fillStyle = color;
        ctx.fillText(lines(ctx, text, width, 1)[0], x, y);
    }
    ctx.fillStyle = "#f4fbf9";
    ctx.fillRect(0, 0, 1200, 630);
    ctx.fillStyle = teal;
    ctx.fillRect(0, 0, 1200, 12);
    write("移動時間で選ぶオーディオブック診断", 64, 80, 29, teal);
    write(brand, 870, 80, 28, ink, 266);
    ctx.font = "bold 62px system-ui, 'Hiragino Sans', sans-serif";
    const size = ctx.measureText(data.book.title).width <= 1072 ? 62 : 52;
    ctx.font = "bold " + size + "px system-ui, 'Hiragino Sans', sans-serif";
    const rows = lines(ctx, data.book.title, 1072, 3);
    const top = 220 - (rows.length - 1) * 32;
    rows.forEach((row, i) => write(row, 64, top + i * 64, size));
    write(data.book.author, 64, top + rows.length * 64, 32);
    ctx.fillStyle = ink;
    ctx.fillRect(0, 395, 1200, 235);
    let x = 64;
    for (const [color, share] of data.segments) {
        ctx.fillStyle = color;
        ctx.fillRect(x, 390, share * 1072, 10);
        x += share * 1072;
    }
    for (const end of [64, 1136]) {
        ctx.fillStyle = "white";
        ctx.strokeStyle = teal;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(end, 395, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }
    write(data.condition, 64, 459, 32, "#84ead6");
    write("聴く時間", 64, 515, 25, "white");
    write(data.arrivalLabel, 595, 515, 25, "white");
    write(data.listen, 64, 586, 49, "white", 505);
    write(data.arrival, 595, 586, 49, "#ffcf70", 540);
    return canvas;
}

export function setShareResult(item, q, track) {
    if (current?.url) URL.revokeObjectURL(current.url);
    current = null;
    copy.hidden = preview.hidden = true;
    copy.value = notice.textContent = "";
    preview.removeAttribute("src");
    save.disabled = true;
    if (!item) return;

    const condition = tripLabel(q) + " ・ " + speedLabel(q.speed100);
    const { label: arrivalLabel, value: arrival } = arrivalInfo(item, q);
    const seconds = q.legMin * 60;
    const segments = [["#0a978a", item.used / seconds], ["#97bdde", item.spare / seconds],
        ["#f2b447", q.reserveMin / q.legMin]];
    const data = { book: item.book, condition, listen: duration(item.listen), arrival, arrivalLabel, track, segments };
    data.text = condition + "で選んだのは、" + item.book.author + "『" + item.book.title +
        "』。聴く時間は" + data.listen + "。" + (item.untilArrival ? arrivalLabel + arrival : arrival) +
        "。あなたの移動時間なら？";
    current = data;
    function failed() {
        if (current === data) notice.textContent = "画像を作れませんでした。テキストで共有できます。";
    }
    try {
        drawCard(data).toBlob(blob => {
            if (current !== data) return;
            if (!blob) return failed();
            try {
                data.url = URL.createObjectURL(blob);
                save.disabled = false;
                if (navigator.canShare && typeof File === "function") {
                    const file = new File([blob], "audiobook.png", { type: "image/png" });
                    if (navigator.canShare({ files: [file] })) data.file = file;
                }
            } catch {
                if (!data.url) failed();
            }
        }, "image/png");
    } catch {
        failed();
    }
}

share.addEventListener("click", async () => {
    const data = current;
    if (!data) return;
    data.track("share");
    const payload = { text: data.text, url: canonical };
    if (navigator.share) {
        const options = data.file ? [{ ...payload, files: [data.file] }, payload] : [payload];
        for (const option of options) {
            try {
                await navigator.share(option);
                return;
            } catch (error) {
                if (error.name === "AbortError" || current !== data) return;
            }
        }
    }
    notice.textContent = "以下のテキストをコピーして共有できます。";
    copy.value = data.text + "\n" + canonical;
    copy.hidden = false;
    copy.focus();
    copy.select();
});
copy.addEventListener("copy", () => current?.track("copy"));
save.addEventListener("click", () => {
    if (!current?.url) return;
    current.track("save");
    if (navigator.maxTouchPoints > 0 || matchMedia("(pointer: coarse)").matches ||
        !("download" in document.createElement("a"))) {
        preview.src = current.url;
        preview.hidden = false;
        notice.textContent = "画像を長押しして保存できます。";
        preview.scrollIntoView({ block: "nearest" });
    } else {
        const link = document.createElement("a");
        link.download = "audiobook.png";
        link.href = current.url;
        link.click();
    }
});
