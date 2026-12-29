// Chapter order defines the two editorial groups. Profile order breaks ties.
const GROUP_WEIGHTS = [0.7, 0.3];
const TIE = 1e-9;

export function measure(questions, answers) {
    const axes = {};
    for (const { id, axis, chapter, direction } of questions) {
        const stats = axes[axis] ??= { group: chapter <= 5 ? 0 : 1, sum: 0, count: 0 };
        const value = answers[id];
        if (value == null) continue; // Unknown or unanswered. A neutral answer counts.
        stats.sum += value * direction;
        stats.count++;
    }
    return Object.entries(axes).map(([axis, { group, sum, count }]) => ({
        axis, group, x: count ? sum / (2 * count) : 0, c: count / 5,
    }));
}

// Pick the first profile within tolerance of the exact maximum. This avoids
// a non-transitive sort comparator for chains of near-equal scores.
function best(rows) {
    const max = Math.max(...rows.map(row => row.score));
    return rows.find(row => max - row.score <= TIE);
}

export function diagnose(questions, languages, answers) {
    const axes = measure(questions, answers);
    const totals = [0, 0];
    for (const { group, c, x } of axes) totals[group] += c * Math.abs(x);
    const weight = GROUP_WEIGHTS.reduce((sum, w, i) => sum + (totals[i] ? w : 0), 0);
    if (!weight) {
        return { language: languages[0], score: 0, fallback: true, runner: null, reasons: [] };
    }

    const rows = languages.map(language => {
        const contributions = {};
        let score = 0;
        for (const { axis, group, x, c } of axes) {
            const factor = totals[group] ? GROUP_WEIGHTS[group] / weight / totals[group] : 0;
            const contribution = factor * c * x * (2 * language.profile[axis] - 1);
            contributions[axis] = contribution;
            score += contribution;
        }
        return { language, contributions, score };
    });
    const winner = best(rows);
    const second = best(rows.filter(row => row !== winner));
    const { language, score } = winner;
    const reasons = axes
        .filter(({ x }) => x > 0)
        .map(({ axis }) => ({
            axis, text: language.reasons[axis],
            difference: winner.contributions[axis] - second.contributions[axis],
        }))
        .filter(({ text, difference }) => text && difference > 0)
        .sort((a, b) => b.difference - a.difference)
        .slice(0, 3);
    return {
        language, score, fallback: false, reasons,
        tied: Math.abs(score - second.score) <= TIE,
        runner: score - second.score < 0.05 ? second.language : null,
    };
}
