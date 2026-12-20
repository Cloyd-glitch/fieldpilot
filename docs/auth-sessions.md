# Web and mobile sessions

The web app signs in with an HttpOnly, SameSite=Lax cookie. Login and signup
responses omit the session token from JSON by default. The server marks these
responses `Cache-Control: no-store`.

The Expo app sends `X-FieldPilot-Client: mobile` when signing in. This opts in
to receiving the token in JSON. The app stores the session in Expo SecureStore
and sends the token as `Authorization: Bearer <token>` on later requests.
Never log or share the token.

The server checks the Origin header on state-changing cookie requests. The
session determines the business and role. The database stores only a SHA-256
hash of the random token.

## Verify locally

Use a separate test database and run `pnpm --filter api test`. The Phase 2
tests check cookie attributes, web response bodies, mobile tokens, permissions,
logout and expiry. The Phase 4 API tests also exercise mobile bearer sessions.
