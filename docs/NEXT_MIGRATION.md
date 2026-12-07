# Crystal Powers and Crystal Docks Next.js migration

The reference release is `12aa636b7fc6fa6ba5a47df6e0607a00cca00df6`. It already contains the integrated Crystal Docks website and its Docks database migrations. Work in `James/next-migration` preserves the original checkout and its unfinished changes.

1. Run the current React experience under Next.js and verify routes, browser navigation, forms and static assets. Keep the existing same-origin API contract during this stage.
2. Preserve released Flyway history. The candidate adds the unpublished commercial series at V116–V137 in dependency order, preserving the released Docks V87. A read-only hosted history check verified that the old commercial sequence was absent from the Crystal Powers Supabase project. Synthetic populated PostgreSQL upgrade and backup/restore passed. V138–V139 add the shared product registry and a Docks identity adapter. Databases that previously ran the old commercial V66–V87 sequence still require a separate transition. See [the database and product platform audit](DATABASE_PLATFORM_AUDIT.md) for the evidence and remaining rollout checks.
3. Port backend capabilities in batches. Start with public read routes and enquiry submission, then identity and project access, Docks entitlements and device linking, reports and uploads, and billing and provider callbacks. Match response shapes, sessions, CSRF, permissions, idempotency, durable operations, raw webhook verification and the desktop client protocol before switching each route. Keep existing Flyway migrations executable during the transition.
4. Rehearse the release against disposable PostgreSQL and provider fixtures. Verify old and migrated data, the browser and desktop journeys, startup after recovery, and rollback. Deploy the complete replacement only after these checks pass.

## Local preview

Use Node.js 24 and the committed npm lockfile. Run from this worktree:

```powershell
python scripts/verify-next-migration-history.py
npm --prefix frontend ci
npm --prefix frontend run next:build
npm --prefix frontend run next:start
```

The preview binds to `127.0.0.1:18085`. It renders the current browser routes with a Next.js App Router entry while preserving React Router's navigation guards and fragment handling. The API bridge targets a local backend on port 18084 by default. Set `CRYSTAL_PREVIEW_API_PORT` at build time to select another local fixture port. The preview is marked noindex. The existing Vite build and Render production Dockerfile remain the release path until backend and deployment parity pass.

The migration verifier compares SQL and Java history with the pinned release and fails on collisions, edited/missing released migrations, or newly added migration numbers below the release ceiling. It checks source history and does not connect to a database.

## First verified batch

- Next.js 16.5.0 and React 19.3.1 build successfully with Node.js 24. React Three Fiber 9.8.2 declares compatibility with React 19.3. The Vite build also passes and reports its large Three.js chunk warning. The npm audit reported zero known vulnerabilities for the resulting lockfile.
- The source-history verifier passes on all 93 released migrations. Its seven tests exercise duplicate versions, prior-version additions and changes to released migration files.
- A disposable PostgreSQL 17 database applied 93 migrations through V115. The six Docks customer-journey tests passed on PostgreSQL and H2. Later batches exercise the populated upgrade and synthetic restore described in the audit. Production recovery and upgrade remain open.
- A browser rendered the Docks landing page and the account dashboard. The loopback bridge returned HTTP 200 for its session and sign-in availability checks, public projects and health. The preview fixture does not enable real provider sign-in.
