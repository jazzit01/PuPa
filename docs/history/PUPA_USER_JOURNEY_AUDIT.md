# PuPa User Journey Audit

Date: 2026-03-31

This document reviews the app from a user's point of view, starting from first launch and moving through the main daily use cases. Each item is marked as:

- Working
- Partial
- Needs Work

## 1. Can a new user open the app and understand what to do first?

Answer: Working

- The app opens into a clean auth flow when no session exists.
- Login, signup, forgot password, and plan selection are all connected in navigation.
- Session restore is handled before showing the app tabs.

## 2. Can a normal student sign up successfully?

Answer: Working

- Student signup captures name, username, email, password, DOB, gender, and optional college.
- Username availability is checked live.
- Signup submits correctly to the backend.

Notes:

- College choices are still a short hardcoded list.
- There is no onboarding after signup yet.

## 3. Can a business or partner sign up successfully?

Answer: Partial

- Partner signup works.
- Category, address, and optional location are collected.
- Plan selection flow works and writes the selected plan.

Notes:

- The pricing flow is presentation only, not real payment integration.
- "Secure Payment via UPI/Card" is just copy right now.

## 4. Can a user log in with username or email?

Answer: Working

- Login accepts both username and email.
- Failed login states are handled clearly enough for testing.

## 5. Can a user reset their password?

Answer: Working

- Forgot password screen is wired to the backend.
- User can reset with email and a new password directly.

Notes:

- This is a direct reset flow, not a real email-verification flow.

## 6. After login, does the main app open correctly?

Answer: Working

- Main tab flow opens correctly.
- Tabs are Home, Explore, Create, Hotspot, and Profile.
- Extra screens like Post Details, Inbox, Chat, Notifications, Settings, Topic Feed, and Hotspot Area are stacked properly.

## 7. Does Home feed behave like a real feed?

Answer: Working

- Feed loads from backend.
- Ranking uses follows, college relevance, engagement, verified/business weighting, and followed topics.
- Users can like, comment, save, share, and shoutout from the feed.
- Notification and inbox badges are wired.

Notes:

- Feed is still request-based, not highly optimized for scale.

## 8. Does the trending college pill work?

Answer: Working

- The pill is now focused on trending college logic from the last 60 minutes.
- It is attached to the Home header and refreshes from backend data.

## 9. Can a user create a text or image post?

Answer: Working

- Create screen supports text posts and one image upload.
- Location support exists.
- Composer flow is visually stronger and usable.

Notes:

- There is no draft system yet.
- No upload progress bar beyond loading state.

## 10. Can a user open a post and interact deeply?

Answer: Working

- Post details load by post object or post ID.
- Praise, save, shoutout, commenting, replying, and comment praise work.
- Post owners can delete their own posts.

Notes:

- Comment moderation is still basic.

## 11. Can a user discover people, topics, colleges, and businesses from Explore?

Answer: Working

- Explore is now a real discovery screen.
- Universal search is wired.
- Suggested users, trending topics, recommended businesses, trending posts, and latest posts are all present.

## 12. Can a user follow topics and see them affect the feed?

Answer: Working

- Topic follow/unfollow works.
- Topic feed screen exists.
- Main feed shows reasons like "Because you follow #topic."

## 13. Does Hotspot work as a real product feature?

Answer: Working

- Hotspot tab is now a dedicated screen.
- It uses recent location-tagged posts from the last 60 minutes.
- Areas are aggregated and ranked by activity.
- Tapping a hotspot opens a dedicated area feed.

## 14. Does profile feel complete for a normal user?

Answer: Working

- Profile tab is substantially improved.
- Stats, image grid, text posts, saved posts, edit profile, and settings are wired.
- Private profile logic now exists for real.

## 15. Do privacy and settings actually work?

Answer: Working

- Settings are persisted in the backend.
- Private profile works.
- College visibility can be hidden publicly.
- Message requests can be restricted.
- Password change, logout, and account deletion are wired.

## 16. Can one user follow another and see profile-level effects?

Answer: Working

- Follow and unfollow work.
- Counts update.
- Followers/following screens work.
- Private profiles unlock properly once following is allowed.

## 17. Can users message each other?

Answer: Working

- Inbox loads conversations.
- 1:1 chat works.
- Sending, deleting-for-me, replying, reactions, and unread logic are wired.
- Message permission rules now consider user settings.

Notes:

- Chat still polls every 2 seconds instead of using real-time sockets.
- The video-call icon is visual only.
- Clipboard handling is old and should be modernized.

## 18. Does the activity/notifications screen work?

Answer: Working

- Like, comment, and follow notifications are stored and displayed.
- Unread count works.
- Mark-all-read works.
- Navigation from activity to post or user profile is connected.

Notes:

- Mentions are not built yet.
- Notification categories/settings are not built yet.

## 19. Are user data and profile details stored in the database?

Answer: Working

- User identity, college, bio, profile image, partner details, settings, follows, posts, comments, likes, messages, topic follows, notifications, and saved posts all have persistence.

## 20. Is the database setup production-safe?

Answer: Needs Work

- The remote database works.
- But the connection string is hardcoded in source.
- Schema changes still depend on automatic table creation instead of real migrations.

This means it is testable, but not yet mature enough for serious production handling.

## 21. Is the codebase clean and fully structured now?

Answer: Partial

- Main screens are much more structured than before.
- Most user-facing flows are now connected.
- But there is still leftover stale code, especially the old UserProfile screen.
- Some fake or visual-only actions still exist.
- Chat and database hardening are still behind the rest of the app.

## 22. Final Verdict

Current state: strong test build, not yet final production build.

What is strong now:

- Authentication
- Feed and post interactions
- Explore and discovery
- Hotspot
- Profile and settings
- Topic following
- Notifications
- Basic chat

What still needs the next serious pass:

- Chat modernization
- Notification depth
- Database hardening
- Removal of dead/legacy screens and placeholders
- Real payment flow for partner plans
- Mentions and richer moderation/report/block systems
