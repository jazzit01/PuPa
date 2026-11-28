# Project Overview
- **App Purpose:** To create a hyper-local, "FOMO-driven" social network for the university ecosystem in Pune, India.
- **Target Users:** Students (primary) and Campus Partners (cafes, stationary shops, hostels).
- **Core Problem it Solves:** - Disconnected campus life; students don't know what's trending at nearby colleges or hangouts.
  - Lack of a centralized platform for hyper-local student buzz (e.g., "What's happening at FC Road right now?").
  - Generic social media lacks context-aware, location-specific networking for students.

# Tech Stack
- **Frontend:** React Native (Expo SDK 51), TypeScript, React Navigation v6.
- **Backend:** Python FastAPI (Async), SQLAlchemy (ORM), Pydantic (Validation).
- **Database:** PostgreSQL (Relational DB for Users, Posts, Interactions).
- **Auth:** JWT (JSON Web Tokens) with `passlib` (Bcrypt hashing) and `python-jose`.
- **Hosting / Infra:** - Local Development (currently `localhost` / IP).
  - Images: Local `uploads/` directory (Migration to Cloudinary planned).

# Architecture
- **High-level Flow:** - Client (App) sends HTTP Requests with JWT Header -> FastAPI Server validates Token -> Server queries PostgreSQL -> Returns JSON.
  - State is managed globally via React Context (`AuthContext`, `UnreadContext`).
- **Key Modules:**
  - `auth`: Signup, Login, Token generation, Soft Delete check.
  - `posts`: Feed generation, Image upload, Trending logic.
  - `users`: Profile management, Search, Follow system.
  - `chat`: Real-time messaging (Polling mechanism).
  - `maps`: Hotspot location data aggregation.
- **API Style:** RESTful API (Endpoints organized by routers: `/auth`, `/users`, `/posts`, `/chat`).

# Current State (THIS COMMIT: Sprint 5 Part 1)
**Commit Focus:** Fixes for Profile Stats, Follow Logic, and UI Controls.

- **Features DONE:**
  - **Auth:** Signup/Login (Student & Partner flows), JWT storage.
  - **Feed:** Infinite scroll, Image/Text posts, Likes, Comments, Shoutouts (Reposts).
  - **Discovery:** User Search (Debounced), Hotspot Map (Teal pins).
  - **Profile Logic (FIXED):** - Real-time Follow/Unfollow updates.
    - Accurate counts for Followers/Following/Posts (Fixed "0" bug).
    - 3-Dots Menu logic (Settings for own profile, Report for others).
  - **UI/UX:** "Gen Z" aesthetic foundation (Teal #008080 primary), Tab Navigation (Classic Layout).

- **Partially Done / In-Progress:**
  - **Chat System:** Basic messaging exists, but "Chat 2.0" features (Read receipts, Replies, UI polish) are pending finalization in this Sprint.
  - **Trending Pill:** Logic is planned but not fully integrated into the Home Header yet.
  - **Notifications:** Backend table exists; Frontend UI needs connection.

- **Known Tech Decisions:**
  - **Soft Delete:** Users are hidden, not erased (`deleted_at` column added).
  - **Polling:** Chat uses short-polling (2-5s) instead of WebSockets for MVP simplicity.
  - **Navigation:** Stack + Bottom Tabs hybrid structure.

# Sprint History (Condensed)
- **Sprint 1 (Foundation):** Project setup, Database Schema (Users/Posts), Auth System (Signup/Login).
- **Sprint 2 (The Feed):** Create Post flow (Text/Image), Feed rendering, Interactions (Like/Comment).
- **Sprint 3 (Discovery):** User Search, Profile UI, Basic Follow System.
- **Sprint 4 (The Map):** Hotspot Map integration (`react-native-maps`), Drag-to-pin location picker.
- **Sprint 5 (Engagement - Current):** - *Part 1 (Completed):* Stabilizing Profile stats, fixing Follow button states, adding Context Menu (3-dots).
  - *Part 2 (Planned):* Chat 2.0 Overhaul, Trending Algorithm, Settings Screen, Deep Linking.

# Planned But Not Implemented
- **Cloudinary Integration:** Replace local image storage with cloud hosting (Priority for Sprint 6).
- **Deep Linking:** Making notifications clickable to navigate specific screens.
- **Push Notifications:** Currently relying on in-app polling; true Push Notifications needed for production.
- **Offline Mode:** Handling "No Internet" states gracefully.
- **Production Build:** Generating the Android `.apk` file.