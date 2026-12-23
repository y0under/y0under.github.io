export const options = new Map([
    [-2, "まったくそう思わない"],
    [-1, "あまりそう思わない"],
    [0, "どちらともいえない"],
    [1, "ややそう思う"],
    [2, "とてもそう思う"],
    [null, "わからない"],
]);

export function emptyState(questionVersion, scoreVersion) {
    return { questionVersion, scoreVersion, answers: {}, current: 0, screen: "home", editing: false };
}

export function restore(raw, initial, questions, onRevision = () => {}) {
    if (raw === null) return initial;
    const saved = JSON.parse(raw);
    const fromV1 = saved?.questionVersion === 1 && saved.scoreVersion === 1
        && initial.questionVersion === 2 && initial.scoreVersion === 2;
    if (!fromV1 && (saved?.questionVersion !== initial.questionVersion || saved.scoreVersion !== initial.scoreVersion)) {
        throw new Error("診断が更新されたため、前のバージョンの回答は復元できません。");
    }
    const { answers, current, screen, editing } = saved;
    const ids = new Set(questions.map(q => q.id));
    if (!answers || typeof answers !== "object" || Array.isArray(answers)
        || !Object.entries(answers).every(([id, answer]) => ids.has(id) && options.has(answer))
        || !Number.isInteger(current) || current < 0 || current >= questions.length
        || typeof editing !== "boolean" || !["home", "question", "review", "result"].includes(screen)
        || (screen === "result" && Object.keys(answers).length !== questions.length)) {
        throw new Error("保存された回答を復元できませんでした。新しく診断を始められます。");
    }
    // Only the five interop questions changed meaning between versions 1 and 2.
    if (fromV1) {
        const revised = questions.filter(q => q.axis === "interop" && Object.hasOwn(answers, q.id));
        if (revised.length) {
            for (const q of revised) delete answers[q.id];
            onRevision("第86〜90問を更新しました。ほかの回答は引き継ぎました。未回答の設問から再開してください。");
            return {
                ...initial, answers,
                current: questions.findIndex(q => !Object.hasOwn(answers, q.id)),
                screen: screen === "home" ? "home" : "review",
            };
        }
    }
    return { ...initial, answers, current, screen, editing };
}
