# Lmst — tiny, no-fuss Mastodon web client

<p align="center">
  <img src="screenshots/logo.png" width="200" alt="Lmst logo">
</p>

Lmst is a lightweight Mastodon web client built around a simple idea:
deliver the essential social experience with a **tiny bundle** and a **clear, classic UI**.

## Highlights

- **Tiny JS bundle**: **up to 10 kB** (brotli). Hard requirement.
- **Classic layout**: minimal UI that feels like a website, not a heavy web app.
- **Zero runtime dependencies**: fewer moving parts and long-term stability.

## Features

- Follow and unfollow profiles
- Compose statuses and replies with image attachments
- Distraction‑free compose mode (zen)
- Boost and unboost statuses
- Search profiles, statuses, and hashtags
- Delete your own statuses
- View notifications

## Getting started

Requires Node.js 22.22.2+, 24.15.0+, or 26+ (supported even-numbered releases).

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

## Size budget

The bundle size limit is enforced by the `size-limit` configuration in
`package.json` (`dist/assets/*.js`, **10 kB**). Keep changes lean.

## Contributing

Small, focused contributions are welcome. Please keep the size budget in mind.

## License

MIT. See `LICENSE`.

## Sign-in and server support

Serve Lmst at the site root over HTTPS (localhost works for development).
Set `VITE_BASE_URL` to that exact origin. Rewrite `/oauth/*` to the app's
`index.html` without changing the address. Each server gets its own callback,
such as `/oauth/mastodon.social`. Existing sessions keep working. The next
login registers the new callback automatically.
Login requires a Mastodon server that advertises S256 PKCE through OAuth
discovery (Mastodon 4.3 or later). The issuer must match the HTTPS server
origin, with an optional trailing slash. If the server advertises issuer
identification, the callback must include `iss`. Whenever supplied, it must
match the advertised issuer exactly.

Users upgrading from unscoped credentials need to sign in again once. Lmst
stores one server-bound session in local storage. Signing out or changing
accounts resets open tabs, including unsent drafts and selected files.
Logout clears the local session. Lmst keeps the OAuth app registration in
local storage for each server and redirect URI so the next sign-in can reuse it.
The pending login and PKCE verifier stay in the current tab's session storage.
To revoke access, use your server's
authorized applications settings.

Posts and bios retain basic formatting and web links. Lmst drops custom
styles, embedded HTML media and unsupported markup. Attached media is
displayed separately.
