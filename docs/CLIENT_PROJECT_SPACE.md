# Client Project Space

Client Project Space adds a code-based, project-specific client view to the
existing project workflow. It is disabled unless
`CLIENT_PROJECT_SPACE_ENABLED=true` is set in the server environment.

## Database migration

Apply
`supabase/migrations/20261228000000_client_project_space.sql` only after the
existing foundation, client, project, and Supabase Storage migrations. The
migration creates the project-space tables, enables RLS, revokes browser-role
table access, grants the server-only role access, creates a private file bucket,
and adds narrow server procedures. Do not enable the feature before the
migration has been applied and verified in the intended environment.

The local rollback-only schema and behavior test is:

```powershell
npm run test:client-project-space:local
```

This test uses PGlite and does not connect to a hosted Supabase project.

## Server configuration

Set these variables only in the server environment; do not use `NEXT_PUBLIC_`
prefixes or commit values:

| Variable | Purpose |
| --- | --- |
| `CLIENT_PROJECT_SPACE_ENABLED` | Set to `true` to expose the project-space pages and routes; unset or any other value keeps them disabled. |
| `CLIENT_PROJECT_SPACE_SECRET` | Stable, private HMAC key with at least 32 bytes. Used to hash access codes, session tokens, and rate-limit identifiers. |
| `CLIENT_PROJECT_PREVIEW_ORIGIN` | Fixed HTTPS origin for protected preview deployments, with no path, query, or fragment. |
| `CLIENT_PROJECT_PREVIEW_TOKEN` | Server-only bearer credential of at least 32 bytes, required by the preview origin on every request. |

Generate a secret locally, then configure it in the server environment:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Keep the HMAC secret stable and back it up securely. Rotating it invalidates
existing project access codes and sessions; issue new codes after rotation.
Never paste either secret into chat or commit it to source control.

The preview origin must enforce `Authorization: Bearer <CLIENT_PROJECT_PREVIEW_TOKEN>`
for every preview document and asset request. The application fetches preview
content from that one configured origin and serves it through an authenticated
project-space route; it does not redirect the browser to the upstream address.
Store only a relative path such as `/client-projects/example` for each project.
Configure preview builds to work below that path or use root-relative asset
paths. Do not configure a publicly accessible upstream preview: the application
cannot protect an origin that ignores its bearer credential. When the origin or
token is not configured, the preview gateway returns an unavailable response
instead of exposing a direct URL.

The access-code endpoint uses the first `x-real-ip` or `x-forwarded-for` value
as an HMAC input for its database-backed limit of five attempts per 15-minute
window. Only trust forwarded-IP headers from a proxy that removes client-supplied
values and writes its own. If the deployment cannot guarantee that, configure
the proxy before enabling code entry.

## Using the feature

1. Apply and verify the migration in the intended environment.
2. Configure the server-only values above. Leave the feature flag off until the
   preview origin is protected and required settings are present.
3. Set `CLIENT_PROJECT_SPACE_ENABLED=true`.
4. An active `super_admin` or `admin` with the required AAL2 session, or a
   project-authorized `manager` with the required AAL2 session, opens a project
   and selects **Client Project Space**.
5. Add included and excluded scope, stage updates, and an optional protected
   preview path. Save settings, then generate an access code with an expiry of
   1–90 days.
6. Copy the generated code from the one-time result and share it with the
   intended client using your approved channel. The workspace does not send
   email or retain the plaintext code.
7. Issue a new code to renew access; issuing it revokes the previous code and
   its sessions. Use **Revoke** to end access without issuing a replacement.
   Disabling the project space also revokes all issued codes and sessions;
   issue a new code after re-enabling it.

Codes are generated from 256 random bits and stored only as keyed hashes.
Sessions are opaque, `HttpOnly`, `SameSite=Strict` cookies whose hashes are
stored server-side. Every page and action validates the session, code expiry,
revocation state, and project-space enablement. Client actions cannot select a
project identifier; the validated session determines the only project they
can access.

Shared files are private PDF/JPEG/PNG uploads limited to 5 MB. The server checks
file signatures, stores objects in a private bucket, and issues short-lived
download URLs only after checking project access and recording an audit event.
Client messages cannot be marked internal; internal team notes are excluded
from the client query.

The project-access and project-space pages, APIs, and protected preview carry
`noindex`/`nofollow` metadata or response headers. The public `/development`
service page remains indexable. Its consultation action opens the visitor's
email application to compose a message to `business@quozira.com`; the workspace
does not send email or connect to a mail provider.
