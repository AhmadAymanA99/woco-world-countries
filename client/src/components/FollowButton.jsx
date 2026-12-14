import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { UserPlus, UserCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { socialAPI } from '../utils/api';

/** Follow / unfollow toggle. Anonymous users are sent to the login page. */
const FollowButton = ({ userId, isFollowing, className = '' }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => socialAPI.follow(userId),
    onSuccess: () => {
      // Profile counts, follower lists and suggestions all depend on this.
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      queryClient.invalidateQueries({ queryKey: ['followers'] });
      queryClient.invalidateQueries({ queryKey: ['following'] });
      queryClient.invalidateQueries({ queryKey: ['recommendations'] });
    },
    onError: () => toast.error(t('userProfile.followError')),
  });

  if (!user) {
    return (
      <button type="button" onClick={() => navigate('/login')} className={`btn-primary flex items-center gap-2 ${className}`}>
        <UserPlus className="h-4 w-4" />
        <span>{t('userProfile.follow')}</span>
      </button>
    );
  }

  const Icon = isFollowing ? UserCheck : UserPlus;
  return (
    <button
      type="button"
      onClick={() => mutation.mutate()}
      disabled={mutation.isPending}
      aria-pressed={isFollowing}
      title={isFollowing ? t('userProfile.unfollow') : undefined}
      className={`${isFollowing ? 'btn-outline' : 'btn-primary'} flex items-center gap-2 ${className}`}
    >
      <Icon className="h-4 w-4" />
      <span>{isFollowing ? t('userProfile.followingBtn') : t('userProfile.follow')}</span>
    </button>
  );
};

export default FollowButton;
