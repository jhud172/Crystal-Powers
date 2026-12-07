# Database and product platform audit

Reviewed 7 December 2026 in `James/next-migration`. The Crystal Powers Supabase project reports PostgreSQL 17.11 in Ireland. A read-only metadata query observed a successful Flyway V0 baseline and all 93 released versions through V115. All 72 SQL migration checksums match the released files. V87 is Docks and V66–86 are absent. The candidate migrations are not applied to the hosted database. The hosting plan, restore settings and application connection configuration were outside this check.

## Recommendation

Keep PostgreSQL and the existing managed database while the Next.js migration proceeds. A third product does not justify an engine or hosting move. First improve product ownership, identity and onboarding; changing the database provider at the same time would add recovery and operational risk without resolving those design limits.

Priority order:

1. Preserve released schema history and make one process responsible for migrations.
2. Introduce product-neutral identity and explicit memberships without merging permissions.
3. Separate product lifecycle, billing and privacy choices in the dashboard.
4. Verify recovery and cross-product isolation before adding another product.
5. Reconsider hosting or a PostgreSQL major upgrade only for a measured requirement.

## What the current source establishes

| Area | Evidence and consequence |
| --- | --- |
| Shared persistence | `application.properties` configures one datasource and Flyway chain. Powers and Docks tables share that migration lifecycle; table prefixes are not independent database ownership. |
| Powers principals | V11 defines `client_account` with a workspace, credentials version and linked requests. Staff/owner sessions and permissions remain separate. |
| Docks principals | V87 defines `docks_account`, `docks_identity` and account-owned devices. Later migrations add bearer sessions, trials, subscriptions, household seats, reports and consent. |
| Explicit account linking | V112 makes `docks_client_link` one-to-one in both directions. `ProductAccountLinks` requires an existing browser grant and checks active client state plus credentials version. It does not merge matching email addresses. |
| Session revocation | `ClientSessionFilter` revalidates linked client sessions against the current product grant and link. Preserve this behaviour during migration. |
| Product-specific lifecycle | `DocksAccountDeletion` requires recent verification, holds deletion for unsettled billing and detaches eligible financial records before deleting the Docks account. Deletion of a link is not deletion of a Powers client account. |
| Dashboard | The candidate shows verified Docks membership alongside a distinct Powers workspace entry. Billing and Account have direct private routes. Product billing, project payments and account deletion retain their respective scopes. |

These are design constraints, not demonstrated security defects. Supporting files are `src/main/resources/db/migration/V11__client_workspace.sql`, `V87__docks_accounts_and_devices.sql`, `src/main/java/db/migration/V112__docks_client_product_links.java`, `service/ProductAccountLinks.java`, `security/ClientSessionFilter.java`, `service/DocksAccountDeletion.java` and `frontend/src/features/account/ProductDashboard.tsx`.

## Product integration design

**High: establish neutral identity without shared authority.** V138–V139 introduce a common account registry and explicit product memberships. The initial adapter anchors verified and existing Docks accounts and preserves their IDs and client links. A second product must supply its own verified enrolment and account-linking adapter. Require proof of control of both existing accounts for linking; never grant access merely because email addresses match. Product membership must not confer staff roles, client workspace access, billing administration or consent for another product. Do not silently convert the existing one-to-one client link into unrestricted many-to-many access.

**High: make lifecycle and financial ownership explicit.** New product records need clear account/product ownership and foreign keys. Keep device entitlements, paid subscriptions, trials, household membership and provider event handling product-qualified. Model “leave this product”, “disconnect a workspace” and “delete the whole account” separately. Preserve billing holds, retained financial history, test/live isolation and webhook deduplication. A generic account screen must not promise universal deletion when individual product controls cannot deliver it.

**Medium: replace Docks-shaped navigation with a product-aware flow.** Use an account overview showing available products and enrolled products, with product-specific status and next steps. Keep common identity/security controls in Account. Show an explicit product context for devices, billing, support and data choices. Powers client and staff workspaces should remain distinct access contexts with visible role information. Switching products should preserve safe navigation and pending edits, while sign-out must clearly state whether it ends one workspace, one product session or all sessions.

**Medium: define finite onboarding.** A new product should follow: sign in, select product, review its terms and optional data choices, enrol, then enter its workspace. Existing customers should see their retained records without being forced through new sign-up or consent for unrelated features. Provide recoverable states for unavailable sign-in, unlinked workspace, expired grant, pending payment and failed enrolment. Keep activation decisions on the server.

**Verified navigation issue:** the live Docks page links to `/account/dashboard/billing`. Billing and `/account/dashboard/account` returned HTTP 404 on direct requests, while `/account/dashboard/docks` returned 200. The React router exposes both paths, but the Spring page metadata allowlist omits them. The candidate adds both exact paths to the server allowlist and checks direct entry and noindex. Unrecognised dashboard paths still return 404. This is a website routing finding.

## PostgreSQL and hosting choice

PostgreSQL 17 remains supported until 8 November 2029. Upstream lists 17.12 as the latest maintenance release, so check Supabase's available maintenance updates for the hosted 17.11 instance. PostgreSQL 19 is newer, but it does not resolve the migration or account design issues. Treat a major-version upgrade as a separate project when a feature, workload or support deadline warrants it. [PostgreSQL versioning policy](https://www.postgresql.org/support/versioning/) · [Supabase upgrade process](https://supabase.com/docs/guides/platform/upgrading)

**Supabase is the default continuity choice** because this source already integrates PostgreSQL and private Supabase media. Its official guidance supports direct database connections for migrations, backup/restore and replication, with pooled connections for suitable application workloads. Keep a distinct migration connection and preserve TLS verification; do not assume a transaction pool reproduces every migration/session behaviour. Existing region, backup tier, access policies and contract acceptance remain separate checks. [Supabase connection guidance](https://supabase.com/docs/guides/database/connecting-to-postgres)

**Render Postgres is an alternative when co-location or operations justify a move**, rather than a prerequisite for Next.js. Render documents same-region internal database connections. Moving requires a database migration, connection-limit/TLS review and a tested cutover; it does not replace the private object-storage integration. Compare total hosting, backup, storage and recovery costs after measuring requirements. This review does not establish that Render is cheaper or faster for this application. [Render Postgres connections](https://render.com/docs/postgresql-creating-connecting)

## Schema and CI ownership

Preserve the released 93 migrations through V115. The migration branch appends the original checkout's 22 commercial migrations at V116–V137 in their existing dependency order. V138–V139 add and protect the account registry. SQL bodies remain identical. The new Java protections also revoke direct grants to Supabase's service role for the new private tables. Any database that has already applied the old commercial V66–V87 series needs a separate transition. The hosted Powers history qualifies for rehearsing the additive path because it uses the Docks V87.

Keep one authoritative migration runner during the Java-to-Next transition. Next handlers must not create a second schema history or run automatic ORM schema synchronisation alongside Flyway. The candidate CI workflow checks changes against each pull request's base SHA and runs a populated PostgreSQL upgrade alongside Docks journey and packaged route checks. When adding a product, reserve a stable product key and a table namespace, add its tables to the explicit backup inventory, and assign the next unused migration version. Product modules should own their tables and typed contracts. Avoid an all-purpose JSON table for identity, entitlements or payments.

The backup inventory includes the three latest Docks tables, all 16 new commercial tables and the four shared product tables. Backup rejects unfamiliar application tables in the shared `public` schema, regardless of prefix. If a future module uses another schema, extend and test backup and restore coverage for it before release.

## Contract for a new product

Give the product a stable key in the registry and own its domain records in its own tables. Register product membership only after verified opt-in. The adapter must prove ownership of both accounts before attaching an existing product account to a shared account. Enrolment and removal must lock the shared account row and use one transaction for membership and mapping changes. Use foreign keys to the product membership for records that must belong to it, and define explicit retention for records that outlive membership.

Authorise all operations with the server-side product, role and workspace checks relevant to that request. A Docks browser grant reports Docks membership only. A Powers client workspace still requires its own session or the existing explicit link. Add tests for cross-product reads and writes, cancellation and retries, credential changes, the effect of removing just one product, and backup/restore before activating the integration.

## Verified candidate

On synthetic PostgreSQL 17, the test built the released V0–V115 history, inserted a Powers workspace, request, client and linked Docks account/device, and applied V116–V139. It compared the prior history and records, checked all three new processing permissions default to off, verified private-table access was revoked for the fixture roles and confirmed a repeat migration applied zero changes. The six Docks journey tests also passed on the combined PostgreSQL schema. All 341 Java tests passed in the default test task.

The packaged app returned 200 and noindex on the Billing and Account URLs and 404 on unknown dashboard paths. Next.js and Vite production builds passed. The local Next.js preview served the two URLs and forwarded the health check to the Spring backend. The dashboard passed 40 browser assertions across 16 synthetic cases at 390px and 1440px, including keyboard access, role-specific actions and linked-workspace access.

The combined PostgreSQL backup restored into an empty disposable database. It contained all 100 application tables including Flyway history. The restored fixture retained the account link, device, Docks product membership and V139 history. The test verified the portfolio media fixture's SHA-256 digest after restore and confirmed the relevant Supabase roles had no direct read access to the tested registry tables. This verifies the local recovery path with synthetic records and bytes. The hosted recovery exercise still needs a protected target and independently retained encryption key.

## Staged verification and rollback

1. **Baseline:** inventory the actual database version, applied migration checksums, extensions, table ownership, provider settings and recoverable backups through authorised metadata. Freeze the relevant source and API contracts. Do not infer these from example configuration.
2. **Additive identity slice:** add mappings and product memberships with default-deny access. Test linking only after both-account proof, existing-account conflicts, revoked/expired grants, credentials changes, cross-product/cross-workspace denial and unchanged owner MFA/CSRF boundaries.
3. **One product onboarding slice:** test new and returning users, cancellation/retry/idempotency, product-specific terms and data choices, roles, product switching, pending-edit protection and keyboard/mobile error states. Preserve desktop authentication and entitlement protocols.
4. **Lifecycle and recovery:** test paid/unpaid/test/live separation, duplicate/out-of-order webhooks, account and product removal, retained billing records and a real database restart. Rehearse populated restore, including separate private-file recovery: Supabase database backups do not include Storage file objects. [Supabase backup limits](https://supabase.com/docs/guides/platform/backups)
5. **Controlled cutover:** retain the old route until its new implementation passes parity. Stop competing writers before switching ownership. Keep new schema additive so the previous application can still read required records. If rollback is needed, stop new writers and restore route ownership; reconcile any external payment or message before retrying. Restore backups into a verified fresh target rather than overwriting an unknown live database. Destructive schema cleanup follows a separate release after rollback compatibility is no longer needed.

A live metadata-only Storage check on 7 December found one private project-media bucket with two objects, both referenced by portfolio media records. Neither object was downloaded. The application inventory covers those keys, but provider backup availability, the recovery key and a protected destination for an actual restore still need verification.

The candidate contains the shared account foundation, Docks enrolment and deletion behaviour, and Power/Docks dashboard separation. New-product sign-in and onboarding require a product-specific implementation. The hosted schema remains at V115.
