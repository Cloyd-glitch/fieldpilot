# Phase 7 verification

Use made-up data and a separate database. The [README](../README.md) explains how to create and select one. Keep `AI_PROVIDER=mock`, `PAYMENTS_MODE=mock`, `NOTIFICATIONS_MODE=mock` and `JOBS_ENABLED=false` during the standard test suite.

| Checkpoint | How to verify | Expected result |
| --- | --- | --- |
| P7-1 | Run `pnpm --filter api test` and find the repeated payment test. | Two simultaneous signed deliveries record one payment. |
| P7-2 | Run the same test. It sends a bad signature, wrong amount and wrong currency before a valid event. | None of the invalid events marks the invoice paid. |
| P7-3 | Run `pnpm --filter api test` and find the reschedule and cancel test. | Both old reminder records are skipped. |
| P7-4 | Run the isolated Redis restart procedure below. | The delayed job survives restart and runs once. |
| P7-5 | Run `pnpm --filter @fieldpilot/shared test`. | Multiple lines, discounts and zero totals are exact to the centavo. |
| P7-6 | Run `pnpm --filter api test` and find the plan limits test. | The server rejects the extra technician and AI request. |

The browser test `pnpm --filter web test:e2e` checks the invoice screen, exports and accessibility. The worker verification below also exercises the NestJS worker using mock delivery.

## Isolated Redis verification

First create and migrate a separate test database named `fieldpilot_verify_p7_local` using the README setup. Create a separate loopback-only Redis container. These commands leave the existing Redis service and database untouched. The verification container is stopped afterward and its data is retained.

~~~powershell
docker run -d --name fieldpilot-p7-verify-local --label fieldpilot.phase7.verify=true -p 127.0.0.1::6379 redis:8 redis-server --appendonly yes --maxmemory-policy noeviction
if ($LASTEXITCODE -ne 0) { throw "Container creation failed. Choose a new name if it already exists." }
$env:REDIS_VERIFY_CONTAINER = "fieldpilot-p7-verify-local"
$env:DATABASE_URL = node --env-file=.env -p "new URL('/fieldpilot_verify_p7_local', process.env.DATABASE_URL).href"
pnpm --filter @fieldpilot/shared build
pnpm --filter @fieldpilot/db build
pnpm --filter api build
node apps/api/scripts/verify-reminder-restart.mjs
if ($LASTEXITCODE -ne 0) { throw "Restart verification failed." }
node apps/api/scripts/verify-notification-worker.mjs
docker stop fieldpilot-p7-verify-local
~~~

The scripts verify the container label before restarting it. The scripts require a database name beginning with `fieldpilot_verify_p7_` and use mock delivery. The restart test creates a booking and checks the persisted reminder after Redis restarts.

## Try the money screen

Add a made-up customer, open Quotes and invoices, and create a draft. Mark it sent. A zero-balance invoice can be settled locally. A positive invoice needs a verified payment event.

To simulate that event locally, set a private `STRIPE_WEBHOOK_SECRET` in `.env`, leave `PAYMENTS_MODE=mock`, and restart the API. Create a test payment on the sent invoice. The screen shows the mock intent ID. Use the business ID from `/auth/me`, the invoice ID shown on the card, the mock intent ID and the total in centavos with the command below. Replace each example value.

~~~powershell
node --env-file=.env apps/api/scripts/simulate-payment.mjs BUSINESS_UUID INVOICE_UUID PI_MOCK_ID 22590
~~~

This command signs and sends a local test event. It makes no Stripe request. Refresh the screen to see Paid.

## Delivery limits

The worker records a claim before sending. If the process stops while a Telegram request is in flight, the record remains in Sending for manual review. Telegram does not provide an idempotency key for this send, so automatic retry could duplicate it. Mock delivery and the Redis restart test do not prove exactly-once external delivery.
