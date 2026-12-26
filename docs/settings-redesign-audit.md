# Settings experience redesign — audit checklist

> Working inventory for the redesign. This document is intentionally a living checklist: an item is only marked complete after its UI, data flow, permissions, translations and responsive behaviour have been verified.

## Route inventory

### Settings hub and nested routes

- [x] `/dashboard/settings` — primary settings hub (`app/dashboard/settings/page.tsx`, `settings-page.tsx`)
- [x] `/dashboard/settings/booking` — legacy route redirecting to the booking-hours section
- [ ] `/dashboard/settings/booking-integrations` — Enterprise website booking integrations
- [ ] `/dashboard/settings/locations` — multi-location management and booking availability
- [ ] `/dashboard/settings/public-profile` — legacy route redirecting to the public-profile section
- [ ] `/dashboard/settings/data-export` — data export panel
- [ ] `/dashboard/settings/app-icon` — PWA app identity preference
- [ ] `/dashboard/settings/team-access` — Enterprise team roles, access scopes and audit

### Sections and embedded settings in the primary hub

- [ ] Business information and contact details
- [ ] Address and location
- [ ] Barbershop identity and appearance (avatar, banner)
- [ ] Dashboard customization and presets
- [ ] Agenda layout and calendar detail preference
- [ ] Enterprise landing page configuration
- [ ] Weekly schedule and breaks
- [ ] Booking rules, notice windows, cancellation and rescheduling limits
- [ ] Online booking availability and booking automations
- [ ] Birth-date requirement
- [ ] Periodic report preferences
- [ ] Public profile and directory visibility
- [ ] Push notifications
- [ ] Mobile dashboard navigation
- [ ] Changelog announcement preference
- [ ] Account security / MFA surface
- [ ] Billing and plan entry point
- [ ] Sign-out and destructive account actions

### Settings-related components

- `app/dashboard/settings/agenda-view-settings.tsx`
- `app/dashboard/settings/changelog-dashboard-preference.tsx`
- `app/dashboard/settings/mobile-navigation-settings.tsx`
- `app/dashboard/settings/public-profile/public-profile-settings-card.tsx`
- `app/dashboard/settings/enterprise-landing-page-settings-card.tsx`
- `app/dashboard/settings/data-export/DataExportPanel.tsx`
- `app/dashboard/settings/app-icon/settings.tsx`
- `app/dashboard/settings/team-access/page.tsx`
- `components/account/account-security-settings.tsx`
- `components/dashboard/settings-amenities-panel.tsx`
- `components/dashboard/settings-automatic-booking-panel.tsx`
- `components/dashboard/settings-cancellation-policy-panel.tsx`
- `components/dashboard/settings-location-panel.tsx`
- `components/dashboard/settings-push-notifications-panel.tsx`
- `components/dashboard/weekly-schedule-settings.tsx`

## Settings-related API routes found in the repository

- `app/api/barbershops/mbway-settings/route.ts`
- `app/api/calendar/feed/settings/route.ts`
- `app/api/crm/clients/[clientId]/marketing-preference/route.ts`
- `app/api/customer-portal/calendar/settings/route.ts`
- `app/api/customer-portal/preferences/route.ts`
- `app/api/dashboard/changelog-preferences/route.ts`
- `app/api/marketplace/manage/settings/route.ts`

Additional feature APIs are called by the nested Enterprise integration/location screens and by the settings panels. Their exact request/response contracts must be preserved during the category refactors.

## Persistence and policy surfaces to verify

- Barbershop configuration currently loads/saves through `barbershopService.getConfig` and the existing barbershop update service/RPC path in `settings-page.tsx`.
- Agenda view and calendar detail mode use browser local storage (keys are defined in `agenda-view-settings.tsx`).
- Dashboard customization is managed by the existing dashboard customization hook/presets.
- Mobile navigation uses the existing dashboard navigation option registry.
- Public profile and Enterprise landing-page drafts are handled by their existing settings cards and save callbacks.
- Plan gating is currently applied with `useFeatureAccess` (including directory visibility, manual MB WAY prepayment, automation and Enterprise-only routes).
- Account security remains delegated to the existing account security component.
- Customer portal preferences are separate user-level preferences and must not be conflated with barbershop-level settings.

Relevant existing migrations identified during the repository scan:

- `20260813140000_fix_barbershop_settings_permissions.sql`
- `20260813211000_cast_barbershop_setting_times.sql`
- `20260827133000_automatic_booking_settings.sql`
- `20260827162000_fix_booking_settings_time_casts.sql`
- `20260905030000_unify_barbershop_settings_update_rpc.sql`
- `20261123010746_manual_marketing_campaigns_and_preferences.sql`
- `20261129000000_periodic_report_preferences_and_completion.sql`
- `20261201120000_customer_booking_preferences.sql`
- `20261206202214_marketing_channel_preferences.sql`
- `20261206214902_crm_client_visit_preferences.sql`
- `20261213041111_user_changelog_preferences.sql`

No schema changes are planned for the visual/navigation work. Table-level and RLS verification remains a required QA task before completion.

## Current implementation progress

- [x] Create a dedicated redesign branch.
- [x] Add a bilingual global settings search to the settings hub.
- [x] Search by title, description and keywords; group results by category.
- [x] Add direct links to nested settings routes (locations, booking integrations and data export).
- [x] Add a stable anchor for the weekly schedule section.
- [x] Verify embedded search targets and expand collapsed parent categories before navigation.
- [x] Apply plan-aware visibility to multi-location and Enterprise integration search results.
- [x] Add responsive category navigation with a desktop side rail, compact mobile grid, category anchors and selected-state feedback.
- [x] Add shared settings page header, section, toggle-row and empty-state primitives.
- [x] Standardize the service/professional availability controls on the multi-location settings page.
- [x] Apply the shared page header to booking integrations, location booking and data export.
- [x] Apply a consistent empty state to booking integrations.
- [x] Add one shared route skeleton and reuse it across the settings hub, booking redirect, public-profile redirect, booking integrations, locations and data export.
- [ ] Refactor all hub sections to shared settings primitives.
- [ ] Redesign all nested settings pages and their dialogs/forms/loading/empty/error states (only the first layout pass is complete).
- [ ] Audit every persistence path, API contract, plan gate and RLS policy.
- [ ] Run typecheck, lint, production build and relevant automated tests.
- [ ] Complete mobile/tablet/desktop and accessibility regression checks.

## Explicit non-goals

- Do not create a second settings persistence system.
- Do not weaken RLS or API authorization to simplify the UI.
- Do not remove settings that are currently available to any plan.
- Do not mark the redesign complete while any nested route or embedded settings surface remains on the legacy experience.

## Progress update — second implementation pass

- Added `app/dashboard/settings/_components/settings-primitives.tsx` with reusable `SettingsPageHeader`, `SettingsSection` and `SettingsEmptyState` primitives.
- Standardized the page header and back-navigation affordance on booking integrations, multi-location booking and data export.
- Reduced excessive vertical spacing on the data export route.
- Replaced the booking integrations empty card with a purpose-built empty state.
- Expanded the search index to individual business and booking controls (business name, contact phone, language, MB WAY number, address, minimum notice, cancellation deadline and reschedule limit).
- Search now ignores Portuguese diacritics, respects current plan access for Enterprise and multi-location destinations, and expands collapsed categories before jumping to a result.
- No migrations, API changes, RLS changes or permission changes.

### Second-pass files changed

- `app/dashboard/settings/_components/settings-primitives.tsx`
- `app/dashboard/settings/_components/settings-route-skeleton.tsx`
- `app/dashboard/settings/booking-integrations/loading.tsx`
- `app/dashboard/settings/locations/loading.tsx`
- `app/dashboard/settings/data-export/loading.tsx`
- `app/dashboard/settings/booking-integrations/page.tsx`
- `app/dashboard/settings/locations/page.tsx`
- `app/dashboard/settings/data-export/DataExportPanel.tsx`
- `app/dashboard/settings/data-export/page.tsx`
- `app/dashboard/settings/settings-search.tsx`
- Reused the same settings route skeleton for the existing hub and redirect loading boundaries as well as the new nested routes.
- Refactored the location-specific service and professional restriction controls to use the shared touch-friendly toggle row.

## Progress update — third implementation pass

- Replaced the settings hub's bespoke loading markup with the shared settings route skeleton, so the primary page and nested settings routes now use the same loading language.
- Reworked the mobile navigation editor: added an ordered preview of the actual mobile destinations, accessible move-up/move-down controls, clearer grouping, stronger touch targets and a full-width reset action on narrow screens.
- The mobile navigation editor keeps the existing option registry, selection limits, minimum-one-item rule and save/persistence flow. No navigation destinations or plan permissions were changed.
- CI was green before this pass; the new commits require a fresh CI run before the branch can be considered validated.

- Standardized the two data-export actions on the shared settings section primitive while retaining the existing explicit data-safety confirmation, endpoint and export formats.
- Standardized daily, weekly and monthly automatic-summary preferences on the shared touch-friendly settings toggle row without changing their values or save behaviour.

## Progress update — complete redesign follow-up (2026-12-22)

- Started a new continuation branch from the current `main`; the earlier PR #592 remains the baseline tranche and is not treated as completion.
- Added a responsive category navigation rail to the existing settings hub: desktop side navigation, mobile two/four-column navigation, category anchors, active selection and automatic expansion of the selected accordion.
- Kept the existing single settings page, staged global save, service/API calls, feature gates and destructive-action confirmation flow.
- Improved muted text contrast in the settings hub and nested settings surfaces by moving low-contrast zinc-500/zinc-600 helper copy to zinc-400.
- Increased the default shared switch target to 44×24 CSS px and improved the mobile navigation reorder controls to 44×44 CSS px.
- Added accessible names to all switches in the booking rules section and made category/accordion, switch and loading motion respect reduced-motion preferences.
- Standardized the PWA app-icon page with the shared settings header/section, selected-state semantics and accessible focus targets.
- Aligned Enterprise team access with the shared settings header, improved low-contrast helper text, associated invitation/member controls with labels and exposed permission-matrix values to assistive technology.
- Improved global settings search contrast and its clear-search touch target.
- Standardized shared settings section/toggle primitives and minimum button heights across the main settings, account security, mobile navigation and Enterprise integration surfaces.
- Added `scripts/qa/settings-experience-redesign.mjs` and wired it into the repository QA script.
- No database migrations, API contracts, server actions, RLS policies or plan permissions were changed.
- Remaining: runtime/mobile browser validation, WCAG contrast audit with computed rendered colours, and completion of the second CI run. Do not mark the overall task complete until these pass.


## Progress update — Settings Form 1 workspace shell (2026-12-25)

- Replaced the previous category rail with a five-section Settings workspace: Workspace, Billing, Notifications, Security and Advanced.
- Re-grouped existing controls into their relevant areas without introducing new workspace fields or changing persistence models.
- Added a fixed bottom save bar with explicit cancel/reload and save actions, plus accessible dirty/saved status.
- Preserved global search and added tab-aware navigation so search results switch to the correct settings area before focusing the matching control.
- Kept the existing plan gates, billing destination, account-security surface, confirmation/CAPTCHA flow, API calls and settings save orchestration.
- No React Bits Pro registry dependency was added; the layout uses the repository's existing shadcn primitives and the supplied design reference.
- Validation still required on the updated commit: QA contract, typecheck, lint, build and preview.


- Preserved direct settings deep links by switching to the appropriate tab after the settings data has loaded, then expanding the relevant details and scrolling to the target.

## Progress update — first pass of Phase 1 (2026-12-25)

- Standardized shared settings surfaces on opaque charcoal tokens: page sections use `#191919`, quiet states use `#151515`, and interactive rows use `#202020`.
- Removed decorative green-tinted glass/blur surfaces from the amenities and location panels.
- Improved secondary-copy contrast in amenities, location, booking automation and cancellation-policy controls.
- Aligned primary save actions in amenities and location with the approved emerald action token.
- Increased cancellation-policy preset targets to at least 44px and aligned selected-state styling with the product accent.
- Replaced decorative gradients in account-security sections with solid charcoal surfaces, retaining email, password and MFA workflows.
- Extended `scripts/qa/settings-experience-redesign.mjs` to enforce the charcoal-surface and no-glass contracts for the updated panels.
- No API routes, payloads, database migrations, plan gates, permission rules or persistence mechanisms were changed.

**Still pending for this area:** verify all nested settings pages and every embedded settings panel at runtime across desktop/tablet/mobile; audit error/retry and empty states; inspect contrast using rendered colours; run the new QA contract together with lint, typecheck, production build and regression suites. This pass is a visual consistency tranche, not completion of the Settings audit.

## Progress update — fourth implementation pass (2026-12-25)

- Converted nested settings surfaces to the approved solid charcoal layers across booking integrations, multi-location availability, PWA identity, Enterprise team access, public-profile editing, Enterprise landing-page editing and weekly schedules.
- Standardized neutral form fields and selection rows on `#202020`, section/card surfaces on `#191919`, and quiet/instructional surfaces on `#151515`.
- Retained semantic states: emerald remains for selected/active controls and amber remains for warnings or days off.
- Extended `scripts/qa/settings-experience-redesign.mjs` to reject translucent white/black and near-black token surfaces, backdrop blur and decorative gradients in the nested settings routes/components covered by this pass.
- No API endpoints, request payloads, database migrations, RLS policies, feature gates, role rules or persistence mechanisms were changed.

**Still pending for the Settings area:** runtime validation of save/load/error/empty states on each nested route; permission/plan-gate and persistence review; contrast checks using rendered colours; desktop/tablet/mobile and keyboard review; full CI and preview verification. This pass only closes the surface consistency tranche, not the full Settings audit.

