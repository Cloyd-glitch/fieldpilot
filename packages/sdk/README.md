# FieldPilot SDK

Build the workspace with `pnpm -r build`. Create an API key as an owner using `POST /api-keys` with a JSON body such as `{"name":"Local SDK"}`. Copy the key when it is returned. It is shown only once.

~~~ts
import { FieldPilotClient } from '@fieldpilot/sdk';

const client = new FieldPilotClient({
  baseUrl: 'http://localhost:3001',
  apiKey: process.env.FIELDPILOT_API_KEY!,
});
console.log(await client.listBookings());
~~~

Use `client.createBooking` with a customer ID and ISO start and end times. The CLI uses this SDK. Keep the key in a private environment variable and revoke it through `POST /api-keys/:id/revoke` when needed.

For incoming webhooks, call `verifyWebhook` with the original request body as a Buffer, the `fieldpilot-signature` header and the subscription secret. Verify before parsing JSON. Store processed event IDs to deduplicate retries.
