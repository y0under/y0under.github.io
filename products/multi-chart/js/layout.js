export const gap = 2;

export function computeLayout(count, width, height) {
    if (!count) return { rows: 0, rowHeight: 0, cells: [] };
    const columns = Math.min(Math.ceil(Math.sqrt(count)), Math.max(1, Math.floor((width + gap) / (300 + gap))));
    const rows = Math.ceil(count / columns);
    const rowHeight = Math.max(210, (height - (rows - 1) * gap) / rows);
    const cells = [];
    if (count === 3 && columns === 2) {
        cells.push(
            { row: 1, column: 1, rowSpan: 2, columnSpan: 6 },
            { row: 1, column: 7, rowSpan: 1, columnSpan: 6 },
            { row: 2, column: 7, rowSpan: 1, columnSpan: 6 }
        );
    } else {
        for (let row = 1; row <= rows; row++) {
            const size = Math.floor(count / rows) + (row <= count % rows ? 1 : 0);
            const columnSpan = 12 / size;
            for (let i = 0; i < size; i++) {
                cells.push({ row, column: 1 + i * columnSpan, rowSpan: 1, columnSpan });
            }
        }
    }
    return { rows, rowHeight, cells };
}

// Only create/remove the difference. Even a DOM move can reload an embedded frame.
export function createGrid(create, setRows) {
    const tiles = new Map();
    let previous = "";
    function update(ids, expanded, width, height) {
        const visible = expanded ? [expanded] : ids;
        const { rows, rowHeight, cells } = computeLayout(visible.length, width, height);
        const key = JSON.stringify([ids, expanded, rowHeight, cells]);
        if (key === previous) return;
        previous = key;
        for (const [id, tile] of tiles) {
            if (!ids.includes(id)) {
                tile.destroy();
                tiles.delete(id);
            }
        }
        setRows(rows, rowHeight);
        for (const id of ids) {
            if (!tiles.has(id)) tiles.set(id, create(id));
            tiles.get(id).position(cells[visible.indexOf(id)], id === expanded);
        }
    }
    return { tiles, update };
}
