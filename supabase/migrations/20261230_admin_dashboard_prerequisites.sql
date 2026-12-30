-- Trippii Web Admin Dashboard Schema Prerequisites
-- Applied to Supabase Postgres

-- 1. Admin Role & User Status on public.users
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user',
  ADD COLUMN IF NOT EXISTS is_disabled boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.users'::regclass AND conname = 'users_role_check'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_role_check CHECK (role IN ('user', 'admin'));
  END IF;
END $$;

-- 2. Publish & Moderation Flags
ALTER TABLE public.places
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT true;

ALTER TABLE public.stamps
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT true;

ALTER TABLE public.social_posts
  ADD COLUMN IF NOT EXISTS is_hidden boolean NOT NULL DEFAULT false;

ALTER TABLE public.social_comments
  ADD COLUMN IF NOT EXISTS is_hidden boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_places_published_town ON public.places (is_published, town_id);
CREATE INDEX IF NOT EXISTS idx_places_category ON public.places (category);
CREATE INDEX IF NOT EXISTS idx_stamps_published_town ON public.stamps (is_published, town_id);
CREATE INDEX IF NOT EXISTS idx_social_posts_hidden_created ON public.social_posts (is_hidden, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_social_comments_hidden_post ON public.social_comments (post_id, is_hidden);

-- 3. Announcement Notification Type
ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_check
  CHECK (type = ANY (ARRAY[
    'itinerary_updated'::text,
    'itinerary_invite'::text,
    'follow'::text,
    'like'::text,
    'comment'::text,
    'new_post'::text,
    'announcement'::text
  ]));

CREATE INDEX IF NOT EXISTS idx_notifications_type_created ON public.notifications (type, created_at DESC);

-- 4. Admin Audit Logs Table (RLS enabled, server/service_role access only)
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_uid text NOT NULL,
  admin_email text,
  action_type text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  reason text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at ON public.admin_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_action_type ON public.admin_audit_logs (action_type);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_admin_uid ON public.admin_audit_logs (admin_uid);
