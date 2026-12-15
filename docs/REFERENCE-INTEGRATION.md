# React reference project integration map

The supplied AgianButuan React/Vite project was used as the source for the UI identity, page content, domain vocabulary, role names, sample providers, sample people, and workflow behavior. The active target remains a Nuxt 3 + Vue 3 project; React is not added as a second runtime.

| React reference source | Integrated Nuxt implementation |
|---|---|
| `public/agianbutuan-logo.png` | `public/agianbutuan-logo.png`, public header, auth shell, workspace brand |
| `public/favicon.png`, `favicon.svg` | Nuxt favicon and public assets |
| `public/login-background.png` | Authentication cover background |
| `public/road-butuan.webp` | Landing page hero image |
| `public/provider-0.webp` … `provider-3.webp` | Landing page and provider directory cards |
| `src/index.css` | `assets/css/agianbutuan-brand.css` layered after target CSS |
| `Logo` component | Logo image/wordmark in landing, auth, and workspace shell |
| `DateTimeField` | Split date and time controls in `WorkflowFields.vue`, labelled PHT |
| `Modal` offer styling | Conditional navy offer styling in `WorkspaceDialog.vue` |
| `ProfilePanel` editable profile behavior | `components/ProfilePanel.vue` + mock `/users/me/profile` and `/auth/change-password` endpoints |
| Tourist/coordinator conversation participant display | `components/ConversationIdentity.vue` in case detail dialog |
| Booking proof and private evidence previews/actions | `BookingProofPanel.vue`, `WorkflowPanel.vue`, and mock file endpoints |
| `branches` sample data | Four provider branches in `server/utils/mock-api.ts` |
| `seedBookings`, `seedReport`, `seedApplications` concepts | Mock tourist reservations, road disruption, coordinator/provider accounts, and application queue |
| Four role portals and role-specific navigation | Existing Nuxt role-based `workspace/[section].vue` navigation and action permissions |
| Connected coordination lifecycle | Existing `data/actions.json`, `utils/workflow.ts`, Pinia stores, and mock API handlers |

## Workflow coverage retained

The centralized action catalog remains the source of allowed actions and roles. It includes reservation registration and verification, road-disruption reporting and evidence, case creation and assignment, eligibility review, tourist authorization, payment, coordinator/provider messaging, provider offers and refusals, tourist offer decisions, provider confirmation, case completion, acknowledgement, disputes, settlements, application review, and agreement management.

## Important implementation boundary

Profile editing, password changes, and uploaded image/evidence bytes are implemented for the local mock API. These demo records are held in memory and reset when the Nuxt server restarts. A production NestJS backend must implement matching persistent endpoints and server-side role authorization before these capabilities are production-ready.
