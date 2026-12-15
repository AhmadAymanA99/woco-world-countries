import React, { Suspense } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Toaster } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { NetworkStatusProvider } from './contexts/NetworkStatusContext';
import Navbar from './components/Navbar';
import NetworkBanner from './components/NetworkBanner';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import Home from './pages/Home';
import ErrorBoundary from './components/ErrorBoundary';
import lazyWithReload from './utils/lazyWithReload';

// Every page except Home is loaded on demand, so maps, charts and the editor
// are only downloaded when a page that needs them is opened.
const Countries = lazyWithReload(() => import('./pages/Countries'));
const CountryDetail = lazyWithReload(() => import('./pages/CountryDetail'));
const MyWorld = lazyWithReload(() => import('./pages/MyWorld'));
const Login = lazyWithReload(() => import('./pages/Login'));
const Register = lazyWithReload(() => import('./pages/Register'));
const Profile = lazyWithReload(() => import('./pages/Profile'));
const CompareCountries = lazyWithReload(() => import('./pages/CompareCountries'));
const TravelTimeline = lazyWithReload(() => import('./pages/TravelTimeline'));
const Analytics = lazyWithReload(() => import('./pages/Analytics'));
const Stories = lazyWithReload(() => import('./pages/Stories'));
const StoryEditor = lazyWithReload(() => import('./pages/StoryEditor'));
const StoryDetail = lazyWithReload(() => import('./pages/StoryDetail'));
const MyTrips = lazyWithReload(() => import('./pages/MyTrips'));
const TripDetail = lazyWithReload(() => import('./pages/TripDetail'));
const Collections = lazyWithReload(() => import('./pages/Collections'));
const CollectionDetail = lazyWithReload(() => import('./pages/CollectionDetail'));
const Community = lazyWithReload(() => import('./pages/Community'));
const UserProfile = lazyWithReload(() => import('./pages/UserProfile'));
const AdminAttractions = lazyWithReload(() => import('./pages/AdminAttractions'));
const NotFound = lazyWithReload(() => import('./pages/NotFound'));

const PageFallback = () => (
  <div className="flex justify-center py-24" role="status" aria-live="polite">
    <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
  </div>
);

function App() {
  const { i18n } = useTranslation();
  const location = useLocation();

  return (
    <ThemeProvider>
      <NetworkStatusProvider>
      <AuthProvider>
        <div dir={i18n.dir()} className="min-h-screen bg-gray-50 dark:bg-gray-950 dark:text-gray-100">
          <NetworkBanner />
          <Toaster
            position={i18n.dir() === 'rtl' ? 'top-left' : 'top-right'}
            toastOptions={{
              duration: 4000,
              style: {
                background: '#363636',
                color: '#fff',
              },
              success: {
                duration: 3000,
                iconTheme: {
                  primary: '#4ade80',
                  secondary: '#fff',
                },
              },
              error: {
                duration: 5000,
                iconTheme: {
                  primary: '#ef4444',
                  secondary: '#fff',
                },
              },
            }}
          />
          <Navbar />
          <main className="container mx-auto px-4 py-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                <ErrorBoundary key={location.pathname}>
                <Suspense fallback={<PageFallback />}>
                <Routes location={location}>
                  <Route path="/" element={<Home />} />
                  <Route path="/countries" element={<Countries />} />
                  <Route path="/countries/:id" element={<CountryDetail />} />
                  <Route path="/compare" element={<CompareCountries />} />
                  <Route path="/stories" element={<Stories />} />
                  <Route 
                    path="/stories/create" 
                    element={
                      <ProtectedRoute>
                        <StoryEditor />
                      </ProtectedRoute>
                    } 
                  />
                  <Route
                    path="/stories/:id/edit"
                    element={
                      <ProtectedRoute>
                        <StoryEditor />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/stories/:id" element={<StoryDetail />} />
                  <Route path="/collections" element={<Collections />} />
                  <Route path="/collections/:id" element={<CollectionDetail />} />
                  <Route path="/community" element={<Community />} />
                  <Route path="/u/:username" element={<UserProfile />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/register" element={<Register />} />
                  <Route 
                    path="/my-world" 
                    element={
                      <ProtectedRoute>
                        <MyWorld />
                      </ProtectedRoute>
                    } 
                  />
                  <Route 
                    path="/timeline" 
                    element={
                      <ProtectedRoute>
                        <TravelTimeline />
                      </ProtectedRoute>
                    } 
                  />
                  <Route 
                    path="/analytics" 
                    element={
                      <ProtectedRoute>
                        <Analytics />
                      </ProtectedRoute>
                    } 
                  />
                  <Route 
                    path="/trips" 
                    element={
                      <ProtectedRoute>
                        <MyTrips />
                      </ProtectedRoute>
                    } 
                  />
                  <Route
                    path="/trips/:id"
                    element={
                      <ProtectedRoute>
                        <TripDetail />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/attractions"
                    element={
                      <AdminRoute>
                        <AdminAttractions />
                      </AdminRoute>
                    }
                  />
                  <Route 
                    path="/profile" 
                    element={
                      <ProtectedRoute>
                        <Profile />
                      </ProtectedRoute>
                    } 
                  />
                  <Route path="*" element={<NotFound />} />
                </Routes>
                </Suspense>
                </ErrorBoundary>
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </AuthProvider>
      </NetworkStatusProvider>
    </ThemeProvider>
  );
}

export default App;
