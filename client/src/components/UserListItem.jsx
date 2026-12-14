import React from 'react';
import { Link } from 'react-router-dom';
import UserAvatar from './UserAvatar';

/** One traveller in a list: avatar, name and @username linking to their profile, plus optional trailing content. */
const UserListItem = ({ user, rank, children }) => {
  if (!user) return null;
  return (
    <li className="flex items-center gap-3 py-3">
      {rank != null && (
        <span className="w-6 text-center font-semibold text-gray-500 dark:text-gray-400 tabular-nums">{rank}</span>
      )}
      <Link to={`/u/${user.username}`} className="flex items-center gap-3 min-w-0 flex-1 group">
        <UserAvatar user={user} size="sm" />
        <div className="min-w-0">
          <p className="font-medium text-gray-900 dark:text-gray-100 truncate group-hover:text-primary-600 dark:group-hover:text-primary-400">
            {user.firstName} {user.lastName}
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400 truncate" dir="ltr">@{user.username}</p>
        </div>
      </Link>
      {children && <div className="shrink-0 text-sm text-gray-600 dark:text-gray-400">{children}</div>}
    </li>
  );
};

export default UserListItem;
