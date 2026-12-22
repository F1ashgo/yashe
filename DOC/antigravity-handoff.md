# Antigravity handoff | Unit 13 3D tour revisions

Continue from the existing workspace at `/Users/atelierdesmiyabi/Desktop/yashe`. The implementation is in the uncommitted working tree on `master`, including new files. Start with `git status --short` and `git diff`. The working tree also contains the earlier Unit 13 CAD corrections and local preview work. Carry the working tree forward when moving to another checkout, including untracked source files.

The user approved local implementation and review. Deployment to admys.cn requires a separate decision.

## What the workflow should preserve

- The existing plan ID and client link continue to identify the plan after a revision. The admin can upload one project ZIP containing multiple plans, validate it, explicitly map each ZIP plan to an existing plan, preview the drafts, and publish the selected plans together. An A-only revision leaves Plan B's published design intact.
- Clients can switch between published versions using the version selector. The viewer carries the camera view across versions where compatible and loads one scene at a time. Historical versions are read-only.
- Original comments, attachments, replies, and locations remain available. The latest version shows earlier comments with their original version and a **查看原版** action. Resolved pins are hidden by default and can be shown through the comment drawer.
- A moved feature can have a new pin position in the revised design. Comments without a verified position remain visible in the list and can still open their original view. Restoring an old scene stages it as a draft and publishes it under a new version number.

## Local review

The preview was listening on `127.0.0.1:4183` and the isolated Spring API on `127.0.0.1:18113` at handoff. Read the current client link from `/private/tmp/unit13cadreview/history/local-url`. Restarting the API resets the H2 data and creates a fresh link.

- **Client walkthrough** — Open the link, choose **批注**, open **查看原版 V1** on a sample comment, and use **查看最新 V2** to return. V1 shows the earlier layout and V2 shows the CAD-adjusted Plan A.
- **Admin walkthrough** — Log in at [local admin login](http://127.0.0.1:4183/admin/login) with `admin@example.test` and `local-review-13`. Open [Plan A in the local editor](http://127.0.0.1:4183/admin/tours?edit=1) and use **版本管理**.
- **Local fixtures** — `/private/tmp/unit13cadreview/history/v1.zip` contains A and B. `v2.zip` in the same directory contains revised Plan A. These are temporary, private files outside Git. The fixture creates two sample comments and one designer reply. Use the restart steps in [tour-revisions.md](tour-revisions.md) with that directory as `DEMO_DIR`.

## Code entry points

| Area | Files |
|---|---|
| Published snapshots, asset mapping, draft checks and restore | `InteractiveTourService.java`, `TourVersions.java` |
| Comment origins, version-specific pins and designer review history | `TourAnnotationService.java`, `AnnotationOverlay.tsx` |
| ZIP validation, plan mapping and batch publication | `TourZipImportService.java`, `AdminTourController.java`, `RevisionPanel.tsx`, `AdminTours.tsx` |
| Client version access, scene switching and asset loading | `MemberTourController.java`, `PublicTourShareController.java`, `TourShareService.java`, `TourViewer.tsx`, `tourAssets.ts` |
| Unit 13 CAD geometry and frozen legacy fallback | `unit13Template.ts`, `memberTour.ts`, `unit13Legacy.json` |
| Schema and first archive | `sql/migrations/20261222_tour_revisions.sql`, `TourArchiveMigration.java` |
| Isolated preview | `view/tests/Preview.java`, `view/tests/version-preview.mjs` |

## Verification and remaining work

The backend passed 52 tests and the Unit 13 suite passed 16. The frontend build passed. Chromium exercised the customer V2 → V1 → V2 flow on desktop and mobile, including the original comments and read-only controls. The admin browser check covered login, ZIP validation and the destination selector. Multi-plan staging, stale batch rollback and publication were covered by backend integration tests. The browser flow for a release arriving during comment submission still needs targeted verification.

The demo uses H2 and sample feedback. Production MySQL migration and real client comment and photo reconciliation are pending. Rehearse with an authorized copy of the database and matching private files. Compare published scenes, plan IDs, link access, comments, replies and attachments before and after the migration. Verify member access, link expiry and revocation, and the full admin stage → preview → publish flow on the rehearsal environment. V1 records the first available archived state. Recovering versions overwritten before that point depends on backups. See [the deployment and recovery notes](tour-revisions.md#before-a-separate-deployment).
