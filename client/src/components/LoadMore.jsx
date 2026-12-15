import { useTranslation } from 'react-i18next';

/** "Load more" under a list from usePagedList; renders nothing once every page is loaded. */
const LoadMore = ({ list }) => {
  const { t } = useTranslation();
  if (!list.hasNextPage) return null;
  return (
    <div className="mt-6 text-center">
      <button type="button" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage} className="btn-outline">
        {list.isFetchingNextPage ? t('common.loadingMore') : t('common.loadMore')}
      </button>
      <p className="mt-2 text-sm text-gray-500 dark:text-gray-400" aria-live="polite">
        {t('common.shownOf', { shown: list.items.length, total: list.total })}
      </p>
    </div>
  );
};

export default LoadMore;
