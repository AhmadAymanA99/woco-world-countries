import { describe, it, expect } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import useProgressiveList from './useProgressiveList';

const range = (n, from = 0) => Array.from({ length: n }, (_, i) => from + i);

describe('useProgressiveList', () => {
    it('shows the first part at once and the rest soon after', async () => {
        const items = range(100);
        const { result } = renderHook(() => useProgressiveList(items, { first: 10, step: 30 }));
        expect(result.current.visible).toEqual(range(10));
        expect(result.current.done).toBe(false);
        await waitFor(() => expect(result.current.done).toBe(true));
        expect(result.current.visible).toEqual(items);
    });

    it('shows a short list whole, and nothing while loading', () => {
        const { result, rerender } = renderHook(({ items }) => useProgressiveList(items, { first: 10 }), { initialProps: { items: undefined } });
        expect(result.current.visible).toEqual([]);
        expect(result.current.done).toBe(true);
        rerender({ items: range(5) });
        expect(result.current.visible).toEqual(range(5));
        expect(result.current.done).toBe(true);
    });

    it('starts over with a new list', async () => {
        const first = range(100);
        const { result, rerender } = renderHook(({ items }) => useProgressiveList(items, { first: 10, step: 30 }), { initialProps: { items: first } });
        await waitFor(() => expect(result.current.done).toBe(true));
        const next = range(100, 1000);
        rerender({ items: next });
        expect(result.current.visible).toEqual(range(10, 1000));
        await waitFor(() => expect(result.current.visible).toEqual(next));
    });
});
