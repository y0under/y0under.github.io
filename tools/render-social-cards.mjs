// Render the local HTML cards once. GitHub Pages serves the committed PNGs.
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const { chromium } = await import(process.argv[2] ? pathToFileURL(process.argv[2]) : "playwright-core");
const destination = new URL("../assets/images/social/", import.meta.url);
const cards = [
    {
        name: "technical-notes", brand: "y0under.github.io",
        title: "Technical<br>Notes", subtitle: "プログラミングの技術記事とWebツール",
    },
    {
        name: "language-quiz", brand: "Technical Notes",
        title: "プログラミング<br>言語診断", subtitle: "簡易版 10問 ・ 通常版 100問",
        artwork: "../others/language-quiz/desk.svg",
    },
    {
        name: "audiobook-quiz", brand: "Technical Notes",
        title: "移動時間で選ぶ<br>オーディオブック<br>診断", subtitle: "通勤・通学・新幹線で聴ける作品",
        artwork: "../others/audiobook-quiz/train.svg",
    },
    {
        name: "suitcase-selector", brand: "Technical Notes",
        title: "スーツケースは<br>何リットル？", subtitle: "泊数・季節・お土産から容量を計算",
        artwork: "../others/suitcase-selector/travel.svg",
    },
    {
        name: "multi-chart", brand: "Technical Notes",
        title: "株価チャートを<br>並べて比較", subtitle: "Multi-Stock Charts ・ 最大16銘柄",
        artwork: "../products/multi-chart/cover.svg",
    },
];

const styles = `
    body { --accent: #007e74; margin: 0; background: #f6fbfa; color: #122e46;
        font: 600 28px system-ui, "Hiragino Sans", sans-serif; }
    .multi-chart { --accent: #54dec1; background: #101620; color: #f6fbfa; }
    main { height: 630px; display: flex; align-items: center; padding: 0 64px; }
    header { display: flex; align-items: center; gap: 16px; }
    header b { font: bold 26px/54px monospace; width: 60px; text-align: center;
        background: var(--accent); color: #fff; border-radius: 12px; }
    .multi-chart header b { color: #101620; }
    h1 { margin: 54px 0 32px; font-size: 66px; letter-spacing: -.04em; line-height: 1.35; }
    .technical-notes h1 { font-size: 106px; line-height: .98; }
    strong { color: var(--accent); }
    aside { position: absolute; right: 0; height: 100%; width: 48%; display: grid; place-items: center;
        background: radial-gradient(#c8e1dd 1.6px, transparent 1.9px) 0 0 / 21px 21px;
        mask-image: linear-gradient(to right, transparent, black 12%); }
    .multi-chart aside { background: none; mask-image: none; }
    img { width: 100%; }
    pre { margin: 0; background: #122e46; color: #fff; border-radius: 22px;
        padding: 30px 44px 50px; box-shadow: 12px 15px #a2e5d7; font: 600 30px/1.6 monospace; }
    pre b { color: #54dec1; }
    pre span { color: #ffcf70; }
`;

async function render(card, page) {
    const illustration = card.artwork
        ? `<img src="data:image/svg+xml;base64,${await readFile(new URL(card.artwork, import.meta.url), "base64")}">`
        : `<pre><b>● ● ●</b>

<b>const</b> notes = [
  <span>"Articles"</span>,
  <span>"Products"</span>,
  <span>"Others"</span>
]</pre>`;
    await page.setContent(`<!doctype html><html lang="ja"><style>${styles}</style>
        <body class="${card.name}"><main><div><header><b>&lt;/&gt;</b>${card.brand}</header>
        <h1>${card.title}</h1><strong>${card.subtitle}</strong></div>
        <aside>${illustration}</aside></main></body></html>`);
    await page.screenshot({ path: fileURLToPath(new URL(card.name + ".png", destination)) });
}

await mkdir(destination, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, offline: true });
    for (const card of cards) {
        if (!process.argv[3] || process.argv[3] === card.name) await render(card, page);
    }
} finally {
    await browser.close();
}
