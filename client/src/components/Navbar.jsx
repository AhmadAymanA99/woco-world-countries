import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from 'react-i18next';
import { pathFor, LANG_STORAGE_KEY } from '../utils/langPath';
import { 
  Globe, 
  MapPin, 
  User, 
  LogOut, 
  Menu, 
  X,
  Home,
  BarChart3,
  Calendar,
  BookOpen,
  Layers,
  Trophy,
  Target,
  ChevronDown,
  Settings,
  Activity,
  Sun,
  Moon, Landmark } from 'lucide-react';

const Navbar = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isTravelsMenuOpen, setIsTravelsMenuOpen] = useState(false);
  const userMenuRef = useRef(null);
  const travelsMenuRef = useRef(null);

  // Close menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setIsUserMenuOpen(false);
      }
      if (travelsMenuRef.current && !travelsMenuRef.current.contains(event.target)) {
        setIsTravelsMenuOpen(false);
      }
    };

    if (isUserMenuOpen || isTravelsMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isUserMenuOpen, isTravelsMenuOpen]);

  const handleLogout = () => {
    logout();
    navigate('/');
    setIsMenuOpen(false);
    setIsUserMenuOpen(false);
    setIsTravelsMenuOpen(false);
  };

  const isActive = (path) => location.pathname === path;
  const startsWith = (path) => location.pathname.startsWith(path);

  // Each language has its own address (/ar/… for Arabic), so switching opens the same page there.
  const switchLanguage = () => {
    const next = i18n.language === 'ar' ? 'en' : 'ar';
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // storage blocked: the address alone still sets the language
    }
    window.location.assign(pathFor(next, location.pathname) + location.search + location.hash);
  };

  // Main navigation items (public)
  const mainNavItems = [
    { path: '/', label: t('nav.home'), icon: Home },
    { path: '/countries', label: t('nav.countries'), icon: Globe },
    { path: '/compare', label: t('nav.compare'), icon: BarChart3 },
    { path: '/quiz', label: t('nav.quiz'), icon: Target },
    { path: '/stories', label: t('nav.stories'), icon: BookOpen },
    { path: '/collections', label: t('nav.collections'), icon: Layers },
    { path: '/community', label: t('nav.community'), icon: Trophy }
  ];

  // User-specific navigation items
  const userNavItems = user ? [
    { path: '/my-world', label: t('nav.myWorld'), icon: MapPin },
    { path: '/timeline', label: t('nav.timeline'), icon: Calendar },
    { path: '/analytics', label: t('nav.analytics'), icon: Activity },
    { path: '/trips', label: t('nav.trips'), icon: Calendar }
  ] : [];

  const iconBtn = 'inline-flex h-9 w-9 items-center justify-center rounded-full text-gray-600 transition-colors hover:bg-gray-900/5 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white';
  const menuPanel = 'absolute top-full mt-2 overflow-hidden rounded-2xl border border-gray-200 bg-white p-1.5 shadow-lift z-50 dark:border-gray-800 dark:bg-gray-900';
  const menuItem = (active) => `flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors ${
    active ? 'bg-primary-50 text-primary-700 dark:bg-primary-500/10 dark:text-primary-300' : 'text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800'
  }`;
  const pillLink = (active) => `whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-all duration-200 ${
    active
      ? 'bg-white text-gray-900 shadow-xs ring-1 ring-gray-200 dark:bg-gray-800 dark:text-white dark:ring-gray-700'
      : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'
  }`;

  return (
    <nav className="sticky top-0 z-50 border-b border-gray-200/70 bg-gray-50/80 backdrop-blur-xl dark:border-gray-800/80 dark:bg-gray-950/80">
      <div className="container mx-auto px-4">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Logo */}
          <Link to="/" className="flex shrink-0 items-center gap-2.5 transition-opacity hover:opacity-80">
            <img src="/logo.svg" alt={t('nav.logoAlt')} className="h-8 w-8" />
            <span className="hidden font-display text-xl font-semibold tracking-tight text-gray-900 sm:inline dark:text-white">{t('nav.brand')}</span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden items-center gap-0.5 rounded-full bg-gray-900/[0.04] p-1 lg:flex dark:bg-white/[0.06]">
            {mainNavItems.map(({ path, label }) => (
              <Link key={path} to={path} className={pillLink(path === '/' ? isActive(path) : startsWith(path))}>
                {label}
              </Link>
            ))}

            {/* User-specific items in a dropdown if logged in */}
            {user && userNavItems.length > 0 && (
              <div className="relative" ref={travelsMenuRef}>
                <button
                  className={`${pillLink(userNavItems.some((item) => startsWith(item.path)))} inline-flex items-center gap-1`}
                  onClick={() => setIsTravelsMenuOpen(!isTravelsMenuOpen)}
                  aria-expanded={isTravelsMenuOpen}
                >
                  {t('nav.myTravels')}
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${isTravelsMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {isTravelsMenuOpen && (
                  <div className={`${menuPanel} start-0 w-52`}>
                    {userNavItems.map(({ path, label, icon: Icon }) => (
                      <Link key={path} to={path} onClick={() => setIsTravelsMenuOpen(false)} className={menuItem(startsWith(path))}>
                        <Icon className="h-4 w-4 opacity-70" />
                        <span>{label}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Theme, language and user menu */}
          <div className="hidden items-center gap-1 lg:flex" ref={userMenuRef}>
            <button onClick={toggleTheme} className={iconBtn} aria-label={t('nav.toggleTheme')}>
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
            <button
              onClick={switchLanguage}
              className={`${iconBtn} text-xs font-bold`}
              // The name starts with the letters on the button, for people who say what they see.
              aria-label={i18n.language === 'ar' ? `EN: ${t('nav.langEnglish')}` : `ع: ${t('nav.langArabic')}`}
            >
              <span lang={i18n.language === 'ar' ? 'en' : 'ar'}>{i18n.language === 'ar' ? 'EN' : 'ع'}</span>
            </button>

            {user ? (
              <div className="relative ms-1">
                <button
                  onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                  className="flex items-center gap-2 rounded-full p-0.5 pe-2.5 transition-colors hover:bg-gray-900/5 dark:hover:bg-white/10"
                  aria-expanded={isUserMenuOpen}
                >
                  {user.avatar ? (
                    <img src={user.avatar} alt={user.firstName} className="h-8 w-8 rounded-full object-cover ring-2 ring-white dark:ring-gray-900" />
                  ) : (
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-600 text-xs font-semibold text-white">
                      {(user.firstName || user.username || '?').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span className="hidden text-sm font-medium text-gray-800 xl:inline dark:text-gray-200">{user.firstName}</span>
                  <ChevronDown className={`h-3.5 w-3.5 text-gray-500 transition-transform duration-200 dark:text-gray-400 ${isUserMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {isUserMenuOpen && (
                  <div className={`${menuPanel} end-0 w-60`}>
                    <div className="mb-1 border-b border-gray-100 px-3 pb-2.5 pt-1.5 dark:border-gray-800">
                      <p className="font-semibold text-gray-900 dark:text-gray-100">{user.firstName} {user.lastName}</p>
                      <p className="truncate text-sm text-gray-500 dark:text-gray-400">{user.email}</p>
                    </div>
                    {user.username && (
                      <Link to={`/u/${user.username}`} onClick={() => setIsUserMenuOpen(false)} className={menuItem(false)}>
                        <User className="h-4 w-4 opacity-70" />
                        <span>{t('profile.viewPublicProfile', '@' + user.username)}</span>
                      </Link>
                    )}
                    <Link to="/profile" onClick={() => setIsUserMenuOpen(false)} className={menuItem(isActive('/profile'))}>
                      <Settings className="h-4 w-4 opacity-70" />
                      <span>{t('nav.profileSettings')}</span>
                    </Link>
                    {user.role === 'admin' && (
                      <Link to="/admin/attractions" onClick={() => setIsUserMenuOpen(false)} className={menuItem(startsWith('/admin'))}>
                        <Landmark className="h-4 w-4 opacity-70" />
                        <span>{t('nav.manageAttractions')}</span>
                      </Link>
                    )}
                    <button
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-start text-sm text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                    >
                      <LogOut className="h-4 w-4 opacity-70" />
                      <span>{t('nav.logout')}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="ms-1 flex items-center gap-1">
                <Link to="/login" className="rounded-full px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
                  {t('nav.login')}
                </Link>
                <Link to="/register" className="btn-dark py-2">
                  {t('nav.signUp')}
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Menu Button */}
          <button
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className="lg:hidden p-2 rounded-full text-gray-700 dark:text-gray-300 hover:bg-gray-900/5 dark:hover:bg-white/10 transition-colors"
            aria-label={t('nav.toggleMenu')}
          >
            {isMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        {/* Mobile Navigation */}
        {isMenuOpen && (
          <div className="lg:hidden py-4 border-t border-gray-200 dark:border-gray-700 animate-in slide-in-from-top-2 duration-200">
            <div className="flex flex-col space-y-1">
              {/* Main Navigation */}
              <div className="px-2 py-2">
                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider px-3 mb-2">{t('nav.explore')}</p>
                {mainNavItems.map(({ path, label, icon: Icon }) => (
                  <Link
                    key={path}
                    to={path}
                    onClick={() => setIsMenuOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                      isActive(path)
                      ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    <span className="font-medium">{label}</span>
                  </Link>
                ))}
              </div>

              {/* User Navigation */}
              {user && userNavItems.length > 0 && (
                <div className="px-2 py-2 border-t border-gray-200 dark:border-gray-700 mt-2">
                  <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider px-3 mb-2">{t('nav.myAccount')}</p>
                  {userNavItems.map(({ path, label, icon: Icon }) => (
                    <Link
                      key={path}
                      to={path}
                      onClick={() => setIsMenuOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                        startsWith(path)
                          ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
                          : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      <span className="font-medium">{label}</span>
                    </Link>
                  ))}
                  <Link
                    to="/profile"
                    onClick={() => setIsMenuOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                      isActive('/profile')
                        ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
                        : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    <Settings className="h-5 w-5" />
                    <span className="font-medium">{t('nav.profileSettings')}</span>
                  </Link>
                  {user?.role === 'admin' && (
                    <Link
                      to="/admin/attractions"
                      onClick={() => setIsMenuOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                        startsWith('/admin')
                          ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
                          : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                      }`}
                    >
                      <Landmark className="h-5 w-5" />
                      <span className="font-medium">{t('nav.manageAttractions')}</span>
                    </Link>
                  )}
                </div>
              )}
              
              {/* Auth Buttons */}
              {user ? (
                <div className="px-2 py-2 border-t border-gray-200 dark:border-gray-700">
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                  >
                    <LogOut className="h-5 w-5" />
                    <span className="font-medium">{t('nav.logout')}</span>
                  </button>
                </div>
              ) : (
                <div className="px-2 py-2 border-t border-gray-200 dark:border-gray-700 space-y-2">
                  <Link
                    to="/login"
                    onClick={() => setIsMenuOpen(false)}
                    className="block px-3 py-2.5 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors font-medium text-center"
                  >
                    {t('nav.login')}
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setIsMenuOpen(false)}
                    className="block btn-primary text-center"
                  >
                    {t('nav.signUp')}
                  </Link>
                </div>
              )}
              <div className="px-2 py-2 border-t border-gray-200 dark:border-gray-700 space-y-1">
                <button
                  onClick={toggleTheme}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors font-medium text-center text-sm"
                >
                  {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                  <span>{theme === 'dark' ? t('nav.lightMode') : t('nav.darkMode')}</span>
                </button>
                <button
                  onClick={switchLanguage}
                  className="w-full px-3 py-2.5 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors font-medium text-center text-sm"
                >
                  {i18n.language === 'ar' ? t('nav.langEnglish') : t('nav.langArabic')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
