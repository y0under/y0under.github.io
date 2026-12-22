export function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

export function action(text, onClick, className = "secondary") {
    const button = element("button", className, text);
    button.addEventListener("click", onClick);
    return button;
}

export function link(text, url) {
    const anchor = element("a", "external", text);
    anchor.href = url;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    return anchor;
}

export function descriptions(entries) {
    const list = element("dl");
    for (const [term, description] of entries) {
        list.append(element("dt", "", term), element("dd", "", description));
    }
    return list;
}
