import { useMemo } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';

/**
 * A list the API sends a page at a time ({ [itemsKey]: [...], page, totalPages, total }),
 * shown with a "Load more" button (see components/LoadMore).
 *
 * `fetchPage({ page, limit })` returns an axios promise. `items` holds every
 * page loaded so far, without repeats: an item added meanwhile pushes older
 * ones onto the next page.
 */
export function usePagedList({ queryKey, fetchPage, itemsKey, pageSize = 20, enabled = true }) {
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetchPage({ page: pageParam, limit: pageSize }).then((r) => r.data),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
    enabled,
  });

  const items = useMemo(() => {
    const seen = new Set();
    return (query.data?.pages ?? [])
      .flatMap((page) => page[itemsKey] ?? [])
      .filter((item) => {
        if (seen.has(item._id)) return false;
        seen.add(item._id);
        return true;
      });
  }, [query.data, itemsKey]);

  return { ...query, items, total: query.data?.pages[0]?.total ?? 0 };
}
