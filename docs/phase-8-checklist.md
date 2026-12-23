# Phase 8 verification

Use a separate test database and made-up data. Apply migrations after backing up any existing database. The README explains the local setup.

| Checkpoint | Verification |
| --- | --- |
| P8-1 | Run the API test suite. The key test checks revocation, tenant isolation and rate limits. |
| P8-2 | Run the API and SDK tests. A local receiver checks signed delivery and retry. The SDK rejects altered bytes and stale timestamps. |
| P8-3 | Build the SDK and CLI, then run the API tests. The test invokes the CLI from a temporary folder to list and create a booking. |
| P8-4 | Run `pnpm --filter @fieldpilot/desktop test:smoke` after installing the Electron runtime. It checks that Node's require is unavailable in a sandboxed renderer. |
| P8-5 | Run the browser tests and desktop smoke test. The receipt displays the stored invoice total and Electron produces a PDF. Inspect a saved receipt against its invoice as a manual final check. |

## Desktop

Start the API and web app as described in the README. Run `pnpm --filter @fieldpilot/desktop start` in another terminal. Open a paid invoice's receipt and select Save receipt as PDF. Ctrl+1 returns to the finance console. The desktop only navigates within the local FieldPilot web origin.

## Outgoing webhooks

Generate a private 32-byte base64 key for `WEBHOOK_ENCRYPTION_KEY`. Keep it stable and private. Configure a destination with owner-authenticated `PUT /api-keys/webhook` and JSON `{"url":"https://your-receiver.example/hook"}`. The response contains the signing secret once. Set `WEBHOOKS_ENABLED=true` and restart the API to deliver booking.created events. Delivery retries use the same event ID. A receiver must deduplicate IDs.

For local testing only, set `WEBHOOK_ALLOW_LOOPBACK=true` outside production and use an HTTP localhost receiver. Other private addresses are blocked. Never enable this option in production.
