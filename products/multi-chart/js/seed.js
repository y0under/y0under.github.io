// The small, curated list also works when the generated catalogue cannot be read.
export const seedDate = "2026-12-17";
const currency = {
    NASDAQ: "USD", NYSE: "USD", TSX: "CAD", XETR: "EUR",
    ASX: "AUD", SSE: "CNY", SZSE: "CNY", TSE: "JPY"
};

export const seed = [
    ["NASDAQ:NVDA", "NVIDIA", "エヌビディア", "エヌヴィディア"],
    ["NASDAQ:RMBS", "Rambus", "ランバス"],
    ["NASDAQ:AAPL", "Apple", "アップル"],
    ["NASDAQ:MSFT", "Microsoft", "マイクロソフト"],
    ["NASDAQ:AMZN", "Amazon.com", "アマゾン"],
    ["NASDAQ:GOOGL", "Alphabet", "アルファベット", "グーグル", "Google"],
    ["NASDAQ:META", "Meta Platforms", "メタ", "Facebook", "フェイスブック"],
    ["NASDAQ:AMD", "Advanced Micro Devices", "アドバンスト・マイクロ・デバイセズ"],
    ["NASDAQ:TSLA", "Tesla", "テスラ"],
    ["NASDAQ:AVGO", "Broadcom", "ブロードコム"],
    ["NASDAQ:INTC", "Intel", "インテル"],
    ["NASDAQ:QCOM", "Qualcomm", "クアルコム"],
    ["NASDAQ:NFLX", "Netflix", "ネットフリックス"],
    ["NASDAQ:MCHP", "Microchip Technology", "マイクロチップ・テクノロジー"],
    ["NASDAQ:SHOP", "Shopify", "ショッピファイ", "ショピファイ"],
    ["NYSE:FCX", "Freeport-McMoRan", "フリーポート", "フリーポート・マクモラン"],
    ["NYSE:KO", "Coca-Cola", "コカ・コーラ", "コカコーラ"],
    ["NYSE:TM", "トヨタ自動車", "トヨタ", "Toyota", "Toyota Motor"],
    ["TSX:SHOP", "Shopify", "ショッピファイ", "ショピファイ"],
    ["TSX:RY", "Royal Bank of Canada", "ロイヤル・バンク・オブ・カナダ", "カナダロイヤル銀行"],
    ["XETR:SAP", "SAP", "エスエイピー", "エスエーピー"],
    ["ASX:BHP", "BHP Group", "ビーエイチピー", "ビー・エイチ・ピー"],
    ["SSE:600519", "貴州茅台酒", "贵州茅台", "Kweichow Moutai", "マオタイ"],
    ["SZSE:000001", "平安銀行", "平安银行", "Ping An Bank", "ピンアン"],
    ["TSE:7203", "トヨタ自動車", "トヨタ", "Toyota", "Toyota Motor"],
    ["TSE:6758", "ソニーグループ", "ソニー", "Sony", "Sony Group"],
    ["TSE:285A", "キオクシアHD", "キオクシア", "キオクシアホールディングス", "Kioxia"],
    ["TSE:7974", "任天堂", "ニンテンドー", "Nintendo"],
    ["TSE:9432", "NTT", "日本電信電話", "エヌティティ"],
    ["TSE:9501", "東京電力HD", "東京電力", "東電", "TEPCO"],
    ["TSE:7211", "三菱自動車", "三菱自動車工業", "Mitsubishi Motors"],
    ["TSE:9984", "ソフトバンクグループ", "ソフトバンク", "SoftBank Group"]
].map(([id, name, ...aliases]) => {
    const [marketId, ticker] = id.split(":");
    return {
        id, marketId, ticker, name, aliases,
        assetType: id === "NYSE:TM" ? "adr" : "stock",
        currency: currency[marketId],
        providerSymbol: id,
        externalUrl: `https://www.tradingview.com/symbols/${marketId}-${ticker}/`
    };
});

// Last known good snapshot of data/availability.json.
export const fallbackEvidence = [
    {
        "provider": "tradingview-advanced-chart",
        "interval": "1D",
        "checkedAt": "2026-12-17",
        "method": "official-preview",
        "verified": [
            "NASDAQ:NVDA",
            "NYSE:FCX",
            "NASDAQ:RMBS",
            "NASDAQ:SHOP",
            "NYSE:TM",
            "TSX:SHOP",
            "TSX:RY",
            "XETR:SAP",
            "ASX:BHP",
            "SSE:600519",
            "SZSE:000001"
        ],
        "restricted": [
            "TSE:7203",
            "TSE:6758",
            "TSE:285A"
        ]
    },
    {
        "provider": "tradingview-advanced-chart",
        "interval": "1D",
        "checkedAt": "2026-12-17",
        "method": "local-widget",
        "verified": ["NASDAQ:ANT"]
    }
];
