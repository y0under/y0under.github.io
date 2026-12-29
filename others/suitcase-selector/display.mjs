function node(tag, text, style) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (style) el.className = style;
    return el;
}

function link(url, text, sponsored = false) {
    const a = node("a", text, sponsored ? "primary offer" : "");
    a.href = url;
    a.target = "_blank";
    a.rel = sponsored ? "sponsored noopener" : "noopener";
    return a;
}

const cm = values => values.map(n => n / 10).join(" × ") + " cm";
const kg = grams => grams / 1000 + " kg";
const ruleLabel = r => r.carrier + "国内線・" + (r.seats === "100-plus" ? "100席以上" : "100席未満");
const limits = r => cm(r.maxEdgesMm) + "、合計" + r.maxSumMm / 10 + " cm以内、身の回り品を含めて" + kg(r.maxCombinedG) + "まで";

export function copyConditions(targetL, wantsCabin, rule) {
    let text = "スーツケースの必要容量は" + targetL + " L以上";
    if (rule) text += "\n" + ruleLabel(rule) + "　" + limits(rule) + "\n" + rule.sourceUrl;
    else if (wantsCabin) text += "\n機内条件は未確認";
    return text;
}

export function ownText(capacity, comparison) {
    const leg = (name, shortage) => name + (shortage ? "の目安まであと" + shortage + " L。" : "の目安を満たします。");
    return "手持ちの" + capacity + " Lは、" + (comparison.status === "fits" ? "往復とも容量の目安を満たします。" :
        leg("行き", comparison.outbound) + leg("帰り", comparison.inbound));
}

function sizeText(size) {
    if (size.status === "unknown") return "外寸未確認。突起を含む3辺の長さが必要です。";
    const sum = "合計" + size.sumMm / 10 + " cm";
    if (size.status === "ok") return "外寸は上限内（" + sum + "）。";
    const labels = ["長辺", "中辺", "短辺", "3辺の合計"];
    const reasons = size.overMm.map((over, i) => over ? labels[i] + "が" + over / 10 + " cm超過" : "");
    return "外寸超過（" + sum + "）。" + reasons.filter(Boolean).join("、") + "。";
}

function weightText(weight) {
    if (weight.status === "over") {
        return "重量超過。入力済みの合計は" + kg(weight.knownG) + "で、" + kg(weight.excessG) + "超過しています。";
    }
    if (weight.status === "ok") return "重量は上限内（合計" + kg(weight.knownG) + "）。";
    return "重量は未確認です。" + (weight.allowanceG == null ? "" :
        "中身と身の回り品に使える重さは合計" + kg(weight.allowanceG) + "までです。");
}

function showChecks(container, size, weight) {
    if (size) container.append(node("p", sizeText(size), size.status));
    if (weight) container.append(node("p", weightText(weight), weight.status));
}

function source(rule) {
    return link(rule.sourceUrl, ruleLabel(rule) + "の規定（" + rule.checkedOn + "確認）");
}

export function renderFlight(container, rule, size, weight) {
    container.replaceChildren();
    if (!rule) {
        container.append(node("strong", "機内条件は未確認"), node("p",
            "対象便と機材を選べない場合や規定の確認期限が過ぎている場合は、運航会社に最新の条件をご確認ください。"));
        return;
    }
    container.append(source(rule), node("p", limits(rule) + "。"));
    if (size || weight) {
        container.append(node("h3", "手持ちのケース"));
        showChecks(container, size, weight);
    }
}

const reasons = {
    waiting: "機内条件は未確認です。運航会社や機材、適用される規定をご確認ください。",
    error: "商品情報を読み込めませんでした。容量の結果と手持ちの比較はご利用いただけます。",
    empty: "現在、カタログに商品が登録されていません。",
    unverified: "期限内に仕様を確認できた商品がありません。",
    too_large: "必要な容量が登録商品の最大容量を超えています。洗濯を取り入れるか、大きな荷物を分けてみてください。",
    capacity: "登録した商品の中に、この容量の範囲に合うものがありません。",
    dimensions: "容量が合う商品は、いずれも外寸が上限を超えています。",
    weight: "容量が合う商品は、いずれも合計重量が上限を超えています。",
    multiple: "容量が合う商品の中に、外寸と重量の両方の条件を満たすものがありません。",
};

export function renderProducts(container, result, request, config) {
    const { targetL, rule, wantsCabin } = request;
    const { cards, reason } = result;
    container.replaceChildren();
    if (cards.some(card => card.url)) {
        container.append(node("p", "Amazon のアソシエイトとして、" + config.affiliate.operatorName +
            "は適格販売により収入を得ています。", "hint"));
    }
    container.append(node("p", "容量の範囲　" + targetL + "〜" + (targetL + config.selection.maxExtraL) + " L", "range"));
    if (reason) {
        container.append(node("p", reasons[reason]));
        if (reason === "waiting") {
            const button = node("button", "容量だけで候補を見る");
            button.type = "button";
            button.id = "capacity-only";
            container.append(button);
        }
        return;
    }

    cards.forEach(({ product, state, size, weight, url }, i) => {
        const card = node("div", "", "model");
        const expanded = state.mode === "expanded";
        const liters = state.capacityL + " L";
        const volume = expanded ? "通常" + product.states[0].capacityL + " L・拡張時" + liters : liters;
        const extra = state.capacityL - targetL;
        const mode = expanded ? "拡張時" : "通常時";
        const why = extra ? mode + "は目安より" + extra + " Lの余裕があります。" : mode + "の容量が帰りの目安と一致します。";
        const name = [product.brand, product.series].filter(Boolean).join(" ");
        const heading = node("h3", product.model + " ");
        heading.append(node("span", volume));
        const measurements = node("p", "", "measurements");
        measurements.append(
            node("span", (expanded ? "拡張時の外寸 " : "外寸 ") + cm(state.outerMm)),
            node("span", "3辺合計 " + state.outerMm.reduce((a, b) => a + b) / 10 + " cm"),
            node("span", "本体 " + kg(product.emptyG)),
        );
        card.append(
            node("p", product.color ? name + " ／ " + product.color : name, "hint"),
            heading,
            node("p", why),
            measurements,
        );
        if (rule) {
            showChecks(card, size, weight);
            card.append(source(rule));
        } else if (wantsCabin) card.append(node("p", "機内条件は未確認", "caution"));
        if (url) {
            const offer = link(url, "", true);
            offer.append(node("span", volume), " ", node("span", "Amazonで見る（広告）"));
            offer.dataset.product = product.id;
            offer.dataset.rank = i + 1;
            card.append(offer);
        }
        card.append(link(product.sourceUrl, "メーカーの仕様（" + product.checkedOn + "確認）"));
        container.append(card);
    });
}
