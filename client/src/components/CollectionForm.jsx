import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

export const COLLECTION_CATEGORIES = [
  'custom', 'islands', 'landlocked', 'coastal', 'mountains', 'deserts', 'cities', 'heritage', 'adventure', 'other',
];

const EMPTY = { name: '', description: '', category: 'custom', visibility: 'public' };

/** Create/edit form for a collection's details (not its countries). */
const CollectionForm = ({ initial, onSubmit, onCancel, submitLabel, isSubmitting }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState(() => ({ ...EMPTY, ...pickFields(initial) }));
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ ...form, name: form.name.trim(), description: form.description.trim() });
      }}
      className="space-y-4"
    >
      <div>
        <label htmlFor="collection-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
          {t('collections.collectionName')}
        </label>
        <input
          id="collection-name"
          type="text"
          required
          maxLength={100}
          value={form.name}
          onChange={set('name')}
          className="input-field"
          placeholder={t('collections.namePlaceholder')}
        />
      </div>
      <div>
        <label htmlFor="collection-description" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
          {t('collections.descriptionLabel')}
        </label>
        <textarea
          id="collection-description"
          maxLength={500}
          value={form.description}
          onChange={set('description')}
          className="input-field"
          rows={3}
        />
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="collection-category" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            {t('collections.categoryLabel')}
          </label>
          <select id="collection-category" value={form.category} onChange={set('category')} className="input-field">
            {COLLECTION_CATEGORIES.map((c) => (
              <option key={c} value={c}>{t(`collections.${c}`)}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="collection-visibility" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            {t('collections.visibilityLabel')}
          </label>
          <select id="collection-visibility" value={form.visibility} onChange={set('visibility')} className="input-field">
            <option value="public">{t('collections.public')}</option>
            <option value="private">{t('collections.private')}</option>
          </select>
        </div>
      </div>
      <div className="flex justify-end gap-3">
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-secondary">{t('collections.cancel')}</button>
        )}
        <button type="submit" className="btn-primary" disabled={isSubmitting || !form.name.trim()}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
};

function pickFields(c) {
  if (!c) return {};
  const out = {};
  for (const k of ['name', 'description', 'category']) if (c[k] != null) out[k] = c[k];
  // "friends" isn't offered in the UI; treat it as private.
  if (c.visibility) out.visibility = c.visibility === 'public' ? 'public' : 'private';
  return out;
}

export default CollectionForm;
