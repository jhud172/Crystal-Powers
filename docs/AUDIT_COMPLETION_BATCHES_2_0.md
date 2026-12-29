# Crystal Powers 2.0 — completion checklists and batch execution

## Crystal Powers 3.0 · global UI preferences

This local update builds on the accepted 3.0 preview below. The final package has SHA-256 `3bfbddb50dbc9c64ff69c0db1659ffb7722f35a82a86d634e972dae2b536c1e3`. It uses the current Studio navigation, real project preview and optional 3D artwork. Charlie and the welcome tour remain absent.

| Area | Result and local evidence |
| --- | --- |
| Appearance and navigation | System follows device changes until a visitor pins one of the five appearances. The picker supports a return to System, cancellation, blocked cookies, touch and Escape. Mobile menus close on the current page. Reading progress follows changes in page height. Covered by `verify-system-appearance-browser.cjs`. |
| Home, Services and Contact | The project and its caption share one frame. Pointer lighting follows the edge of a stationary button. Keyboard and touch keep the same actions. Stage transitions follow order and distance, including rapid reversal. The Services enquiry link has a 44 px minimum target. `verify-preferences-browser.cjs` passed 60 checks in each of Chromium, Firefox and WebKit. Both the website builder and enquiry retained the draft through step changes. |
| Crystal Studio and Prism Gate | The blue glass model reacts to light and movement. Changing 3D detail now restores the still image during preparation. `verify-scene-startup-browser.cjs` passed 95 checks on the preceding package, including failed shader recovery and a phone fallback. The last two product adjustments touched only the enquiry link and billing icons. |
| Crystal Docks and accounts | Touch swipes, keyboard repeats, return motion and the sign-in door passed across five widths. Downloads remain public. The final Docks session test used synthetic accounts and intercepted checkout and portal pages. Existing prices, authorisation and provider settings are unchanged. |
| Verification | The release run passed 359 backend tests with no skips. The final frontend build and repack matched all 189 expected static files with no stale entries. The final browser pass covered 24 routes at two sizes in each engine, 144 visits in all, plus 32 automated accessibility scans in Chromium. The metadata check covered 33 documents. The local comparison includes 13 paired views. |

The six measured journeys took the same number of actions as before. Home to an editable enquiry still takes one click. Across five routes, a new visit transferred 3,798 to 4,247 additional resource bytes. Median local Home LCP was 324 ms compared with 300 ms previously. There was no measured layout shift. These are three new visits per route and build in mobile Chromium emulation on loopback, with other tests running. They provide no basis for claiming faster real-world loads. The optional Three.js chunk still triggers the build size warning.

The preview uses a local database and fixtures. Physical devices, real provider sessions, production traffic and commercial outcomes were outside this pass.

## Crystal Powers 3.0 · local acceptance

The preview starts from release `f0fec7c` in the isolated `James/crystal-experience` worktree. The packaged preview and the independent build have SHA-256 `46222c872aeef0d7101e85c1225430e473538cf8f8af0fde43b5e03336c398d5`. This round stays local.

| Weight | Outcome | Evidence |
| --- | --- | --- |
| 25% | Help visitors choose a service and see published work in context | Home links directly to three different examples. Work compares real desktop and phone captures. The public journey passed 93 checks per engine, including 320 px, draft recovery, and unavailable artwork or preview. The portfolio suite passed 250 checks. |
| 20% | Let visitors try a design, understand costs and edit an enquiry | The pottery example offers two layouts, three palettes, three tasks and two sizes. The plan requires a separate opt-in. The design and existing planner passed 56 and 72 checks per engine. |
| 20% | Show clients the next decision and what has changed | Quote differences, shared work, proposed changes, stale approvals, handover and optional aftercare passed across three engines. The two-session rehearsal exercised the packaged API and PostgreSQL. |
| 15% | Find missed follow-ups and compare outcomes | Four inbox views include due and undated work. The owner can compare 7, 30 or 90 complete UK days by enquiry date. The report separates quoted, invoiced, paid and refunded amounts. Sales passed 108 checks per engine, with additional permission and date tests in Java. |
| 20% | Rehearse the journey, compare load cost and repeat independent review | Two fresh reviews of the corrected package found no outstanding material issue in scope. Chromium, Firefox and WebKit covered 24 routes at two widths each. All 189 packaged assets matched. |

### What changed after testing

- A distinct print studio replaced a second view of the booking example on the systems route. Both original booking links still work. Visitors can compare revised proofs, undo a decision and request relevant features. The print example passed 120 checks per engine.
- The interactive example lets the visitor try the task their customer would complete, then carry the result into a brief. Visitors can inspect the design without choosing any paid options. Editing extras retains the layout, palette, task and size. Changing from workshops to a journal and explicitly removing the booking form brings the example to £394.98. Existing notes stay editable.
- A faint draft icon, a phone comparison above the viewport and draft protection for package-only or support-topic-only visits were corrected. The client panel now makes clear which version an approval covers after a change is agreed.
- Loading the whole Services page on demand raised the first local median largest contentful paint from 164 to 428 ms. The final version renders prices, links and headings immediately and loads the artwork separately. Delaying or failing the illustration leaves the builder usable. A failed design preview offers a keyboard route back to the brief.
- The last two reviewers checked the corrected app on desktop and mobile. The first repeated the delayed and blocked downloads, checked the £419.98 estimate and returned to a selected package. The second used a keyboard and a 320 px touch viewport to compare proofs, approve only the current artwork and revise the selected features without duplicating or overwriting the visitor’s own text. The private design reviews used source and synthetic screenshots. The separate automated journey exercised authenticated actions.

### Measured comparison

Local Chrome, emulated 390 × 844, native CPU and unthrottled loopback. Both apps used matching local project fixtures. The table compares three new browser contexts per route and build, alternating the order. One repeat visit per route and build brought the total to 40. Times are medians. Transfer counts cover subresources reported by the browser.

| Route | Release LCP | Preview LCP | Release bytes | Preview bytes |
| --- | ---: | ---: | ---: | ---: |
| Home | 232 ms | 232 ms | 891,403 | 893,579 |
| Case study | 188 ms | 184 ms | 441,034 | 443,210 |
| Services | 164 ms | 164 ms | 243,587 | 251,112 |
| Contact | 140 ms | 140 ms | 243,587 | 245,763 |
| Docks | 448 ms | 436 ms | 254,484 | 256,662 |

Services transferred an extra 7,525 bytes. The other measured routes each added 2,176 to 2,178 bytes. Median LCP was unchanged on Home, Contact and Services. The small differences on the case study and Docks are within the variation of these short runs. No layout shift was recorded on the final package. These measurements cannot predict real-user speed, conversion or revenue. The same six tasks took the same number of actions in both builds. Home to an editable enquiry, case study or website builder each took one click. The enquiry took six further actions to review, the builder took five and the app service route took two clicks from Home to the enquiry.

### Verification and limits

- The repository release script built the frontend and Spring package and checked fonts, models, animation and poster delivery. All 359 tests passed without skips on H2 and isolated PostgreSQL. The PostgreSQL test run used byte-identical Java sources and tests with an earlier frontend bundle. The final browser rehearsal ran against the final package and a fresh PostgreSQL database.
- A synthetic retry saved one enquiry and one receipt. The notification failed with outbound mail disabled. Quote revision and acceptance produced one unissued invoice. Marking the enquiry won did not create a payment. Approval of a superseded version returned HTTP 409 and the current version could be reviewed. No real messages, invoices, payments or provider changes were made.
- All five appearances, touch, keyboard, reduced motion and targeted automated accessibility scans were covered. Metadata verification covered 33 documents and redirects, three share images and 24 internal links. Additional Chromium runs covered forms, retry, account permissions, billing, support, responsive artwork, motion, navigation and portfolio recovery.
- Earlier builds with superseded assets were excluded. A WebKit run interrupted a privacy-status read during rapid navigation. The test now requires the response to finish successfully before leaving the page. The final verification used the same package hash throughout. The existing large 3D bundle and deprecated Spring test annotation still produce build warnings.
- Real phones, assistive-technology user studies, production traffic, external delivery and live financial transactions were outside the local rehearsal. The preview uses synthetic accounts and approved project fixtures. No deployment was performed.

## Discovery to aftercare · local acceptance

The isolated `James/crystal-growth` worktree starts at `dc0d289a3b2c05b6782edd5ca4c1ad9405624de7`. Compare the exact candidate with the archived production build on loopback using separate disposable databases. Keep delivery, payments and external messages off. Credit only verified outcomes.

| Weight | Visitor or team outcome | Evidence |
| --- | --- | --- |
| 20% | Try both sides of a booking and keep the useful features | Passed both confirmation paths, decline, reset, private draft protection, editable selection changes and lazy loading. |
| 10% | Find a relevant service, published work and optional design notes | Passed four direct pages with slash and query variants, links, canonical metadata and the two approved screen notes. |
| 15% | Compare two priced plans against actual needs | Passed task, capacity and extra-page comparisons against the existing package catalogue. No paid default. |
| 10% | Export a private-data-free plan and review it before resuming | Passed text export, preview, cross-service protection, repricing, tamper checks, preserved message and file exclusion. |
| 15% | Review, revise and accept the current quote with a single draft bill | Passed a private draft, a change request, version two acceptance and exactly one unissued £450.50 draft with the £25 monthly item kept separate. |
| 10% | Review a delivery, agree changes and request aftercare | Passed feedback, a priced change, rejection of a stale decision, approval of the new version, handover receipt and aftercare request. |
| 10% | Track due work and reconcile qualified enquiries with payments | Passed the qualified, overdue and won workflow. The owner saw the reviewed quote, zero invoiced and zero paid on the draft. |
| 10% | Verify the connected journey, access, performance and recovery | Passed the synthetic customer and owner journey, role and retry checks, browser suites, paired baseline comparison and database recovery rehearsal. |

**All eight local milestones passed (100%).** The effect on enquiries, retained revenue and repeat work remains unmeasured.

### Scope of the evidence

The end-to-end check uses one loopback Spring Boot process, a fresh PostgreSQL database, local copies of the approved screenshots and separate synthetic owner and client sessions. It runs the actual booking, plan download and restore, enquiry retry, inbox, two revisions, invoice draft, owner report, delivery and aftercare workflows. An isolated setup token exists only for this run. The public form stores one request and one receipt across two attempts. Disabled mail produces a saved-request warning and zero outbound notifications. A synthetic quote, approval or won status is never evidence of cash received.

Comparison and download live under Services. The optional booking and service pages have stable addresses under `/examples/booking` and `/services/{websites,apps,systems}`. The two notes are bound to the published media IDs. When replacing Clare’s desktop or mobile capture, review the note text and positions against the new image before adding its ID. The illustrated photography studio is fictional.

Client and team decisions are manual. Approval applies to the identified delivery version, description and URL. A remote preview may change in place, so use a distinct, immutable preview address for each release. Quote expiry uses the UK calendar date. Mixed quotes prepare only the one-off draft. Review recurring work independently. No quote, delivery, reminder or report action emails a customer, charges a card or starts a subscription. Treat a follow-up as a task for human review.

The report counts only requests reviewed as sales. An unreviewed request stays outside both the conversion count and linked amounts. Review the backlog, exclude support, tests and duplicate enquiries, and resolve any flagged payment allocations before drawing conclusions. The two source labels identify the submitted form. They do not identify an advertising channel. To evaluate an authorised future release, compare equally mature cohorts by service and form source using reviewed counts, paid counts, retained revenue and refunds. Record the time window, backlog and sample sizes. No business lift is inferred from local fixtures.

### Timing and task length

Both builds ran on the same machine with separate loopback databases. The table gives median largest contentful paint in milliseconds for three fresh Chromium sessions per route and build at 390 × 844 pixels. The 40 visits included one extra warm visit per route and build, excluded from these medians. Transferred resources increased by 3,175 bytes on each route. Home went from 888,228 to 891,403 bytes. The interactive example loads separately. This small local sample cannot establish a real-world speed change.

| Page | dc0d289 (ms) | Candidate (ms) |
| --- | ---: | ---: |
| Home | 628 | 540 |
| Clare’s case study | 488 | 432 |
| Services | 424 | 432 |
| Contact | 416 | 420 |
| Docks | 432 | 432 |

The six measured tasks took the same number of actions on each build. Home to editable enquiry took one action and reaching review with the sample contact details took six more. Opening the featured case took one action. Opening the builder from Home took one action and reaching the priced review took five more. The app link on Home led to an app enquiry in two actions.

### Release rehearsal, 28 December 2026

The scoped backup now covers the three Docks tables from V113–V115 and the quote, delivery and sales tables from V116–V118. It rejects unrecognised sales tables. A second synthetic customer journey populated two quote versions, twelve delivery entries and one sales follow-up. After stopping that local app, the backup and restore comparison passed across 83 tables, 178 rows, three sequences and two media files. These figures describe a test database.

The previous build from dc0d289 also started on the upgraded schema 121, read the project list and retained the unpublished fixture and all six new migration records. In an emergency an application-only rollback to that revision can preserve later records. Pause new work in the affected features and check the actual schema and current writes before any rollback. The older app cannot manage quotes, delivery approvals or sales tracking. Use the matched snapshot procedure below if the database itself needs recovery.

### Verification and recovery

The package SHA-256 is `9e6f54b5af6caa7c7d9ff7db45c3b0d1f00a9d7e7974fddd597e386c986c5bc9`. The normal Gradle build matched the independently assembled copy. The inventory matched all 180 frontend files and the one backend static file byte for byte. Older packages were excluded after code changes. No dependencies, lockfiles, remote branches or production settings changed.

- The final H2 run passed all 356 cases without skips. The first full PostgreSQL run passed 298 of 356. The disposable server exhausted its 40 connections when starting the TeamWorkspaceTests context. A new local cluster with 160 connections passed all 103 rerun cases, including the 58 affected tests, the three new suites and the Spring routing tests. Together the two PostgreSQL runs have a pass for every test. Only the shared API error handler changed in the backend between those runs. The rerun used the final source and assets.
- Final package checks used Chromium, Firefox and WebKit at desktop and emulated touch widths. Each passed 44 route checks, 149 service and booking checks, 72 planner checks, the quote and delivery workflows and 53 sales checks. The booking suite covers all five appearances, reduced motion, keyboard and touch. An initial WebKit assertion after Back failed once. An isolated repeat and subsequent full suite passed. No physical phone or assistive technology session was used.
- Checked 32 direct documents and redirects, 23 internal destinations and three share images. Existing browser suites passed 163 enquiry checks, 64 retry checks, 133 interface checks, 55 home checks, 50 motion checks, 57 support checks, 20 client access checks and 31 billing checks. The portfolio suite passed all 250 checks on a separate local instance with the expected public URL and approved image fixtures. Local assertions cover unknown prices, file validation, private form retention, stale approvals, simultaneous decisions, retries and changes of role.
- Reproduce with the existing locked frontend modules, JDK 17 and the repository's release script. For a direct Gradle run, first build the frontend with `npm.cmd --prefix frontend run build`, set `SKIP_FRONTEND_BUILD=1` for the Gradle process, then run `.\gradlew.bat --offline test bootJar --no-daemon` and `python scripts/verify-packaged-assets.py`. Use only the documented loopback PostgreSQL test target and a new disposable database for `postgresTest`.
- Set `CRYSTAL_PLAYWRIGHT_MODULE` to the existing local Playwright module and `CRYSTAL_QA_URL` to the isolated package at `http://127.0.0.1:18084`. Run the browser scripts under `scripts` for growth, website-planner, project-quotes, project-delivery and sales. The connected script uses a fresh local instance with mail and payment providers off, an empty owner store, a synthetic setup token shared only in memory via `GROWTH_FIXTURE_TOKEN`, and a `GROWTH_WORK` scratch directory. Its `studio-running.json` identifies the running JAR and port. Pass the JAR stem as the argument. Never run the connected test on a live service.

For an authorised release, keep a tested pre-change database snapshot, media backup and the previous JAR together. Pause writes before taking the snapshot. Start the new JAR against that schema and allow Flyway to apply V116–V121 before making it available. Verify the protected tables, private sessions, published work, contact and price paths before reopening writes. The local rehearsal kept an existing unpublished record through migration from 115 to 121, checked all three new tables for row-level security and restored the backup into a fresh isolated database. The previous JAR and schema 115 then served health successfully with that record intact. An application rollback should use the matching restored database. If writes have resumed, first preserve and reconcile new enquiries, quotes, approvals and financial records. Never edit the migration journal to force a downgrade.

## Studio upgrade, 27 December 2026

This local acceptance record is separate from the historical 2.0 checklist below. Start at `7e4fcf311ce410d16d85a813622ce13f43780b40` on `James/crystal-studio-upgrade`, in the sibling `Crystal-Powers-Studio` worktree. The public index matched the baseline build's JS and CSS filenames. Preserve both older worktrees and their independent edits. The studio integration owner joins and verifies the batches. The public, Docks and private workflow owners test their respective changes with synthetic data.

The goal is a fast route from seeing a real build to understanding the price and sending a useful brief. The service-led and project-led openings were compared at 390 and 1440 pixels. The project-led version shows the approved desktop design with its mobile alternative, the offer and a direct action. Use the published collection only. The only verified client example was Clare’s Life Celebrations. No automated greeting or tutorial should return. Keep the independent Prism Gate and optional Support text chat.

| Batch | Share | Owner and acceptance evidence |
| --- | ---: | --- |
| CP1 | 5 | Integration. Verified baseline, isolated branch, before captures and three cold visits plus a warm revisit per route. |
| CP2 | 10 | Integration. Direct visits, storage denial, optional Support, menu and navigation. |
| CP3 | 15 | Integration. Home, appearance, design comparison, motion, fallbacks. |
| CP4 | 15 | Public. Work, case, Studio, package choices, price and monthly treatment. |
| CP5 | 15 | Public. Support, attachments, review and retry. Integration checks a single persisted row. |
| CP6 | 10 | Docks. Public pages, releases, account access, recovery, dashboard and billing. |
| CP7 | 10 | Private. Client, team and owner permissions, drafts and signed-in journeys. |
| CP8 | 10 | Integration. Discoverability, accessibility, recovery, routes, performance and lifecycle. |
| CP9 | 10 | Integration. Candidate inventory, independent review, regression checks and local handover. |

Local acceptance is complete for CP1 through CP9, totalling 100% of the local scope. Production release is separate.

### Accepted behaviour and test evidence

The preview package has SHA-256 `0ed3453428b1c4b2c2fd457a43c1ff977a18712d5ab59bbc4f2a33f5d2c1c76b`. Its entry assets are `index-Bfy3vkf6.js` and `index-CC086dBq.css`. Evidence for this session is held locally under the chat's `studio` folder, with repository browser reports in ignored `.codex-runtime/qa`. Use `optical-prism-gate.log` for the corrected final Prism Gate run. A previous test pressed Escape before the new appearance had finished applying, cancelling the choice.

* The desktop homepage brings the real site alongside the offer. A 390 px phone shows both actions and the project without dismissing a greeting. A missing or malformed project response leaves a usable service path and a working retry. There is no first-visit state, tutorial download or assistant call in the entry path. Optional text chat opens within Support. Closing it or leaving the page clears its memory.
* A first-time visitor used to dismiss the welcome before seeing the offer. The project capture also required opening the experience. It is now visible on arrival, and the case study is one link away. The Services link still takes one navigation from Home, with the starting price visible immediately on the new Services page. In the 390 px comparison, the first usable chooser moved from about 1,289 px to 541 px down the page. Website support still takes one route choice from Support. A topic link now carries the issue into the form.
* Counting page and stage actions from the case study, the old journey used Discuss, Review and Send plus a mandatory reply-method choice. The new one uses Discuss, Continue, Review and Send with email already selected. Both carry the example. Three manual inputs replace four for an ordinary email reply. This is one fewer required decision, with the same total action count when including the previous selector. Optional input, scope, files and drafts survive internal navigation in that tab. Reloading or closing the tab clears them. Users may also explicitly reset the draft.
* Real synthetic POST requests on a fresh PostgreSQL preview returned the same ID and key on retry. The count changed from zero to one enquiry and one receipt, with one failed notification and zero sent. With delivery switched off, the expected 503 response displayed the saved state. Separate isolated and simulated cases cover slow replies, file errors, validation, success, re-entry, altered requests and duplicates.
* Edge passed 750 commercial checks across the enquiry, retry, illustration, immersive and liquid controls suites. Another synthetic H2 owner session ran 249 checks including MFA, private uploads, publication, conflicts, revision rollback and archive. Its evidence is in `studio/portfolio-7d73f12b/.codex-runtime/qa/portfolio-pc/report.json`. The case screen fits 42 combinations of device choice and width in the PostgreSQL preview. Docks browser fixtures cover three sizes and four account scenarios. The actual loopback route verifier confirms an unlisted installer, disabled sign-in providers and protected reports.
* The 21 private browser suites passed 1,250 checks using synthetic sessions. Five additional design audits passed 274 checks. Channels respect permissions, a changed grant hides the private content and clears the corresponding draft, the owner can find unpublished changes and the client view shows recent progress and outstanding actions.
* Chromium, Firefox and WebKit passed 36 route and width cases each. The Chromium sample included automated axe checks. Separately, 28 document and redirect checks, 19 internal link paths and three social image paths passed. The shell, navigation, public anchors, direct entry, Home, appearance, enlarged text, 200% and 400% Edge zoom, motion lifecycle and separate Prism Gate checks passed. Profile changes, reduced motion, keyboard focus, deliberate WebGL loss and recovery were exercised. The design reference passed 334 checks.
* Vite and TypeScript passed using the existing locked dependencies. Animation, font, Liquid Light, web asset and poster checks passed. Gradle ran offline with the freshly built frontend, and the package audit found 174 matching assets and no stale files. All 338 H2 tests passed. The isolated PostgreSQL baseline passed 338 checks. The updated Java sources passed 79 targeted PostgreSQL checks, including 28 for Docks. A combined filtered run left data between the Docks and owner fixtures. Both groups passed on independent fresh clusters. Do not infer that the order dependency has been repaired. The optional Three.js chunk still causes Vite's size warning. Home loads no 3D model on entry.

### Measurements

The comparison alternated the baseline and upgrade on the same PC with separate synthetic PostgreSQL databases. Chrome 159 ran at 390 × 844, 1× pixel density, native CPU and unthrottled loopback. Each version had three fresh contexts and one immediate revisit per page. Values below are cold medians. See `Crystal-Powers-review.html` for ranges, warm visits, transferred resources by type and 20 screenshots. No field INP, paid-project or conversion measurements were available.

| Route | Resources in kB, before → after | Requests | LCP in ms | Long-task excess in ms |
| --- | ---: | ---: | ---: | ---: |
| Home | 1,261.8 → 888.2 | 13 → 11 | 284 → 316 | 41 → 53 |
| Case study | 530.0 → 437.9 | 13 → 11 | 220 → 228 | 0 → 0 |
| Services | 332.6 → 240.4 | 10 → 8 | 204 → 204 | 29 → 35 |
| Contact | 332.6 → 240.4 | 10 → 8 | 200 → 176 | 15 → 8 |
| Crystal Docks | 248.4 → 251.3 | 11 → 12 | 452 → 488 | 0 → 2 |

Median layout shift was zero across the five routes. The first screen transferred 29.6% less on Home. A separate paint trace showed the old welcome graphic as the largest element and the real case-study capture in its place. That trade-off keeps the project immediately visible. Docks checks the terms endpoint before offering the link. Its extra request avoids presenting unpublished terms. Timing ranges overlap on short runs and the few milliseconds of movement on the case study cannot establish a durable change in speed.

Seven desktop Home → case → Back cycles retained 476 DOM nodes and 239 JS event listeners after collection, with no active project canvas. Used JS heap grew from 4.07 to 4.96 MiB and levelled off over the final two cycles. The settled preview switch took 5–14 ms to two animation frames using an in-page timer. The first unpaused automation run included a 615 ms outlier across the browser driver, followed by 18–31 ms. These diagnostic timings cannot predict first use on a real handset.

### Recovery and release boundary

Use the local preview at `http://127.0.0.1:18084/`. From the local review folder run `stop-studio.ps1` in PowerShell 7 to stop the isolated Java and PostgreSQL preview. Use `start-studio.ps1` to open a fresh synthetic instance. Never enter real personal data. The approved client captures are local fixtures. Privacy and terms data in this preview are samples.

For a production rollback, restore the last healthy Render deploy built from `7e4fcf311ce410d16d85a813622ce13f43780b40`. Revert the release commit on main before a later automatic deployment. Verify the health endpoint, public pages and published project after recovery. Leave the production database and storage intact.

For rollback, stop the preview and use the original worktree. Neither older checkout was changed. To restore the exact baseline alongside this work, run `git worktree add --detach ../Crystal-Powers-baseline 7e4fcf311ce410d16d85a813622ce13f43780b40` from the new worktree with a vacant destination. The session patch contains the complete source delta and can be checked with `git apply --check` from that fresh baseline. It is unnecessary to reset a working copy. No database migration is required for this change.

No deployment, mail delivery, live identity provider, payment, hosted AI or store transaction was attempted. Before release, review approved terms and privacy copy, production publishing permissions and installer availability, test the configured providers separately and check on physical phones and with assistive technology. Use authorised records to compare qualified enquiries per eligible visit, enquiry-to-paid conversion and booked value across matched periods. Deduplicate references and exclude spam, staff tests and general support. Keep personal messages and contact details out of analytics.

## Earlier audit

Started 30 October 2026 against `8d5bf15`, tracking the initial **24 open named audit items** and **eight phase sign-offs**. HUB-11, MOTION-03 and HUB-10 are now accepted locally: **135/156 checked,21 named items still open**. The main audit remains the acceptance authority. Completed implementation, local test evidence, real-provider evidence and owner sign-off are recorded separately.

## Execution contract

Objective: finish the outstanding user, operator and release journeys with reproducible evidence, correcting failures in their owning batch. Implement a coherent batch, run its grouped checks, fix failures and rerun affected checks before moving on. Reuse a passed result only while its source/build/provider scope remains valid.

Ownership: frontend routes/features/styles, backend controllers/services/security, private migrations, Blender assets and existing guarded scripts retain their repository owners. No implicit route/API/data contract change. No invented operating policy, client claim, provider delivery or physical-device result. Keep all credentials, runtime databases and private evidence ignored. Use disposable loopback fixtures for automated mutations; protect production and the existing owner identity.

Impact: the initial plan/reconciliation changed documentation only. Implemented batches now also correct original asset provenance, mobile project-card layout, pre-controller multipart errors and restricted Stripe key configuration, with guarded local QA tools. Existing routes, response shapes, schema and branding are preserved; multipart failure now returns its intended413. Private workflows retain keyboard/focus/reduced-motion and denial/session coverage. Provider activation needs the agreed test account and controlled procedure; payments stay sandbox-only. No external release has changed.

Completion criteria: every item below has evidence matching its real acceptance boundary, all applicable grouped checks pass for the final candidate, operating facts are confirmed, and James signs off PHASE-A–H. Local fixtures cannot close provider, real account, physical-device or owner-review gates.

Installation authority, 30 October: James grants standing permission to install the tools/dependencies needed for this work and asks for no further routine installation questions. This overrides the repository's installation-confirmation requirement for this session. Keep consequential business/provider changes, private credential/MFA handoffs and unconfirmed operating facts distinct from routine setup.

## Batch register

| Batch | Scope | Initial state / prerequisite |
| --- | --- | --- |
| B0 | Current baseline and audit reconciliation | Passed local build/contracts/package; H2 and PostgreSQL each283tests; private results recorded separately |
| B1 | Operating facts, privacy and service terms | Waiting for confirmed facts; James confirms none are decided |
| B2 | Company email and client correspondence | Technical preparation available; real inbox/account and controlled delivery acceptance required |
| B3 | Stripe sandbox billing | CLI authorised and selected sandbox verified; restricted-key mode guards tested; private application key/listener and actual payment journeys pending |
| B4 | Trusted private upload scanning | Local acceptance complete: actual engine/protocol, HTTP concurrency/quota and reviewer/member browser checks pass; hosted acceptance stays in B6/B8 |
| B5 | Motion, background lifecycle and polling | Passed: four actual native motion checks and15 actual conversation checks in installed Chrome, with no API mocks or synthetic visibility |
| B6 | Full private workflow acceptance |23 UI suites,31 actual role and38 actual session browser checks,57 populated recovery checks pass; hosted/provider/device gates remain |
| B7 | Physical-device and assistive acceptance | Needs representative physical hardware and assistive-technology observations |
| B8 | Final candidate and phase sign-offs | Depends on applicable preceding gates and James's review |

## B0 — current baseline and documentation

- [x] Pull latest main without discarding unrelated local work; record source/live revision and recount unique named items.
- [x] Record James's 30 October answer: legal/trading identity, business contact address, retention/deletion periods and aftercare/support terms are all unconfirmed.
- [x] Obtain permission to restore the newly pulled lockfile; no manifest/version upgrade is authorised by that restore.
- [x] Restore locked dependencies and verify the dependency tree: npm ci and npm ls pass; npm reports zero vulnerabilities.
- [x] Run the current production frontend build and existing source/asset contracts. Correct LF provenance and recapture/review the stale poster collection; all relevant contracts pass.
- [x] Run current H2 backend tests: 283 tests / 16 suites, zero failures/errors/skips after refreshing the old frontend resources. Initial stale-resource failure and interrupted rerun remain recorded.
- [x] Package the current frontend/backend and verify exact static inventory: 162 matching files, zero stale; candidate 20ea3fcc0a9455bb9013e02601c7454cc8cb505af4f7441051d526a13009503d.
- [x] Establish a disposable provider-disabled browser environment: explicit frontend-only fixture preview on loopback8084, existing bundled Playwright and installed Edge; no real account writes.
- [x] Reconcile stale top-level guidance in audit, handover, release, laptop and optional-feature notes without rewriting historical evidence.
- [x] Record fresh evidence and prerequisites. Next: grouped PostgreSQL and private browser verification, then native motion and live scanner acceptance.

Tests: existing production build, animation/font/asset contracts, H2 tests, exact package inventory and baseline application readiness. PostgreSQL results require an actual guarded disposable PostgreSQL instance; never substitute H2 evidence.

## B1 — operating facts and public policies

### CONTACT-08 — contact privacy explanation
- [ ] Confirm responsible legal/trading identity, contact details and enquiry-processing/retention facts.
- [ ] Add approved plain-English privacy explanation and working links; retain truthful next-step wording.
- [ ] Test contact normal/error/success states, mobile/keyboard and published/unpublished policy behaviour.

### NEW-01 — informational pages and discovery
- [ ] Complete privacy/accessibility content using actual operations and audit findings.
- [ ] Verify publication-controlled routes, footer links, metadata and sitemap agree.
- [ ] Check direct routes, keyboard access and unpublished-policy fallback.

### CONTENT-03 — commercial scope and aftercare
- [ ] Confirm actual inclusions/exclusions, handover and included support/aftercare.
- [ ] Reconcile Services, quote builder, Contact and Support wording without silently changing prices.
- [ ] Check a complete connected service-to-enquiry journey and rendered copy.

### CONTENT-05 — consistent public expectations
- [ ] Apply confirmed accessibility, privacy and support arrangements across public/private information.
- [ ] Check there are no invented promises or contradictory contact/support details.
- [ ] Review affected content in all five appearances and narrow layouts.

### MAIL-05 — private/public operating policy
- [ ] Confirm responsible handlers, access rules, retention/deletion and support scope.
- [ ] Apply the same approved facts to mail, hub, contact and policy content.
- [ ] Verify permitted access/deletion workflows and published copy match the approved process.

Exit: approved facts and content plus connected browser checks. **Waiting for facts**, not an implementation failure. Source can be prepared without publishing an invented policy.

## B2 — real email and correspondence

### MAIL-01 — hosted company mailboxes
- [x] Recheck public domain mail routing:30October DNS resolves three Lark MX records and the Lark SPF include; no record was changed.
- [ ] Recheck actual mailbox/alias inventory against the intended directory; DNS cannot prove inbox ownership or access.
- [ ] Complete independent staff inboxes, named administrators, first sign-ins and MFA via private user credential handoff.
- [ ] Verify each intended receiving address and access owner; enable no unverified department destination.

### MAIL-02 — sender and DNS
- [x] Snapshot public MX/SPF/DMARC before changes: Lark MX, `include:spf.onlarksuite.com -all`, DMARC `p=none`; ignored evidence is in public-mail-dns.json.
- [ ] Inspect actual provider sender verification and its DKIM selectors; verify authenticated message alignment.
- [ ] Identify any required changes and retain the pre-change DNS record/rollback scope.
- [ ] Verify actual records and authenticated received-message results; preserve the website and existing sender records.

### MAIL-03 — application routing
- [ ] Check sender, destination, Reply-To and trusted HTTPS public origin without exposing credentials.
- [ ] Activate only verified department destinations; confirm blank/omitted fallback semantics.
- [ ] Run normal/support/sales/general route tests and confirm saved request/idempotency behaviour.

### MAIL-04 — invitations and support replies
- [ ] Recheck stored recipient, fresh review/consent, expiry, replacement/revocation and current-role checks.
- [ ] Test disabled/success/uncertain/failure/bounce/outage and deliberately reviewed retry paths in controlled conditions.
- [ ] Confirm actual receipt, correct reply route and normal activation without logging tokens/secrets.

### MAIL-06 — end-to-end mail acceptance
- [ ] Agree labelled test messages, exact controlled receiving addresses and provider procedure before sending.
- [ ] Record actual application submission, provider outcome, inbox receipt and reply separately.
- [ ] Verify bounce/outage/recovery safely without duplicate messages or customer mail.

### CLIENT-03 — client/team correspondence
- [ ] Test project/thread isolation, stored recipients, contact preferences and visible saved/delivered states.
- [ ] Test stale permission/session, network failure and explicit retry without replay.
- [ ] Complete the authorised hosted client/team correspondence and notification journey using controlled accounts.

Exit: source tests plus real controlled provider/mailbox evidence. Existing Sent/Accepted records alone do not pass receipt.

## B3 — Stripe sandbox

### PAY-01 — account and operating setup
- [ ] Confirm actual company/sandbox account and retained approved GBP/deposit/balance/optional-support choices.
- [ ] Verify sandbox-only keys/origin/webhook settings privately; keep live billing disabled.
- [ ] Review financial/privacy/customer support terms with B1.

### PAY-03 — one-off checkout
- [ ] Run successful, declined, cancelled, pending and required-action sandbox checkout.
- [ ] Verify server-owned money/currency, permission and idempotency; return URL cannot settle an invoice.
- [ ] Check signed-event settlement, receipt and client-facing reload/retry states.

### PAY-04 — optional recurring support
- [ ] Confirm explicit consent, price/interval/start and cancellation wording.
- [ ] Exercise sandbox activation, renewal, failed/required-action renewal and cancellation.
- [ ] Verify billing state remains separate from project progress and no accidental subscription occurs.

### PAY-05 — client billing management
- [ ] Verify authenticated client/provider-customer isolation and portal creation.
- [ ] Exercise sandbox payment-method, subscription/cancellation and receipt/history journeys.
- [ ] Check expired session, wrong-client access, mobile and error/retry behaviour.

### PAY-07 — financial operations
- [ ] Verify admin-only financial changes/refunds and scoped support visibility.
- [ ] Exercise controlled sandbox provider outages, uncertain recovery, duplicate/out-of-order events and refunds.
- [ ] Verify ledger/allocation/refund records survive supported migration/backup/restore.

### PAY-08 — complete sandbox matrix
- [ ] Group and pass checkout/recurring/portal/refund/webhook browser and server cases on one identified candidate.
- [ ] Reconcile sandbox provider records with stored client/financial status and receipts.
- [ ] Review permissions, mobile/keyboard, failure states and financial/privacy operations; no real charge as a test.

Exit: actual Stripe sandbox evidence plus existing contracts and recovery checks. Local provider fixtures remain labelled synthetic.

## B4 — HUB-11 trusted uploads

- [x] Identify and configure an actual trusted private scanner in an isolated acceptance environment: ClamAV 1.5.4, current official signatures, loopback13310.
- [x] Exercise actual clean, recognised non-clean and unavailable scanner outcomes through the application UploadScanner: seven live checks plus one stopped-daemon check.
- [x] Exercise a simulated stalling scanner response and verify the whole-operation deadline: ERROR after20027ms, ongoing reads cannot defeat it, owned peer retires.
- [x] Verify quarantine, scanner leases, human review, concurrent/stale decisions and failed/revoked access: actual competing lease/review requests, stopped-scanner denial and current dual-database authority contracts.
- [x] Check type/size/filename limits, storage/download/tenant boundaries and no automatic publication: actual15MB parser rejection, cross-channel quota races/removal/retry and private download headers, plus current group/foreign-resource/five-file contracts.
- [x] Check the scanner-approved private upload/review/download UI on compact/tablet/desktop and keyboard:17 actual browser checks with real ClamAV,16 with scanner stopped. Viewports are emulated; physical acceptance stays B7.
- [x] Record scanner configuration/definitions/version and the isolated local environment without secrets; [current run](reviews/AUDIT_BATCH_RUN_2026_10_30.md).

Exit: real scanner protocol and application end-to-end proof; mocked CLEAN results are separate.

## B5 — native motion and polling

### MOTION-03 — cancellation and render lifecycle
- [x] Retain the six passing deterministic suites:254 checks on final2d02845d, whose frontend files match the current packaged candidate. Later changes concern backend guards and QA only.
- [x] Exercise rapid navigation, repeated activation, reverse/reset, offscreen return and context failure in those motion/Prism/resource suites.
- [x] Observe genuine native tab hiding, minimisation and return on currentc8b7c980: four checks pass in installed Chrome; both hidden states retire the canvas and pause the wave, each return restores exactly one scene.
- [x] Verify listener/canvas/request bounds and essential reduced-motion content in the existing deterministic regression, supplemented by actual native hiding.

### HUB-10 — foreground conversation updates
- [x] Actual packaged PostgreSQL/session acceptance passes15 checks: two unread and two conversation requests in15.5seconds, explicit read positions, offline/reconnect, group membership and channel-audience changes. Existing actual role/project/session suites retain their unchanged source boundary.
- [x] A real hidden tab issues zero further requests across15.5seconds after settling; foreground return loads permitted new messages.
- [x] Removed membership and changed audience clear displayed history and return404 to direct requests; reload discards forbidden drafts. Failed offline sends never reach persisted history or replay on reconnect; invalidated sessions clear the composer.

Exit passed locally: current candidatec8b7c980, installed Chrome, provider-disabled disposable loopback lab. The QA helper attaches without Playwright focus emulation; no document visibility property or event is overridden. Initial Edge attachment/retirement checks failed or timed out under memory pressure, and its earlier fixed-delay result is not accepted. Chrome completes both native gates; physical devices, real assistive technology and authenticated hosted acceptance remain B6/B7/B8. See the execution report for exact commands and evidence.

## B6 — complete private acceptance

### HUB-18 — all private roles/routes
- [x] Run current owner/team/client authentication, recovery, member/role, workspace/group/settings and upload/support fixture batches:23 suites pass after the documented mobile layout and theme-test corrections; [current run](reviews/AUDIT_BATCH_RUN_2026_10_30.md).
- [x] Run actual disposable-server session/role workflows, direct/negative API access and revocation/concurrency cases:31 actual role lifecycle plus38 actual owner/team/client browser checks; both database suites pass283tests each.
- [x] Run actual guarded PostgreSQL, browser-role isolation and populated recovery/compatible-candidate checks:283 PostgreSQL tests and57 populated recovery checks pass, including46 tables/139rows, schema/constraints, two sequences, media and representative browser-role denials.
- [ ] Complete the final hosted allowed/denied role and exceptional-state journeys using activated controlled accounts.
- [ ] Include keyboard, responsive layouts, private metadata and the B2/B4/B7 dependencies before accepting the parent.

### CLIENT-04 — complete staff/client journey
- [ ] Exercise assignment, enquiries/files, project correspondence, contact preferences and session revocation.
- [ ] Test concurrency/idempotency, mobile/keyboard, recovery and provider failure/retry.
- [x] Verify supported populated backup/restore on the current candidate and the compatible pre-layout-fix candidate:57 checks pass with synthetic financial snapshots and providers disabled.
- [ ] Verify final hosted boundaries with the same candidate scope; local backup/restore does not establish provider or production recovery acceptance.

Separate credential prerequisite: complete the invited restricted Codex account's password/MFA privately, then verify its exact three granted capabilities and denied owner capabilities. Existing owner MFA stays intact; no credential reset or authentication bypass.

Exit: every applicable real and fixture scope passes, with evidence separated. B2/B4/B7 are prerequisites for complete parent acceptance.

## B7 — PERF-03 physical and assistive checks

- [ ] Agree representative actual phone/tablet/touch and desktop/GPU devices and record model/OS/browser/viewport.
- [ ] Check sustained frame cost/thermal behaviour, quality downshift/recovery, touch scrolling, orientation and context recovery.
- [ ] Check public and representative private journeys with real keyboard/assistive technology, enlarged text and zoom/reflow.
- [ ] Review focus/labels/announcements/contrast, essential content and reduced-effects fallback.
- [ ] Retain actual device observations; viewport emulation and desktop GPU measurements remain separate evidence.

Exit: the real device/assistive matrix passes. Device availability cannot be inferred from a desktop viewport.

## B8 — final release and review

### RELEASE-02 — final candidate
- [ ] Confirm applicable preceding gates, exact source scope and approved public content.
- [ ] Produce the final frontend/backend/database/browser/package/recovery results and candidate hash.
- [ ] Verify the authorised Render revision, asset bytes, real routes, approved integrations and current error logs.
- [ ] Complete post-deployment authenticated role/session and controlled provider acceptance without replaying earlier mutations.
- [ ] Resolve failures and record rollback/data/provider boundaries; final candidate acceptance requires the phase reviews below.

### Separate owner phase sign-offs
- [ ] **PHASE-A:** Review and accept foundations and representative designs with the current evidence.
- [ ] **PHASE-B:** Review and accept shared experience and opening, including cancellation/fallback behaviour.
- [ ] **PHASE-C:** Review and accept the complete homepage with approved live work.
- [ ] **PHASE-D:** Review and accept Services/Contact/Support and their connected normal/failure journeys.
- [ ] **PHASE-E:** Review and accept portfolio/case studies, real images and publication boundaries.
- [ ] **PHASE-F:** Review and accept remaining public/informational pages with confirmed facts.
- [ ] **PHASE-G:** Review and accept owner studio and applicable private roles/journeys.
- [ ] **PHASE-H:** Review and accept the final release candidate and residual operational arrangements.

These are James's product/release reviews. Automated tests prepare the reviewable result; they do not substitute for his acceptance.

## Evidence and batch log

Store machine-local logs/reports under ignored `.codex-runtime/qa/audit-batches-2026-10-30/`; portable summaries belong in `docs/reviews/`. Do not commit credentials, databases, private screenshots or real invitation tokens. Batch summaries must list candidate/source, commands, counts, failures/fixes, skipped scopes, remaining prerequisites and next action.

| Date | Batch | Action/result |
| --- | --- | --- |
| 30 October | B0 | Source/audit inventory reviewed; plan covers all 24 open named items and eight phase sign-offs. Current dependency mismatch found; exact-lock restore authorised and started. Current H2 backend test batch started. |
| 30 October | B1 | James explicitly confirms all requested operating facts are undecided; policy publication remains pending. |
| 30 October | B0 | Corrected H2 baseline passes283/16/0 failures/errors/skips. Production frontend/dependency/asset checks and exact162-file package inventory pass. Font text uses upstream LF on Windows;12 reviewed poster captures refresh stale renderer provenance. Initial old-resource failure and the tool-interrupted rerun are not counted as passes. |
| 30 October | B3 | James reconnected Stripe and selected Crystal Production LTD sandbox, acct_1TFxT1FtqSI9Oxmn, livemode=false. Its existing portal is active; no webhook endpoints exist. Backend test-key handoff and a local signed-event listener remain prerequisites. Sandbox display name is not confirmation of legal/trading facts. |
| 30 October | B4/B6 | Approved portable PostgreSQL17.11 and ClamAV1.5.4 downloaded from official distributions. PostgreSQL runs on127.0.0.1:55447 with disposable QA data. ClamAV signatures downloaded and validated; daemon/application acceptance still pending. Existing database/browser runners now honour PG_BIN without widening target guards. |
| 30 October | B6 | Current PostgreSQL suite and23 sequential private fixture suites started. First owner UI suite passes41checks; remaining results are in progress, not accepted in advance. |

References: [main audit](CRYSTAL_POWERS_2_0_AUDIT.md), [current overview](reviews/AUDIT_OVERVIEW_2026_10_30.md), [latest handover](CODEX_SESSION_HANDOVER.md), [design goal](FRONTEND_DESIGN_GOAL_2_0.md), [release/recovery](RELEASE_CANDIDATE_2_0.md), [company email](COMPANY_EMAIL_SETUP_2_0.md).
