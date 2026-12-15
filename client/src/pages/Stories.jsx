import React from 'react';
import { Link } from 'react-router-dom';
import { storiesAPI } from '../utils/api';
import Skeleton from '../components/Skeleton';
import { useAuth } from '../contexts/AuthContext';
import { Plus, Heart, MessageCircle, Eye } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { localizeName, formatDate } from '../utils/format';
import { SEO } from '../components/SEO';
import { usePagedList } from '../hooks/usePagedList';
import LoadMore from '../components/LoadMore';

const Stories = () => {
  const { t } = useTranslation();
  const { user } = useAuth();

  const list = usePagedList({ queryKey: ['stories', 'feed'], fetchPage: storiesAPI.getAll, itemsKey: 'stories', pageSize: 12 });
  const { items: stories, isLoading } = list;

  return (
    <div className="space-y-6">
      <SEO
        title={t('seo.storiesTitle')}
        description={t('stories.description')}
        url="/stories"
      />
      <div className="flex flex-wrap items-end justify-between gap-4 pt-4">
        <div>
          <h1 className="mb-3 text-4xl text-gray-900 sm:text-5xl dark:text-white">{t('stories.title')}</h1>
          <p className="max-w-2xl text-lg text-gray-600 dark:text-gray-400">{t('stories.description')}</p>
        </div>
        {user && (
          <Link to="/stories/create" className="btn-primary">
            <Plus className="h-4 w-4" />
            <span>{t('stories.createStory')}</span>
          </Link>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12 dark:bg-gray-700">
          <Skeleton variant="avatar" />
        </div>
      ) : stories.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-gray-600 dark:text-gray-400">{t('stories.noStories')}</p>
        </div>
      ) : (
        <div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {stories.map((story) => (
              <Link
                key={story._id}
                to={`/stories/${story._id}`}
                className="card hover:shadow-lg dark:hover:shadow-gray-900/50 transition-all group"
              >
                {story.coverImage && (
                  <img
                    src={story.coverImage}
                    alt={story.title}
                    className="w-full h-48 object-cover rounded-t-lg mb-4"
                  />
                )}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <img
                      src={story.country?.flag}
                      alt={story.country?.name}
                      className="w-6 h-4 object-cover rounded-sm"
                    />
                    <span className="text-sm text-gray-600 dark:text-gray-400">{localizeName(story.country?.name)}</span>
                  </div>
                  <h3 className="text-xl font-bold text-gray-900 dark:text-gray-100 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
                    {story.title}
                  </h3>
                  {story.excerpt && (
                    <p className="text-gray-600 dark:text-gray-400 line-clamp-3">{story.excerpt}</p>
                  )}
                  <div className="flex items-center justify-between text-sm text-gray-500 dark:text-gray-400 pt-2 border-t">
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-1">
                        <Heart className="h-4 w-4" />
                        <span>{story.likes?.length || 0}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <MessageCircle className="h-4 w-4" />
                        <span>{story.comments?.length || 0}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Eye className="h-4 w-4" />
                        <span>{story.views || 0}</span>
                      </div>
                    </div>
                    <div className="text-xs">
                      {formatDate(story.createdAt)}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
          <LoadMore list={list} />
        </div>
      )}
    </div>
  );
};

export default Stories;

