import { emptyState, restore } from "./state.js";

// Mirror the most recent reads and writes so a denied write can fall back to this tab.
export function quizStorage(path, getStorage = () => window.localStorage) {
    const keys = {
        full: "language-quiz:" + path,
        quick: "language-quiz:quick:" + path,
        last: "language-quiz:last:" + path,
    };
    const memory = new Map();
    let storage;
    try {
        storage = getStorage();
        for (const [name, key] of Object.entries(keys)) memory.set(name, storage.getItem(key));
        const probe = "language-quiz:probe:" + path;
        if (storage.getItem(probe) === null) {
            storage.setItem(probe, "1");
            storage.removeItem(probe);
        }
    } catch {
        storage = null;
    }

    function read(name) {
        if (storage) {
            try {
                memory.set(name, storage.getItem(keys[name]));
            } catch {
                storage = null;
            }
        }
        return memory.get(name) ?? null;
    }

    function write(name, value) {
        memory.set(name, value);
        if (!storage) return;
        try {
            if (value === null) storage.removeItem(keys[name]);
            else storage.setItem(keys[name], value);
        } catch {
            storage = null;
        }
    }

    return { read, write, keys, get persistent() { return Boolean(storage); } };
}

export function session(storage, name, questions, questionVersion, scoreVersion, quickVersion) {
    const fresh = () => emptyState(questionVersion, scoreVersion, quickVersion);
    let previous;
    const record = {
        name, questions, fresh, state: fresh(),
        // A bad record stays on disk until the user explicitly replaces it.
        refresh() {
            const raw = storage.read(name);
            if (previous === raw) return false;
            previous = raw;
            record.error = "";
            record.revision = "";
            try {
                record.state = restore(raw, fresh(), questions, message => { record.revision = message; });
            } catch {
                record.state = fresh();
                record.error = (name === "quick" ? "簡易版" : "通常版") + "の保存データを復元できませんでした。";
            }
            return true;
        },
        save() {
            if (record.error) throw new Error(record.error);
            previous = JSON.stringify(record.state);
            storage.write(name, previous);
            record.revision = "";
        },
        reset() {
            record.state = fresh();
            record.error = "";
            record.revision = "";
            previous = null;
            storage.write(name, null);
        },
    };
    record.refresh();
    return record;
}
