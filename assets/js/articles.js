async function loadArticles() {
    const response = await fetch("index.json");
    if (!response.ok) {
        throw new Error(`Failed to load articles: HTTP ${response.status}`);
    }
    const articles = await response.json();
    const container = document.getElementById("article-list");
    articles.sort((a, b) => b.date.localeCompare(a.date));
    container.replaceChildren(...articles.map(createArticleCard));
    if (articles.length === 0) {
        const status = document.getElementById("article-status");
        status.textContent = "No articles yet.";
        status.hidden = false;
    }
}

function createArticleCard(article) {
    const path = article.url || `${article.slug}/`;
    const card = document.createElement("a");
    card.className = "card";
    card.href = path;

    const image = document.createElement("img");
    image.src = `${path}${article.thumbnail || "thumbnail.webp"}`;
    image.alt = article.imageAlt || "";
    image.loading = "lazy";
    image.addEventListener("error", () => {
        image.src = "../assets/images/placeholder.svg";
    }, { once: true });

    const content = document.createElement("div");
    content.className = "card-content";
    const title = document.createElement("h2");
    title.textContent = article.title;
    const description = document.createElement("p");
    description.textContent = article.description;
    content.append(title, description);
    if (article.date) {
        const date = document.createElement("time");
        date.dateTime = article.date;
        date.textContent = article.date;
        content.append(date);
    }
    card.append(image, content);
    return card;
}

loadArticles().catch(error => {
    console.error(error);
    const status = document.getElementById("article-status");
    status.textContent = window.location.protocol === "file:"
        ? "To load articles, run make test from the project directory."
        : "Unable to load articles. Check articles/index.json and the browser console.";
    status.hidden = false;
});
