# Optional help in Support

The studio opens directly on every visit. There is no introduction, replay or tour flag. Old visit markers are ignored. The original artwork and Blender files remain available as source material. The separate Prism Gate is an interactive project and has its own lifecycle.

Only Support mounts `SupportHelp`. An explicit click loads `SupportChat` and a deliberate submission calls the existing endpoint. Closing the disclosure, pressing Escape or leaving Support clears the conversation and aborts a pending request. The direct link to James also works without the chat bundle. Keep that link and the privacy notice visible.

## Configuration and cost

AI is disabled by default. Runtime settings:

- `PRISM_AI_ENABLED`: false by default.
- `PRISM_OPENAI_API_KEY`: dedicated server-side credential, never a frontend variable or tracked file.
- `PRISM_MODEL`: gpt-4.1-nano. other models fail closed until their pricing and limits are reviewed in code.
- `PRISM_PRICING_VERIFIED`: false by default. enable only after checking provider prices and deployment privacy disclosures.
- `PRISM_MONTHLY_BUDGET_PENCE`: 500 by default. zero disables paid requests.
- `PRISM_INPUT_USD_PER_MILLION`: 0.10 minimum.
- `PRISM_OUTPUT_USD_PER_MILLION`: 0.40 minimum.
- `PRISM_GBP_PER_USD_CEILING`: 1.0 minimum. choose a conservative exchange-rate ceiling, including any applicable billing uplift.

The budget is an application allowance, not a guarantee of the provider invoice or charges from other applications. Before each request the database atomically reserves a conservative upper bound using UTF-8 request bytes, 300 maximum output tokens, configured prices, exchange ceiling and a 100% margin, rounded up to a penny. Reservations are never refunded, even on uncertain failures. Limits persist across restarts and concurrent workers. months use UTC. No automated retries. Migrations add the ledger and revoke public hosted-database access.

## Chat contract and privacy

POST `/api/assistant/chat` requires the existing CSRF token. Body: message (1–1200 characters), history (up to six user/assistant turns of 1200 characters), page (allowlisted public path). Reply: answer, sources [{label, href}], availability. States: prepared, available, disabled, unconfigured, budget_exhausted, unavailable. Peer requests are limited to 12/minute. each HTTP session permits one pending request. Direct peer IP is used, never untrusted forwarding headers.

Prepared questions make no provider calls. Approved public facts are maintained in AssistantService. project summaries come only from the published-project query. Match relevant passages locally and send at most four. Sources are server-owned public links. answers render as text. Private data and action tools are never supplied. Review the fact collection when public biography/services change.

Chat history is held in page memory. A provider request may include the recent conversation. Verify the operator-approved privacy publication, processor disclosures, retention and current prices before enabling paid processing. Keep the credential server-side.

## Local checks

Use `scripts/verify-companion-browser.cjs` on an isolated build. It exercises direct entry, old visit states, unavailable storage, route history, optional chat, failure handling and keyboard dismissal with synthetic responses. Run the server assistant tests for the API contract and spending controls. Keep live provider tests separate.
