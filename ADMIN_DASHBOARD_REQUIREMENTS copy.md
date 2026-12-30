# Trippii Web Admin Dashboard — Functional Requirements

## Project Context

This document defines the functional, verifiable requirements for the **Trippii Web Admin Dashboard** — a **separate, standalone Next.js web application** — grounded in the current Trippii codebase and backend architecture:

- **Admin Web Stack**: Standalone **Next.js** (App Router) web application. Server-side Route Handlers / Server Actions run **Firebase Admin SDK** and **Supabase Service Role** operations securely on the server, while client-side Firebase Auth handles admin sign-in.
- **Authentication**: Firebase Auth (Email/Password, Google, GitHub, Facebook).
- **Database & Serverless**: Supabase Postgres (`public.users`, `public.places`, `public.stamps`, `public.user_stamps`, `public.itineraries`, `public.social_posts`, `public.social_comments`, `public.social_likes`, `public.social_bookmarks`, `public.social_follows`, `public.notifications`, `public.user_fcm_tokens`) and Supabase Edge Functions (`send-push-notification`).
- **Media Storage**: Appwrite Storage (`Trippii` bucket with virtual folders `places/`, `places/illustrations/`, `profiles/`, `itineraries/`, `stamps/`, `social/`).
- **Push Delivery**: PostgreSQL trigger (`trg_dispatch_push_notification`) on `public.notifications` invoking `send-push-notification` to deliver FCM pushes to registered mobile tokens.

---

## Mobile App Architecture & Rendering Conventions

Because the Web Admin Dashboard reads and mutates the same Supabase tables and Appwrite bucket used by the Flutter mobile app, it **must** follow the mobile app's data conventions and non-HTTP token schemes so content renders without broken images, raw token strings, or constraint violations.

### 1. Identity, Profiles & Sample Personas

- **Firebase Auth ↔ Supabase Bridge**: Travellers authenticate with Firebase Auth (Email/Password, Google, GitHub, Facebook). The mobile app passes the Firebase UID in the `x-firebase-uid` request header (`public.request_user_id()`), which maps to `public.users.user_id`.
- **Profile Fields (`public.users`)**:
  - `gmail`: Stores the user's primary email address regardless of domain (not limited to `@gmail.com`).
  - `name`: Display name (falls back to email local-part or `'Traveller'`).
  - `username`: Case-insensitively unique handle matching `^[A-Za-z0-9_.-]{3,32}$` (auto-generated as `user_<8-alphanumeric>` on first sign-in if omitted).
  - `bio`: Plain text up to **300 characters** (`char_length(bio) <= 300`).
  - `saved_place_ids`: `text[]` of `public.places.id` slugs bookmarked by the user.
- **Denormalized Social Author Fields**: `public.social_posts` and `public.social_comments` store `author_id`, `author_name`, and `author_avatar`. At read time, the mobile app prefers live `public.users` values (`users.name`, `users.avatar_url`) when a matching `users` row exists, falling back to `author_name` / `author_avatar` on the post or comment.
- **Sample Accounts & Seeded Personas**:
  - Database-only sample `public.users` rows use `@sample.trippii.invalid` emails and have **no** Firebase Auth account.
  - Seeded sample social posts and comments use short `author_id` slugs (`'iman'`, `'nadia'`, `'lucas'`, `'maya'`) with `preset:*` avatars and may have **neither** a Firebase Auth record **nor** a `public.users` row. The web admin must render these gracefully using the post/comment's `author_name` and `author_avatar` and exclude non-Firebase accounts from active user KPIs and push notification targets.

### 2. User Avatars & Pre-defined `preset:<id>` SVG Tokens

Travellers in the mobile app do **not** always have an `https://` URL in `avatar_url` (or `author_avatar` / `actor_avatar`). On sign-up without an OAuth photo—or anytime from the profile avatar picker—the mobile app stores a **pre-defined Sarawak-themed SVG token** using the `preset:<id>` scheme (`lib/ui/core/widgets/user_avatar.dart`):

| Stored Token | Display Label | Mobile Asset Path | Circle Background Hex |
| :--- | :--- | :--- | :--- |
| `preset:hornbill` | Hornbill | `assets/social/hornbill.svg` | `#F9D7A3` |
| `preset:bear` | Sun Bear | `assets/social/bear.svg` | `#F6C4B3` |
| `preset:cat` | Kuching Cat | `assets/social/cat.svg` | `#B8D8CE` |
| `preset:bird` | Borneo Bird | `assets/social/bird.svg` | `#C1D8EF` |

- **Web Admin Avatar Rendering Rules** (must be used everywhere avatars appear: user tables, user detail panels, social posts/comments, itinerary contributor stacks, notification previews):
  1. **Bundle the 4 SVGs** (`hornbill.svg`, `bear.svg`, `cat.svg`, `bird.svg` from `assets/social/`) into the Next.js app's static assets (e.g. `public/avatars/<id>.svg`). **Never** pass a raw `preset:...` string directly to `<img src="...">`.
  2. **Preset token match**: If `avatarUrl` starts with `preset:` and matches one of the 4 IDs above, render the corresponding SVG inside a circular container styled with its exact background hex color.
  3. **Remote HTTP(S) URL**: Else if `avatarUrl` starts with `http://` or `https://` (an Appwrite Storage file view URL or Google/GitHub/Facebook OAuth photo URL), render the remote image (`object-fit: cover`) over the user's deterministic fallback background color, falling back to step 4 on image load error.
  4. **Deterministic seed fallback**: If `avatarUrl` is `null`, empty, unrecognized, or fails to load, resolve a preset deterministically from `seed` (typically `user_id`):
     - Special seeded IDs: `'iman'` → `hornbill`, `'lucas'` → `bear`, `'nadia'` → `cat`, `''` (empty) → `bird`.
     - All other seeds: compute `hash = (hash * 31 + codeUnit) & 0x7fffffff` across the UTF-16 code units of `seed.trim()`, then select `[hornbill, bear, cat, bird][hash % 4]`.
- **Firebase Auth vs. Supabase Sync Caveat**: Firebase Auth `photoURL` only accepts valid HTTP(S) URLs. When a user or admin sets a `preset:<id>` avatar, store `preset:<id>` in `public.users.avatar_url` (and sync `social_posts.author_avatar`), and clear or leave Firebase Auth `photoURL` unset rather than writing `preset:<id>` into Firebase Auth.

### 3. Appwrite Media URLs & Bundled Mobile Asset Fallbacks

- **Appwrite File View URL Format**:
  ```text
  {APPWRITE_ENDPOINT}/storage/buckets/{APPWRITE_BUCKET_ID}/files/{fileId}/view?project={APPWRITE_PROJECT_ID}
  ```
  - Virtual folder prefixes in the `Trippii` bucket: `places/`, `places/illustrations/`, `profiles/<sanitized_uid>/`, `itineraries/<sanitized_uid>/`, `stamps/<sanitized_uid>/`, and `social/<sanitized_uid>/` (where `<sanitized_uid>` replaces characters outside `A-Za-z0-9_.-` with `_`).
  - When replacing or deleting an uploaded image, extract `{fileId}` via `/storage/buckets/[^/]+/files/([^/?]+)/` and delete the file from Appwrite Storage.
- **Place & Landmark Media Fallbacks (`public.places`)**:
  - **Bundled Discover Photos**: 10 core place IDs (`kuching-culture`, `sematan-coast`, `mukah-beach`, `miri-coast`, `lundu-falls`, `bintulu-nature`, `sarikei-food`, `kabong-food`, `sibu-food`, `lawas-food`) render bundled mobile JPEGs (`assets/discover/<id>.jpg`) when `image_url` is `null`.
  - **Bundled Landmark Illustrations**:
    - `place_kind = 'city_landmark'` uses `assets/sarawak/<town_id>-<id>.svg` (or `asset_path` / `image_url`).
    - `place_kind = 'regional_landmark'` uses `assets/sarawak/<landmark_kind>.svg`, where `landmark_kind` is one of `national-park`, `waterfall`, `cave`, `lake`, `night-market`, `rock-maze`, `eco-park`, `hot-spring`, or `bidayuh-baruk`.
  - **Category Placeholder**: Listings with neither `image_url` nor a bundled photo render an illustrated landscape placeholder with their category icon (`nature`, `food`, `coast`, `stays`, `culture`, `events`).
  - The Next.js admin should bundle `assets/discover/*.jpg` and `assets/sarawak/*.svg` under `public/` so existing catalogue places preview accurately without false broken-image states.

### 4. Sarawak Geography, Divisions & Towns Taxonomy

- **12 Sarawak Divisions (`division_id`)**: `kuching`, `samarahan`, `serian`, `sri-aman`, `betong`, `sarikei`, `sibu`, `mukah`, `kapit`, `bintulu`, `miri`, `limbang`.
- **22 Sarawak Towns (`town_id` → `division_id`)**:
  - `kuching`: `teluk-melano`, `sematan`, `lundu`, `bau`, `kuching`
  - `serian`: `serian`
  - `sri-aman`: `sri-aman`
  - `betong`: `betong`, `kabong`
  - `sarikei`: `sarikei`
  - `sibu`: `sibu`, `kanowit`
  - `mukah`: `mukah`, `dalat`
  - `kapit`: `kapit`, `belaga`
  - `bintulu`: `bintulu`, `tatau`
  - `miri`: `miri`, `marudi`
  - `limbang`: `limbang`, `lawas`
- **Sarawak Map Bounding Box**: Latitude **`0.6°N` to `5.2°N`**, Longitude **`109.4°E` to `115.8°E`**.

### 5. Sarawak Passport Badges & Stamp Memories

- **Supported `stamps.icon_name` Keys**: The mobile app maps `icon_name` strings to Material icons via a fixed lookup (`PassportBadge.iconFromName` in `lib/data/models/passport_api_model.dart`). The admin badge editor must select from these exact keys:
  - `'waves'`, `'cabin_outlined'`, `'ramen_dining'`, `'water_drop_outlined'`, `'water_outlined'`, `'air'`, `'beach_access_outlined'`, `'local_dining'`, or `'auto_awesome_outlined'` (default fallback).
- **Badge Reference Image Fallback Order**:
  1. `stamps.image_url` (HTTP/HTTPS URL) if present.
  2. Bundled `assets/discover/<place_id>.jpg` if `stamps.place_id` matches a bundled Discover photo ID.
  3. Accent surface tile displaying the mapped `icon_name` icon.
- **Earned Stamps (`public.user_stamps`)**: Stores `user_id`, `stamp_id`, `earned_at`, optional `photo_url` (Appwrite `stamps/<uid>/`, max 2 MB, used when `method = 'photo'`), optional `note` (up to 200 chars), and demo flags (`is_sample_photo`, `is_demo_arrival`).

### 6. Itineraries, Trip Colors, Stops JSON & Portable `trippii://` Links

- **Itinerary Styling & Metadata (`public.itineraries`)**:
  - `cover_image_url` is **optional**; many trips have no cover photo and render as clean cards accented by `trip_color`.
  - `trip_color` optional enum (`'coral' | 'rose' | 'violet' | 'blue' | 'teal' | 'green'`):
    - Light-mode hexes: `coral` `#BF450F`, `rose` `#CF124B`, `violet` `#7442BD`, `blue` `#3652D3`, `teal` `#00776D`, `green` `#477435`.
    - Dark-mode hexes: `coral` `#FFA172`, `rose` `#FF87AA`, `violet` `#C4ABFF`, `blue` `#96BCFF`, `teal` `#6ADDCE`, `green` `#A9D88E`.
  - `start_date` / `end_date` (`YYYY-MM-DD`) are optional; when `null`, the mobile app displays `"Dates open · N days"`.
  - `owner_id` (creator UID) and `collaborator_ids` (`text[]` of contributor UIDs) are displayed as an overlapping `ContributorAvatarStack` (up to 3 resolved `UserAvatar` circles plus a `+N` badge).
  - `destination_ids`: `text[]` of `town_id` slugs.
- **`itineraries.stops` JSON Schema**: Array of stop objects:
  ```json
  {
    "id": "stop-uuid",
    "listingId": "sematan-coast",
    "day": 1,
    "note": "Optional stop note",
    "arrivalMinutes": 540,
    "stayMinutes": 60
  }
  ```
  - `listingId` references `public.places.id`.
  - `day` is `1..days`, or `null` for **Unscheduled** stops.
  - `arrivalMinutes` (optional, `0..1439`) is minutes from midnight (`540` = `09:00`).
  - `stayMinutes` (optional, `0..1440`) defaults to `60` when omitted.
- **Portable Itinerary Snapshots on Social Posts (`social_posts.itinerary` & `social_posts.itinerary_id`)**:
  - When a traveller attaches an itinerary to a social post, `social_posts.itinerary` stores a self-contained deep link:
    ```text
    trippii://open/itinerary/v1/<base64url-encoded-json>
    ```
    where the decoded JSON payload has the shape `{ "name": string, "color"?: string, "days": number, "start"?: string, "end"?: string, "areas"?: string[], "stops": [[listingId, day, arrivalMinutes, note], ...], "stays"?: number[] }` (`lib/data/services/trip_link_service.dart`).
  - `social_posts.itinerary_id` optionally stores the source `public.itineraries.id`.
  - **DB Check Constraint Safeguard**: `public.social_posts` enforces `CHECK (length(btrim(caption)) > 0 OR photo_url IS NOT NULL OR itinerary IS NOT NULL)`. Whenever an admin unlinks an itinerary from a social post (`itinerary = null, itinerary_id = null`), if `btrim(caption)` is empty and `photo_url` is `null`, the server action **must** set `caption = 'Shared a trip'` (matching `SocialRepositoryProfiles.detachItineraryFromPosts`) so the update does not fail the PostgreSQL check constraint.

### 7. Notifications & Push Delivery Conventions

- Inserting a row into `public.notifications` automatically fires `trg_dispatch_push_notification`, invoking the `send-push-notification` Edge Function to push via FCM to all tokens registered for `user_id` in `public.user_fcm_tokens`.
- Mobile `NotificationsScreen` renders each notification row with `UserAvatar(avatarUrl: actor_avatar, seed: actor_id ?? id)` and a type badge icon (`like`, `comment`, `follow`, `new_post`, `itinerary_updated`, `itinerary_invite`, and `announcement` → campaign megaphone icon).
- For admin announcements (`type = 'announcement'`), setting `actor_name = 'Trippii'` (or `'Trippii Admin'`) and `actor_avatar = 'preset:hornbill'` (or an official HTTPS brand icon URL) ensures the notification inbox in the mobile app renders a consistent branded avatar.

---

## Functional Requirements

### 1. Admin Authentication & Access Control

- Able to sign in to the web dashboard using Firebase Auth (Email/Password).
- Able to verify that the signed-in account holds an `admin` role (via Firebase Auth custom claim and/or server-verified admin allowlist) before granting dashboard access.
- Able to block standard traveller accounts from accessing any dashboard route or admin API, displaying an unauthorized notice and signing them out.
- Able to sign out cleanly and invalidate the active web session.
- Able to persist authentication state across page reloads and automatically redirect unauthenticated users to the login page.
- Able to enforce admin authorization on every Next.js server route / Server Action by verifying the Firebase ID token via Firebase Admin SDK and checking the `admin` role before executing any privileged read or write.

### 2. Overview Dashboard (KPIs & Activity)

- Able to view real-time summary KPIs upon login:
  - Total registered users (and active vs. disabled count, excluding database-only sample personas).
  - Total places by kind (`listing`, `city_landmark`, `regional_landmark`) and publish status.
  - Total active and upcoming events (`places` where `category = 'events'`).
  - Total Sarawak Passport badges (`stamps`) and total stamps earned (`user_stamps`).
  - Total social posts and comments (including visible vs. hidden count).
  - Total public itineraries (`itineraries` where `is_public = true`).
  - Recent notifications / announcements sent.
- Able to manually refresh all KPI cards and recent activity lists on demand, with loading and error states.
- Able to click any KPI card to navigate directly to the corresponding management section.

### 3. User Management

> **Architecture note**: Next.js server-side routes use the **Firebase Admin SDK** and **Supabase Service Role** to merge Firebase Auth records with `public.users` and perform privileged account actions safely.

- Able to list all users in a paginated, searchable, and filterable table merging Firebase Auth account metadata (UID, email, sign-in providers, disabled status, last sign-in time) with Supabase `public.users` profile data (`name`, `username`, `gmail`, `avatar_url`, `bio`, `created_at`).
- Able to render every user's avatar accurately in tables and detail views using the mobile app's avatar resolution rules: rendering `preset:hornbill`, `preset:bear`, `preset:cat`, and `preset:bird` as their bundled Sarawak SVGs on their matching background hex colors (`#F9D7A3`, `#F6C4B3`, `#B8D8CE`, `#C1D8EF`), rendering HTTP(S) Appwrite/OAuth photos when present, and falling back deterministically by UID seed on missing or broken URLs.
- Able to clearly distinguish database-only sample profiles (e.g., `@sample.trippii.invalid` rows and seeded social personas `iman`, `nadia`, `lucas`, `maya` with no Firebase Auth record) from real registered accounts.
- Able to view a user's detail panel showing resolved avatar, profile info, saved places count (`saved_place_ids`), itineraries count, social posts/comments count, earned passport stamps count, and registered FCM device tokens count.
- Able to disable (suspend) a user account in Firebase Auth and mark them disabled in Supabase so they cannot sign in or perform writes from the mobile app.
- Able to re-enable (restore) a previously disabled user account.
- Able to send a password reset email to email/password users (and optionally set a new password via Admin SDK for email/password accounts; disabled/hidden for OAuth-only accounts such as Google, GitHub, or Facebook).
- Able to grant or revoke the `admin` role for a user, with a safeguard preventing the currently signed-in admin from revoking their own access if they are the last remaining admin.
- Able to edit or reset inappropriate user profile fields (`name`, `username` validated against `^[A-Za-z0-9_.-]{3,32}$`, `bio` up to 300 chars, and `avatar_url` resettable to any of the 4 `preset:<id>` avatars), cleaning up any replaced Appwrite avatar file, syncing denormalized `author_name`/`author_avatar` on `social_posts`, and clearing Firebase Auth `photoURL` when resetting to a `preset:<id>` token.

### 4. Towns & Place Management

- Able to browse the fixed list of **22 Sarawak towns** (grouped by their 12 divisions) as a read-only taxonomy, displaying the count of places, events, and passport badges in each town.
- Able to select any town to view and manage all locations (`public.places`) assigned to that town, including quickly adding a new place pre-filled with that town's `town_id` and `division_id`.
- Able to list, search, and filter all records in `public.places` by `place_kind` (`listing`, `city_landmark`, `regional_landmark`), `category` (`nature`, `food`, `coast`, `stays`, `culture`, `events`), `town_id`, `division_id`, publish status, and `is_discover_featured`.
- Able to preview place visuals using the mobile app's exact fallback chain (`image_url` → bundled `assets/discover/<id>.jpg` or `assets/sarawak/*.svg` landmark artwork → category placeholder) so places relying on bundled mobile assets display properly.
- Able to create a new place with required fields: stable unique `id` (slug), `name`, `place_kind`, `category`, `town_id` (selected from the 22 Sarawak towns), `division_id` (auto-mapped from town), `location`, `latitude`, `longitude`, and `description`.
- Able to edit optional metadata: `label`, `landmark_kind` (from the 9 supported regional landmark symbols when `place_kind = 'regional_landmark'`), `type_label`, `locality`, `opening_hours`, `access_info`, `source_url`, `google_maps_cid`, `rating`, `review_count`, and `is_discover_featured`.
- Able to upload, preview, and replace place images directly to Appwrite Storage (`places/` or `places/illustrations/`), storing the resulting `image_url` on the place record and cleaning up replaced files.
- Able to pick or verify coordinates (`latitude`, `longitude`) on an interactive map preview bounded to Sarawak, validating that coordinates fall within Sarawak bounds (`0.6°N–5.2°N`, `109.4°E–115.8°E`) before saving.
- Able to publish and unpublish (draft/archive) a place so unpublished places are excluded from mobile discovery without breaking existing IDs or user references.
- Able to prevent editing of `id` once a place is published, and warn or block hard-deletion if the place is referenced by `stamps.place_id`, `users.saved_place_ids`, or `itineraries.stops`.

### 5. Events & Sarawak Passport Badges Management

#### 5.1 Events (`public.places` with `category = 'events'`)
- Able to list and filter events by status (`upcoming`, `ongoing`, `ended`), `town_id`, and publish state.
- Able to create, edit, publish, and unpublish events with `event_start` and `event_end` timestamps, venue/location, coordinates, description, and cover image.
- Able to validate that `event_end` is on or after `event_start` before saving.

#### 5.2 Passport Badges (`public.stamps`)
- Able to list, search, and filter all passport badges by `town_id`, `method` (`arrival` or `photo`), and active date window (`upcoming`, `available`, `ended`).
- Able to create and edit passport badges with: stable unique `id`, `name`, `town_id`, `icon_name` (selected from the mobile app's supported icon keys: `waves`, `cabin_outlined`, `ramen_dining`, `water_drop_outlined`, `water_outlined`, `air`, `beach_access_outlined`, `local_dining`, `auto_awesome_outlined`), `description`, `method`, optional linked `place_id` & `place_name` (validated against `public.places`), optional `event_start` / `event_end`, and optional badge `image_url` uploaded to Appwrite Storage.
- Able to preview badge cards using the mobile app's reference image fallback chain (`image_url` → bundled `assets/discover/<place_id>.jpg` → mapped `icon_name` badge).
- Able to view how many travellers have earned each badge (aggregated from `public.user_stamps`, with the option to distinguish organic check-ins from `is_sample_photo` / `is_demo_arrival` entries).
- Able to archive/deactivate a badge without hard-deleting it if travellers have already earned it in `public.user_stamps`.

### 6. Social Content Moderation (Post-Moderation)

> **Moderation model**: Traveller posts and comments publish immediately in the mobile app. Admins perform post-moderation to inspect, hide/restore, or permanently remove inappropriate content.

- Able to browse, search, and filter all traveller posts (`public.social_posts`) by author, location, date, media presence, attached itinerary, and moderation status (`visible`, `hidden`).
- Able to inspect a post's full details: author profile (resolving live `public.users` profile when present, or falling back to `author_name` / `author_avatar` with `preset:*` SVG support for seeded personas), caption, location, full-resolution photo preview, decoded itinerary snapshot preview (decoding `trippii://open/itinerary/v1/<base64url>` from `social_posts.itinerary` alongside any linked `itinerary_id`), likes count, and full comment thread (`public.social_comments`).
- Able to hide (unpublish) and restore (unhide) a post so it is removed from or returned to the mobile social feed without permanent data loss.
- Able to permanently delete a post (with confirmation), cascading deletion to its comments/likes/bookmarks and deleting the associated photo from Appwrite Storage (`social/<user_id>/`, skipping sample asset files if shared).
- Able to browse, hide/restore, or permanently delete individual comments (`public.social_comments`) with confirmation, rendering comment author avatars with the same `preset:*` and live-profile fallback rules.

### 7. Public Itinerary Supervision

- Able to list, search, and filter all public itineraries (`public.itineraries` where `is_public = true`) by title, owner, destination town (`destination_ids`), day count, and creation/update date.
- Able to inspect a public itinerary's full details: owner and collaborator avatars/names (resolved with `preset:*` SVG support), optional `cover_image_url` (or `trip_color` accent swatch when no cover image is set), date range (or `"Dates open · N days"` when `start_date` is null), destination towns, day-by-day and `"Unscheduled"` (`day: null`) stops resolved against `public.places` with formatted arrival times and stay durations, and any linked social posts (`social_posts.itinerary_id`).
- Able to take down (unpublish) a public itinerary by setting `is_public = false`, optionally hiding or unlinking any social posts that reference `itinerary_id` (setting fallback `caption = 'Shared a trip'` when unlinking from a post that has an empty caption and no `photo_url` so `social_posts` check constraints remain satisfied).
- Able to permanently delete an abusive public itinerary with explicit confirmation (cleaning up its Appwrite cover image in `itineraries/<owner_id>/` if present).

### 8. Announcements & Push Notifications

- Able to compose an announcement with a `title`, `body`, and target audience:
  - All registered users (excluding database-only `@sample.trippii.invalid` accounts and non-user sample personas).
  - Specific user(s) selected by username, email, or UID.
- Able to preview how the notification will appear in the mobile app's `NotificationsScreen` (including title/body length, campaign badge icon, and branded `actor_name` / `actor_avatar` such as `'Trippii'` with `'preset:hornbill'`) and see the estimated recipient count (total target users vs. users with active tokens in `public.user_fcm_tokens`).
- Able to send the announcement by writing notification records (`type = 'announcement'`, `actor_name`, `actor_avatar`) to `public.notifications`, triggering the existing Supabase + FCM push delivery pipeline (`send-push-notification`).
- Able to view a history of previously sent admin announcements with timestamp, sender admin, recipient count, and read count (`is_read = true`).

### 9. Catalogue Integrity & Export

- Able to run an automated **Catalogue Health Check** across `public.places` and `public.stamps` that flags:
  - Missing required fields (name, description, town, coordinates; or missing visual media when the place has neither `image_url`, `asset_path`, nor a recognized bundled Discover/Sarawak asset ID).
  - Coordinates outside Sarawak bounds (`0.6°N–5.2°N`, `109.4°E–115.8°E`).
  - Events missing valid `event_start` / `event_end`.
  - Stamps using an unsupported `icon_name` key or photo stamps whose `place_id` points to an unpublished/deleted place.
  - Duplicate or malformed IDs (non-slug characters).
- Able to enforce immutable IDs on published places and stamps so mobile bookmarks, itineraries, and offline caches never break.
- Able to export the current published places and stamps catalogue as JSON or CSV for backup or offline build preparation.

### 10. Admin Audit Log

- Able to automatically record an audit entry for sensitive admin actions (disabling/restoring users, changing roles, moderating user profiles/avatars, publishing/unpublishing places, hiding/deleting posts or comments, taking down public itineraries, sending announcements) with admin UID, action type, target ID, timestamp, and optional reason.
- Able to view and filter the audit log by admin, action type, and date range.

---

## Backend & Schema Prerequisites

To support all requirements above without breaking the existing mobile app, the following additions are needed:

1. **Admin Role & User Status**: Add `role` (`'user' | 'admin'`) and `is_disabled` (`boolean`, default `false`) to `public.users` (and sync the `admin` custom claim + `disabled` flag via Firebase Admin SDK in Next.js server routes).
2. **Publish & Moderation Flags**:
   - Ensure `is_published` (`boolean`, default `true`) exists on `public.places` and `public.stamps` (the mobile app's `PlacesApiService` already filters out rows where `is_published == false`).
   - Ensure `is_hidden` (`boolean`, default `false`) exists on `public.social_posts` and `public.social_comments` (the mobile app's `SocialRepository` already filters out rows where `is_hidden == true`).
3. **Announcement Notification Type**: Extend the `notifications.type` check constraint in `public.notifications` to allow `'announcement'` (the mobile app's `NotificationsScreen` already maps `'announcement'` to the campaign icon `Icons.campaign`).
4. **Bundled Static Assets for Next.js Web Admin**: Copy the mobile app's 4 preset avatar SVGs (`assets/social/{hornbill,bear,cat,bird}.svg`), bundled Discover photos (`assets/discover/*.jpg`), and Sarawak landmark SVGs (`assets/sarawak/*.svg`) into the Next.js `public/` directory so non-HTTP mobile tokens and bundled catalogue media render identically on the web.
5. **Next.js Server-Side Credentials**: Configure server-only environment variables in the Next.js app for Firebase Admin SDK service account credentials, Supabase Service Role key, and Appwrite API key (never exposed to the browser).
6. **Audit Log Table**: Create `public.admin_audit_logs` restricted to admin read/insert.
