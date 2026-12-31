import { questionCount } from "./recommend.mjs";

export function blankState(version) {
    return { version, answers: [], index: 0, excluded: [] };
}

export function parseState(raw, { version, byId }) {
    const state = JSON.parse(raw);
    if (state?.version !== version) throw new Error("設問の版が違います");
    const { answers, index, excluded } = state;
    if (!Array.isArray(answers) || answers.length > questionCount ||
        answers.some(a => !Number.isInteger(a) || a < 1 || a > 4) ||
        !Number.isInteger(index) || index < 0 || index > answers.length ||
        !Array.isArray(excluded) || excluded.some(id => !byId.has(id)) ||
        new Set(excluded).size !== excluded.length ||
        (answers.length < questionCount && excluded.length)) {
        throw new Error("保存した回答が不正です");
    }
    return { version, answers, index, excluded };
}

export function storage(quiz, notify) {
    const key = "book-quiz:" + new URL("./", location.href).pathname;
    const unavailable = () => notify("このブラウザでは保存できません。ページを閉じたり更新したりせずにお続けください。");
    return {
        load() {
            let raw;
            try {
                raw = localStorage.getItem(key);
            } catch {
                unavailable();
            }
            if (raw != null) {
                try {
                    return parseState(raw, quiz);
                } catch {
                    notify("以前の回答は、データの破損または設問の変更により読み込めませんでした。最初からお楽しみください。");
                }
            }
            return blankState(quiz.version);
        },
        save(state) {
            try {
                localStorage.setItem(key, JSON.stringify(state));
                notify("");
            } catch {
                unavailable();
            }
        },
        clear() {
            try {
                localStorage.removeItem(key);
                notify("この診断の保存内容を削除しました。");
            } catch {
                notify("このページの回答をリセットしました。ブラウザに残った記録は削除できませんでした。");
            }
            return blankState(quiz.version);
        },
    };
}
