export async function addOffer(container, book, amazon) {
    if (!amazon?.enabled || !book.asin) return;
    // A missing optional integration must not prevent reading or taking the quiz.
    const ads = await import("../others/language-quiz/js/amazon.js").catch(() => null);
    if (!ads) return;
    const { disclosureText, getAmazonUrl } = ads;
    const href = getAmazonUrl(book, amazon);
    if (!href) return;
    const link = document.createElement("a");
    link.className = "primary offer";
    link.href = href;
    link.rel = "sponsored noopener";
    link.referrerPolicy = "origin";
    link.target = "_blank";
    link.textContent = "Amazonで見る";
    link.setAttribute("aria-label", `Amazonで見る（『${book.title}』、新しいタブ）`);
    const actions = container.querySelector(".book-actions");
    if (actions) actions.prepend(link);
    else container.append(link);
    const label = document.createElement("span");
    label.textContent = "PR";
    const disclosure = document.createElement("p");
    disclosure.className = "disclosure";
    disclosure.append(label, " ", disclosureText(amazon));
    container.append(disclosure);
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
            const title = details.querySelector("[itemprop=name]").textContent;
            if (details.dataset.asin && amazon) addOffer(details, { ...details.dataset, title }, amazon);
            const author = normalize(details.querySelector(".author").textContent);
            return { details, title: normalize(title), author };
        });
        return { section, entries };
    });

    function filter() {
        const keyword = normalize(search.value);
        let count = 0;
        for (const { section, entries } of sections) {
            const selected = !genre.value || genre.value === section.dataset.genre;
            let visible = 0;
            for (const { details, title, author } of entries) {
                details.hidden = !selected || !(title.includes(keyword) || author.includes(keyword));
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
