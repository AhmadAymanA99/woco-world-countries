# World Countries (WoCo) - MERN SaaS Application

[![CI](https://github.com/AhmadAymanA99/woco-world-countries/actions/workflows/ci.yml/badge.svg)](https://github.com/AhmadAymanA99/woco-world-countries/actions/workflows/ci.yml)

A comprehensive web application for exploring countries, tracking travels, and building memories. Built with the MERN stack (MongoDB, Express.js, React, Node.js) and designed to be mobile-responsive.

## Features

### 🌍 Country Exploration
- **Complete Country Database**: Detailed information about countries worldwide
- **Advanced Filtering**: Sort by continent, population, GDP, or alphabetical order
- **Search Functionality**: Find countries by name, capital, or country code
- **Country Quiz**: Ten questions naming the country highlighted on a globe or the country a flag belongs to, for the whole world or one continent, with a best score kept in the browser
- **Globe on the home page**: Spin a globe of every country, turn to a continent, or ask for a surprise; pick a country to see its flag, capital and population
- **Rich Country Details**: 
  - National flags and anthems
  - Geographic location and coordinates
  - Population statistics
  - GDP and economic data
  - Religious demographics
  - Cultural traditions
  - Tourist attractions with photos
  - A small globe showing where the country is

### 🗺️ My World Feature
- **Travel Tracking**: Mark countries as visited with visit dates and duration
- **Travel Globe**: See visited countries (green) and your wishlist (amber) on a globe you can turn (or switch to a flat map); select a country to open its page
- **Trip Planning**: Plan trips with an itinerary, dates and a budget, and see the route drawn on a globe
- **Photo Management**: Upload up to 10 photos per country with captions
- **Travel Memories**: Add notes, cities visited, and activities
- **Rating System**: Rate your travel experiences (1-5 stars)
- **Wishlist**: Save countries you want to visit
- **Travel Statistics**: View your travel stats and achievements

### 📱 Mobile-Responsive Design
- **Responsive Layout**: Optimized for desktop, tablet, and mobile devices
- **Touch-Friendly**: Easy navigation on mobile devices
- **Progressive Web App**: Fast loading and offline capabilities

### 🔐 User Authentication
- **Secure Registration**: User account creation with validation
- **Login System**: sign-in kept in httpOnly cookies (a 15-minute access token and a refresh token), with CSRF protection
- **Profile Management**: Update personal information and travel preferences
- **Protected Routes**: Secure access to user-specific features

## Technology Stack

### Backend
- **Node.js**: Runtime environment
- **Express.js**: Web framework
- **MongoDB**: NoSQL database
- **Mongoose**: ODM for MongoDB
- **JWT**: Authentication tokens
- **Cloudinary**: Image storage and management
- **Multer**: File upload handling
- **bcryptjs**: Password hashing
- **Express Validator**: Input validation
- **Helmet**: Security middleware
- **CORS**: Cross-origin resource sharing

### Frontend
- **React 19** + **Vite**: UI library and build tool
- **React Router**: Client-side routing
- **TanStack Query**: Data fetching and caching
- **Tailwind CSS 4**: Utility-first CSS framework
- **Lucide React**: Icon library
- **React Hot Toast**: Notifications
- **Framer Motion**: Animations
- **React Image Gallery**: Photo galleries
- **Axios**: HTTP client

## Installation & Setup

### Prerequisites
- Node.js 20.19 or newer
- MongoDB (local or cloud instance)
- Cloudinary account (for image storage)

### 1. Clone the Repository
```bash
git clone <repository-url>
cd woco
```

### 2. Install Dependencies
The frontend (Vite + React) and the API (Express) both live in `client/` and share one `package.json`, with two lists:

- `dependencies`: only what the API needs at runtime.
- `devDependencies`: everything for building and testing, including the React app's libraries (Vite bundles them into `client/build`).

```bash
npm run install:client      # same as: cd client && npm install (everything)
```

A test (`client/tests/dependencies.test.js`) fails if a package the API loads is missing from `dependencies`, or if `dependencies` holds anything the API doesn't load.
Requires Node.js 20.19 or newer.

### 3. Environment Configuration
Create a `config.env` file in the repository root:
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/woco
JWT_SECRET=a_long_random_secret          # required: the API refuses to start without it
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret
# Optional: extra origins allowed by CORS, comma separated
CORS_ORIGINS=https://my-preview.example.com
```

Frontend variables (optional) go in `client/.env`:
```env
VITE_API_URL=https://api.example.com     # default: same origin (/api)
VITE_APP_URL=https://woco-world-countries.vercel.app
```

### 4. Database
On first start the API seeds the countries collection automatically when it is empty.
If `MONGODB_URI` is unset or unreachable in local development, the API starts an
in-memory MongoDB instead (data is lost on restart). On Linux distributions that
`mongodb-memory-server` can't detect, set the distro explicitly:
```bash
export MONGOMS_DISTRO=ubuntu-22.04
```

### 5. Start the Application

#### Development (hot reload)
```bash
npm run dev
```
- Frontend: http://localhost:3000 (Vite; `/api` is proxied to the API)
- API: http://localhost:5000

#### Production build
```bash
npm run build   # outputs client/build
npm start       # starts the API
```

To run only the API somewhere (no build, no tests), install just its packages: `cd client && npm ci --omit=dev`. That is about 32 MB instead of about 330 MB.

### 6. Tests and Lint
```bash
npm test        # API tests (supertest + in-memory MongoDB) and page render tests
npm run lint

# Browser tests (Playwright) against the production build
npx playwright install chromium   # once
npm run build && npm run test:e2e
```

The browser tests (`client/e2e/`) start their own API on port 5000 with a throwaway in-memory database (never the one in `config.env`) and serve the build on port 3000, so stop the dev server first. They sign up, plan a trip, mark a visit and a wishlist country, play the quiz, and check the home, countries list, country and Arabic pages; tests tagged `@phone` also run on a phone-sized screen. Any error in the page fails the test.

On a distro mongodb-memory-server doesn't recognise, set `MONGOMS_DISTRO` (for example `ubuntu-22.04`) for the tests.

GitHub Actions (`.github/workflows/ci.yml`) runs lint, the tests and the build on every push to `main` and on pull requests. A second job runs the browser tests against the build; when they fail, the run keeps a report with screenshots and traces (the `playwright-report` artifact). A third job installs only the API's packages (`npm ci --omit=dev`) and checks it starts (`client/scripts/smoke-api.js`). Vercel deploys `main` on its own, without waiting for CI.

### 7. Admin Users
Managing tourist attractions requires the `admin` role. Grant it to an existing account:
```bash
cd client && npm run make-admin -- someone@example.com
# revoke: npm run make-admin -- someone@example.com --revoke
```

### 8. Updating the seed data
A new, empty database is filled from `client/seed.js`. After changing countries through the app (for example attractions on `/admin/attractions`), copy the database's countries back into it, then commit the file:
```bash
cd client && npm run export-seed
```
It only reads the database named by `MONGODB_URI`. Countries keep their ids, which visits, wishlists and collections point at.

Going the other way, `node scripts/sync-attraction-media.js` copies attraction coordinates and photos from `seed.js` into a database that was seeded before they existed. It fills only empty fields, so anything set on `/admin/attractions` stays; it lists the changes and writes them only with `--apply`.

Attraction photos in `seed.js` come from Wikimedia Commons. Each carries a `credit` ("Author, License") and a `sourceUrl` (its Commons page), shown under the photo as the licenses require; keep both when adding such photos.

### Translations
The app's text is in `client/src/locales/{en,ar}/translation.json` and the API's messages in `client/locales/{en,ar}/translation.json`; Arabic country fields come from `client/data/ar/`. `tests/translations.test.js` fails when a key is in one language but not the other, or when the code uses a key that doesn't exist.

## API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login (sets the sign-in cookies)
- `POST /api/auth/refresh` - Renew the sign-in cookies
- `POST /api/auth/logout` - Sign out this device
- `GET /api/auth/me` - Get current user
- `PUT /api/auth/profile` - Update user profile
- `DELETE /api/auth/account` - Delete account and its data

### Countries
- `GET /api/countries` - Get countries (`continent`, `sortBy`, `sortOrder`, `search`, `limit`)
- `GET /api/countries/:id` - Get country by ID
- `GET /api/countries/continent/:continent` - Get countries by continent
- `GET /api/countries/meta/continents` - Get continents list
- `GET /api/countries/search/:query` - Search by name, capital or code (English or Arabic)
- `POST /api/countries/compare` - Compare 2-4 countries

### User Features
- `GET /api/users/visited-countries` - Get user's visited countries
- `POST /api/users/visited-countries` - Add visited country
- `PUT /api/users/visited-countries/:countryId` - Update visit record
- `DELETE /api/users/visited-countries/:countryId` - Remove visited country
- `POST /api/users/visited-countries/:countryId/photos` - Upload photo
- `DELETE /api/users/visited-countries/:countryId/photos/:photoIndex` - Delete photo
- `GET /api/users/wishlist` - Get user's wishlist
- `POST /api/users/wishlist/:countryId` - Add to wishlist
- `DELETE /api/users/wishlist/:countryId` - Remove from wishlist

## Project Structure

```
woco/
├── config.env               # Environment variables (not committed)
├── package.json             # Convenience scripts that delegate to client/
└── client/                  # Vercel root directory
    ├── index.html           # Vite entry
    ├── vite.config.mjs
    ├── src/                 # React app (pages, components, contexts, utils, locales)
    ├── public/              # Static assets
    ├── server.js            # Express API
    ├── api/index.js         # Vercel serverless entry
    ├── routes/              # API routes
    ├── models/              # Mongoose models
    ├── middleware/          # auth (auth, auth.optional, auth.admin), uploads
    ├── utils/               # localization and shared helpers
    ├── locales/, data/      # Server-side translations and Arabic country data
    ├── scripts/             # make-admin, export-seed, prerender, smoke-api
    ├── tests/               # API tests
    └── seed.js              # Country seed data
```

## Features in Detail

### Country Information
Each country includes comprehensive data:
- **Basic Info**: Name, code, continent, capital, currency
- **Geography**: Coordinates, area, borders, coastline, climate
- **Demographics**: Population, density, growth rate, urbanization
- **Economy**: GDP, per capita income, growth rate, economic sectors
- **Culture**: Religions, traditions, languages, national day
- **Tourism**: Tourist attractions with photos and ratings

### My World Dashboard
Personal travel management system:
- **Visit Tracking**: Record when and how long you visited
- **Photo Albums**: Upload and organize travel photos
- **Travel Notes**: Document experiences and memories
- **Rating System**: Rate your travel experiences
- **Statistics**: View travel achievements and stats

### Mobile Optimization
- **Responsive Design**: Adapts to all screen sizes
- **Touch Navigation**: Optimized for mobile interaction
- **Fast Loading**: Optimized images and lazy loading
- **Offline Support**: Basic offline functionality

## Roadmap

Progress so far and the remaining plan are in [docs/ROADMAP.md](docs/ROADMAP.md).

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support, email support@woco.com or create an issue in the repository.

---

**WoCo** - Explore the World, Track Your Journey 🌍✈️
