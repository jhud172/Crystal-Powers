# EnquiryTrace staging

EnquiryTrace runs in the existing Crystal Powers app. The product page is `/products/enquirytrace` and the signed-in area is `/client/products`. The website brief records optional monthly monitoring interest. Purchases and subscription status come from issued billing and verified payment records. Staff can classify new billing drafts as add-ons, aftercare or subscribed products. Older records use their general billing descriptions.

## Isolated runtime

Use a fresh database, isolated media storage, an authenticated private ingress and a dedicated synthetic Crystal Powers workspace. Initialise the workspace once using the existing owner setup. Pass that workspace UUID to `ENQUIRYTRACE_WORKSPACE`. The application creates a closed self-service billing reference under its configured workspace to reuse the existing project-scoped Checkout, portal and financial history. Customer registration itself requires no staff action. Use only synthetic `@example.test` accounts and test cards.

| Setting | Staging value |
| --- | --- |
| `ENQUIRYTRACE_STAGING` | `true` |
| `ENQUIRYTRACE_WORKSPACE` | Dedicated synthetic workspace UUID |
| `ENQUIRYTRACE_MONTHLY_PENCE` | Operator-approved synthetic price in integer GBP pence |
| `ENQUIRYTRACE_SMTP_PORT` | Port for the loopback SMTP capture process |
| `ENQUIRYTRACE_FIXTURE_PORT` | Port for the loopback test form process |
| `PUBLIC_URL` | Exact private HTTPS app origin |
| `BILLING_ENABLED` | `true` only when Stripe sandbox secrets and webhook routing are ready |
| `STRIPE_LIVE_MODE` | `false` |
| `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` | Dedicated sandbox secrets injected by the runtime |
| `MAIL_PROVIDER` | `disabled` for staging; sign-up uses its dedicated loopback sink |

Initialise Stripe’s customer portal in the same sandbox and enable subscription cancellation. Deliver signed test-mode webhooks to `/api/billing/stripe/webhook` at the API version in `StripeGateway.API_VERSION`. Use a sandbox webhook relay into private staging, or an ingress that exposes only the signature-validated webhook route. The Cloud owner-only preview is suitable for interactive checks, and its access gate also applies to Stripe’s incoming webhook requests. The Stripe webhook secret must match the delivery mechanism. Subscribe to Checkout completion/expiry, subscription changes and invoice payment success/failure using the existing billing event processor’s supported types.

Build with `npm ci` and `npm run build` in `frontend`, followed by `SKIP_FRONTEND_BUILD=1 ./gradlew test bootJar` at the repository root. For PostgreSQL coverage run `./gradlew postgresTest` with the repository’s guarded disposable database settings. Migrations V63 and V64 add the feature’s private data and preserve earlier rows.

## Synthetic fixture

Run the fixture process beside the app on the same Cloud host. Its listeners bind to loopback. Keep the fixture directory operator-only and outside any web root.

```sh
python3 scripts/enquirytrace-staging-fixture.py --fixture-port 18091 --smtp-port 18092 \
  --directory ./work/enquirytrace-fixtures
```

1. Open self-sign-up from the client login. Request verification for a unique synthetic address and open the link from the captured message in `<fixture-directory>/mail`. The token can be used once and expires after 15 minutes. Captured messages are private and should be removed after the test session.
2. Sign in and subscribe through the Stripe sandbox. Confirm an unsigned or live-mode event is rejected. Replay the same signed sandbox event and confirm the existing billing event record is processed once. Check the dashboard shows the provider-confirmed subscription.
3. Enter a fixture identifier such as `form-acceptance` and explicitly authorise checks. The fixture operator publishes `form-acceptance.json` in the private fixture directory with contents `{"challenge":"<challenge shown in onboarding>","delivery":true}`. Each synthetic form request uses a fresh test ID and expects the same ID in the dedicated delivery receipt.
4. Verify site control. After the first scheduled check, status should show delivery confirmed. Set `delivery` to `false` and wait for the next check. Confirm a single delivery incident and unread in-account alert. Set it back to `true` and verify recovery appears on the same incident. Checks run about every five minutes per fixture, with a bounded scheduler poll, a three-second deadline per HTTP request and no immediate retries.
5. Try the other account’s billing reference and incident acknowledgement. Confirm the account may see only its own records. Verify Stripe renewal failure suspends checks and that cancellation ends monitoring when the provider reports the subscription has ended. Confirm the customer can pause site checks and that reauthorisation requires a fresh site-control challenge.

The fixture form adapter is intentionally restricted to the loopback synthetic protocol. It expects a receipt after the fixture’s simulated delivery decision. Integrations with external live forms and outbound alert delivery are outside this staging implementation. Alerts are available within Products & Services.

To turn off staging, disable `ENQUIRYTRACE_STAGING` and stop the fixtures. Use Stripe’s sandbox portal to cancel test subscriptions before retiring the isolated environment. Keep test billing credentials and captured mail outside Git.
