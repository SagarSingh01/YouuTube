# YouuTube

YouuTube is a responsive video sharing application built as a MERN and Next.js project. Viewers can discover videos, follow channels, save a watch history, and interact with creators. Creators can publish videos to their channels, while account, comments, downloads, and membership tools are available in the same interface.

## Project status and affiliation

YouuTube is an independently built, unofficial YouTube-inspired clone for learning and demonstration. It is not affiliated with, endorsed by, or sponsored by YouTube or Google. YouTube names, logos, and other brand marks belong to their respective owners. This project does not claim to be an official YouTube service.

## Features

- Firebase Google sign-in with a persistent browser session and server-side Firebase token verification.
- Responsive home, category, search, channel, subscriptions, history, liked videos, watch later, and downloads pages.
- Search suggestions and shareable video URLs in the form `/watch?v=VIDEO_ID`. Older `/watch/VIDEO_ID` links continue to work.
- Custom HTML5 player with playback controls, quality selection when multiple renditions are available, resume progress, captions where supplied, theater/full-screen modes, PiP, keyboard shortcuts, and next-video controls.
- Channel creation and editing, video uploads, thumbnails, descriptions, categories, tags, visibility, and channel subscriptions.
- Video reactions and multilingual comments with likes, replies, editing, translation support, and moderation/report tools.
- Download authorization and plan quotas, membership checkout through Razorpay, and account security history with optional new-device email verification.
- Light and dark themes, an account menu, and an empty notifications panel ready for future notification delivery.
- Browser-based WebRTC calls. Reliable calls across restrictive networks need a correctly configured TURN service.

The video feed contains creator uploads only. Uploads are stored locally during development and should be moved to durable object storage for production hosting.

## Technology

- **Frontend:** Next.js 16, React 19, TypeScript, Tailwind CSS, Base UI, Lucide icons, Firebase Authentication
- **API:** Node.js, Express 5, Mongoose, MongoDB
- **Media and integrations:** Firebase ID tokens, Razorpay, optional Resend email, optional Google Cloud Translation, browser WebRTC

## Run locally

### Requirements

- Node.js and npm
- MongoDB, local or hosted
- A Firebase project with Google as an enabled sign-in provider

### Configure environment

From the repository root in PowerShell, copy the example files:

```powershell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env.local
```

Fill in the values for your local services. The client uses `NEXT_PUBLIC_BACKEND_URL` and the Firebase web app configuration. Set the matching Firebase project ID in `server/.env` as `FIREBASE_PROJECT_ID`. Add `http://localhost:3000` to the Firebase Authentication authorized domains.

The API reads `MONGO_URI` and `CLIENT_URL` from `server/.env`. For local development, the examples use MongoDB at `127.0.0.1:27017`, the API at port `1000`, and the web app at port `3000`. Keep browser and server configuration in their respective files.

### Install and start

Open two terminals from the repository root.

Terminal 1 — API:

```powershell
Set-Location server
npm install
npm run dev
```

Terminal 2 — web app:

```powershell
Set-Location client
npm install
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000). The API should be reachable at [http://localhost:1000](http://localhost:1000).

## Environment variables

The complete variable lists and comments are in [`client/.env.example`](client/.env.example) and [`server/.env.example`](server/.env.example).

| Setting | Purpose |
| --- | --- |
| `NEXT_PUBLIC_BACKEND_URL` | API base URL used by the browser. |
| `NEXT_PUBLIC_FIREBASE_*` | Public Firebase web app configuration used for sign-in. These values are visible to users in the browser. |
| `MONGO_URI` | MongoDB connection string; keep credentials private. |
| `FIREBASE_PROJECT_ID` | Firebase project whose ID tokens the API accepts. |
| `CLIENT_URL` | Allowed web origin for API CORS. Use the exact deployed frontend origin in production. |
| `MEDIA_SIGNING_SECRET` | Server-only secret used to sign media access URLs. Use a strong, stable random value in production. |
| `IMAGEKIT_PRIVATE_KEY` | Server-only ImageKit key used to store uploaded videos and thumbnails durably. Do not add it to the client or commit it. |
| `IMAGEKIT_URL_ENDPOINT` | Optional ImageKit URL endpoint for deployments using a custom CDN hostname. |
| `UPLOAD_DIR` | Optional absolute path to a mounted persistent disk when filesystem storage is used instead of ImageKit. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Payment credentials. Use test credentials during development; never expose the secret to the browser. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional email delivery for receipts and security codes. |
| `LOGIN_OTP_REQUIRED`, `LOGIN_OTP_SECRET`, `DEVICE_HASH_SECRET` | Optional server-enforced verification for unfamiliar device fingerprints. Configure email delivery too. |
| `GOOGLE_TRANSLATE_API_KEY` | Optional Google Cloud Translation integration for comment translations. |
| `IP_GEOLOCATION_URL` | Optional geolocation service endpoint; include `{ip}` where the address belongs. |
| `TRUST_PROXY` | Number of trusted reverse proxies in front of Express, if deployed behind a proxy. |

Never commit `.env`, `.env.local`, private keys, payment secrets, database credentials, or real user data. Values prefixed with `NEXT_PUBLIC_` are public browser configuration and must never contain server secrets.

## Production deployment notes

- **Render API service:** set the root directory to `server`, build command to `npm ci`, start command to `npm start`, and health check path to `/health`. Set `MONGO_URI`, `FIREBASE_PROJECT_ID`, the exact web origin in `CLIENT_URL`, and a stable `MEDIA_SIGNING_SECRET` of at least 32 characters.
- **Render web service:** set the root directory to `client`, build command to `npm ci && npm run build`, and start command to `npm start`. Set `NEXT_PUBLIC_BACKEND_URL` to the API's HTTPS origin plus all `NEXT_PUBLIC_FIREBASE_*` values. Rebuild after changing any `NEXT_PUBLIC_` variable.
- Set the frontend `NEXT_PUBLIC_BACKEND_URL` to the deployed API's full HTTPS origin, and set every `NEXT_PUBLIC_FIREBASE_*` value to the same Firebase project that the API verifies. These `NEXT_PUBLIC_` values are embedded when the frontend is built, so rebuild and redeploy after changing them.
- Set the API `CLIENT_URL` to the exact deployed frontend origin (scheme and host, without a trailing slash) and `FIREBASE_PROJECT_ID` to the matching Firebase project ID. Add the deployed frontend hostname to Firebase Authentication's Authorized domains and enable Google sign-in for that project.
- Firebase Authentication uses browser-local persistence. The app caches only the signed-in profile fields in that browser so a temporary API interruption does not make the account menu appear signed out after refresh; protected actions still require a valid Firebase token and the API.
- Configure `IMAGEKIT_PRIVATE_KEY` in the API service for durable video and thumbnail uploads. Public Free videos play from their stable ImageKit CDN URLs; unlisted, private, and membership-gated videos continue through the signed API media route. Keep the key server-only.
- If using a persistent disk instead, mount it and set `UPLOAD_DIR` to its mount path. Render's default filesystem is ephemeral, and its free web services cannot attach persistent disks. Do not rely on the default `server/uploads` path for production uploads.
- Runtime uploads, temporary files, and `.env` files are excluded from Git. The API removes legacy demo catalog records and their related activity when it starts.
- Configure `MEDIA_SIGNING_SECRET`, the exact frontend origin in `CLIENT_URL`, Firebase authorized domains, MongoDB network access, and HTTPS before deployment.
- Keep Razorpay in test mode until payment, failure, cancellation, duplicate-attempt, and verification flows have been exercised. Live keys require the explicit server setting `RAZORPAY_ALLOW_LIVE=true`.
- Configure a TURN server and test real devices and restrictive networks before relying on WebRTC calls.
- Email receipts and OTP, translation, IP geolocation, payment processing, and calls need their optional provider or infrastructure configuration to operate.

## Repository layout

```text
client/   Next.js web application
server/   Express API, database models, uploads, and integrations
```

## License

No software license has been added to this repository. GitHub explains that without a license, default copyright applies and the author retains rights to the source code; public repositories can still be viewed and forked under GitHub's terms. See [GitHub's licensing guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository). Third-party integrations remain subject to their providers' terms.
