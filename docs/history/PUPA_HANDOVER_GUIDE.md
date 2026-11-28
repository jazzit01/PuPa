# PuPa Project Handover Guide

This document explains the current app in simple language.

It is written for:

- a new developer taking over the project
- a buyer who wants to understand what has already been built
- a founder who needs a clear summary of the product and codebase

This guide is based on the current code in the `frontend` and `backend` folders. It is more up to date than the older sprint notes in `PROJECT_CONTEXT.md`.

## 1. What this app is

PuPa is a hyper-local social app for students and nearby student-facing businesses in Pune.

The main idea is:

- students can post text, photos, and tagged locations
- users can discover people, topics, colleges, and business accounts
- the app highlights what is trending nearby
- businesses can create partner accounts and appear as verified/promoted accounts

In simple words, it is a mix of:

- student social feed
- local discovery app
- lightweight campus community platform
- hotspot map for real-time local activity

## 2. What is already working

The current app is not just a prototype screen set. It has a working frontend, backend, database models, and connected user flows.

Main working areas:

- signup and login
- session restore after app restart
- forgot password reset
- normal user and partner/business signup
- home feed with ranking logic
- create post with text, image, and location
- likes, comments, replies, reposts ("shoutouts"), and saved posts
- explore page with search, suggested users, trending topics, and recommended businesses
- topic follow and topic feed
- profile pages, follow/unfollow, followers/following lists
- privacy settings and message request settings
- inbox and 1-to-1 chat
- live chat updates through WebSocket, with polling fallback
- notifications for social actions
- hotspot map based on recent location-tagged posts

## 3. Tech stack

### Frontend

- React Native
- Expo
- TypeScript
- React Navigation
- Axios
- `react-native-maps`
- Expo Image Picker
- Expo Location

### Backend

- FastAPI
- SQLAlchemy
- Pydantic
- PostgreSQL
- JWT authentication
- Passlib / bcrypt for password hashing

### Storage

- PostgreSQL stores users, posts, follows, comments, chat, settings, notifications, and related data
- uploaded images are stored locally in `backend/uploads`

## 4. High-level architecture

The app is split into two main parts:

- `frontend/` = mobile app
- `backend/` = API server and database layer

Basic flow:

1. User uses the mobile app.
2. The app sends API requests to the FastAPI backend.
3. The backend validates the JWT token.
4. The backend reads/writes PostgreSQL data using SQLAlchemy.
5. The backend returns JSON data to the app.
6. Chat also uses a WebSocket endpoint for live updates.

## 5. Important folders

### Root folder

- `frontend/` - mobile app
- `backend/` - API server and DB logic
- `PROJECT_CONTEXT.md` - older project notes, partly outdated
- `USER_JOURNEY_AUDIT.md` - useful product audit, but not fully current in every detail
- `PROJECT_HANDOVER_GUIDE.md` - this document

### Frontend folder

- `App.tsx` - app entry point, auth stack vs main app stack
- `src/navigation/TabNavigator.tsx` - bottom tabs
- `src/context/AuthContext.tsx` - login state and stored session
- `src/context/UnreadContext.tsx` - unread chat and notification badge counts
- `src/screens/` - all screens
- `src/components/` - shared UI pieces like posts and trending pill
- `src/config.ts` - API base URL and WebSocket URL

### Backend folder

- `main.py` - FastAPI startup, CORS, router registration, uploads mount
- `config.py` - env loading and app settings
- `database.py` - SQLAlchemy engine and DB session
- `models.py` - database tables
- `routers/` - API route groups
- `schemas/` - request/response models
- `uploads/` - local image storage
- `.env.example` - backend environment variable template

## 6. Main frontend screens

### Auth flow

- `LoginScreen.tsx` - login with username or email
- `SignupScreen.tsx` - personal or partner signup
- `SelectPlanScreen.tsx` - partner plan selection screen
- `ForgotPasswordScreen.tsx` - direct password reset using email + new password

### Main app tabs

- `HomeScreen.tsx` - ranked feed
- `ExploreScreen.tsx` - search, discovery, topics, suggested people, business discovery
- `CreatePostScreen.tsx` - create text/image/location posts
- `HotspotScreen.tsx` - live hotspot map
- `ProfileScreen.tsx` - user profile, posts, saved posts, profile actions

### Other important screens

- `PostDetailsScreen.tsx` - post view with comments and replies
- `InboxScreen.tsx` - chat thread list
- `ChatScreen.tsx` - conversation screen
- `NotificationsScreen.tsx` - activity and alerts
- `SettingsScreen.tsx` - privacy, password change, account deletion
- `EditProfileScreen.tsx` - profile update flow
- `TopicFeedScreen.tsx` - posts for a followed topic
- `HotspotAreaScreen.tsx` - posts from a selected hotspot area
- `FollowListScreen.tsx` - followers and following lists

## 7. Main backend routers

### `routers/auth.py`

Handles:

- signup
- login/token creation
- username availability check
- forgot password reset

Important note:

- login accepts both username and email
- forgot password is a direct reset flow and does not use OTP or email verification

### `routers/users.py`

Handles:

- profile data
- follow/unfollow
- followers/following lists
- discovery overview
- discovery search
- topic catalog and topic follow
- profile settings
- password change
- account deletion

Important note:

- private profile logic is already implemented
- message permission rules are based on user settings and relationship

### `routers/posts.py`

Handles:

- image upload
- create post
- feed
- saved posts
- popular posts
- explore discovery posts
- trending data
- hotspots
- topic posts
- like/praise
- save/unsave
- comment and reply
- repost/shoutout
- post deletion

Important note:

- the feed ranking is more advanced than a simple newest-first feed
- business and verified accounts are intentionally boosted in some areas

### `routers/chat.py`

Handles:

- unread chat count
- inbox list
- send message
- get conversation
- react to message
- delete message
- delete conversation
- WebSocket connection for live chat events

Important note:

- the frontend still uses polling as a fallback if the WebSocket is not live

### `routers/notifications.py`

Handles:

- unread notification count
- mark one notification read
- mark all notifications read
- fetch notifications list

## 8. Database models in simple language

Main tables:

- `User` - account info, profile info, type, location, plan, verification flags
- `Post` - text/image/location posts, including repost references
- `Like` - post likes
- `Comment` - post comments and replies
- `CommentLike` - likes on comments
- `Follow` - follower relationships
- `TopicFollow` - followed hashtags/topics
- `UserSettings` - privacy and messaging settings
- `Message` - chat messages
- `MessageReaction` - one reaction per message
- `Notification` - likes, comments, follows
- `SavedPost` - bookmarked posts

Business-specific fields already exist inside the user model:

- `user_type`
- `partner_details`
- `selected_plan`
- `is_verified_partner`

## 9. Core product logic

### Feed ranking

The home feed is not only sorted by newest posts.

It considers things like:

- whether the user follows the post owner
- same college relevance
- partner/business weighting
- verified or paid account weighting
- image/location presence
- followed topics in hashtags
- likes, comments, and shoutouts
- post freshness

This means the feed is already closer to a product feed than a raw social timeline.

### Explore logic

Explore combines several things:

- suggested student accounts
- recommended businesses
- trending topics
- topic catalog
- trending discovery posts
- latest discovery posts
- universal search across people, topics, colleges, and businesses

### Hotspot logic

Hotspots are built from posts in the last 60 minutes that include a location.

Each hotspot groups posts by location name and scores them using:

- number of posts
- likes
- comments
- shoutouts

This is one of the app's strongest differentiators for selling the product.

### Profile and privacy logic

The app supports:

- public profiles
- private profiles
- follower-only full profile access
- optional hiding of college name
- message request restrictions

### Chat logic

Chat supports:

- 1-to-1 conversations
- unread tracking
- replies
- emoji reactions
- delete-for-me behavior
- live updates through WebSocket events
- fallback refresh behavior when socket connection is not active

## 10. Current business/partner model

The app supports two broad account types:

- normal student accounts
- partner/business accounts

Partner-related behavior already exists in the code:

- partner signup flow
- optional location/address capture
- plan selection UI
- special profile indicators
- extra feed/discovery weight
- verified/paid account visual treatment

Important business note:

- the plan selection screen is currently UI-only
- there is no real payment gateway integration yet
- `selected_plan` is stored, but the app does not actually charge money

## 11. How to run the project locally

### Backend

1. Go to `backend/`
2. Create a `.env` file using `.env.example`
3. Add a valid PostgreSQL connection string and secret key
4. Install Python dependencies
5. Run the FastAPI server

Typical commands:

```powershell
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn main:app --reload
```

### Frontend

1. Go to `frontend/`
2. Install Node dependencies
3. Start Expo

Typical commands:

```powershell
cd frontend
npm install
npx expo start
```

### Important frontend connection note

The frontend tries to detect the API host automatically in Expo, but it also has a hardcoded fallback IP in `src/config.ts`.

That means:

- local testing may fail on another machine if the fallback IP is wrong
- this should be changed before handover or production deployment

## 12. Environment and configuration

Backend environment variables currently expected:

- `DATABASE_URL`
- `SECRET_KEY`
- `JWT_ALGORITHM`
- `ACCESS_TOKEN_EXPIRE_MINUTES`
- `CORS_ORIGINS`

Current backend setup behavior:

- tables are auto-created on app startup using SQLAlchemy metadata
- uploads folder is auto-created if missing
- a default image is auto-created if missing

## 13. What is production-ready vs what is MVP-level

### Strong parts

- full mobile flow is connected
- backend routes are already organized cleanly by domain
- core social features are working
- hotspot idea is implemented, not just mocked
- privacy settings exist
- discovery logic exists
- live chat support exists

### MVP-level or incomplete parts

- no real payment integration for partner plans
- forgot-password flow has no email verification or OTP
- local image storage instead of cloud storage
- no formal database migration system
- no automated test suite found
- some screens still have placeholder actions such as report buttons
- no push notification service yet
- deployment setup is not packaged/documented for production

## 14. Important risks for handover or sale

These are the biggest things the next developer or buyer should know immediately.

### 1. No migration system yet

The backend uses `Base.metadata.create_all(...)` on startup.

This is fine for fast development, but not ideal for production schema changes.

Recommended next step:

- add Alembic migrations

### 2. Images are stored on local disk

Uploads are saved in `backend/uploads`.

This means:

- scaling is limited
- multi-server deployment becomes harder
- backup strategy is weaker

Recommended next step:

- move media storage to Cloudinary, S3, or similar

### 3. Partner plans are not real billing yet

The UI talks about payment and plans, but there is no gateway integration.

This means:

- monetization story exists in product design
- monetization is not technically complete yet

### 4. Password reset is not secure enough for production

The current reset flow allows password reset using email + new password directly.

Recommended next step:

- add OTP, magic link, or email token flow

### 5. API host configuration needs cleanup

The frontend has a hardcoded fallback IP.

Recommended next step:

- move all API URLs to environment-based config for dev, staging, and production

### 6. Some repository cleanup is needed

The backend folder contains stray empty files with broken names, likely from earlier editing mistakes.

They do not appear to be part of the real app, but they should be cleaned before formal handover or sale.

## 15. Code quality and structure summary

The project is in a workable state for a new developer.

Why:

- the code is already split into sensible frontend and backend modules
- routes are grouped by feature area
- the navigation structure is understandable
- the database model names are straightforward
- the main product flows are discoverable from file names

Areas where the next developer will spend time:

- production hardening
- cleanup of legacy/stale files
- billing integration
- auth/security improvements
- deployment and media storage improvements

## 16. Best files to read first

If a new developer wants to understand the app quickly, start with these files:

### Frontend

- `frontend/App.tsx`
- `frontend/src/navigation/TabNavigator.tsx`
- `frontend/src/context/AuthContext.tsx`
- `frontend/src/context/UnreadContext.tsx`
- `frontend/src/screens/HomeScreen.tsx`
- `frontend/src/screens/ExploreScreen.tsx`
- `frontend/src/screens/ProfileScreen.tsx`
- `frontend/src/screens/CreatePostScreen.tsx`
- `frontend/src/screens/ChatScreen.tsx`
- `frontend/src/screens/HotspotScreen.tsx`

### Backend

- `backend/main.py`
- `backend/models.py`
- `backend/config.py`
- `backend/routers/auth.py`
- `backend/routers/users.py`
- `backend/routers/posts.py`
- `backend/routers/chat.py`
- `backend/routers/notifications.py`

## 17. Suggested next steps after handover

If the goal is to continue building the product:

1. Add migrations with Alembic.
2. Replace local uploads with cloud media storage.
3. Replace the direct password reset with a verified reset flow.
4. Clean the repo and remove stale/empty files.
5. Add real payment integration for partner plans.
6. Add push notifications.
7. Add tests for auth, feed, follow, chat, and post creation.
8. Create environment configs for local, staging, and production.

## 18. Selling summary

If this project is being shown to a buyer, the strongest selling points today are:

- clear niche: student + hyper-local social/community app
- differentiated hotspot map feature
- business/partner account model already started
- working mobile frontend and API backend
- real social graph features already implemented
- room for monetization through partner plans and local promotion

The honest position is:

- this is a strong MVP / early product build
- it is not yet a fully hardened production SaaS
- a buyer is getting a real working foundation, not just designs

## 19. Final summary

PuPa already has the core building blocks of a local social app:

- accounts
- feed
- discovery
- location-based activity
- profiles
- follows
- chat
- notifications
- partner/business support

The biggest remaining work is not basic feature building anymore.

The biggest remaining work is:

- production hardening
- monetization integration
- security cleanup
- deployment readiness

That is a good position for handover, fundraising demos, pilot launches, or an early-stage product sale.
