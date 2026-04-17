# Revenue OS

Multi-brand growth operating system for managing lead pipelines across Storvo, ZebraLink, Savvi, and BrandVerse.

## Architecture

- **Frontend**: Vite + React (TypeScript), Tailwind CSS, shadcn/ui
- **Backend**: Supabase (PostgreSQL + auth + real-time), Resend for email
- **Production server**: `server.cjs` — Express server that serves static dist files + `/api/send-email` endpoint
- **Dev server**: Vite on port 5000 with an API plugin that handles `/api/*` routes inline

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `VITE_SUPABASE_URL` | Yes | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Yes | Supabase anon key |
| `RESEND_API_KEY` | For email | Resend API key for automated email sending |
| `RESEND_FROM_EMAIL` | Optional | From address (defaults to `onboarding@resend.dev`) |

## Key Components

| Component | Description |
|---|---|
| `DashboardLayout` | Sidebar + top nav with persistent RevenueProgressBar |
| `RevenueProgressBar` | Real-time CONV count vs signup_target, brand switcher, milestone banners |
| `LeadNotesPanel` | Notes timeline, reminder picker, `logSystemNote()` helper |

## Key Pages

| Route | Page | Description |
|---|---|---|
| `/` | Dashboard | KPIs, goal progress, pipeline funnel, daily limit |
| `/brands` | Brands | Manage brand profiles |
| `/campaigns` | Campaigns | Create & manage campaigns per brand |
| `/leads/import` | LeadImport | CSV import with duplicate detection + auto-scoring |
| `/review` | ReviewQueue | Human review of HREV leads (approve/discard) |
| `/templates` | Templates | Template builder with tokens, A/B variants, approval |
| `/outreach` | Outreach | Send queue — email via Resend, manual for other platforms |
| `/followups` | FollowUps | Day 3 and Day 7 follow-up queue with auto-scheduling |
| `/pipeline` | Pipeline | Kanban board of all 9 lead stages + CSV export + bulk lead assignment |
| `/analytics` | Analytics | KPIs, pipeline funnel, 7-day send chart, brand/campaign tables, weekly reports |
| `/team` | Team | Invite members, manage roles, view activity feed with handoff notes (admin only) |
| `/join` | JoinWorkspace | Public token-accept page for invite links |
| `/template-library` | TemplateLibrary | 6 built-in starter packs + My Templates (user-saved); 5-step wizard to launch a campaign in under 10 minutes |

## Lead Scoring & Routing

- Score ≥ 5 → `QUAL` (auto-qualified for outreach)
- Score 3–4 → `HREV` (human review queue)
- Score < 3 → `DISC` (discarded)

## Email Outreach Channel (Resend)

Credentials stored in `user_metadata`: `resend_api_key`, `email_sender_address`, `email_reply_to`, `email_daily_limit`.

- **Settings** (`/settings`): Email Outreach card with sender address, reply-to, masked API key (eye toggle), daily limit, Save + Test buttons. Key is stored server-side via `/api/settings` and never exposed in full.
- **Templates**: Email campaigns add `preview_text` and `plain_text` fields (stored as JSON in the `cta` column). `parseEmailMeta()` helper decodes them.
- **EmailPreviewModal** (`src/components/EmailPreviewModal.tsx`): Shared modal showing From/To/Subject/Preview text/Body before sending. Warns if credentials are missing. Accepts `onSend` callback.
- **DailyBriefing**: "Ready to outreach" section shows "Send Now" button for email campaigns (opens EmailPreviewModal). "Follow Up Today" section has the same modal flow for Day 3/Day 7 follow-ups.
- **FollowUps**: `handleSendEmail` opens EmailPreviewModal. `confirmEmailSend` calls `/api/send-email-outreach`, completes follow-up schedule, and logs a system note.
- **API routes** (in both `vite.config.ts` dev and `server.cjs` prod):
  - `POST /api/send-email-outreach` — sends via Resend with user's own API key, stores record in `email_tracking`.
  - `POST /api/webhooks/resend` — handles `email.opened`, `link.clicked`, `email.bounced`, `email.complained` events.
  - `GET /api/email-tracking/:lead_id` — returns tracking history for a lead.
- **Local PostgreSQL** `email_tracking` table: `id`, `lead_id`, `campaign_id`, `message_id`, `to_address`, `subject`, `status`, `sent_at`, `opened_at`, `clicked_at`.

## WhatsApp Business Integration

Credentials stored in `user_metadata`: `wa_phone_id`, `wa_token`, `wa_daily_limit`.
- Settings page has a WhatsApp Business card with: Phone Number ID, masked API token (eye toggle), daily limit, save button, and test-connection flow (sends real WA message via Meta Graph API).
- `/api/whatsapp-test` route in both `vite.config.ts` (dev) and `server.cjs` (prod) forwards to `https://graph.facebook.com/v18.0/{phone_id}/messages`.
- Templates page shows a live character counter (green <= 150, amber 151-300, red > 300) with WhatsApp guidance note.
- LeadImport Quick Add dynamically labels the handle field "WhatsApp Number" with `+E.164` validation when a WA campaign is selected.
- `platformUrl()` in DailyBriefing and Outreach now maps `whatsapp` to `https://wa.me/{digits}`.
- `whatsapp` platform type is in the Supabase enum; WA leads use the existing `handle` column for the phone number.

## Team & VA Mode

Multi-user workspaces with role-based access control.

**Workspace model**: `workspace_id` = admin's `user_id`, stored in `user_metadata.workspace_id`. Solo founders default to their own user ID.

**Roles**: `admin`, `growth_manager`, `operator`, `va`, `observer`

| Role | Can see revenue | Sees all leads | Can edit templates | Can manage team |
|---|---|---|---|---|
| Admin | Yes | Yes | Yes | Yes |
| Growth Manager | Yes | Yes | Yes | No |
| Operator | Yes | Assigned only | No | No |
| VA | No | Assigned only | No | No |
| Observer | Yes | Yes (read-only) | No | No |

**Key files**:
- `src/hooks/useTeamRole.ts` — role detection hook + capability flags
- `src/pages/Team.tsx` — invite form, member list with role badges, activity panel with handoff highlighting
- `src/pages/JoinWorkspace.tsx` — public token-accept + Supabase sign-in/sign-up flow
- `src/components/HandoffNoteModal.tsx` — handoff note dialog when reassigning a lead

**Local PostgreSQL tables**:
- `team_members` — `workspace_id`, `user_id`, `email`, `display_name`, `role`, `invited_by`, `is_active`, `last_active_at`
- `team_invites` — `workspace_id`, `email`, `role`, `token`, `invited_by`, `accepted_at`, `expires_at`
- `lead_assignments` — `lead_id`, `assigned_to`, `assigned_by`, `workspace_id`, `handoff_note`, `dismissed_at`
- `lead_notes` — has `note_type` column (values: `note`, `reminder`, `handoff`, `system`)

**API routes** (in both `vite.config.ts` dev and `server.cjs` prod):
- `GET /api/team-members?workspace_id=` — list members
- `GET /api/team-members/me?user_id=&workspace_id=` — get my member record
- `POST /api/team-members/invite` — invite via email with Resend
- `GET /api/team-invites/verify?token=` — verify token
- `POST /api/team-members/join` — accept invite + set workspace_id in user_metadata
- `PATCH /api/team-members/:id` — update role/display name
- `DELETE /api/team-members/:id` — deactivate member
- `GET /api/lead-assignments?workspace_id=` — fetch all assignments
- `POST /api/lead-assignments` — assign a lead (with optional handoff note)
- `POST /api/bulk-assign` — bulk assign multiple lead IDs
- `POST /api/lead-assignments/:id/dismiss-handoff` — mark handoff as read

**Pipeline bulk assign**: Admins and Growth Managers see a "Bulk Assign" button that toggles checkbox select mode on lead cards. Once leads are selected, a dropdown + Assign button appear to assign them in bulk to any active team member.

## Phase Status

- ✅ Phase 0 — Auth, brands, campaigns, CSV import, duplicate detection
- ✅ Phase 1 — Pipeline, qualification scoring, human review queue, real-time updates, dashboard KPIs
- ✅ Phase 2 — Template builder (tokens, A/B variants, approval workflow), outreach queue (email via Resend, manual for Instagram/TikTok/LinkedIn/WhatsApp)
- ✅ Phase 3 — Follow-up scheduler: auto-schedules Day 3 on outreach, Day 7 on Day 3 completion; Follow-ups page shows due/overdue queue with send/mark-sent per platform
- ✅ Phase 4 — Analytics page with KPI cards, pipeline funnel bar chart, 7-day messages chart, brand/campaign breakdown tables, weekly report generator with historical snapshots
- ✅ Phase 5 — Team & VA Mode: multi-user workspaces, 5 roles (admin/growth_manager/operator/va/observer), crypto-token email invites, role-based nav + DailyBriefing visibility, lead assignments, bulk assign in Pipeline, HandoffNoteModal, JoinWorkspace public page
- ✅ Landing page redesign — bold, scannable, conversion-focused. 9 sections: Hero, Problem (3-line statement), 5 Distribution Layers (large numbered), Channels (pill badges), 9-feature grid, ICP bullets, Pricing (3 cards w/ Paystack checkout), Final CTA, 4-column footer (linked Features/Pricing, Contact with tel+email, Privacy, Terms).
- ✅ Paystack payments — `/api/paystack/initialize` (POST) + `/api/paystack/verify/:ref` (GET) in both server.cjs and vite.config.ts. Pricing buttons prompt for email then redirect to Paystack. `/payment-success` page verifies and confirms.
- ✅ Legal/Contact pages — `/privacy` (Privacy Policy), `/terms` (Terms of Service), `/contact` (Email, Phone, WhatsApp cards). All linked from footer.
- ✅ Phase 6 — Template Library: 6 built-in starter packs (Instagram seller, LinkedIn B2B, cold email, student/youth, WhatsApp warm, TikTok creator); 5-step wizard (preview, customise, live preview, create campaign + templates, done); My Templates tab for user-saved packs; Save as Template from Campaigns page; `campaign_templates` local PG table + API routes in both servers

## Database (Supabase)

All 9 tables live in the Supabase cloud project (not Replit PostgreSQL):
`brands`, `campaigns`, `leads`, `messages_log`, `templates`, `outreach_accounts`, `follow_up_schedules`, `weekly_reports`, `ab_test_results`

## Deployment

- Build: `npm run build` (Vite compiles frontend + vite plugin copies `server.cjs` → `dist/index.cjs`)
- Run: `node ./dist/index.cjs` (Express serves static files + API routes on PORT env var, default 5000)
