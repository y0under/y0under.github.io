import { disclosureText } from "./amazon.js";

// Keep the existing landing pages unchanged when advertising is off.
try {
    const response = await fetch(new URL("../data/recommendations.json", import.meta.url));
    if (response.ok) {
        const disclosure = disclosureText((await response.json()).amazon);
        if (disclosure) {
            const footer = document.createElement("footer");
            footer.className = "site-disclosure";
            footer.lang = "ja";
            footer.textContent = disclosure;
            document.body.append(footer);
        }
    }
} catch (error) {
    console.warn("広告の設定を読み込めませんでした。", error);
}
