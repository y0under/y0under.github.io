export const options = new Map([
    [-2, "まったくそう思わない"],
    [-1, "あまりそう思わない"],
    [0, "どちらともいえない"],
    [1, "ややそう思う"],
    [2, "とてもそう思う"],
    [null, "わからない"],
]);

export function emptyState(questionVersion, scoreVersion, quickVersion) {
    const state = {
        questionVersion, scoreVersion, answers: {}, current: 0, screen: "home", editing: false,
        history: [], fromQuick: false, milestone: null,
    };
    if (quickVersion !== undefined) state.quickVersion = quickVersion;
    return state;
}

export function answeredCount(questions, answers) {
    return questions.filter(q => Object.hasOwn(answers, q.id)).length;
}

// The current item is about to be answered. Search the rest, wrapping once.
export function nextUnanswered(questions, answers, current = -1) {
    for (let step = 1; step <= questions.length; step++) {
        const index = (current + step) % questions.length;
        if (index !== current && !Object.hasOwn(answers, questions[index].id)) return index;
    }
    return -1;
}

export function restore(raw, initial, questions, onRevision = () => {}) {
    if (raw === null) return initial;
    const saved = JSON.parse(raw);
    const fromV1 = initial.quickVersion === undefined && saved?.questionVersion === 1 && saved.scoreVersion === 1
        && initial.questionVersion === 2 && initial.scoreVersion === 2;
    if (saved?.quickVersion !== initial.quickVersion ||
        (!fromV1 && (saved?.questionVersion !== initial.questionVersion || saved.scoreVersion !== initial.scoreVersion))) {
        throw new Error("診断が更新されたため、前のバージョンの回答は復元できません。");
    }
    const { answers, current, screen, editing, history = [], fromQuick = false, milestone = null } = saved;
    const ids = new Set(questions.map(q => q.id));
    if (!answers || typeof answers !== "object" || Array.isArray(answers)
        || !Object.entries(answers).every(([id, answer]) => ids.has(id) && options.has(answer))
        || !Number.isInteger(current) || current < 0 || current >= questions.length
        || !Array.isArray(history) || history.length > questions.length
        || !history.every(i => Number.isInteger(i) && i >= 0 && i < questions.length)
        || typeof fromQuick !== "boolean"
        || ![null, "excluded", "result", "continued", "answered", "complete"].includes(milestone)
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
    return { ...initial, answers, current, screen, editing, history, fromQuick, milestone };
}

export function transfer(quick, quickVersion, quickQuestions, quiz, profiles) {
    const initial = emptyState(quiz.version, profiles.version, quickVersion);
    // Validate again at the moment of transfer and copy only the ten known IDs.
    const checked = restore(JSON.stringify(quick), initial, quickQuestions);
    if (checked.screen !== "result" || quickQuestions.length !== 10) throw new Error("簡易版の回答が不足しています");
    const full = emptyState(quiz.version, profiles.version);
    for (const { id } of quickQuestions) full.answers[id] = checked.answers[id];
    full.current = nextUnanswered(quiz.questions, full.answers);
    full.screen = "question";
    full.fromQuick = true;
    return full;
}
