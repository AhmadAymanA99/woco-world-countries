import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldAlert } from 'lucide-react';
import ProtectedRoute from './ProtectedRoute';
import { useAuth } from '../contexts/AuthContext';

/** Signed-in admins only. Others are told the page is for admins (the API refuses them too). */
const AdminOnly = ({ children }) => {
  const { user } = useAuth();
  const { t } = useTranslation();
  if (user?.role === 'admin') return children;
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <ShieldAlert className="mx-auto mb-4 h-12 w-12 text-gray-400" />
      <h1 className="text-3xl text-gray-900 dark:text-white">{t('admin.onlyTitle')}</h1>
      <p className="mt-2 text-gray-600 dark:text-gray-400">{t('admin.onlyDesc')}</p>
      <Link to="/" className="btn-primary mt-6">{t('nav.home')}</Link>
    </div>
  );
};

const AdminRoute = ({ children }) => (
  <ProtectedRoute>
    <AdminOnly>{children}</AdminOnly>
  </ProtectedRoute>
);

export default AdminRoute;
