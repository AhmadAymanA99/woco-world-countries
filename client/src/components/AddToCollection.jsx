import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FolderPlus, Plus } from 'lucide-react';
import { collectionsAPI } from '../utils/api';

/** Menu on a country page for adding/removing the country to/from the user's collections. */
const AddToCollection = ({ country }) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const rootRef = useRef(null);

  const { data: mine = [], isLoading } = useQuery({
    // Every collection in brief (name and country ids), so the count is right.
    queryKey: ['collections', 'summary'],
    queryFn: () => collectionsAPI.getMySummary().then((r) => r.data),
  });

  const contains = (c) => (c.countries || []).some((x) => String(x._id || x) === String(country._id));
  const memberCount = mine.filter(contains).length;

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['collections'] });

  const toggle = useMutation({
    mutationFn: (c) => (contains(c) ? collectionsAPI.removeCountry(c._id, country._id) : collectionsAPI.addCountry(c._id, country._id)),
    onSuccess: (_res, c) => {
      toast.success(contains(c) ? t('collections.removed', { name: country.name }) : t('collections.added', { name: country.name }));
      refresh();
    },
    onError: () => toast.error(t('collections.error')),
  });

  const create = useMutation({
    mutationFn: (name) => collectionsAPI.create({ name, countries: [country._id], visibility: 'public', category: 'custom' }),
    onSuccess: () => {
      toast.success(t('collections.created'));
      setNewName('');
      refresh();
    },
    onError: () => toast.error(t('collections.error')),
  });

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => rootRef.current && !rootRef.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        className={memberCount
          ? 'inline-flex items-center gap-2 rounded-full bg-primary-50 px-4 py-2.5 text-sm font-semibold text-primary-700 ring-1 ring-primary-200 transition-colors hover:bg-primary-100 dark:bg-primary-500/10 dark:text-primary-300 dark:ring-primary-500/30'
          : 'btn-outline'}
      >
        <FolderPlus className="h-4 w-4" />
        <span>{memberCount ? t('collections.inCollections', { count: memberCount }) : t('collections.addToCollection')}</span>
      </button>

      {open && (
        <div className="absolute end-0 mt-2 w-72 z-[1000] rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-lift p-3">
          {isLoading ? (
            <p className="text-sm text-gray-500 dark:text-gray-400 p-2">{t('collections.loading')}</p>
          ) : mine.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400 p-2">{t('collections.noneYet')}</p>
          ) : (
            <ul className="max-h-60 overflow-y-auto">
              {mine.map((c) => (
                <li key={c._id}>
                  <label className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={contains(c)}
                      disabled={toggle.isPending}
                      onChange={() => toggle.mutate(c)}
                      aria-label={(contains(c) ? t('collections.removeFrom', { country: country.name, collection: c.name }) : t('collections.addTo', { country: country.name, collection: c.name }))}
                      className="h-4 w-4 rounded-sm accent-primary-600"
                    />
                    <span className="flex-1 truncate text-gray-900 dark:text-gray-100">{c.name}</span>
                    <span className="text-xs text-gray-400 tabular-nums">{c.countries?.length || 0}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}

          <form
            className="flex gap-2 mt-2 pt-3 border-t border-gray-200 dark:border-gray-700"
            onSubmit={(e) => {
              e.preventDefault();
              if (newName.trim()) create.mutate(newName.trim());
            }}
          >
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={100}
              placeholder={t('collections.newCollectionPlaceholder')}
              aria-label={t('collections.newCollection')}
              className="input-field py-1.5! text-sm"
            />
            <button type="submit" disabled={!newName.trim() || create.isPending} className="btn-primary px-3! py-1.5!" aria-label={t('collections.newCollection')}>
              <Plus className="h-4 w-4" />
            </button>
          </form>
          <Link to="/collections" className="block text-center text-xs text-primary-600 dark:text-primary-400 hover:underline mt-3">
            {t('collections.mine')}
          </Link>
        </div>
      )}
    </div>
  );
};

export default AddToCollection;
