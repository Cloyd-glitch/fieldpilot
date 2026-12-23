# FieldPilot

FieldPilot is a learning project for small aircon cleaning and repair businesses in the Philippines. Owners and dispatchers can manage customers and bookings, technicians can work offline in the mobile app, and customers can follow a job through a private tracking link.

The project uses TypeScript, Node.js, NestJS, Next.js, Expo, PostgreSQL and Redis. Use made-up data only. The default AI provider is an offline mock and makes no external AI calls.

The full phase plan and checkpoints are in [the build guide](docs/FieldPilot_Build_Guide.pdf).
Automatic checks and local verification are described in the [CI checklist](docs/ci-checklist.md). Open the repository's Actions tab to see the result for each push.

## What you can try

- **Bookings** shows the schedule and live status updates.
- **Customers** lets you add a customer before booking.
- **Chat to booking** extracts a draft from a made-up message. Review and edit the fields, choose a customer and end time, then approve to save. Discard leaves bookings unchanged.
- **Service price list** lets an owner set a peso price per unit. Draft estimates use this list and the unit count. An estimate is not an invoice.
- **Quotes and invoices** lets owners and dispatchers prepare line items, apply a discount and track document status. Payment status comes from a verified test webhook.
- **Reminders** shows scheduled delivery records and lets an owner save a Telegram chat ID.
- **Developer** manages API keys, webhook destinations and example payloads. See the [Phase 8 checklist](docs/phase-8-checklist.md) and [SDK guide](packages/sdk/README.md).
- **Tracking page branding** lets an owner choose a logo URL and accent. Copy a tracking link from a booking to view its customer page.
- **Styleguide** shows the shared components and design tokens.

## Requirements

Install Git, Docker Desktop, Node.js 24.15 or newer, and pnpm 12.29.0. On Windows, use PowerShell for the commands below. A prompt starting with PS is PowerShell. If you are in Command Prompt, type powershell first.

~~~powershell
node -v
pnpm -v
~~~

If pnpm is missing, install it with npm install -g pnpm@12.29.0.

## First-time local setup

Open PowerShell in the project folder.

~~~powershell
cd C:\fieldpilot
if (!(Test-Path .env)) { Copy-Item .env.example .env }
pnpm install --frozen-lockfile
~~~

Keep the existing .env if you already have one. If ports 5432 or 6379 are occupied, choose free ports using POSTGRES_PORT and REDIS_PORT in .env, and update the matching database and Redis URLs there. Never commit .env or share its secrets.

Start Docker Desktop, then start the containers.

~~~powershell
docker compose up -d
docker compose ps
~~~

### Create a separate demo database

These commands create a new database named fieldpilot_demo. They leave the existing fieldpilot database and Docker volumes intact. Run this section once. If that name already exists, reuse it if you created it previously or choose a new name and replace it consistently below. Do not recreate or reset an existing database.

~~~powershell
docker compose exec -T db createdb -U postgres fieldpilot_demo
if ($LASTEXITCODE -ne 0) { throw "Database creation failed. Check whether the name already exists." }
docker compose exec -T db psql -U postgres -d fieldpilot_demo -v ON_ERROR_STOP=1 -c "GRANT USAGE ON SCHEMA public TO fieldpilot_app; ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fieldpilot_app;"
if ($LASTEXITCODE -ne 0) { throw "Database grants failed." }

$env:DATABASE_URL_OWNER = node --env-file=.env -p "new URL('/fieldpilot_demo', process.env.DATABASE_URL_OWNER).href"
$env:DATABASE_URL = node --env-file=.env -p "new URL('/fieldpilot_demo', process.env.DATABASE_URL).href"
pnpm --filter @fieldpilot/db migrate
~~~

The migration adds the project tables to the new database. For a database containing data you want to keep, make a backup and review migrations before applying them.

### Build shared code

~~~powershell
pnpm --filter @fieldpilot/shared build
pnpm --filter @fieldpilot/db build
~~~

## Run the web app

In the same PowerShell window, select the demo database and start the API. Repeat these commands when you return later.

~~~powershell
cd C:\fieldpilot
$env:DATABASE_URL = node --env-file=.env -p "new URL('/fieldpilot_demo', process.env.DATABASE_URL).href"
$env:AI_PROVIDER = "mock"
pnpm --filter api start:dev
~~~

Leave this window open. In a second PowerShell window, start the web app.

~~~powershell
cd C:\fieldpilot
pnpm --filter web dev
~~~

Open [http://localhost:3000/login](http://localhost:3000/login). Sign up with a made-up business, then add a customer. Open Chat to booking and try this message.

> Pa-schedule po ng cleaning ng 2 aircon bukas 10am, 12 Sampaguita St.

Choose the customer, enter an end time, review the draft and approve it. The booking appears on the schedule after approval. Questions, cancellations and reschedules require manual handling.

Useful pages

- [Bookings](http://localhost:3000/bookings)
- [Chat to booking](http://localhost:3000/assistant)
- [Styleguide](http://localhost:3000/styleguide)
- [Quotes and invoices](http://localhost:3000/finance)
- [Reminders](http://localhost:3000/settings/reminders)
- [API](http://localhost:3001)

To stop, press Ctrl+C in each terminal. You may also run docker compose stop from the project folder. Avoid docker compose down -v because it removes volumes.

## Testers

Use a separate test database. Tests create made-up records, so never point them at a database you want to keep clean. Follow the one-time database creation and migration steps above with a fresh name such as fieldpilot_test. Keep the web and API development servers stopped during browser tests so the test runner starts its own servers.

In PowerShell, from the project folder, select the test database. Replace the example name if you chose another one.

~~~powershell
$env:DATABASE_URL_OWNER = node --env-file=.env -p "new URL('/fieldpilot_test', process.env.DATABASE_URL_OWNER).href"
$env:DATABASE_URL = node --env-file=.env -p "new URL('/fieldpilot_test', process.env.DATABASE_URL).href"
$env:AI_PROVIDER = "mock"
pnpm -r build
pnpm -r test
pnpm --filter web tokens:check
pnpm --filter web exec playwright install chromium
pnpm --filter web test:e2e
~~~

The browser suite checks accessibility with axe. The API suite covers permissions, business isolation, live reconnection, tracking expiry and AI draft validation. Device-only Android checks are documented in [the Phase 4 checklist](docs/phase-4-device-checklist.md). See [the Phase 5 checklist](docs/phase-5-live-checklist.md) for live updates and [the Phase 6 checklist](docs/phase-6-checklist.md) for assisted booking.

## Optional Gemini evaluation

The default mock works offline. The optional Gemini adapter uses the Google SDK and sends the message to Google only when explicitly configured. Use made-up messages. Free-tier availability and billing depend on your Google project. Google states that free-tier content may be used to improve its products. Review [Google's pricing](https://ai.google.dev/gemini-api/docs/pricing) and confirm your project has billing disabled before enabling it. The application cannot verify billing status from an API key.

Keep the key in your private .env. Set AI_PROVIDER=gemini, GEMINI_API_KEY to your key, and GEMINI_FREE_TIER_CONFIRMED=true only after checking the free tier. The adapter uses gemini-3.5-flash-lite. It never falls back to another model. Return AI_PROVIDER to mock to work offline again.

Build the API before evaluating. The default command runs the 36 made-up cases offline.

~~~powershell
pnpm --filter api build
node apps/api/scripts/evaluate-ai.mjs
~~~

The real evaluation is an explicit action that makes up to 36 requests. Run the following only after confirming free-tier access and disabled billing. It records the model, date, intent accuracy, invalid responses and invented fields. Check rate limits before running it.

~~~powershell
node --env-file=.env apps/api/scripts/evaluate-ai.mjs --gemini
~~~

P6-2 requires a real-model evaluation and remains open until that report is reviewed. Offline mock results cannot establish real-model accuracy. No paid service is required for the normal workflow.

## Phase 7 money and reminders

The default payment and notification modes are local mocks. No payment or Telegram request is made in these modes. Set `JOBS_ENABLED=true` in your private `.env` and restart the API to run the Redis worker. Open Reminders to see its delivery records. The worker reconciles pending jobs after restart and checks the booking version before delivery.

The free plan allows 10 technicians and 100 AI attempts per month. The server also respects the lower `AI_MONTHLY_LIMIT` setting. Only an administrator with database access can change plan assignments in this learning project.

### Updating an existing demo database

New migrations add finance and reminder tables and a free plan. Back up your database before applying them. The examples below use `fieldpilot_demo`. Replace that name with your actual database name.

~~~powershell
$dbContainer = docker compose ps -q db
docker compose exec -T db pg_dump -U postgres -Fc -d fieldpilot_demo --file=/tmp/fieldpilot_demo_before_phase7.dump
if ($LASTEXITCODE -ne 0) { throw "Backup failed." }
docker cp "${dbContainer}:/tmp/fieldpilot_demo_before_phase7.dump" .\fieldpilot_demo_before_phase7.dump
if ($LASTEXITCODE -ne 0) { throw "Copy failed." }
~~~

Keep the backup private. After reviewing the migration, select the existing database explicitly and run it.

~~~powershell
$env:DATABASE_URL_OWNER = node --env-file=.env -p "new URL('/fieldpilot_demo', process.env.DATABASE_URL_OWNER).href"
$env:DATABASE_URL = node --env-file=.env -p "new URL('/fieldpilot_demo', process.env.DATABASE_URL).href"
pnpm --filter @fieldpilot/db migrate
pnpm -r build
~~~

### Optional external test integrations

Stripe is restricted to test keys. To use it, set `PAYMENTS_MODE=stripe_test`, `STRIPE_TEST_SECRET_KEY` and the endpoint's `STRIPE_WEBHOOK_SECRET` privately. Configure a Stripe test webhook for `payment_intent.succeeded` pointing to `/webhooks/stripe` using a local forwarding tool. The endpoint verifies the raw body signature, invoice reference, amount and currency. Redirects never mark invoices paid. Creating a test intent does not complete a payment. See [Stripe's webhook guidance](https://docs.stripe.com/webhooks).

For Telegram, obtain a bot token from BotFather and put `TELEGRAM_BOT_TOKEN` in your private `.env`. Send your bot a made-up message, then explicitly run this polling command to find the chat ID.

~~~powershell
node --env-file=.env apps/api/scripts/telegram-poll.mjs
~~~

Press Ctrl+C, enter the ID in Reminders, and set `NOTIFICATIONS_MODE=telegram` and `JOBS_ENABLED=true` before restarting the API. This sends messages to Telegram. If a send is interrupted, its record remains in Sending for review because retrying could duplicate a message. Keep tokens out of Git.

For checkpoint commands and the separate Redis restart test, see [the Phase 7 checklist](docs/phase-7-checklist.md).

## Project layout

Phase 8 adds database migrations for API keys and outgoing webhooks. Back up your database before migrating, following the backup procedure above. The desktop console requires the Electron runtime and the local web app. Run `pnpm --filter @fieldpilot/desktop start` after starting the API and web app.

- apps/api contains the authenticated API and AI providers.
- apps/web contains the owner, dispatcher and customer screens.
- apps/mobile contains the Expo technician app.
- packages/shared contains validation, translations and design tokens.
- packages/db contains the schema, migrations and tenant isolation.
- docs contains the build guide and verification checklists.
