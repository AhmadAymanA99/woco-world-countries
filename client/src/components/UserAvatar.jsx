import React from 'react';

const SIZES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-12 w-12 text-base',
  lg: 'h-24 w-24 text-3xl',
};

/** Profile picture, or the user's initials when they have none. */
const UserAvatar = ({ user, size = 'md', className = '' }) => {
  const sizeClass = SIZES[size] || SIZES.md;
  if (user?.avatar) {
    return (
      <img
        src={user.avatar}
        alt={user.username || ''}
        className={`${sizeClass} rounded-full object-cover shrink-0 ${className}`}
      />
    );
  }
  const initials = `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase() || '?';
  return (
    <div
      className={`${sizeClass} rounded-full bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 font-semibold flex items-center justify-center shrink-0 ${className}`}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
};

export default UserAvatar;
