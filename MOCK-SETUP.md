# AgianButuan frontend demo

This Nuxt 3 project runs locally with its mock API and does not require the NestJS backend or PostgreSQL for a UI/workflow demonstration.

## Start in Windows PowerShell

From the folder containing `package.json`:

```powershell
Copy-Item .env.example .env
```

Set `NUXT_MOCK_API=true` in `.env`, then run:

```powershell
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1
```

Open the local URL printed by Nuxt. Use Node.js 22 or newer.

## Demo accounts

All demo accounts use the password **`AgianDemo2026!`**.

| Portal | Email | Display name |
|---|---|---|
| Tourist | `tourist@agianbutuan.test` | Mia Santos |
| Booking Coordinator | `coordinator@agianbutuan.test` | Jules Reyes |
| Booking Coordinator | `leah@example.test` | Leah Cruz |
| Booking Coordinator | `noel@example.test` | Noel Garcia (pending) |
| Provider Representative | `provider@agianbutuan.test` | Paolo Lim |
| Provider Representative | `branch1@example.test` | Ana Flores |
| Provider Representative | `branch2@example.test` | Marco Dela Cruz |
| Provider Representative | `branch3@example.test` | Liza Tan |
| Administrator | `admin@agianbutuan.test` | Demo Administrator |

Reference-project aliases are also available: `jules@example.test`, `branch0@example.test`, `branch1-alt@example.test`, `branch2-alt@example.test`, and `branch3-alt@example.test`.

## Included sample providers and data

- Sample Balangay Suites — Doongan — accommodation.
- Sample Riverside Café — Baan Riverside — food and dining.
- Sample Butuan City Tours — Libertad — tours and activities.
- Sample Agusan Van Rentals — Bancasi — transportation and rentals.
- Tourist account Mia Santos has verified café and tour reservations, one pending accommodation reservation, and a sample public-transport breakdown report on the Agusan–Butuan Highway near Ampayon.
- The sample coordination case is linked to Jules Reyes so the tourist/coordinator case view can demonstrate the participant identity panel.

## Workflow walkthrough

1. Sign in as the tourist and review the sample reservations.
2. Open a booking to inspect its proof-file panel; add a proof while the booking is pending.
3. Open Disruptions and report an incident with optional image/PDF evidence.
4. Create a coordination case using the disruption and verified reservations.
5. Sign in as a coordinator to review the case, check evidence, and message the tourist.
6. Sign in as the provider assigned to the selected reservation to view its request and submit an offer or decline.
7. Return as the tourist to review the exact offer terms and accept or decline.
8. The provider confirms accepted terms; the coordinator completes the case.
9. The tourist acknowledges completion or files a dispute; the administrator reviews applications, cases, disputes, settlements, and agreements.

## Demo limitations

Mock records and uploaded profile/evidence files are held in server memory and reset when the Nuxt development server restarts. This is not production authentication, permanent file storage, payment processing, or a shared production database. Use fictional data only.
