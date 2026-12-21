# Phase 5 live updates

Use made-up accounts and an isolated database. Migrations 0005 and 0006 add
tables and optional branding columns. Keep the original database and Docker
volumes intact. The location trigger removes a job's coordinates when it leaves
En route.

## What to verify

| ID | Check | Expected result |
|---|---|---|
| P5-1 | Sign into two separate browser profiles with different businesses. Change A's job. | A updates. B receives no job data or notification. |
| P5-2 | Connect a Socket.IO client without a session or tracking token. | Connection is rejected. |
| P5-3 | Change an assigned job from the technician app. | The owner's dashboard updates in about two seconds after the API accepts the change. |
| P5-4 | Restart the API while the dashboard is open. | The indicator reconnects and the dashboard refetches current jobs. |
| P5-5 | Copy a tracking link, finish the job, then open the link. | The page says the link expired and shows no location. |

Automated API tests use real Socket.IO connections and restart a separate API
process. Browser tests exercise separate browser contexts and the tracking page.
The API test process-restart check requires a fresh API build first.

## Location and branding

Open an En route job in the technician app and tap Share my location. Grant
foreground permission only if you want to test sharing. The customer link
shows a recent location when available. Stop sharing or leave the screen to
stop updates. Location is removed when the job leaves En route. The page
shows the scheduled arrival time, which is an estimate, and a map link for
the last shared position. The map link opens OpenStreetMap only when clicked.
No routing service is configured.

Owners can open Tracking page branding to set an HTTPS logo URL and a hex
accent. The page darkens pale accents to meet the text contrast target.
Copy tracking link creates a new secret link and invalidates the previous one.
Treat the link like a password and avoid putting it in logs.

## Local configuration

The web client connects directly to port 3001. For a different web origin, set
`WEB_ORIGIN` on the API to the exact origin and, if needed, set
`NEXT_PUBLIC_API_URL` on the web app to the reachable API address. Use HTTPS
outside a trusted local development network. This implementation runs one API
instance. Multiple instances would need a shared Socket.IO adapter.
