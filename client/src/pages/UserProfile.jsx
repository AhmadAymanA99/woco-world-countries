import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { usePagedList } from '../hooks/usePagedList';
import { useTranslation } from 'react-i18next';
import { Lock, MapPin, Link as LinkIcon, CalendarDays, UserX, Pencil, Heart, MessageCircle, Layers } from 'lucide-react';
import { socialAPI, storiesAPI, collectionsAPI } from '../utils/api';
import { formatDateShort, formatDate } from '../utils/format';
import { SEO } from '../components/SEO';
import UserAvatar from '../components/UserAvatar';
import UserListItem from '../components/UserListItem';
import FollowButton from '../components/FollowButton';
import ErrorDisplay from '../components/ErrorDisplay';
import LoadMore from '../components/LoadMore';
import Skeleton from '../components/Skeleton';
import { countryPath } from '../utils/countryPath';

const TABS = ['visited', 'stories', 'collections', 'followers', 'following'];

const EmptyState = ({ children }) => (
  <p className="py-10 text-center text-gray-500 dark:text-gray-400">{children}</p>
);

const ListSkeleton = () => (
  <div className="space-y-3 py-4">
    <Skeleton />
    <Skeleton className="w-2/3" />
    <Skeleton className="w-1/2" />
  </div>
);

/** Show a website link only for http(s) URLs. */
const safeUrl = (url) => (/^https?:\/\//i.test(url || '') ? url : null);

const VisitedTab = ({ visits }) => {
  const { t } = useTranslation();
  if (!visits.length) return <EmptyState>{t('userProfile.noVisited')}</EmptyState>;
  return (
    <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      {visits.map(({ country, visitDate }) => (
        <li key={country._id}>
          <Link
            to={countryPath(country)}
            className="flex items-center gap-3 rounded-lg border border-gray-200 dark:border-gray-700 p-3 hover:border-primary-400 dark:hover:border-primary-500 transition-colors"
          >
            <img src={country.flag} alt="" loading="lazy" className="h-6 w-9 rounded-xs object-cover border shrink-0" />
            <div className="min-w-0">
              <p className="font-medium text-gray-900 dark:text-gray-100 truncate">{country.name}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">{formatDateShort(visitDate)}</p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
};

const StoriesTab = ({ userId }) => {
  const { t } = useTranslation();
  const list = usePagedList({
    queryKey: ['stories', 'feed', { author: userId }],
    fetchPage: (paging) => storiesAPI.getAll({ ...paging, author: userId }),
    itemsKey: 'stories',
  });
  if (list.isLoading) return <ListSkeleton />;
  if (list.isError) return <ErrorDisplay onRetry={list.refetch} />;
  const stories = list.items;
  if (!stories.length) return <EmptyState>{t('userProfile.noStories')}</EmptyState>;
  return (
    <>
      <ul className="divide-y divide-gray-200 dark:divide-gray-700">
        {stories.map((story) => (
          <li key={story._id} className="py-4">
            <Link to={`/stories/${story._id}`} className="group block">
              <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mb-1">
                {story.country?.flag && <img src={story.country.flag} alt="" className="h-4 w-6 rounded-xs object-cover" />}
                <span>{story.country?.name}</span>
                <span aria-hidden="true">·</span>
                <span>{formatDate(story.createdAt)}</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 group-hover:text-primary-600 dark:group-hover:text-primary-400">
                {story.title}
              </h3>
              {story.excerpt && <p className="text-gray-600 dark:text-gray-400 line-clamp-2 mt-1">{story.excerpt}</p>}
              <div className="flex gap-4 mt-2 text-sm text-gray-500 dark:text-gray-400">
                <span className="flex items-center gap-1"><Heart className="h-4 w-4" />{story.likes?.length || 0}</span>
                <span className="flex items-center gap-1"><MessageCircle className="h-4 w-4" />{story.comments?.length || 0}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <LoadMore list={list} />
    </>
  );
};

const CollectionsTab = ({ userId }) => {
  const { t } = useTranslation();
  const list = usePagedList({
    queryKey: ['collections', 'public', { user: userId }],
    fetchPage: (paging) => collectionsAPI.getAll({ ...paging, user: userId }),
    itemsKey: 'collections',
  });
  if (list.isLoading) return <ListSkeleton />;
  if (list.isError) return <ErrorDisplay onRetry={list.refetch} />;
  const collections = list.items;
  if (!collections.length) return <EmptyState>{t('userProfile.noCollections')}</EmptyState>;
  return (
    <>
      <ul className="grid sm:grid-cols-2 gap-4">
        {collections.map((c) => (
          <li key={c._id} className="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <h3 className="font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary-600 dark:text-primary-400" />
              {c.name}
            </h3>
            {c.description && <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">{c.description}</p>}
            <div className="flex flex-wrap gap-1 mt-3">
              {(c.countries || []).slice(0, 12).map((country) => (
                <img key={country._id} src={country.flag} alt={country.name} title={country.name} className="h-4 w-6 rounded-xs object-cover border" />
              ))}
              {c.countries?.length > 12 && (
                <span className="text-xs text-gray-500 dark:text-gray-400">+{c.countries.length - 12}</span>
              )}
            </div>
          </li>
        ))}
      </ul>
      <LoadMore list={list} />
    </>
  );
};

const PeopleTab = ({ userId, kind }) => {
  const { t } = useTranslation();
  const list = usePagedList({
    queryKey: [kind, userId],
    fetchPage: (paging) => (kind === 'followers' ? socialAPI.getFollowers(userId, paging) : socialAPI.getFollowing(userId, paging)),
    itemsKey: 'users',
    pageSize: 30,
  });
  if (list.isLoading) return <ListSkeleton />;
  if (list.isError) return <ErrorDisplay onRetry={list.refetch} />;
  const people = list.items;
  if (!people.length) {
    return <EmptyState>{kind === 'followers' ? t('userProfile.noFollowers') : t('userProfile.noFollowing')}</EmptyState>;
  }
  return (
    <>
      <ul className="divide-y divide-gray-200 dark:divide-gray-700">
        {people.map((person) => (
          <UserListItem key={person._id} user={person} />
        ))}
      </ul>
      <LoadMore list={list} />
    </>
  );
};

const UserProfile = () => {
  const { username } = useParams();
  const { t } = useTranslation();
  const [tab, setTab] = useState('visited');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['profile', username],
    queryFn: () => socialAPI.getProfile(username),
  });

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto card space-y-4">
        <div className="flex items-center gap-4">
          <Skeleton variant="avatar" className="h-24! w-24!" />
          <div className="flex-1 space-y-2">
            <Skeleton variant="title" />
            <Skeleton variant="subtitle" />
          </div>
        </div>
        <Skeleton />
      </div>
    );
  }

  const status = error?.response?.status;

  if (status === 404) {
    return (
      <div className="max-w-md mx-auto text-center py-16">
        <UserX className="h-12 w-12 mx-auto text-gray-400 mb-4" />
        <h1 className="text-3xl text-gray-900 dark:text-white">{t('userProfile.notFound')}</h1>
        <p className="text-gray-600 dark:text-gray-400 mt-2">{t('userProfile.notFoundDesc')}</p>
        <Link to="/community" className="btn-primary inline-block mt-6">{t('nav.community')}</Link>
      </div>
    );
  }

  // Private (or followers-only) profile: show who it is and, where it helps, a follow button.
  if (status === 403 && error.response.data?.profile) {
    const p = error.response.data.profile;
    const name = `${p.firstName} ${p.lastName}`;
    return (
      <div className="max-w-md mx-auto card text-center py-10">
        <SEO title={`${name} (@${p.username})`} url={`/u/${p.username}`} />
        <UserAvatar user={p} size="lg" className="mx-auto mb-4" />
        <h1 className="text-3xl text-gray-900 dark:text-white">{name}</h1>
        <p className="text-gray-500 dark:text-gray-400" dir="ltr">@{p.username}</p>
        <div className="flex items-center justify-center gap-2 mt-6 text-gray-700 dark:text-gray-300">
          <Lock className="h-4 w-4" />
          <span className="font-medium">{t('userProfile.private')}</span>
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          {p.profileVisibility === 'friends' ? t('userProfile.friendsOnly', { name: p.firstName }) : t('userProfile.privateDesc', { name: p.firstName })}
        </p>
        {p.profileVisibility === 'friends' && (
          <FollowButton userId={p._id} isFollowing={p.isFollowing} className="mx-auto mt-6" />
        )}
      </div>
    );
  }

  if (isError) return <ErrorDisplay onRetry={refetch} />;

  const profile = data.data;
  const name = `${profile.firstName} ${profile.lastName}`;
  const website = safeUrl(profile.website);
  const { stats } = profile;
  const tabCounts = {
    visited: stats.visitedCountries,
    stories: stats.stories,
    collections: stats.collections,
    followers: stats.followers,
    following: stats.following,
  };
  const tabLabels = {
    visited: t('userProfile.visited'),
    stories: t('userProfile.stories'),
    collections: t('userProfile.collections'),
    followers: t('userProfile.followers'),
    following: t('userProfile.following'),
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <SEO
        title={`${name} (@${profile.username})`}
        description={profile.bio || t('userProfile.seoDescription', { name, count: stats.visitedCountries })}
        url={`/u/${profile.username}`}
        type="profile"
      />

      <section className="card">
        <div className="flex flex-col sm:flex-row sm:items-start gap-6">
          <UserAvatar user={profile} size="lg" />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-3xl text-gray-900 sm:text-4xl dark:text-white">{name}</h1>
                <p className="text-gray-500 dark:text-gray-400" dir="ltr">@{profile.username}</p>
              </div>
              {profile.isSelf ? (
                <Link to="/profile" className="btn-outline flex items-center gap-2">
                  <Pencil className="h-4 w-4" />
                  <span>{t('userProfile.editProfile')}</span>
                </Link>
              ) : (
                <FollowButton userId={profile._id} isFollowing={profile.isFollowing} />
              )}
            </div>

            {profile.bio && <p className="mt-4 text-gray-700 dark:text-gray-300 whitespace-pre-line">{profile.bio}</p>}

            <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-gray-600 dark:text-gray-400">
              {profile.location && (
                <li className="flex items-center gap-1"><MapPin className="h-4 w-4" />{profile.location}</li>
              )}
              {website && (
                <li className="flex items-center gap-1">
                  <LinkIcon className="h-4 w-4" />
                  <a href={website} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline" dir="ltr">
                    {website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                  </a>
                </li>
              )}
              <li className="flex items-center gap-1">
                <CalendarDays className="h-4 w-4" />
                {t('userProfile.memberSince', { date: formatDateShort(profile.createdAt) })}
              </li>
            </ul>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-gray-200 dark:border-gray-700 pt-6 text-center">
          {[
            ['countries', stats.visitedCountries],
            ['continents', stats.continents],
            ['followers', stats.followers],
            ['following', stats.following],
          ].map(([key, value]) => (
            <div key={key}>
              <dd className="text-2xl font-bold text-gray-900 dark:text-gray-100 tabular-nums">{value}</dd>
              <dt className="text-sm text-gray-500 dark:text-gray-400">{t(`userProfile.${key}`)}</dt>
            </div>
          ))}
        </dl>
      </section>

      <section className="card">
        <div role="tablist" aria-label={name} className="flex gap-1 overflow-x-auto border-b border-gray-200 dark:border-gray-700 -mx-6 px-6 mb-4">
          {TABS.map((key) => (
            <button
              key={key}
              role="tab"
              type="button"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`whitespace-nowrap px-3 py-2 -mb-px border-b-2 text-sm font-medium transition-colors ${
                tab === key
                  ? 'border-primary-600 text-primary-700 dark:border-primary-400 dark:text-primary-300'
                  : 'border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
              }`}
            >
              {tabLabels[key]} <span className="text-gray-400 tabular-nums">{tabCounts[key]}</span>
            </button>
          ))}
        </div>

        <div role="tabpanel">
          {tab === 'visited' && <VisitedTab visits={profile.visitedCountries || []} />}
          {tab === 'stories' && <StoriesTab userId={profile._id} />}
          {tab === 'collections' && <CollectionsTab userId={profile._id} />}
          {tab === 'followers' && <PeopleTab userId={profile._id} kind="followers" />}
          {tab === 'following' && <PeopleTab userId={profile._id} kind="following" />}
        </div>
      </section>
    </div>
  );
};

export default UserProfile;
