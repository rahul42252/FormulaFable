-- Formula Fable: Friend Request Email Notification Setup
-- Run this in Supabase Dashboard -> SQL Editor -> New Query -> Run:
-- https://supabase.com/dashboard/project/tcxnzzggcytocposhvje/sql/new

-- 1. Track notification delivery to prevent duplicate emails for the same request
alter table if exists public.friendships
  add column if not exists email_notified_at timestamptz;

-- 2. Allow players to opt in/out of friend request notification emails (enabled by default)
alter table if exists public.profiles
  add column if not exists email_friend_requests boolean not null default true;

-- 3. How to activate automatic emails for ALL hosted versions (GitHub Pages, itch.io, Facebook):
--    a) Deploy the Edge Function at `supabase/functions/friend-request-email/index.ts`
--       in Supabase Dashboard -> Edge Functions -> Create a new function named `friend-request-email`.
--    b) Set Edge Function Secrets (Dashboard -> Edge Functions -> Manage Secrets):
--       For Gmail (using your existing Gmail / App Password):
--         GMAIL_USER                  = formulafable@gmail.com
--         GMAIL_APP_PASSWORD          = your 16-character Google App Password
--         EMAIL_FROM                  = "Formula Fable <formulafable@gmail.com>"
--       (Or alternatively set RESEND_API_KEY + EMAIL_FROM, or SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS)
--         FRIEND_EMAIL_WEBHOOK_SECRET = any strong random secret string
--         GAME_URL                    = "https://rahul42252.github.io/FormulaFable/"
--    c) Create a Database Webhook (Dashboard -> Database -> Webhooks -> Create a new hook):
--         Name:       friend_request_email_trigger
--         Table:      public.friendships
--         Events:     [x] Insert
--         Type:       Supabase Edge Functions
--         Function:   friend-request-email
--         HTTP Header: x-webhook-secret : <same FRIEND_EMAIL_WEBHOOK_SECRET>
