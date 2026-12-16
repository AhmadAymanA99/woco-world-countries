import { useEffect, useState } from 'react';

// Long lists (all 196 countries) take most of a second to render on a slow
// phone, all in one task. This renders the first `first` items straight
// away and adds the rest `step` at a time when the browser is idle, so the
// page responds while the list fills in. A new list starts over.
//
// A list already shown in full (the same array, from React Query's cache)
// is shown whole at once, so coming Back to it the browser can scroll to
// where you were.
const whenIdle = (fn) => {
    if (typeof window.requestIdleCallback === 'function') {
        const id = window.requestIdleCallback(fn, { timeout: 200 });
        return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(fn, 16);
    return () => clearTimeout(id);
};

const EMPTY = [];
const shownInFull = new WeakSet();
const startCount = (list, first) => (shownInFull.has(list) ? list.length : first);

export default function useProgressiveList(items, { first = 24, step = 36 } = {}) {
    const list = items || EMPTY;
    const [shown, setShown] = useState(() => ({ list, count: startCount(list, first) }));
    // A different list (filter, sort, search): show its first part at once.
    let count = shown.count;
    if (shown.list !== list) {
        count = startCount(list, first);
        setShown({ list, count });
    }
    useEffect(() => {
        if (count >= list.length) {
            if (list.length) shownInFull.add(list);
            return undefined;
        }
        return whenIdle(() => setShown((s) => (s.list === list ? { list, count: s.count + step } : s)));
    }, [list, count, step]);
    return { visible: list.slice(0, count), done: count >= list.length };
}
