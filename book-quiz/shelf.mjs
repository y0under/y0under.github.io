import { disclosureText, getAmazonUrl } from "../others/language-quiz/js/amazon.js";

export function addOffer(container, book, amazon) {
    const href = getAmazonUrl(book, amazon);
    if (!href) return;
    const offer = document.createElement("div");
    offer.className = "offer";
    const link = document.createElement("a");
    link.href = href;
    link.rel = "sponsored noopener noreferrer";
    link.target = "_blank";
    link.textContent = "PR　Amazon.co.jpで見る";
    const disclosure = document.createElement("p");
    disclosure.textContent = disclosureText(amazon);
    offer.append(link, disclosure);
    container.append(offer);
}

const normalize = text => text.normalize("NFKC").trim().toLowerCase();

export function setupShelf(shelf) {
    const filters = shelf.querySelector(".filters");
    const search = filters.querySelector("input");
    const genre = filters.querySelector("select");
    const ads = shelf.querySelector("#ads");
    const amazon = ads && JSON.parse(ads.textContent);
    const sections = [...shelf.querySelectorAll("[data-genre]")].map(section => {
        const entries = [...section.querySelectorAll("details")].map(details => {
            const product = details.querySelector("script");
            if (product && amazon) addOffer(details, JSON.parse(product.textContent), amazon);
            return { details, text: normalize(details.querySelector("summary").textContent) };
        });
        return { section, entries };
    });

    function filter() {
        const keyword = normalize(search.value);
        let count = 0;
        for (const { section, entries } of sections) {
            const selected = !genre.value || genre.value === section.dataset.genre;
            let visible = 0;
            for (const { details, text } of entries) {
                details.hidden = !selected || !text.includes(keyword);
                if (!details.hidden) visible++;
            }
            section.hidden = visible === 0;
            count += visible;
        }
        filters.querySelector("[role=status]").textContent = count
            ? `${count}冊が見つかりました` : "0冊　条件に合う本がありません";
    }
    search.addEventListener("input", filter);
    genre.addEventListener("change", filter);
    filters.querySelector("button").addEventListener("click", () => {
        search.value = genre.value = "";
        filter();
        search.focus();
    });
    filter();
    filters.hidden = false;
}
