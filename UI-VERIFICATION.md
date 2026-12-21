# UI, brand and interaction verification — existing project

This is a static source audit of the current project archive, not a live browser end-to-end certification.

## Brand asset placement

| Surface | Current asset | Audit |
|---|---|---|
| Browser tab / favicon | `/assets/favicon.png` and `/assets/favicon.svg` | References point to Personal Paws brand icon. |
| Main header | `assets/brand-logo.png` | Full logo artwork is used with accessible alt text. |
| Homepage hero | `assets/brand-logo.png` | Full logo artwork is displayed above the headline. |
| Admin login | `/assets/favicon.png` | Uses matching brand icon; it currently shows the icon rather than the full wordmark. |
| Admin dashboard header | `assets/favicon.png` | Uses matching brand icon. |
| Footer | Browse Puppies, Track Order | Footer controls route to the corresponding view. |
| Admin PWA | `/assets/favicon.png` | Manifest references the same icon for standard and maskable purposes. A dedicated padded maskable export should be checked on real devices. |

The header and footer use the same full logo source; the login and admin dashboard use the matching icon derived from the brand. Avoid replacing these with generic paw icons.

## Navigation and primary controls found in source

| Area | Controls | Expected behavior / code path |
|---|---|---|
| Header | Brand home, Adopt, Track Order, cart | Brand returns to adoption step 1; Adopt switches to catalog; Track Order opens tracking; cart opens cart drawer. No staff link is shown. |
| Browse | Swipe Deck, Grid, Rewind, Pass, Profile, Add to Cart | Bound in `bindEvents`; card/profile controls are also delegated after rendering. |
| Application | Continue, ZIP lookup, manual location, back/continue, receipt, submit | Bound in `bindEvents`; actual remote ZIP service availability and application submission need browser tests. |
| Tracking | Lookup, refresh, chat form | Tracking and applicant chat API paths exist; must be tested with a real submitted order and matching applicant email. |
| Admin login | Username, password, Sign in, Return | Login form calls `/api/admin/login`; authenticated session redirects to `/?admin=1`. |
| Admin dashboard | Browser alerts, refresh, sign out, install PWA, add/edit dog, search, filters, receipt view, approve/decline modals | Source contains handlers and protected API routes; permissions, PWA installation and every modal action still require live browser testing. |
| Footer | Browse Puppies, Track Order | Footer controls route to the corresponding view. |

## Checks run for this archive

- `node --check server.js`: passed.
- `node --check public/js/app.js`: passed.
- `node --check public/js/config.js`: passed.
- HTML ID / JavaScript reference comparison: 7 referenced IDs are not literal elements in the initial HTML (`btnDeckProceed`, `btnRemoveReceipt`, `btnReplayDeck`, `btnSubmitReupload`, `modalTogglePupBtn`, `reuploadFileInput`, `reuploadRefInput`). These may be created dynamically or are stale references; inspect their call sites during browser QA before claiming all buttons work.
- Duplicate static HTML IDs: none found.
- `npm install --no-audit --no-fund`: timed out in this environment; dependencies were not installed, so no live Express/browser test was possible.

## Release blockers found during audit

1. `public/js/config.js` still contains example PayPal, Cash App, Zelle, cryptocurrency and ACH payment handles/wallet/bank details. Do not accept payments or publish checkout until these are removed/replaced with verified administrator-managed details. The current app does not yet have the requested complete admin payment-method manager.
2. The staff sign-in is reachable only at the private `ADMIN_PATH`; it is not linked publicly. Staff APIs use session middleware; the URL itself is not authorization.
3. Current persistence is local JSON; admin sessions and WebSocket broadcasts are in process memory. Run one replica only and mount persistent storage. Do not claim multi-replica or large-scale readiness.
4. SMTP, S3/R2, Redis queues, cross-replica WebSocket fanout and remote Web Push are documented as future integrations, not live features.
5. Seed dog listings and sample content must be reviewed and replaced with verified real information before public launch.

## Manual browser acceptance checklist

- [ ] Open homepage on desktop and mobile; confirm header logo is crisp, uncropped and not duplicated awkwardly beside the brand text.
- [ ] Confirm hero and footer show the complete logo with no broken image or dark-edge artifact.
- [ ] Test each header/footer navigation control and browser back behavior.
- [ ] Test swipe, grid, profile, cart add/remove, ZIP lookup, manual ZIP, each application field, receipt upload and submission.
- [ ] Test tracking lookup with valid and invalid IDs; verify applicant identity before exposing private messages.
- [ ] Test admin login with correct and incorrect credentials; confirm unauthenticated requests to every admin API return 401.
- [ ] Test every admin filter, search, receipt view/download, approve, decline, dog create/edit/delete, photo/video upload and sign-out.
- [ ] Install PWA on iOS Safari and Android Chrome; verify home-screen icon crop and standalone launch.
- [ ] Test notification permission granted/denied, WebSocket reconnect, two concurrent users, and server restart behavior.
- [ ] Confirm no sample payment details are visible and no payment method is clickable until its real details are configured and verified.

A full completion sign-off requires these checks against a running deployment with real environment variables and test records.
