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

export function restore(raw, initial, questions) {
    if (raw === null) return initial;
    const saved = JSON.parse(raw);
    if (saved?.questionVersion !== initial.questionVersion || saved.scoreVersion !== initial.scoreVersion) {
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
    return { ...initial, answers, current, screen, editing };
}
