# Trippii Web Admin

A Next.js admin console for managing Trippii users and content. Authentication uses Firebase Auth in the browser and Firebase Admin session cookies on the server; privileged database access uses the Supabase service-role key.

## Local setup

Use Node.js 22.12 or newer (24.x recommended; required by `firebase-admin` 14 and `jwks-rsa` 4) and pnpm 12 (see `package.json`). Install dependencies and create a local environment file from `.env.example`:

```bash
pnpm install --frozen-lockfile
Copy-Item .env.example .env.local
```

Fill in the required values below, then run `pnpm dev` and open <http://localhost:3000>.

## Required environment variables

Keep server-only credentials in `.env.local` for local development and configure them in Vercel **Project Settings → Environment Variables** for Preview and Production. `.env.local` is ignored by Git; Vercel cannot read your local file, so add the values separately in the Vercel project settings:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase browser app |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase browser app |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Firebase browser app |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase browser app |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Full Firebase service-account JSON for the Admin SDK (recommended), or use the three split variables below |
| `FIREBASE_PROJECT_ID` | Firebase Admin project ID (split-variable option) |
| `FIREBASE_CLIENT_EMAIL` | Firebase Admin service-account email (split-variable option) |
| `FIREBASE_PRIVATE_KEY` | Firebase Admin private key, preserving newlines or using `\\n` (split-variable option) |
| `ADMIN_ALLOWLIST_EMAILS` | Comma-separated admin email bootstrap list; the app assigns custom admin claims to allowlisted users at sign-in |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase service role key |
| `APPWRITE_ENDPOINT` | Appwrite endpoint; required for media upload/delete |
| `APPWRITE_PROJECT_ID` | Appwrite project ID; required for media upload/delete |
| `APPWRITE_BUCKET_ID` | Appwrite storage bucket ID; required for media upload/delete |
| `APPWRITE_API_KEY` | Server-only Appwrite API key; required for media upload/delete |

Keep `FIREBASE_SERVICE_ACCOUNT_JSON` (or its split fields), `SUPABASE_SERVICE_ROLE_KEY`, and `APPWRITE_API_KEY` server-only: do not prefix them with `NEXT_PUBLIC_`, commit `.env.local`, or put service-account JSON in the repository. If a service-account key has ever been committed or shared, revoke it in Google Cloud IAM and issue a replacement; removing the file from the current checkout does not remove it from Git history. In Firebase Authentication, add the deployed Vercel hostname to **Authorized domains**. Apply `supabase/migrations/20261230_admin_dashboard_prerequisites.sql` to the target Supabase project before using admin features.

## Build and deploy

```bash
pnpm lint
pnpm exec tsc --noEmit
pnpm build
```

In Vercel, import the repository with the project root set to this directory, keep the Next.js framework preset, configure the environment variables above, and deploy. The Vercel build command should be `pnpm build`; do not add a static export because API route handlers and session cookies require a server runtime.

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
