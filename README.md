This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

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

## Staff email

Staff can send manually composed email from their own configured Zoho EU
mailbox. An administrator configures a mailbox on that person's staff profile;
the employee then sends from **Email** in Workspace. The mailbox email is used
as both the SMTP login and sender address, and the password must be a Zoho app
password.

Before configuring mailboxes:

1. Apply `supabase/migrations/20261210080000_staff_smtp_mailboxes.sql` after the
   Phase 6 notifications migration.
2. Generate a separate 32-byte encryption key locally, for example with
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`.
3. Set the result as the server-only `STAFF_EMAIL_ENCRYPTION_KEY` environment
   variable. Keep the same key across deployments and back it up securely.
   Never commit it or share it in chat. Losing it makes saved mailbox passwords
   undecryptable; replacing a mailbox password in the staff profile will then
   be required.
4. Ensure `PHASE6_ENABLED=true` after the migration is applied and the key is
   configured. Use **Administration → Staff profiles** to configure each staff
   mailbox. Staff send messages from **Email**.

Workspace sends only manually composed messages. Incoming mail remains in Zoho
Mail, and ticket/work-request email automation is not enabled.

## Client Project Space

The opt-in client project experience, its private preview gateway, environment
setup, and local security test are documented in
[docs/CLIENT_PROJECT_SPACE.md](docs/CLIENT_PROJECT_SPACE.md). The feature remains
disabled until `CLIENT_PROJECT_SPACE_ENABLED=true` is explicitly configured.

## Mobile App (Android & iOS)

This project can be built as a native mobile application for Android and iOS using Capacitor:

- **Mobile (Android & iOS)**: Uses Capacitor to wrap the Next.js app as a webview
- The mobile app loads your deployed Next.js application, preserving all server-side features
- See [docs/MOBILE_AND_DESKTOP_APPS.md](docs/MOBILE_AND_DESKTOP_APPS.md) for setup and build instructions

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
