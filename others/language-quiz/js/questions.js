import { action, element } from "./dom.js";
import { answeredCount, nextUnanswered, options } from "./state.js";

function progress(container, title, count, size) {
    const meta = element("div", "meta");
    const remaining = size - count;
    meta.append(element("b", "", title), element("span", "",
        `${count}/${size}問回答済み` + (size === 100 ? `・残り${remaining}問` : "")));
    const bar = element("progress");
    bar.setAttribute("aria-label", "回答の進捗");
    bar.max = size;
    bar.value = count;
    container.append(meta, bar);
}

export function renderQuestions(container, quiz, session, { navigate, pause, backToQuick, onFirstAnswer }) {
    const { state, questions } = session;
    const { current, editing, answers, history } = state;
    const quick = session.name === "quick";
    const answered = q => Object.hasOwn(answers, q.id);
    const count = answeredCount(questions, answers);
    const complete = count === questions.length;
    const review = () => navigate("review");
    const result = () => navigate("result");
    const q = questions[current];

    function item(question, index) {
        const edit = action("", () => navigate("question", index, true), "review-item");
        edit.append(element("span", "", `${index + 1}. ${question.text}`),
            element("b", "", answered(question) ? options.get(answers[question.id]) : "未回答"));
        return edit;
    }

    function renderReview() {
        progress(container, quick ? "簡易版" : "全10章", count, questions.length);
        const controls = element("div", "actions");
        const show = action(quick && complete ? "結果に戻る" : "結果を見る →", result, "primary");
        show.disabled = !complete;
        controls.append(show);
        if (!complete) {
            controls.append(action("未回答の設問へ", () => {
                const next = answered(q) ? nextUnanswered(questions, answers, current) : current;
                navigate("question", next);
            }));
        }
        container.append(element("h1", "", "回答の見直し"),
            element("p", "muted", (quick ? "" : "章を開いて、") + "変更したい設問を選んでください。"), controls);
        if (quick) {
            container.append(...questions.map(item));
            return;
        }
        quiz.chapters.forEach((chapter, i) => {
            const group = element("details");
            const summary = element("summary", "", `第${i + 1}章　${chapter.title}`);
            const items = questions.filter(question => question.chapter === i + 1);
            summary.append(element("span", "", `${items.filter(answered).length} / 10`));
            group.open = i + 1 === q.chapter;
            group.append(summary, ...items.map((question, j) => item(question, i * 10 + j)));
            container.append(group);
        });
    }

    function back() {
        if (editing) return review();
        if (history.length) return navigate("question", history.pop());
        if (state.fromQuick && backToQuick()) return;
        // Legacy saves have no navigation history.
        if (!state.fromQuick && current > 0) return navigate("question", current - 1);
        pause();
    }

    function renderQuestion() {
        const next = nextUnanswered(questions, answers, current);
        const following = questions[next];
        const title = quick ? `簡易版　${current + 1}問目 / 全10問`
            : `第${q.chapter}章　${quiz.chapters[q.chapter - 1].title}`;
        progress(container, title, count, questions.length);
        const heading = element("h1", "question");
        if (!quick && !state.fromQuick) heading.append(element("span", "eyebrow", `第${current + 1}問`));
        heading.append(document.createTextNode(q.text));
        heading.id = "question";
        const choices = element("div", "choices");
        choices.setAttribute("role", "group");
        choices.setAttribute("aria-labelledby", "question");

        function advance() {
            if (!following) return quick ? result() : review();
            history.push(current);
            navigate("question", next);
        }

        function answer(value) {
            const first = !answered(q);
            answers[q.id] = value;
            if (first) {
                onFirstAnswer();
                if (quick && count + 1 === questions.length) return result();
                if (!editing) return advance();
                return review();
            }
            session.save();
            for (const [i, option] of [...options.keys()].entries()) {
                choices.children[i].setAttribute("aria-pressed", option === value);
            }
            document.getElementById("announcement").textContent = `回答を「${options.get(value)}」に変更しました。`;
        }

        for (const [value, label] of options) {
            const button = action(label, () => answer(value), "choice" + (value === null ? " unknown" : ""));
            button.setAttribute("aria-pressed", answers[q.id] === value);
            choices.append(button);
        }
        const note = element("p", "muted", "「わからない」は採点から外れます。");
        if (!quick && !editing && following && following.chapter !== q.chapter) {
            const chapter = following.chapter;
            note.append(element("span", "next-chapter", `次は第${chapter}章「${quiz.chapters[chapter - 1].title}」`));
        }
        const controls = element("div", "actions controls");
        controls.append(action("← 戻る", back, "link"));
        controls.append(action(editing ? "見直しに戻る" : "回答一覧", review, "link"));
        if (quick && editing && complete) {
            controls.append(action("結果に戻る", result));
        } else if (!editing && answered(q)) {
            controls.append(action(following ? "次へ →" : quick ? "結果に戻る" : "見直しへ →", advance));
        }
        container.append(heading);
        if (quiz.hints?.[q.id]) {
            const hint = element("p", "muted", quiz.hints[q.id]);
            hint.id = "hint";
            heading.setAttribute("aria-describedby", hint.id);
            container.append(hint);
        }
        container.append(choices, note, controls);
    }

    if (state.screen === "review") renderReview();
    else renderQuestion();
    container.append(action("中断して開始画面へ", pause, "pause link"));
}
