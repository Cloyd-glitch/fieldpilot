# Phase 4 Android verification

Use made-up accounts and jobs. Keep the original database and volumes intact.
The automated tests exercise the sync engine and SQLite SQL. A phone is still
needed to verify the native camera, storage, permissions and app lifecycle.

## Prepare

1. Start the API against an isolated test database and assign a job to a test
   technician through the owner account.
2. On a trusted Wi-Fi network, set `EXPO_PUBLIC_API_URL` to the computer's LAN
   address and API port, such as `http://192.168.1.5:3001`.
3. Run `pnpm --filter mobile start` and open the project on a compatible Android
   device with Expo Go or a local development build. Sign in as the technician.
4. Confirm the assigned job appears before switching to airplane mode.

## Checkpoints

| ID | Check | Expected result |
|---|---|---|
| P4-2 | Enable airplane mode, advance a job, take a photo and save a signature. Force-close and reopen the app. | The job, photo and signature remain visible and waiting. |
| P4-3 | Reconnect, interrupt the connection during sync, then reconnect again. | Each change appears once on the server. The queue becomes empty. |
| P4-4 | While the technician is offline, cancel the job as dispatcher. Reconnect. | The job stays cancelled and explains the conflict. |
| P4-5 | As technician A, request technician B's booking ID through the API. | The API returns 404. The automated API test also covers this. |
| P4-6 | With changes waiting, tap Sign out. | A warning appears. Keep working preserves the queue. Discard requires confirmation. |

Also check the next-job card, 48 dp controls, dark mode, offline badge and
reduced-motion setting on a narrow screen. Record the device and Android version
with the results. Only confirm discard when you intend to remove local test data.
