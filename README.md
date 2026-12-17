# AgianButuan Frontend

Nuxt 3 frontend for AgianButuan’s travel assistance and reservation coordination platform. The workspace shows the tools available to tourists, tourism providers, booking coordinators, and administrators.

## Run with the deployed backend

Use Node.js 22 or newer. From the frontend folder, install the dependencies and start Nuxt.

```powershell
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --port 3001
```

Open `http://127.0.0.1:3001`. Nuxt forwards `/api/ag/` requests to `https://agianbutuan.onrender.com/api`. Check `http://127.0.0.1:3001/api/ag/health` for the deployed API's status. If you already have a frontend `.env`, set `NUXT_API_BASE=https://agianbutuan.onrender.com/api` and `NUXT_MOCK_API=false`, then restart Nuxt.

## Quick local UI demo (no backend required)

Use Node.js 22 or newer and enable mock data for the current PowerShell session.

```powershell
$env:NUXT_MOCK_API = 'true'
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1
```

Open the URL printed by Nuxt. Use the four-portal demo accounts and password in `MOCK-SETUP.md`. Mock mode is optional and disabled by default. The normal configuration connects to the NestJS backend; set `NUXT_MOCK_API=true` only for an isolated UI demonstration.


## Run with a separate local backend

Use Node.js 22 or newer and PostgreSQL. Extract the two ZIPs into sibling folders.

```text
AgianButuan/
  agianbutuan-final-backend/
  agianbutuan-frontend/
```

### 1. Start the backend

Use your AgianButuan Final Backend. For a fresh copy, open PowerShell in `agianbutuan-final-backend` and run `Copy-Item .env.example .env`. If your previous backend already has working database and account settings, reuse that private `.env`.

Set `PORT=3006`, `HOST=127.0.0.1`, and `DEMO_MODE=true` for the local classroom demo. Use `PAYMENT_MODE=simulated` to exercise local test payment. Set `DATABASE_URL` to your PostgreSQL database, `JWT_SECRET` to a random secret of at least 32 characters, and `DEMO_ADMIN_PASSWORD` to a private password of at least 12 characters when seeding. Keep the configured administrator email to sign in later.

```powershell
npm.cmd ci
npm.cmd run db:migrate
npm.cmd run build
npm.cmd run db:seed
npm.cmd start
```

Run the seed command only if the administrator has yet to be created. Leave the terminal open. The API is at `http://127.0.0.1:3006/api` and Swagger is at `http://127.0.0.1:3006/api/docs`.

When updating an existing backend for the case workflow, stop the running backend first, then run `npm.cmd run db:migrate`, `npm.cmd run build`, and `npm.cmd start` in the backend folder. Do not rerun the seed for an existing administrator.

### 2. Start the frontend

Open a second PowerShell terminal in `agianbutuan-frontend`.

```powershell
$env:NUXT_API_BASE = 'http://127.0.0.1:3006/api'
$env:NUXT_MOCK_API = 'false'
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --port 3001
```

Open `http://127.0.0.1:3001`. If the local backend uses another port, update `NUXT_API_BASE` and restart Nuxt. The browser sends requests to the same-origin Nuxt proxy, which forwards them to NestJS.

Sign in as your seeded administrator or create a tourist, provider, or coordinator account. Registration opens email confirmation. The local demo fills in the verification code. Providers and coordinators can view their applications in **My profile** while waiting for administrative approval, and use **Check approval status** to refresh access.

Provider registration asks for the representative’s full name before the branch details. Select a Butuan City barangay and optionally enter a street or landmark.

In the hosted-backend workspace, providers can update branch contact details, support hours and booking URL. Administrators have a separate overview and application review, can manage accounts grouped by role on each page, and can publish agreement revisions. Applicants can withdraw pending applications; tourists can edit unassigned cases, withdraw unpaid cases, and correct or withdraw open disputes. The frontend hides restricted staff tools until approval, but the backend must enforce approval and decide whether each action is allowed.

## Role agreements and booking proof

Signup loads the terms for the selected account type. Changing roles clears the acceptance checkbox. Signed-in members can open **Terms and Agreement** in **Profile** to accept the current version and review past acceptances. Administrators can select a role in **Agreements**, review its terms, and publish a revised version for that role.

The verification page can request a new code without a password. Requests are limited to one per account per minute and return a generic message. Demo codes can only be resent automatically in the browser used to sign up, within 24 hours.

To register an existing reservation, choose a provider, enter a service name or select a listed service, and provide a booking reference or proof. Tourists can use **View proof files** to manage receipts while the booking is pending. Providers can download the files in **Booking verification** and update a verified reservation's policy when the backend allows it. A booking must retain a reference, proof text, or at least one receipt. The limit is five files per booking and 1 MiB per file.

Road disruptions shows all saved reports by default. Use **Saved disruption reports** to focus on one report and **Show private evidence** to open its files. Each report shows its linked case outcomes and incident updates. Create a case using a report and up to 10 verified reservations, choosing a provider-supported action for each.

The landing page and each role's **Provider directory** show approved providers. From the landing page, **Register existing reservation** opens sign-in if needed and selects that provider for a tourist booking.

## Walk through the workflow

1. The administrator opens **Applications**, selects an applicant, and approves or rejects the application. Rejection requires a reason. The approved provider publishes a service in **My listings**. The coordinator opens **My profile** to set availability and payout readiness.
2. The tourist registers an existing reservation in **Bookings**. The provider opens that reservation to verify it, record its policy, and choose supported assistance actions.
3. The tourist opens **Disruptions**, reports an incident, and attaches evidence from the report. In **Coordination cases**, the tourist starts a case using the report and one or more verified reservations.
4. The new case remains submitted until the tourist requests a coordinator or an administrator assigns one. Assignment checks availability, workload, agreements and provider affiliations. Coordinators manage affiliations in **Availability**. The case can require administrator review when evidence is missing or submission is late. The tourist reviews the quote, authorizes the coordinator, and uses **Coordination cases** to open Xendit Test Mode checkout or check its status.
5. In **Requests & messages**, the coordinator opens the case to send each request. The provider opens the request from **Provider requests** to respond. The tourist decides on the offer, the provider confirms an accepted offer, and the coordinator completes the case.
6. The tourist acknowledges completion or files a dispute from **Coordination cases**. Administrators resolve disputes and record external fee refund references in **Disputes**. They use **Settlements** to manage manual holds and record payout references.
7. **Profile** provides display name, profile picture, and member agreements. Profile pictures accept JPEG, PNG or WebP up to 1 MiB. **Availability** saves coordinator payout readiness to the Render backend. **My bookings** saves each tourist’s choice to hide or restore a reviewed booking in the current browser.

## Checks and deployment

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
```

For browser tests, run both applications in demo mode and install Playwright Chromium with `npx.cmd playwright install chromium`. Run `npm.cmd run test:e2e`. Set `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD` to enable the administrator test. The tourist browser test creates its own test account. Set `E2E_CHROMIUM` to use an installed Chromium executable. Set `E2E_FRONTEND_URL` to the local frontend URL if it is different from the test default, `http://127.0.0.1:3000`.

For hosting, deploy Nuxt as a server-capable project, for example on Vercel using its Nuxt preset. The default upstream is `https://agianbutuan.onrender.com/api`. If your hosting project already defines `NUXT_API_BASE`, set it to that address and redeploy the frontend. Real email verification requires configured SMTP. If you configure Xendit Test Mode, use the frontend URL for the checkout return and register the reachable NestJS `/api/webhooks/xendit` endpoint separately for callbacks. The frontend verifies payment status through the API after the return.

## AgianButuan reference-project integration

This frontend incorporates the UI identity and application concepts from the supplied AgianButuan React project while retaining the Nuxt 3/Vue 3 architecture in this archive:

- **Brand assets:** original AgianButuan logo, favicon, login background, Butuan road image, and four local provider images are in `public/`.
- **Visual system:** `assets/css/agianbutuan-brand.css` adds the AgianButuan navy/teal palette, compact cards and controls, responsive public landing page, and offer-dialog treatment on top of the existing workspace styles.
- **Public UI:** `pages/index.vue` is the branded landing page with provider categories, road-coordination explanation, and Sign in/Create account actions.
- **Portals:** Tourist, Booking Coordinator, Provider Representative, and Administrator remain role-based within the shared workspace.
- **Reusable components:** profile editor, booking proof panel, conversation participant identity, record cards, workflow panels, dialogs, agreement summary, and reusable controls.
- **Workflow catalog:** `data/actions.json` remains the centralized definition for booking verification, road disruption reporting/evidence, case creation and assignment, eligibility review, authorization, payments, provider negotiation, messages, completion, disputes, settlements, and agreements.
- **Sample data:** the mock API includes the reference providers, coordinator/provider representatives, tourist reservations, and road disruption scenario. Demo accounts are listed in `MOCK-SETUP.md`.
- **Profile implementation:** the mock API supports editable contact/profile details, profile-picture data, and password changes for the active demo account. These changes are in-memory and reset with the mock server.
- **Date and time fields:** workflow date/time inputs are separated into date and time controls and labelled Philippine Time (PHT).

The React source has been integrated as design, asset, sample-data, and workflow behavior into the Nuxt implementation; the project does not add a second React runtime. The original Nuxt routes, Pinia stores, workflow catalog, API proxy, mock API, and tests remain the application foundation.

The original GigWiser-derived typography and base utilities remain available underneath the AgianButuan brand layer.
