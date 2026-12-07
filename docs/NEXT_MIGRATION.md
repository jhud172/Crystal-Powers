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

The preview binds to `127.0.0.1:18085`. It renders the existing React browser routes with a Next.js App Router entry and retains React Router's navigation guards and fragment handling. Unknown document routes return 404. The six legacy HTML addresses return 302 and carry their query string. Preview responses carry noindex.

Configure CRYSTAL_DATABASE_URL as a PostgreSQL URI with no query or fragment. Use a disposable local Flyway-migrated database for development. Remote database connections verify TLS. Both application processes can use the same fixture while migrating. For local media, set MEDIA_PROVIDER=local and set MEDIA_DIRECTORY to the same absolute fixture path in both processes. Supabase media uses the existing bucket and server-only credentials. Docks release metadata, download gating and terms use the same configuration names as Spring.

The API proxy forwards the remaining routes and methods to loopback port 18084 by default. Set CRYSTAL_PREVIEW_API_PORT at runtime to select another local fixture port. The existing production Dockerfile remains the release path while private API and provider parity are in progress.

The migration verifier compares SQL and Java history with the pinned release and fails on collisions, edited/missing released migrations, or newly added migration numbers below the release ceiling. It checks source history and does not connect to a database.

## First verified batch

- Next.js 16.5.0 and React 19.3.1 build successfully with Node.js 24. React Three Fiber 9.8.2 declares compatibility with React 19.3. The Vite build also passes and reports its large Three.js chunk warning. The npm audit reported zero known vulnerabilities for the resulting lockfile.
- The source-history verifier passes on all 93 released migrations. Its seven tests exercise duplicate versions, prior-version additions and changes to released migration files.
- A disposable PostgreSQL 17 database applied 93 migrations through V115. The six Docks customer-journey tests passed on PostgreSQL and H2. Later batches exercise the populated upgrade and synthetic restore described in the audit. Production recovery and upgrade remain open.
- A browser rendered the Docks landing page and the account dashboard. The loopback bridge returned HTTP 200 for its session and sign-in availability checks, public projects and health. The preview fixture does not enable real provider sign-in.


## Native public API batch

Next.js 16.5.1 uses PostgreSQL directly for published project list and detail, project media publication checks and the Docks feature policy snapshot. Download metadata, the signed installer redirect and Docks terms are also handled by Next.js. The native project reader returns published revisions only and projects approved DTO fields. The media reader enforces the owning project's published references on every read. Both runtimes use the same Docks feature catalogue. The release feed and terms preserve the existing configuration and fail closed when it is missing or invalid.

The API dispatcher selects native code for the migrated public reads and preserves Spring handling for other methods on those paths. Privacy publication, enquiries, identity, private workspaces, Docks device enrolment, payments and worker operations still use Spring. Flyway remains the schema owner. This batch introduces no new database migrations.

The loopback parity script at frontend/scripts/verify-next-public-parity.mjs compares both servers on a seeded PostgreSQL fixture. Its data includes a published project with a newer unpublished revision, a draft-only project, an archived project, a published image and an image referenced only by the newer draft. It also expects one configured Windows release for version 1.2.3.0 and a feature policy override. Use the isolated local fixture only. The script compares exact statuses, cache semantics and response bodies, plus private route denials, redirects and Next document status.

The checked build passed 37 HTTP parity assertions on a disposable PostgreSQL 17 database, including the default and overridden Docks feature policies. The unpublished project, its API and its image returned 404 on the next request. Nine native route and page checks then passed with Spring shut down. The Next.js and Vite production builds both passed. The pull-request workflow runs the Next build and Docks release unit tests alongside the existing Spring QA.

The terms acceptance in this fixture covers withheld publication. No provider asset or hosted records were accessed in the migration checks. Conditional privacy page metadata still uses the Spring publication status. The local PostgreSQL and application processes were shut down after verification.
