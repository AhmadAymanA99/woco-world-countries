import axios from 'axios';
import i18n from '../i18n/config';
import { updateNetworkStatus } from './networkStatus';
import { installSessionHandling } from './session';

axios.defaults.headers.common['Accept-Language'] = i18n.language;
i18n.on('languageChanged', (lng) => {
  axios.defaults.headers.common['Accept-Language'] = lng;
});

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

// Sign-in is by cookie, so the API must be on the app's own site (the default:
// same origin). See src/utils/session.js.
axios.defaults.withCredentials = true;

const getApiUrl = (endpoint) => {
  if (!API_BASE_URL) return `/api${endpoint}`;
  let baseUrl = API_BASE_URL.replace(/\/$/, '');
  if (!baseUrl.endsWith('/api')) {
    baseUrl = `${baseUrl}/api`;
  }
  return `${baseUrl}${endpoint}`;
};

installSessionHandling(axios, getApiUrl('/auth/refresh'));

// Countries API
export const countriesAPI = {
  getAll: (params = {}) => axios.get(getApiUrl('/countries'), { params }),
  getById: (id) => axios.get(getApiUrl(`/countries/${id}`)),
  getByContinent: (continent, params = {}) => 
    axios.get(getApiUrl(`/countries/continent/${continent}`), { params }),
  getContinents: () => axios.get(getApiUrl('/countries/meta/continents')),
  search: (query, limit = 20) => 
    axios.get(getApiUrl(`/countries/search/${query}`), { params: { limit } }),
  compare: (countryIds) => axios.post(getApiUrl('/countries/compare'), { countryIds })
};

// Users API
export const usersAPI = {
  getVisitedCountries: () => axios.get(getApiUrl('/users/visited-countries')),
  addVisitedCountry: (data) => axios.post(getApiUrl('/users/visited-countries'), data),
  updateVisitedCountry: (countryId, data) => 
    axios.put(getApiUrl(`/users/visited-countries/${countryId}`), data),
  removeVisitedCountry: (countryId) => 
    axios.delete(getApiUrl(`/users/visited-countries/${countryId}`)),
  uploadPhoto: (countryId, formData) => 
    axios.post(getApiUrl(`/users/visited-countries/${countryId}/photos`), formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
  deletePhoto: (countryId, photoIndex) => 
    axios.delete(getApiUrl(`/users/visited-countries/${countryId}/photos/${photoIndex}`)),
  getWishlist: () => axios.get(getApiUrl('/users/wishlist')),
  addToWishlist: (countryId) => axios.post(getApiUrl(`/users/wishlist/${countryId}`)),
  removeFromWishlist: (countryId) => axios.delete(getApiUrl(`/users/wishlist/${countryId}`))
};

// Auth API
export const authAPI = {
  login: (credentials) => axios.post(getApiUrl('/auth/login'), credentials),
  register: (userData) => axios.post(getApiUrl('/auth/register'), userData),
  logout: () => axios.post(getApiUrl('/auth/logout'), null, { skipSessionRefresh: true }),
  getMe: () => axios.get(getApiUrl('/auth/me')),
  updateProfile: (profileData) => axios.put(getApiUrl('/auth/profile'), profileData),
  deleteAccount: () => axios.delete(getApiUrl('/auth/account'))
};

// Stories API
export const storiesAPI = {
  getAll: (params = {}) => axios.get(getApiUrl('/stories'), { params }),
  getById: (id) => axios.get(getApiUrl(`/stories/${id}`)),
  create: (data) => axios.post(getApiUrl('/stories'), data),
  update: (id, data) => axios.put(getApiUrl(`/stories/${id}`), data),
  delete: (id) => axios.delete(getApiUrl(`/stories/${id}`)),
  like: (id) => axios.post(getApiUrl(`/stories/${id}/like`)),
  addComment: (id, content) => axios.post(getApiUrl(`/stories/${id}/comments`), { content }),
  deleteComment: (id, commentId) => axios.delete(getApiUrl(`/stories/${id}/comments/${commentId}`))
};

// Trips API
export const tripsAPI = {
  getAll: (params = {}) => axios.get(getApiUrl('/trips'), { params }),
  getById: (id) => axios.get(getApiUrl(`/trips/${id}`)),
  create: (data) => axios.post(getApiUrl('/trips'), data),
  update: (id, data) => axios.put(getApiUrl(`/trips/${id}`), data),
  delete: (id) => axios.delete(getApiUrl(`/trips/${id}`)),
  addCountry: (id, data) => axios.post(getApiUrl(`/trips/${id}/countries`), data),
  updateCountry: (id, stopId, data) => axios.put(getApiUrl(`/trips/${id}/countries/${stopId}`), data),
  removeCountry: (id, stopId) => axios.delete(getApiUrl(`/trips/${id}/countries/${stopId}`))
};

// Collections API
export const collectionsAPI = {
  getAll: (params = {}) => axios.get(getApiUrl('/collections'), { params }),
  getMyCollections: (params = {}) => axios.get(getApiUrl('/collections/my-collections'), { params }),
  getMySummary: () => axios.get(getApiUrl('/collections/my-collections/summary')),
  getById: (id) => axios.get(getApiUrl(`/collections/${id}`)),
  create: (data) => axios.post(getApiUrl('/collections'), data),
  update: (id, data) => axios.put(getApiUrl(`/collections/${id}`), data),
  delete: (id) => axios.delete(getApiUrl(`/collections/${id}`)),
  addCountry: (id, countryId) => axios.post(getApiUrl(`/collections/${id}/countries/${countryId}`)),
  removeCountry: (id, countryId) => axios.delete(getApiUrl(`/collections/${id}/countries/${countryId}`))
};

// Social API
export const socialAPI = {
  getProfile: (username) => axios.get(getApiUrl(`/social/profile/${username}`)),
  follow: (userId) => axios.post(getApiUrl(`/social/follow/${userId}`)),
  checkFollow: (userId) => axios.get(getApiUrl(`/social/follow/${userId}`)),
  getFollowers: (userId, params = {}) => axios.get(getApiUrl(`/social/followers/${userId}`), { params }),
  getFollowing: (userId, params = {}) => axios.get(getApiUrl(`/social/following/${userId}`), { params }),
  getLeaderboard: (type, limit = 10) => axios.get(getApiUrl(`/social/leaderboard/${type}`), { params: { limit } }),
  getRecommendations: (type) => axios.get(getApiUrl(`/social/recommendations/${type}`))
};

// Analytics API
export const analyticsAPI = {
  getStats: () => axios.get(getApiUrl('/analytics/stats')),
  exportData: () => axios.get(getApiUrl('/analytics/export'), { responseType: 'blob' })
};

// Attractions API
export const attractionsAPI = {
  getByCountry: (countryId) => axios.get(getApiUrl(`/attractions/country/${countryId}`)),
  /** Admin: a country's attractions as stored, untranslated. */
  getForAdmin: (countryId) => axios.get(getApiUrl(`/attractions/admin/country/${countryId}`)),
  add: (countryId, data) => axios.post(getApiUrl(`/attractions/country/${countryId}`), data),
  update: (countryId, attractionId, data) =>
    axios.put(getApiUrl(`/attractions/country/${countryId}/attractions/${attractionId}`), data),
  delete: (countryId, attractionId) =>
    axios.delete(getApiUrl(`/attractions/country/${countryId}/attractions/${attractionId}`)),
  /** `image` is a File (uploaded) or an https address. */
  addImage: (countryId, attractionId, image, caption = '') => {
    const url = getApiUrl(`/attractions/country/${countryId}/attractions/${attractionId}/images`);
    if (typeof image === 'string') return axios.post(url, { url: image, caption });
    const form = new FormData();
    form.append('image', image);
    form.append('caption', caption);
    return axios.post(url, form, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  removeImage: (countryId, attractionId, imageId) =>
    axios.delete(getApiUrl(`/attractions/country/${countryId}/attractions/${attractionId}/images/${imageId}`)),
};

// Track backend health via axios interceptors
axios.interceptors.response.use(
  (response) => {
    updateNetworkStatus({ isBackendOnline: true });
    return response;
  },
  (error) => {
    if (!error.response) {
      updateNetworkStatus({ isBackendOnline: false });
    } else {
      updateNetworkStatus({ isBackendOnline: true });
    }
    return Promise.reject(error);
  }
);

export default axios;
