# FashionRise — project status & session handoff

## **MANDATORY OWNER INSTRUCTION — KISS (KEEP IT SIMPLE)**

**Fast, simple development is the owner's explicit priority. All future ChatGPT/PM/Cursor sessions must respect this. Solve ONLY the requested problem; never expand a bug fix into an unsolicited roadmap, redesign, dashboard, audit, or improvement phase. Keep answers and fresh Cursor prompts short. Default workflow: fix → targeted tests → merge/deploy → owner checks → close. Do not create repeated review cycles, lengthy checklists, or additional tasks unless a concrete serious safety, security, or financial blocker requires it. If the owner accepts a result, close it; do not reopen or add polish. Ask before expanding scope. The owner chooses the next task, not the PM.**

**Current stop: Stars deduction issue resolved; P4 and P5 closed by owner instruction. Keep all shipped functionality. No further Stars/Admin work, retest requirement, or automatic next phase. Await the owner's next request.**

**Purpose:** Single page to align **new chat sessions** and humans on **what exists**, **where it lives**, and **what to do next**.
**Maintenance:** After each meaningful milestone, update the **last updated** line, **milestone table**, and **suggested next steps**. Keep historical sections below as an archive — do not silently truncate milestones.

**Last updated:** 2027-01-01 16:16 Asia/Jerusalem — Social store release · iOS 1.0.3 (220) waiting for review · Android 317 built · KISS

**Current stop:** All three Social Engagement phases are live and owner-approved on production **`4bee63e6`**. Do not start Phase 4. Canvas 2.0, Studio Lab, Stars, and AI are unchanged. Web and backend were not redeployed for this store release.

## STORE — Social Engagement native release (2027-01-01 Asia/Jerusalem)

**Baseline:** approved production **`4bee63e6`** (PR [#617](https://github.com/perielad2-netizen/FashionRise/pull/617)). Store branch `cursor/social-store-release-77c6` · PR [#619](https://github.com/perielad2-netizen/FashionRise/pull/619). PR [#610](https://github.com/perielad2-netizen/FashionRise/pull/610) was used only for the iOS **1.0.3** version configuration. Its outdated code was not merged.

**Live before this release:** App Store **1.0.2**. Google Play production and internal **versionCode 314**. Public `/version.json` remains **`4bee63e6`**.

**Release notes:** Community updates: discover designers, like and rate looks, leave comments, and see who is getting love on FashionRise.

| Store | Build | Status | Artifacts |
| --- | --- | --- | --- |
| Android | Codemagic [6b37ad9653eaebf5a853e878](https://codemagic.io/app/6af02a273091aee27fc6ea0d/build/6b37ad9653eaebf5a853e878) · index **72** · `PROJECT_BUILD_NUMBER` **117** · **versionCode 317** · versionName **1.0** · commit `ae767d15` | Signed AAB verified: production API, social strings, no CAMERA, POST_NOTIFICATIONS, Play Billing. Play upload of 317 succeeded, then production commit returned **403**. Production remains **314**. The Play service account can edit a release and cannot commit production. | [FashionRise-ae767d15-vc317.aab](https://fashionrise.app/native-artifacts/android/FashionRise-ae767d15-vc317.aab) · Codemagic [app-release.aab](https://api.codemagic.io/artifacts/9c5d0b54-027c-4e0d-8e7b-2c5d3afe7255/6ffaa386-a1a6-4ffe-8b74-6c20165fae14/app-release.aab) |
| iOS | Codemagic [6b37b2f26a3c46fefcb57b62](https://codemagic.io/app/6af02a273091aee27fc6ea0d/build/6b37b2f26a3c46fefcb57b62) · index **46** · `PROJECT_BUILD_NUMBER` **120** · **1.0.3 / CFBundleVersion 220** · commit `beb8cb3a` | IPA uploaded. Review submission [f9b4853a-4ee0-4c4e-bc6f-9cb5e9c01ce4](https://appstoreconnect.apple.com/apps/6832116469/appstore/reviewsubmissions/details/f9b4853a-4ee0-4c4e-bc6f-9cb5e9c01ce4) is **WAITING_FOR_REVIEW**. Release type **AFTER_APPROVAL**. What’s New uses the community notes. | [FashionRise-beb8cb3a-ios-1.0.3-b220.ipa](https://fashionrise.app/native-artifacts/ios/FashionRise-beb8cb3a-ios-1.0.3-b220.ipa) · Codemagic [App.ipa](https://api.codemagic.io/artifacts/d659488d-d963-476b-ad3e-09886c59bfc1/d88f7682-16ce-4ddc-b85e-0d585b0d5194/App.ipa) |

**Earlier iOS attempts:** build **218** uploaded, then App Store Connect refused to attach it while 1.0.3 was already waiting for review. Build **219** cancelled that submission and attached the new build, then review submit failed because `usesNonExemptEncryption` was missing. Build **220** declares `ITSAppUsesNonExemptEncryption=false` and was submitted.

**Verified, unchanged:** production API `https://fashionrise.app/api/v1` · loopback `/health` ok · `/ready` database ok · native push Android and iOS enabled · Apple purchasing and credit on · Google purchasing and credit off · Play products `stars_50`, `stars_150`, `stars_500` active · iOS camera and photo usage strings · production APNs.

**Not done:** Phase 4. Canvas, Studio Lab, Stars, and AI changes. Web or backend redeploy. Play production publish, blocked by the service-account permission.


## REVIEW — Social Engagement Phase 3: recognition (2027-01-01 Asia/Jerusalem)

**Branch:** `cursor/social-phase3-recognition-77c6` · from `main` `9cbf7763` · visual review approved · **not merged · not deployed**.

**My Looks:** published looks show compact real counts: ❤️ Likes, ⭐ average rating, 💬 Comments. Tapping the stats opens the public look. Looks with zero engagement keep honest zeros and a short **✨ Get some love**. Zero engagement does not mean the look was just published.

**Rankings:** existing Top order stays. Leading looks keep gold / silver / bronze badges and a stronger lead card. Rank rows show likes, rating, and comments from real gallery data.

**Recognition:** existing rank and designer tier badges stay. Newcomers keep a positive badge.

**Unchanged:** Stars, Canvas, Studio Lab, AI, notifications, and ranking rules. No fake engagement. No new rewards. Phase 4 not started.

## LIVE — Social Engagement Phase 2: likes, ratings, comments (#616) (2027-01-01 Asia/Jerusalem)

**Accepted:** Phase 2 is live, Samsung-tested, and fully accepted.

**Merged + deployed:** PR [#616](https://github.com/perielad2-netizen/FashionRise/pull/616) approved head **`81faff7c`** · merge **`8cdd9ba0`** · FE `/var/www/fashionrise/releases/8cdd9ba0-social-phase2` · `/version.json`=`8cdd9ba0` · API `/health` ok · `/ready` database ok. Backend unchanged at **`d0b27e7e`**. No native store release.

**Rollback FE:** `ln -sfn /var/www/fashionrise/releases/d0b27e7e-social-phase1 /var/www/fashionrise/current && nginx -t && systemctl reload nginx` · preserved release `/var/www/fashionrise/releases/d0b27e7e-social-phase1` · backup `/var/backups/fashionrise/social-phase2-20270101T114217Z/ROLLBACK.sh`

**Likes:** double-tap like and the existing heart burst stay. The heart button fills immediately, with a short pulse. A lock ignores a second tap while the request is in flight. A failed like or unlike restores the previous heart and count.

**Ratings:** the native 1–10 dropdown is replaced by a compact bottom sheet titled **Rate this look ✨**. Numbers 1–10 sit in two rows of large taps. The star button keeps the community average after the user rates. The popup highlights the personal rating. The look stays visible behind the sheet. Tapping a number submits immediately. **Rated 9/10 ⭐** appears only after the server confirms. A failed rating restores the previous personal score. Ratings can still be changed. Existing scoring rules and backend stay.

**Quick comments:** a horizontally scrollable row above the existing input offers 🔥 😍 ❤️ 👏 ✨ Love it! I'd wear this! So creative! A tap inserts the suggestion. Send still publishes. Suggestions can be combined with custom text. A failed comment keeps the draft. Live comments, moderation, and comment likes stay. An empty thread shows **Be the first 💬**.

**Fast interactions:** likes, ratings, and comments use independent request locks. One action does not block another. A refresh that starts while a like, rating, or comment is pending cannot overwrite that result after it completes. Stale refreshes also cannot overwrite a newer like, rating, or comment count.

**Fresh look:** recently published looks (≤ 72 hours) with little real engagement (likes + ratings + comments ≤ 2) can show a small **✨ Fresh look** badge. The badge stays hidden when a rank badge is present. Discover ranking is unchanged. Counts are not invented.

**Notifications:** existing like, rating, and comment notifications are reused. A like or rating tap opens `/studio/fashionrise?item=<id>`. A comment tap opens the same look with comments. Duplicate destinations were already collapsed by the existing push handler.

**Unchanged:** canvas, Studio Lab, Stars, AI generation, publishing consent, ranking, and database schema. No paid AI. No production engagement.

**Verify:** Fresh look, quick-comment, rating-sheet, community-average, like-lock, independent requests, stale-refresh, pending-mutation refresh, rollback, live comments, and notification destination tests; `tsc -b`; production `npm run build`. Chrome at 360×601 and 390×844 against local mock looks with delayed and failed requests. Rapid like taps sent one request. Like, rate, and comment ran together. Failed like, unlike, rating, and comment restored the previous state and kept the comment draft. Rating change, community average, personal highlight, and notification URLs were checked. No production likes, ratings, or comments.

**Live verify:** public `/version.json` and app shell report **`8cdd9ba0`**. Loopback `/health` **ok** and `/ready` database **ok**. `fashionrise-api` and `fashionrise-ai-worker@{1..6}` **active**. Previous FE release kept for rollback. Owner Samsung testing passed. Phase 2 is fully accepted.

---


## REVIEW — Social Engagement Phase 1: discovery & publishing (2027-01-01 Asia/Jerusalem)

**Branch:** `cursor/social-phase1-discovery-77c6` · continues publishing baseline `cursor/magic-result-publish-77c6` @ `e4cadc90` · includes owner commit `9027f22e` (Create Real Design pink) · **not merged · not deployed**.

**Home:** keeps branding, before/after gallery, and Start creating. Social button is **✨ See Designers’ Magic** and still opens the FashionRise feed. Compact **🔥 Trending** row uses existing public gallery lists (`trending` + `newest`), real likes/ratings, creator diversity, and session-stable order after a successful refresh. Session cards are account-scoped and are not shown until the current gallery lists confirm they are still public and moderated. Failed refresh or missing `sessionStorage` hides the row and leaves Start creating available. Cards open `/studio/fashionrise?item=<id>`; Back restores Home scroll. Home cards request `GET /gallery/{id}/image?variant=thumb` (360px JPEG). The FashionRise feed still loads the original image. Home thumbnail loads do not record Discover impressions. Discover ranking unchanged.

**Results:** Magic, Try On Person, and Front/Back Magic show **✓ Saved to My Looks**, primary **✨ Publish to FashionRise**, and a small **Get some love ❤️** line. Confirmation keeps the generated-image preview and a short public/private line adapted to Magic, Try On, or Front/Back. Existing legal consent, licensing, rights, and Stars wording stays, and consent is not preselected. Success shows a small **🎉 You're live!** with **View my look** and **Explore more ✨**. Already-published looks show **✓ View on FashionRise**.

**My Looks:** published looks use **View on FashionRise** (opens the exact post) and a separate **Remove from FashionRise** action with confirmation. Republish uses the same short public/private confirmation, generated-look preview, and unchecked legal consent. Soft-unpublish is unchanged, so republish restores the same gallery record. Delete behavior unchanged. Create Real Design uses the pink primary treatment from `9027f22e`.

**Verify:** Home / Magic / My Looks / trending unit tests; gallery thumb backend test; `tsc -b`; production `npm run build`; Chrome at 360×601, 390×844, tablet, and desktop against local mock fixtures. Home requested only `variant=thumb` images (about 23–24 KB each versus about 850–880 KB originals). On a 390×844 Fast 4G profile, Start creating was usable before any Trending image arrived; a repeat Home visit showed Start creating in 271 ms and the first Trending image in 2.3 s. Cancel, duplicate Publish tap, unpublish, republish, card navigation, and Back-to-Home scroll were checked. No paid AI. No production publications or engagement edits.

**Final verification (2027-01-01 Asia/Jerusalem):** Thumbnail generation now writes a unique temp file per request, replaces the cached JPEG atomically, and removes leftover temp files. Concurrent generation is covered by `test_concurrent_gallery_thumb_generation_uses_unique_temp_files`. Public/moderation checks still run in `resolve_gallery_image_file` before a thumb is served, and an unpublished look still returns 404 for `variant=thumb`. At 360 px the header shows the full **FashionRise** wordmark and keeps navigation, Stars, profile, account menu, and Settings. The same Techpack, Fitting Room, and overlay CSS tests were run on the unchanged publishing base `e4cadc90` and on this branch. Shared failures match: overlay `z-index: 90` versus the test expectation of `40`, Fitting Room `shows wait modal, auto-saves, and opens results sheet`, and the Techpack autosave and Done-race cases. One PDF validity case is flaky on the unchanged base; a later paired run failed it on both mobile and tablet on the base and only on mobile on this branch. Full frontend suites: base 50 failed / 1231 passed; branch 49 failed / 1245 passed. The extra branch file is a local ignored `dist` copy of the same push-handler test that already fails from `public` on both trees. Full backend suites under the same `DATABASE_URL_TEST`: both trees failed the same 121 tests and 2 setup errors; the branch passed 1418 versus 1416 on the base. Phase 1 targeted backend tests, including concurrent thumbnails and unpublished thumb 404, passed. `tsc -b` and production `npm run build` passed. These remaining failures are pre-existing and were not changed.

**Performance follow-up (separate investigation):** Cold Home startup on the 390×844 Fast 4G profile took **7.1 s** because the app bundle was still downloading. Start creating became usable before Trending images arrived. This is recorded for a later performance investigation and is not part of this Phase 1 change.

**Integration order (do not merge yet):** `main` (`c2e867d2`) is an ancestor of publishing branch `cursor/magic-result-publish-77c6` (`e4cadc90`), which is one commit ahead of `main`. That publish branch has no open pull request. PR #613 is based on the publish branch and merges cleanly onto both that branch and current `main`. Correct order after approval: first land the publishing branch on `main`, then land Phase 1. Do not merge Phase 1 into `main` ahead of the publishing baseline.

**Limitations:** Try On recovery still may not restore the original photo, so Compare can read **Compare garment**. Review fixtures are color variants of one local fashion photo, not production looks. Publishing baseline `e4cadc90` is still not on `main`.

---


## LIVE — FashionRise feed: no blank cards, preload next 3 (#608) (2026-12-26 Asia/Jerusalem)

**Issue:** FashionRise still flashed empty black cards on entry and between swipes. The first look waited on the near-viewport observer; later looks fetched only after snap; letterboxing stayed solid `#0a0d14`.

**Fix (FE):** prioritize the first visible look; preload + decode the next 3; bounded session image cache; non-black loading fill; blurred cover behind the uncropped `object-fit: contain` look. Overlay, shade, badges, and heart stay above the image. Off-screen cards release retained object URLs. Token refresh keeps valid looks; logout and account switch still drop the cache. Ranking, likes, comments, follow, try-on, and permissions unchanged.

**Merged + deployed:** tip **`cf26c46d`** · FE `/var/www/fashionrise/releases/cf26c46d-fashionrise-feed-preload` · `/version.json`=`cf26c46d` · API `/health` ok · `/ready` database ok.

**Rollback FE:** `ln -sfn /var/www/fashionrise/releases/bf4caca3-fashionrise-feed-progressive /var/www/fashionrise/current && nginx -t && systemctl reload nginx`

**Verify:** cache/session unit tests; Chrome Android emulation 100-look scroll, unique blob URLs peaked at 6; token refresh kept look 51 and the 100-card feed. Physical Android/iOS devices were not available.

**Native:** No new Android/iOS builds. Capacitor apps still need a later AAB/IPA after owner web testing.

---

## LIVE — Admin new + unclassified accounts → CUSTOMER (#606) (2026-12-20 Asia/Jerusalem)

**Issue:** New signups defaulted to **UNCLASSIFIED**, so they stayed out of the Admin Customers audience until an operator classified them.

**Fix:** Invite / public / Google registrations default to **CUSTOMER**. Alembic **051** backfills remaining `UNCLASSIFIED` rows to `CUSTOMER` (OWNER/ADMIN/QA/tester/demo unchanged). Operators can still reclassify.

**Merged + deployed:** tip **`8d84e095`** · BE `/opt/fashionrise/src` · alembic **050→051** · API health/ready **200**. Prod counts: CUSTOMER **30→31** · UNCLASSIFIED **1→0** · total **110**.

**FE:** later superseded by FashionRise feed preload **`cf26c46d`**.

---

## LIVE — FashionRise Discover progressive first paint (#604) (2026-12-15 Asia/Jerusalem)

**Issue:** FashionRise tab black-screened for seconds waiting on a full Discover first page (~24) + many auth image blobs.

**Fix:** FE bootstrap `limit=3`, quiet backfill, near-viewport image fetch; BE smaller candidate hard-cap for small first-page requests.

**Merged + deployed:** tip **`bf4caca3`** · BE `/opt/fashionrise/src` · FE `/var/www/fashionrise/releases/bf4caca3-fashionrise-feed-progressive` · `/version.json`=`bf4caca3` · API health/ready **200**.

**Rollback FE:** `ln -sfn /var/www/fashionrise/releases/04e3eae7-admin-delete-nginx /var/www/fashionrise/current && nginx -t && systemctl reload nginx`

**Native:** Capacitor apps still need a new AAB/IPA to pick up the FE change (bundled `dist`).

---

## LIVE — Admin Customers Delete unblocked (nginx) (2026-12-14 Asia/Jerusalem)

**Cause:** Nginx allowlist for `/api/v1/admin/customers/{uuid}` was **GET-only**. Admin Delete → **403** HTML → FE generic “sketch unchanged” toast.

**Fix:** `limit_except GET DELETE OPTIONS` on that regex location (prod nginx reloaded). Docs + assert updated. Softened generic 403 copy (no sketch wording).

**Verify:** Confirm Delete on a bounce account; unauth DELETE → API **401** through allowlist (not nginx 403).

---

## LIVE — My Models owned-only list (#601) (2026-12-08 Asia/Jerusalem)

**Issue:** My Models showed friend-shared croquis after design-share accept (not strangers). Prod: 3 users, up to 26 foreign models; 0 orphan grants.

**Fix:** `GET /api/v1/personal-croquis` → owner uploads only. Grants still unlock by-id / assets / Try On for shared underlays.

**Merged + deployed:** tip **`774b9dab`** · BE `/opt/fashionrise/src` · `fashionrise-api` + AI workers restarted · health/ready **200**.

---

## LIVE — Admin Customers: Delete user restored (#596) (2026-12-07 Asia/Jerusalem)

Cause: Delete shipped on branch tip `17bc49d2` earlier, but **#596 stayed unmerged**. Redeploying tester-feedback tip `661b10aa` from `main` dropped the Delete button from live Admin.

**Merged + deployed:** tip **`aa037e97`** · BE `/opt/fashionrise/src` · FE `/var/www/fashionrise/releases/aa037e97-admin-delete-user` · `/version.json`=`aa037e97` · API health/ready **200**. Hard-refresh Admin → Customers to see **Delete**.

**UI:** Customers list + detail drawer → **Delete** / **Delete user** (confirm). Soft-deletes (`is_active=false`), revokes sessions, leaves roster. Blocks self / admin / OWNER.

**API:** `DELETE /api/v1/admin/customers/{user_id}`

**Bounce / test cleanup (ops, no identifiers)**
- Soft-deactivated bounce/QA accounts by domain/class rules; Admin list excludes `is_active=false`.
- Real customer and product-demo accounts kept.

**Rollback FE:** `ln -sfn /var/www/fashionrise/releases/661b10aa-android-tester-feedback /var/www/fashionrise/current && nginx -t && systemctl reload nginx`


## LIVE — Android Testers Community feedback fixes (2026-12-07 Asia/Jerusalem)

Sources: Testers Community **Feedback Report** + **Production Access Questionnaire** (six findings only). Docs triage **#597** · fixes **#598** merged · FE deployed · Internal AAB built. **No Play upload.**

| # | Finding | Status | Notes |
| --- | --- | --- | --- |
| 1 | Android status bar overlap | **Resolved** (verified) | StatusBar `overlay:true` · `html.fr-native-android` `--fr-status-top-floor: 32px` · shell `padding: var(--fr-safe-top)` · no `EdgeToEdge.enable` · `androidStatusBarSafeTop.test.ts` |
| 2 | Privacy Policy **Sign in** when authenticated | **Fixed · live** | Hide Sign in when `isAuthenticated` |
| 3 | **Save design** → **Try again** on title validation | **Fixed · live** | Primary stays **Save design** / **Saving…** |
| 4 | Exit + logout confirmation | **Fixed · live** | Sign out ConfirmDialog · Android root Back Leave/Stay before `minimizeApp` |
| 5 | Rate + Share app | **Fixed · live** | Settings Rate / Share → platform store URL |
| 6 | Play Store description | **Open (ops)** | Play Console short/full description only |

| Item | Value |
| --- | --- |
| Tip | **`661b10aa`** (#598) |
| FE | `/var/www/fashionrise/releases/661b10aa-android-tester-feedback` · `/version.json`=`661b10aa` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/17bc49d2-admin-delete-user /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Codemagic | `fashionrise-android-play-internal` · build **[6b170a36294832dbb95193b9](https://codemagic.io/app/6af02a273091aee27fc6ea0d/build/6b170a36294832dbb95193b9)** · index **70** · **finished** |
| AAB | **versionCode 313** / versionName **1.0** · commit **`661b10aa`** |
| Download | [FashionRise-661b10aa-vc313.aab](https://fashionrise.app/native-artifacts/android/FashionRise-661b10aa-vc313.aab) · Codemagic [app-release.aab](https://api.codemagic.io/artifacts/3384b28b-d43f-474d-a28e-e47ed17b3d38/7e9a0c02-f42e-4ad2-aa70-cce0434d633e/app-release.aab) · VPS `/var/www/fashionrise/artifacts/android/FashionRise-661b10aa-vc313.aab` |
| Play | **Not uploaded** |


## LIVE — AI workers 3 → 6 (2026-11-30 Asia/Jerusalem)

Ops-only (`deploy/enable_ai_worker_instances.sh 6`). **No code / Stars / job-accounting changes. No paid test jobs.**

### Pre-check (before)

| Metric | Value |
| --- | --- |
| CPU / load | **2 vCPU** · load ~**0.3** |
| RAM available | ~**4405 MiB** |
| Swap | **8 GiB** · used ~**2615 MiB** · `si/so` ~**0** (not thrashing) |
| Workers | **3** active · RSS ~**136 / 164 / 140 MiB** |
| Postgres | `fashionrise_beta` clients **11** / `max_connections` **100** |
| Co-tenants | PickWise, CureCompass, next-server, shared Postgres still present |

Decision: +3 workers ≈ **~480 MiB** conservative vs ~**4.4 GiB** available and **≥1 GiB** reserve → **scale**.

### Post-check (after)

| Metric | Value |
| --- | --- |
| Workers | **`fashionrise-ai-worker@{1..6}` all active** · legacy unit inactive/disabled |
| Worker RSS | **6 × ~123–128 MiB** · sum ~**744 MiB** (fresh start leaner than prior long-lived @1–3) |
| RAM available | ~**4160–4260 MiB** |
| Swap | used ~**2330 MiB** (slightly **down**) · `si/so` still ~**0** |
| Load | ~**0.5** |
| Postgres clients | still **11** / **100** (lazy connect on tick; headroom OK) |
| API | `/ready` **ok** · uvicorn×2 unchanged |

### Behavior preserved

Same SKIP LOCKED queue · same Stars debit-on-success / cancel paths · `AI_WORKER_ENABLED=false` on API · batch/poll defaults unchanged.

Rollback: `bash deploy/enable_ai_worker_instances.sh 3`


## Production rewards verification (2026-11-30 Asia/Jerusalem) — PASS

Read-only audit of all `star_payouts` + post-ledger reward rows. **No code changes, simulated rewards, or wallet adjustments.** Account identifiers redacted; aggregates retained.

### PASS / FAIL by reward type

| Type | Verdict | Evidence |
| --- | --- | --- |
| **Login streak (7→10★)** | **PASS** | Exactly **1** account with `reward_streak≥7` → **1** payout (+10). All others at 0–6 → **0** payouts. No premature credits. |
| **Weekly competition** | **PASS** | Every `competition_awards` row claimed matches payout amount. **0** payouts without award. **0** amount mismatches. Week **2026-11-22** has no `top_commenter`/`top_rater` row (no winner created — not an overpay). |
| **Fitting Room designer try-on (+2★)** | **PASS** | **12** payouts × **2★** · each ties to a **completed** `fitting_room_try_on` job · payee ≠ actor (no self-tryon credits). |
| **Duplicates / unexplained** | **PASS** | Unique `payout_key` / reward idempotency · **0** dupes · **0** orphan confirmations · ledger `txn_type=reward` only the streak (+10). Admin grants **0**. |
| **Premature streak** | **PASS** | **2** accounts at `reward_streak=6` unpaid; ineligible users unpaid. |

**Note:** Competition + FR designer payouts before ledger cutover (**2026-11-29 11:17Z** / migration **050**) have `star_payouts` rows but no `stars_wallet_transactions` reward lines — balances were absorbed into opening balances. Post-cutover streak credit is fully ledger-backed.

### Rewards given (aggregate inventory — **394★** / **22** rows)

#### Login streak — **10★** (1)

- **1** payout of **+10★** on **2026-11-30** (key pattern `streak:…:2026-11-30:cycle1`).

#### Weekly competition — **360★** (9 claimed)

**Week 2026-11-15** — **190★** / **5** awards: top_design 50 · top_designer 50 · community_champion 50 · top_supporter 20 · top_commenter 20.

**Week 2026-11-22** — **170★** / **4** awards: top_designer 50 · community_champion 50 · top_design 50 · top_supporter 20.

#### Fitting Room designer try-on — **24★** (12 × 2)

- **12** payouts across **2026-11-20…26**; each payee ≠ actor; keys `fitting_room_designer_tryon:<ai_job_id>`.


## P3 — 7-day streak reward verification (2026-11-30 Asia/Jerusalem) — CLOSED

Read-only prod verification for one eligible streak account (identifiers omitted here). **No code changes, no manual rewards, no paid AI.**

### Verdict: **PASS — P3 CLOSED**

Displayed balance **999,202** matches ledger tip.

| Check | Evidence |
| --- | --- |
| Streak state | `reward_streak=7` · `current_streak=15` · `last_reward_checkin_date=2026-11-30` · `last_checkin_date=2026-11-30` (UTC) |
| Payout | `star_payouts` **1** row · key `streak:54880c4a-…:2026-11-30:cycle1` · **+10** · reason `login_streak` · `2026-11-30 04:37:35Z` |
| Ledger credit | `stars_wallet_transactions` reward · **999192 → 999202** · `amount_signed=+10` · idempotency `reward:streak:…:cycle1` |
| Confirmation | `reward_confirmations` title **7-Day Streak Completed** · `stars_wallet_credit=10` · `stars_settled_debt=0` · ack **07:08:26Z** |
| Duplicate protection | `uq_star_payouts_key` · `uq_stars_wallet_transactions_idempotency_key` · counts for this key: payout **1** / ledger **1** / confirmation **1** |
| Gates | `FASHIONRISE_STREAK_REWARDS_ENABLED=true` · start **2026-11-17** |

Closes the #558 exact-next observation (“owner real streak credit on **2026-11-30 UTC**”).


## Capacity — VPS + Magic workers for 500 concurrent Magics (2026-11-30 Asia/Jerusalem)

Read-only inspection only. **No code changes, deploys, or paid AI calls.**

### Current VPS (`45.63.98.209` / `appserver`)

| Resource | Observed |
| --- | --- |
| CPU | **2 vCPU** (1 core / 2 threads, AMD EPYC-Turin @ ~2.0 GHz) |
| RAM | **7.7 GiB** total · ~**3.5 GiB** used · ~**4.2 GiB** available |
| Swap | **8 GiB** file · **~2.6 GiB in use** (already under pressure) |
| Disk | **112 GiB** root · **~51%** used (~55 GiB / 53 GiB free) |
| FashionRise storage | `/var/lib/fashionrise/storage` ~**2.0 GiB** |
| Load | ~**0.6** (quiet at inspect time) |
| Co-tenants | Same box also runs PickWise, CureCompass, other apps + shared Postgres |

### FashionRise process footprint (inspect)

| Unit | State | Notes |
| --- | --- | --- |
| `fashionrise-api` | active | uvicorn **`--workers 2`** · ~**1.0 GiB** unit memory |
| `fashionrise-ai-worker@{1,2,3}` | **3 active** | ~**130–160 MiB RSS each** · `python -m app.ai_worker` |
| Orphan `fashionrise-ai-worker` (no `@`) | inactive | correct |
| FashionRise RSS (API+workers, rough) | ~**2.8 GiB** | |

### AI worker concurrency (configured)

| Setting | Prod value | Meaning |
| --- | --- | --- |
| `AI_WORKER_ENABLED` | **`false`** on API | Correct — workers are standalone systemd units, not in-API loop |
| Worker instances | **6** (`@1`…`@6`) | Each claims **one job at a time** via Postgres `SKIP LOCKED` |
| `AI_WORKER_BATCH_SIZE` | **12** (default; unset in `.env`) | Max jobs **sequentially** per tick — **not** parallel in-process |
| `AI_WORKER_POLL_INTERVAL_SECONDS` | **1.5** | Idle poll |
| Effective Magic parallelism | **= 6** (scaled 2026-11-30) | One in-flight OpenAI/FASHN call per worker process |
| `TECHPACK_AI_MAX_CONCURRENT_RUNS` | **2** | Techpack only |

### Provider limits (app-configured)

| Provider | App knobs | Notes |
| --- | --- | --- |
| OpenAI (Magic / most looks) | `OPENAI_IMAGE_MODEL=gpt-image-2.5-sunburst` · timeout **180s** · quality **high** | **No RPM/TPM/concurrency cap in app** — account/tier limits apply outside the repo |
| FASHN | live try-on/Max flags on · soft budget **100000** credits | Magic path is OpenAI-primary; FASHN is try-on/Max |
| Stars | Magic **10** · Fitting Room **10** · Try On Person **20** | Wallet gates demand, not throughput |

### Observed Magic latency (last ~30d completed, e2e created→updated)

| Job | Sample | p50 | Note |
| --- | --- | --- | --- |
| `sketch_polish` (Magic) | dozens | ~**38s** | Aligns with prior ~35–45s OpenAI wait |
| Queue at inspect | **0** queued / **0** running | — | Idle |

### Math for **500 simultaneous Magic submits** (all at t=0)

Assume ~**40s** provider time per Magic; workers = in-flight slots:

| Workers (parallel slots) | Waves to clear 500 | Last user waits ~ |
| --- | --- | --- |
| **3** (today) | ~167 | ~**110+ min** |
| **12** | ~42 | ~**28 min** |
| **64** | ~8 | ~**5–6 min** |
| **125** | ~4 | ~**2.5–3 min** |
| **250** | ~2 | ~**80–90s** |
| **500** | 1 | ~**40s** (provider only) |

Workers alone cannot beat **OpenAI image concurrency / RPM**. Raising workers without provider headroom → 429s and longer waits.

### Recommendation (KISS)

**Current 2 vCPU / 8 GB shared VPS + 3 workers cannot support 500 concurrent Magics with minimal waiting.** Swap is already ~2.6 GiB used; co-tenants share the box.

1. **Product target:** aim for **P95 wait ≤ ~90s** on a 500-at-once spike (≈2 provider waves), not literal zero-queue for all 500 unless OpenAI tier + budget allow it.
2. **Worker slots:** plan **~200–250** parallel `fashionrise-ai-worker@N` processes for that P95; **~500** only if OpenAI allows ~500 concurrent image edits and cost is accepted.
3. **Server resources (workers dedicated, separate from API/UI):**
   - Each worker today ~**150 MiB RSS** → **250 workers ≈ 37+ GiB RAM** for workers alone, plus OS, Pg connections, buffers.
   - Practical shape: **dedicated worker fleet ~16 vCPU / 64 GB** (or **2× 8 vCPU / 32 GB**), private network to Postgres; keep API/FE on a separate API box (current or upgraded).
   - API/DB box: at least **4–8 vCPU / 16–32 GB** once Magics spike (connection pooling / PgBouncer before hundreds of workers).
4. **Do first (cheap):** confirm OpenAI image **concurrent request / RPM** headroom for the billing project; without that, hardware spend does not buy short queues.
5. **Do not:** scale past ~3–4 workers on the current shared 8 GB box.

See also `docs/deploy/AI-WORKER-PARALLEL-CAPACITY.md` (3-worker “A” / 8–12-worker “B” for smaller spikes).


## Native signed AAB + IPA from main (2026-11-29 Asia/Jerusalem) — DOWNLOADS READY

KISS build-only from latest **main** **`7c095eae`** (`docs: Following top-per-user live at 2fe2582f (#587)`). Production web/BE **not** redeployed. Billing flags / IAP / Play / App Store **submissions** not modified. No extra product work.

| Item | Value |
| --- | --- |
| Source | `main` **`7c095eaee54b16aa61896feaf6f1da704b1775c7`** |
| Packaged FE | `version.json` sha **`7c095eae`** |
| Android | signed Play AAB · **versionCode 309** · versionName **1.0** · package `app.fashionrise.studio` |
| iOS | signed IPA · marketing **1.0.2** · **CFBundleVersion 210** · bundle `app.fashionrise.studio` |
| Codemagic Android | workflow `fashionrise-android-play-internal` · build **[6b0c28b04f77fb08b70a00b0](https://codemagic.io/app/6af02a273091aee27fc6ea0d/build/6b0c28b04f77fb08b70a00b0)** · index **68** · finished 15:32 Asia/Jerusalem |
| Codemagic iOS | workflow `fashionrise-ios-app-store` · build **[6b0c28b0565e3fc01f6ac3d4](https://codemagic.io/app/6af02a273091aee27fc6ea0d/build/6b0c28b0565e3fc01f6ac3d4)** · index **40** · finished 15:36 Asia/Jerusalem |
| **AAB download** | [FashionRise-7c095eae-vc309.aab](https://fashionrise.app/native-artifacts/android/FashionRise-7c095eae-vc309.aab) (21 997 224 bytes · `application/octet-stream`) |
| **IPA download** | [FashionRise-7c095eae-ios-1.0.2-b210.ipa](https://fashionrise.app/native-artifacts/ios/FashionRise-7c095eae-ios-1.0.2-b210.ipa) (24 054 277 bytes · `application/octet-stream`) |
| VPS paths | `/var/www/fashionrise/artifacts/android/FashionRise-7c095eae-vc309.aab` · `/var/www/fashionrise/artifacts/ios/FashionRise-7c095eae-ios-1.0.2-b210.ipa` |
| Nginx | `location /native-artifacts/` → alias those dirs (prod, before `location /assets/`) |

### Store actions

| Action | Result |
| --- | --- |
| Google Play upload | **Not done** (workflow publishes Codemagic artifacts only) |
| App Store / TestFlight **submit** | **Not done** (`submit_to_testflight=false` · `submit_to_app_store=false`) |
| Existing Play / ASC submissions | **Not modified** (1.0.2 / CFBundle **206** Waiting for Review left as-is) |
| ASC IPA upload | **Did happen** — Codemagic yaml `app-store-connect publish` ran; altool **UPLOAD SUCCEEDED** (delivery UUID `e4a3a0b3-c1e0-4c73-9624-c32a746d7142`). New processing binary **210** on train **1.0.2**. Warning 90725 (iOS 26.5 SDK). **Not** attached to the live review submission. |

### Exact next action

**STOP for owner.** Sideload/internal-install from the two public links above. Do **not** attach 210 to App Review or upload 309 to Play unless the owner asks.

---

## Following feed — one best look per designer (2026-11-29 Asia/Jerusalem) — LIVE

Same rule as Friends circle: `sort=following` returns one quality-ranked look per followed designer (likes → rating → recency), not every look.

| Step | Result |
| --- | --- |
| Merge | #586 squash **`2fe2582f`** |
| BE/FE | tip **`2fe2582f`** · `/version.json`=`2fe2582f` · alembic **050** |

### Exact next action

**STOP for owner.** Hard-refresh Following — one card per followed designer (best by likes/rating).

---

## P5 — Final Admin usability & alert corrections (2026-11-29 Asia/Jerusalem) — CLOSED

Owner acceptance of the P5 dashboard passed **7/7**; design accepted. Follow-up **[#584](https://github.com/perielad2-netizen/FashionRise/pull/584)** squash **`432774e8`**.

### Investigation (read-only, prod)

| Alert | Finding |
| --- | --- |
| 10 purchases without ledger | All Sandbox IAP credits **before** P4 opening cutover (`2026-11-29 11:17 UTC`). Absorbed into opening balances — **historical**, not post-P4 gaps. Audience `customers` = 0. |
| 18 payouts missing confirmation | All **before** first `RewardConfirmation` (`2026-11-29 01:52 UTC`). Pre-confirmation-system (fitting-room designer try-on + early competition). **Historical**. |

Live after deploy (`audience=all`): actionable purchase orphans **0** / historical **10**; actionable payout gaps **0** / historical **18**; severity **ok**.

### What changed

| Area | Detail |
| --- | --- |
| Alerts | Actionable vs historical buckets; severity ignores historical; counts uncapped |
| Audience | Reward discrepancy queries now audience-scoped (was leaking internal into customer view) |
| Unlimited | Snapshot + opening use **effective** unlimited (finite override emails win) |
| Opening | Finite vs unlimited opening balances split |
| Wallet | Username/email/UUID lookup; click txn user opens wallet |
| Labels | Friendly txn/feature labels; Fashion Magic vs Try On Person via `AIJob.job_type` |
| UI | Compact integrity filters + status pills |
| Nginx | Exact allowlist `GET /api/v1/admin/stars/integrity/users/lookup` |

### Safety

| Flag | State |
| --- | --- |
| Read-only | No wallet mutations, historical backfill, reward triggers |
| Pricing / billing / IAP | Unchanged |
| Migration | **None** — alembic **050** |
| Paid AI / native | Not run |
| Workers | Left running; API restart only |

### Tests

- `backend/tests/test_admin_stars_integrity.py` — **10 PASS**
- `web-ui/src/pages/AdminPage.test.tsx` — **10 PASS**

### Production (2026-11-29 ~14:54 Asia/Jerusalem)

| Step | Result |
| --- | --- |
| Merge | #584 squash **`432774e8705fad6066b08e0fbaa398c8005179bb`** |
| BE | `/opt/fashionrise/src` @ **`432774e8`** · `fashionrise-api` restarted · workers **active** |
| Alembic | **050 (head)** — not upgraded |
| Nginx | lookup allowlist inserted · assert **PASS** · unauth lookup **401** · unknown admin **403** |
| FE | `/var/www/fashionrise/releases/432774e8-admin-stars-p5-usability` · `/version.json`=`432774e8` |
| BUILD_ENV | Gates + Croquis notice SHA256 **pass** |
| Verify | `/health` ok · `/ready` database ok · live alert split as above |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/a7f68e1b-comment-like-kbd /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

### Commits

| SHA | What |
| --- | --- |
| `3efb9e4d` | Branch implementation (squash-merged) |
| `432774e8` | **main** squash of #584 |

### Exact next action

**CLOSED by owner.** Keep shipped functionality at `432774e8`. No further retest or improvement required. Await the owner's next request. Do not mutate wallets.

---

## FashionRise chat — comment like (2026-11-29 Asia/Jerusalem) — LIVE

Tapping the heart on a look comment did nothing: own comments rendered a non-button, and `type=button` likes missed `data-fr-kbd-safe` so the first tap with the composer keyboard open only dismissed the keyboard.

**[#582](https://github.com/perielad2-netizen/FashionRise/pull/582)** squash **`a7f68e1b`**.

| Layer | Change |
| --- | --- |
| FE | Every comment has a like button + `data-fr-kbd-safe="1"` |
| BE | Self-like on comments allowed (look self-like still forbidden; push still skips self-notify) |
| Tests | `test_runway_comments.py` · `RunwayScreen.test.tsx` |

### Production (2026-11-29 ~14:27 Asia/Jerusalem)

| Step | Result |
| --- | --- |
| Merge | #582 squash **`a7f68e1b095dc153ea641bfb00af70d8ca3362b6`** |
| BE | `/opt/fashionrise/src` @ **`a7f68e1b`** · `fashionrise-api` restarted · workers **active** |
| Alembic | **050** — not upgraded |
| FE | `/var/www/fashionrise/releases/a7f68e1b-comment-like-kbd` · `/version.json`=`a7f68e1b` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/2ba66cf8-admin-stars-integrity /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

### Exact next action

**STOP for owner.** Hard-refresh FashionRise chat (PWA may cache). Tap the heart on a comment — including your own, with the keyboard open. Heart should fill and count should increment.

---

## P5 — Admin 2.0 Stars & Reward Integrity (2026-11-29 Asia/Jerusalem) — LIVE, owner accepted 7/7

Read-only Admin dashboard over the **P4 ledger**. PM accepted P4 close; docs #579 merged; implementation **[#580](https://github.com/perielad2-netizen/FashionRise/pull/580)** squash **`2ba66cf8`**. **Owner Admin acceptance passed 7/7** (design accepted). Usability / alert corrections shipped in #584 (`432774e8`) — see section above.

### What shipped

| Surface | Detail |
| --- | --- |
| Nav | Admin 2.0 section **Stars Integrity** (reuses existing CSS/audience/range) |
| APIs | `GET /api/v1/admin/stars/integrity/{overview,transactions,rewards,alerts,users/{id}}` · `AdminUser` |
| Snapshot | Outstanding / reserved / available Stars · refund debt · unlimited exemptions |
| Movements | Purchased, earned, granted, consumed, cancel-refund, clawback, restore · spend by AI feature |
| Opening vs post-050 | `opening_balance` rows labeled separately — **no fabricated history** |
| Ledger history | Search / type filter / hide opening / pagination |
| Per-user | Wallet vs last ledger row, reservations, rewards/streak, IAP **without** tokens |
| Rewards | Unclaimed weekly awards, unacked confirmations, payout↔confirmation gaps |
| Alerts | Ledger mismatch, duplicate debits, stale holds, unpaid P4-stamped jobs, purchases without ledger |
| Accounting | Stars units ≠ catalog USD ≠ provider invoices |

### Safety

| Flag | State |
| --- | --- |
| Read-only | No auto-correct, balance adjust, reward trigger, or billing change |
| Auth | `require_admin` (username allowlist + `is_admin`) |
| Tokens | `purchase_token` / transaction ids / obfuscated account ids omitted |
| Migration | **None** — alembic remains **050** |
| Workers | `fashionrise-ai-worker@{1..3}` left running (API restart only) |
| Prices / IAP gates | Unchanged |
| Paid AI / native | Not run |

### Tests (pre-merge)

- `backend/tests/test_admin_stars_integrity.py` + admin 403 parametrize — **PASS**
- `web-ui/src/pages/AdminPage.test.tsx` — **PASS** (10)

### Production (2026-11-29 14:19–14:22 Asia/Jerusalem)

| Step | Result |
| --- | --- |
| Merge | #580 squash **`2ba66cf847d1a0d76c520b4c42e1ba823bb96eb4`** |
| BE | `/opt/fashionrise/src` @ **`2ba66cf8`** · `fashionrise-api` restarted · workers **active** |
| Alembic | **050 (head)** — not upgraded |
| Nginx | P5 exact/regex locations inserted **before** `/api/v1/admin/` deny · assert **PASS** |
| FE | `/var/www/fashionrise/releases/2ba66cf8-admin-stars-integrity` · `/version.json`=`2ba66cf8` |
| BUILD_ENV | Gates + Croquis notice SHA256 **match** prior `ebdb3921` release |
| Verify | `/health` ok · `/ready` database ok · HTTPS integrity **401** unauth · unknown admin path **403** |

### Commits

| SHA | What |
| --- | --- |
| `3da476d1` | #579 P4 close docs |
| `0e3db534` | P5 implementation (branch; squash-merged) |
| `2ba66cf8` | **main** squash of #580 |

### Exact next action

**Owner acceptance complete (7/7).** Further usability/alert work is documented in the **P5 Final Admin usability** section (`432774e8`).

---

## P4 — Authoritative Stars Wallet Ledger (2026-11-29 Asia/Jerusalem) — CLOSED

Implements §8 durable wallet accounting. **PR [#577](https://github.com/perielad2-netizen/FashionRise/pull/577) MERGED** (squash **`ebdb3921`**). Production migration **050** + BE/FE deploy completed; **owner genuine Web smoke accepted**; final read-only reconciliation **PASS**. **P4 is formally closed.**

### Architecture

| Layer | Detail |
| --- | --- |
| `stars_wallet_transactions` | Append-only journal (DB trigger blocks UPDATE/DELETE) |
| `stars_wallet_reservations` | Concurrent-spend holds (`held` → `captured` \| `released`). Available = balance − held |
| `users.ai_stars_wallet_revision` | Monotonic revision bumped on every authoritative mutation |
| Central path | All Stars mutations via `ai_stars` → `stars_wallet_accounting` (SAVEPOINT) |
| Migration **050** | Exact opening_balance rows only · revision=1 · append-only trigger · **no invented history** |

### Conditional-approval fixes (pre-merge tip `d515f96c`)

| Blocker | Fix |
| --- | --- |
| Smart fallback / retry lost holds | Same reservation key **reacquires** a prior `released`/`expired` hold under wallet lock (authorized fallback + Magic retry) |
| Recovery could free active/captured holds | Re-read status under wallet + row lock; consider **all** linked jobs; never release `captured` or genuinely active (`queued`/`claimed`/`running`) |
| PG regression | `tests/test_stars_wallet_ledger_p4_reacquire_recovery.py` — **PASS** |

### Earlier corrections (preserved)

Reservation identity stamp · hold-aware debit · legacy debit only pre-P4 · Fabric publish+capture SAVEPOINT · fail-closed settle · clawback preserves holds · starter Stars · append-only + reconcile.

### Tests (pre-merge)

- `test_stars_wallet_ledger_p4*.py` + reacquire/recovery + e2e + concurrency + `test_ai_stars` + Fabric — **57 related PASS**

### Production cutover (2026-11-29 13:16–13:19 Asia/Jerusalem)

| Step | Result |
| --- | --- |
| Backup | `/root/fashionrise-backups/p4-stars-ledger-20261129T111645Z/` · `fashionrise_beta.dump` (220M) + pre CSV SHA |
| Freeze | `fashionrise-api` + `ai-worker@{1..3}` stopped · orphan worker inactive |
| Pre/freeze snapshot | **identical** (78 users · Σ stars **3000886** · Σ debt **0**) |
| Code | `/opt/fashionrise/src` → **`ebdb3921`** (contains #577) |
| Migrate | `049 → 050` · alembic current **050 (head)** |
| Financial verify | users CSV post == pre · opening_rows **78/78** · mismatches **0** · revision **1** · append-only trigger present · held reservations **0** |
| FE | `/var/www/fashionrise/releases/ebdb392-stars-wallet-ledger-p4` · `/version.json`=`ebdb3921` · notice SHAs match prior BUILD_ENV |
| Restore | API + `ai-worker@{1..3}` **active** · `/health`+`/ready` **ok** · live wallet CSV still == pre |
| Reconcile | 20 recent users `reconcile_wallet_to_ledger` **PASS** · bad_revision **0** |

### Owner genuine Web smoke (2026-11-29 Asia/Jerusalem) — PASS

Account **`perielad2@gmail.com`** / PeriShilat · production `/version.json`=`ebdb3921`.

| Owner report | Ledger / jobs |
| --- | --- |
| Start **999,297** | Opening balance row rev **1** = **999297** / debt **0** |
| Fabric **−5** → **999,292** | Hold → capture debit **−5** · fabric asset published · reservation **captured** |
| Magic **−10** → **999,282** | Hold → capture debit **−10** (`feature=magic`) · completed **`personal_try_on`** job `014de198-…` with `image_url` + `stars_debited=true` / charged **10** (Try On priced at Magic **10**) |
| Fitting Room **−20** → **999,262** | Hold → capture debit **−20** · completed FR job `baaa3f35-…` with `image_url` + charged **20** · reservation **captured** |
| Total **35** · discrepancy **0** | User balance **999262** = last ledger `balance_after` · wallet revision **7** · debt **0** |

### Final read-only reconciliation — PASS

| Check | Result |
| --- | --- |
| Capture amounts | Fabric **5** · magic/Try On **10** · FR **20** — exact; one debit row + one distinct idempotency key per feature |
| Duplicate charges | **None** (3 debit rows / 3 keys) |
| Orphan holds | Owner reservations: **3 captured / 0 held** · global held **0** |
| Job outcomes | Try On + FR **completed** with result images; Fabric AI asset row present |
| Wallet ↔ ledger | Exact match at revision **7** |
| Health | `/health` ok · `/ready` database ok · FE `ebdb3921` · alembic **050** |
| Billing flags | Apple purch/credit **true** · Google purch/credit **false** · reconcile enabled/apply **true** · interval **300** · prices **10/20/5/10/50** unchanged |

### Production / safety / next

| Item | State |
| --- | --- |
| PR | [#577](https://github.com/perielad2-netizen/FashionRise/pull/577) **MERGED** · squash **`ebdb3921`** |
| BE tip | `/opt/fashionrise/src` @ **`ebdb3921`** · API + `ai-worker@{1..3}` active |
| FE tip | `/var/www/fashionrise/releases/ebdb392-stars-wallet-ledger-p4` · `/version.json`=`ebdb3921` |
| Migration | **050** **LIVE** on `fashionrise_beta` |
| Prices | Magic/Try On **10** · FR **20** · Fabric **5** · Croquis **10** · PDF **50** |
| Gates | Apple purch/credit **true** · Google purch/credit **false** · Google reconcile enabled/apply **true** · interval **300** |
| Safety flags | No historical adjustments · no synthetic paid ops · no native builds · pricing/privileges/billing unchanged |
| Status | **P4 CLOSED** — owner accepted · reconciliation PASS |
| Exact next | **Done.** P5 Admin Stars Integrity is **LIVE** on **`2ba66cf8`** — owner tests Admin (see P5 section). |

No historical balance adjustments · no synthetic paid tests · no native builds.

---

## Stars confirmation UI cleanup (2026-11-29 Asia/Jerusalem)

### Owner acceptance (physical Web)

| Feature | Debit | Result |
| --- | --- | --- |
| AI Fabric | −5 | Pass |
| Try On Person | −10 | Pass |
| Fitting Room | −20 | Pass |
| Rendering quality | — | Accepted |

### Change

Shared `AiSpendConfirmDialog` no longer shows **Balance: X**. Cost line is only **This uses −X Stars.** Approve / Cancel, descriptions, styling, and insufficient-Stars shop path unchanged. UI-only — no billing or rendering changes.

### Verification

- `AiSpendConfirmDialog.test.tsx` — **PASS** (cost-only copy; insufficient path preserved)

### Production / merge / deploy

| Item | State |
| --- | --- |
| PR | [#574](https://github.com/perielad2-netizen/FashionRise/pull/574) **MERGED** · tip **`203c1e02`** · merge **`b4d4dc59`** (2026-11-29 08:45 Asia/Jerusalem / 06:45 UTC) |
| FE tip | `/var/www/fashionrise/releases/b4d4dc5-stars-confirm-no-balance` · `/version.json`=`b4d4dc5` |
| BE | unchanged (UI-only) · migration **049** |
| Remaining | Owner hard-refresh; confirm dialog shows only "This uses −X Stars." |

### Safety / next

Pricing/billing/privileges/P1 unchanged · migration **049** · no native builds · no billing/rendering changes.

## Docs open-PR conflict cleanup (2026-11-29 Asia/Jerusalem)

Conflicted docs-only PRs resolved into archive / already on `main`:

| PR | Resolution |
| --- | --- |
| [#559](https://github.com/perielad2-netizen/FashionRise/pull/559) | Archive: `#558` production deploy evidence (below) |
| [#560](https://github.com/perielad2-netizen/FashionRise/pull/560) | Already on `main` (P1 wallet integrity audit — accepted) |
| [#561](https://github.com/perielad2-netizen/FashionRise/pull/561) | Archive: Try On ↔ Fitting Room quality unify audit (below; later implemented) |

No code/billing/rendering changes. No native builds.

---

## LIVE — PR #558 production deploy (2026-11-29 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **[#558](https://github.com/perielad2-netizen/FashionRise/pull/558)** **MERGED** |
| Merge commit | **`8bc3904a`** |
| Feature tip | **`395352f2`** (PM final hardening) |
| Alembic | **049** head (from 048) |
| BE | `/opt/fashionrise/src` @ **`8bc3904`** · API + `ai-worker@{1..3}` restarted |
| FE | `/var/www/fashionrise/releases/8bc3904a-universal-reward-popup` · `/version.json` → **`8bc3904a`** |
| Previous FE | `/var/www/fashionrise/releases/2af5d36-live-comments-tap-dest` (preserved) |
| Nginx | competitions confirmation pending + ack allowlisted · assert **PASS** · backup `/root/nginx-fashionrise.app.bak-reward-confirmations-20261129T014537Z` |
| Probes | unauth pending/streak **401** FastAPI · unknown rewards path **403** · OPTIONS CORS **200** |
| Gates | Weekly ON / **2026-11-15** · Streak ON / **2026-11-17** · Apple purch/credit **true** · Google purch/credit **false** · reconcile APPLY **true** / **300** |
| Native | **No** new AAB/IPA · Android VC **308** / iOS **1.0.2/206** Waiting for Review unchanged |
| Exact next | **DONE** — owner streak **+10★** verified **2026-11-30 UTC** · **P3 CLOSED** |

---

## Try On Person ↔ Fitting Room quality unify (2026-11-29 Asia/Jerusalem) — STOP FOR PM (accepted / later shipped)

**Live (2026-11-29 Asia/Jerusalem):** App **`d243b33d`** (PR #589). Pricing parity — Magic **10★** · Fitting Room **10★** · Try On Person **20★** (Magic plate prep stars-exempt + Model B fit). Hard-refresh before testing.

## LIVE — Native builds @ `d243b33d` (2026-11-29 Asia/Jerusalem)

Owner-requested Codemagic rebuilds after Try On / Fitting Room pricing + pipeline ship (#589). **No Play upload.** iOS ASC upload for TestFlight processing only (no review submit).

| Platform | Workflow | Build | Index | Stamp | Artifact |
| --- | --- | --- | --- | --- | --- |
| iOS | `fashionrise-ios-app-store` | [6b0c989cc11d5a1874c9f53b](https://codemagic.io/app/6af02a273091aee27fc6ea0d/build/6b0c989cc11d5a1874c9f53b) | **41** | **1.0.2 / CFBundleVersion 211** | [App.ipa](https://api.codemagic.io/artifacts/f9b9cc79-b139-41b4-a523-6346dc470511/c66f2458-10e8-4395-9b75-9c91a5763383/App.ipa) |
| Android | `fashionrise-android-play-internal` | [6b0c989c7a6d54348883f208](https://codemagic.io/app/6af02a273091aee27fc6ea0d/build/6b0c989c7a6d54348883f208) | **69** | **versionCode 312** / versionName **1.0** | [app-release.aab](https://api.codemagic.io/artifacts/4063b633-5a5a-4267-bb50-dc8803ef7ab3/7c6337bd-c794-466d-9ca7-686fb508d1fe/app-release.aab) · VPS `/var/www/fashionrise/artifacts/android/FashionRise-d243b33d-vc312.aab` |

| Field | Value |
| --- | --- |
| Commit | **`d243b33d`** (`main` — Try On Magic→Model B @ 20★ · Fitting Room **10★**) |
| Publish | iOS ASC upload OK · `submit_to_testflight=false` · `submit_to_app_store=false` · Android **artifact only** (no Play upload) |
| Offsets | `IOS_BUILD_NUMBER_OFFSET=100` · `ANDROID_VERSION_CODE_OFFSET=200` |
| FE tip | `/version.json` = **`d243b33d`** |

Read-only investigation of owner quality incident (~**04:05** Asia/Jerusalem / **02:05** UTC). **No paid provider validation, no production rendering changes, no price changes, no wallet mutations.** Coordinate with Stars wallet integrity audit; do not interrupt #558 / Apple review / Android Alpha. No native builds.

### 1. Confirmed root cause

Try On Person and Fitting Room already share the **same** Model B base model (`gpt-image-2.6-sunburst`) and base prompt (`MODEL_B_SUNBURST_PROMPT`). Quality diverged because they did **not** share the successful **input + path configuration**:

| Factor | Successful Fitting Room | Failed Try On Person | Material? |
| --- | --- | --- | --- |
| Design input | **Polished Magic look illustration** (gallery look = Magic job) | **Raw studio sketch** PNG | **Yes** |
| Person input | Real person photograph | Personal croquis source photo | Same intent |
| Render path | `openai_model_b_sunburst_raw` via `run_openai_person_garment_images_edit` | `OpenAITryOnImagesEditAdapter` (`openai_images_edit`) | Secondary |
| Prompt body | Clean `MODEL_B_SUNBURST_PROMPT` only (Model B path **does not** append job hints) | Base prompt **+** injected `design_hints` | **Yes** |
| Sex / silhouette hints | Dress category + look-plate clauses; **no** male anti-gown hints | Croquis `sex=male` → “NEVER skirt/dress/gown/slit” + “closed/crew neck” **while also** “plunging V” | **Yes — directly matches owner defects** |
| Preprocess | `preprocessing: none` | `prepare_openai_try_on_garment_visibility` on sketch | Possible |
| Look analysis | Sheer-legs / cutaway signals on Magic plate | Geometry on raw sketch (`high_slit` false) | Yes |
| Publish | Used public gallery item after Magic | Private sketch path | Product difference |

**Primary cause:** Try On rendered the **raw sketch** under **male anti-dress hint poisoning**, while Fitting Room rendered the **polished Magic gown plate** on the clean Model B sunburst path.

**Secondary cause:** Two product pipelines with divergent preprocessing/hint injection despite a shared prompt constant — users must publish to Social to reach the good path.

### 2. Production jobs (golden case)

Same design `source_revision=7431` / `content_fingerprint=3bd5b4f7…` / design `26b9f024-…`.

| Role | Job | Time UTC | Key evidence |
| --- | --- | --- | --- |
| A — Fashion Magic | `a4d643a3-…` `sketch_polish` | 01:49:48 | Summary: blush strapless glitter gown + high slit · look via **gpt-image-2.5-sunburst** · text model `gpt-6-luna` |
| C — Fitting Room | `e0b44edf-…` `fitting_room_try_on` | 01:51:25 | `source_gallery_item_id=ac4e3fa2-…` · `look_id=a4d643a3-…` · `garment_source=fashionrise_look` · **model=`gpt-image-2.6-sunburst`** · path=`openai_model_b_sunburst_raw` · quality=high · size=1024x1536 · openai_calls=1 · Stars **20** |
| B — Try On Person | `5808573e-…` `personal_try_on` | 02:02:12 | Raw garment_fp `89a5fb56…` ≠ Magic/FR look fp · `croquis_sex=male` · smart openai path · `cost_cents=7` · Stars Magic **10** · hints include male anti-gown + conflicting plunging-V |

Gallery item `ac4e3fa2-…` titled “Look · Nov 29, 2026”, visibility **public**, created 01:50:42 (after Magic, before Fitting Room).

Croquis `2b336b91-…` used by Try On is stored **`sex=male`** (“My croquis”).

### 3. Exact successful Fitting Room configuration (live)

From `/opt/fashionrise/src/backend/.env` + job result (API/workers share file; no systemd AI_STARS overrides):

| Setting | Live value |
| --- | --- |
| `FITTING_ROOM_ENABLED` / `LIVE_HTTP` | **true** |
| `FITTING_ROOM_LOOK_MODEL_B_SUNBURST_ENABLED` | **true** (empty allowlist = **GA / everyone**) |
| Model B model | **`gpt-image-2.6-sunburst`** (`MODEL_B_SUNBURST_MODEL`) |
| Prompt version (result) | `fitting-room-model-b-sunburst-v5` |
| Path | `openai_model_b_sunburst_raw` |
| Image order | person → garment |
| Quality / size | **high** / **1024x1536** |
| Materialize / identity lock / color-lock on this job | materialize **false**; identity lock off; color-lock skipped for Model B |
| Fallback | Fail closed on Model B miss (no paid chain on this success) |
| Also present (not used on this success) | ChatGPT clone / direct-edit-v2 / materialize flags **true** as alternate Social look paths |

Shared SoT already exists in `sunburst_try_on_prompt.py` + `openai_person_garment_edit.py`. Fitting Room Model B is the proven caller; Try On Person reuses the prompt/model but **not** the look-plate input or clean prompt assembly.

### 4. Proposed shared architecture (design only — not implemented)

1. Extract / reuse Fitting Room Model B look fit (`run_openai_person_garment_images_edit` + `MODEL_B_SUNBURST_*`) as an internal **shared look renderer**.  
2. **Private Try On Person** calls that renderer with: person photograph + **fashion look plate** (never requires gallery publish).  
3. **Magic illustration prep:** if a polished Magic look exists for the **current** design revision/fingerprint, reuse it; else optionally run private Magic polish as an intermediate (no auto-publish). Reject stale looks after revision change. Preserve original sketch + photo.  
4. Keep separate job types, permissions, billing keys, output destinations.  
5. **Never** set `source_gallery_item_id` for private try-on → **no** `fitting_room_designer_tryon` reward.  
6. Fix hint policy: do not inject male anti-dress/crew-neck overrides that contradict drawn gown evidence; avoid conflicting neckline hints in the 8-slot budget. Prefer Fitting Room’s clean Model B prompt for look-plate fits.  
7. Keep Fitting Room product behavior unchanged for Social looks.

### 5. Provider cost & Stars (evidence-bounded)

| Path | User Stars (current) | Provider evidence |
| --- | --- | --- |
| Direct Try On Person | **10** (Magic bucket) | Job `cost_cents=7` · one images.edit family call |
| Fitting Room alone | **20** | One Model B images.edit (`openai_calls=1`) · no `cost_cents` field stored |
| Magic polish alone | **10** | Look via **gpt-image-2.5-sunburst** (+ luna structure) |
| Magic (reuse) + Fitting Room | **10 + 20** if user does both today’s product path | Two billable user actions |
| Proposed: reuse existing Magic plate + shared Model B | Target stay at Try On **10** if Magics already paid; else Magic **10** + Try On charge needs PM price decision | Intermediate must be **zero extra Stars**; one user-visible charge per logical op |

Commercial note: Fitting Room’s successful path is **one** high-quality `gpt-image-2.6-sunburst` edit — similar provider shape to Try On’s intended Model B call. The quality gap is **not** explained by “Fitting Room spends more models”; it is **input + hints + path assembly**. Viability at advertised Try On **10★** looks plausible for **reuse-existing-Magic + one Model B edit**; **Magic-from-scratch + Model B** is ~2 provider stages and needs explicit PM pricing (keep 10 vs raise vs staged).

Coordinate charge-once rules with the wallet integrity audit (cancel-after-success refunds, dual single-charge).

### 6. Quality regression criteria (owner golden case)

Must preserve: strapless neckline · both long gloves · high slit · dress not trousers · flowing train · glitter colors · person identity · pose/proportions · background · footwear when drawn. Also keep prior male trousers/shorts, bridal/pale, footwear cases — **no dress-only hardcodes**.

### 7. Verification & release proposal

1. Offline: fixture from stored job metadata/fingerprints (no new paid calls in investigation — **done**).  
2. After PM approve: bounded implementation PR → unit tests for look-plate selection, stale revision rejection, no designer reward, hint non-poisoning, single Stars charge.  
3. Controlled paid validation (owner allowlist only) comparing A/B/C on this golden case.  
4. Prod FE+BE deploy; Fitting Room unchanged; no native builds.

### 8. Stop

Awaiting PM authorization before paid validation or production rendering changes. Wallet integrity work remains separate.

---

## GA enqueue + wallet identity hotfix (2026-11-29 Asia/Jerusalem)

PM review of `6dbf0a24`: two corrections before owner retest.

### Fixes

| Issue | Fix |
| --- | --- |
| Enqueue stamped `model_b_look_required=true` for every eligible user | Removed. Public GA prefers Magic **at execution** when a plate exists; missing plate → ordinary Try On. Strict required remains validation-only. |
| `applyWalletSnapshot` lacked account/order guards | Requires `userId`; rejects other-account + older `capturedAt`. Delayed `/me` keeps newer wallet fields. |

### Verification

- `tests/test_try_on_model_b_unify.py` — **PASS** (incl. enqueue regression + fall-through)
- `AuthProvider.switch.test.tsx` wallet identity — **PASS**
- `refreshWalletAfterSpend` / ColorAndMaterialsPanel — **PASS**

### Production / merge / deploy

| Item | State |
| --- | --- |
| PR | [#572](https://github.com/perielad2-netizen/FashionRise/pull/572) **MERGED** · tip **`fad7ddf6`** · merge **`b1870a25`** (2026-11-29 08:18 Asia/Jerusalem / 06:18 UTC) |
| BE tip | `/opt/fashionrise/src` @ **`b1870a25`** · backup `/root/fashionrise-backups/ga-wallet-id-*` · API + `ai-worker@{1..3}` restarted |
| FE tip | `/var/www/fashionrise/releases/b1870a2-ga-wallet-identity` · `/version.json`=`b1870a2` |
| Migration | **049** |
| Runtime | Model B enabled · allowlist **empty** · private prep **false** · enqueue no longer freezes `model_b_look_required` |
| Remaining | Owner Web retest: Try On with/without Magic plate; fabric Stars refresh without re-login / account-switch safety |

### Safety

Pricing/billing/privileges/P1 unchanged · migration **049** · no paid jobs · no native builds.

---

## P2 — Public polished Magic reuse + Stars wallet refresh (2026-11-29 Asia/Jerusalem)

PM accepted golden Model B quality. Public GA: shared Model B Try On for **all** eligible users when an exact polished Magic plate matches; otherwise ordinary Try On continues (no block). Private two-stage Magic prep stays **OFF**.

### Owner Stars sequence (automatic — no manual wallet adjustment)

| Step | Time (Asia/Jerusalem) | Account | Balance | Evidence |
| --- | --- | --- | --- | --- |
| Start | — | perielad2 | **999367** | pre-fabric |
| AI fabric −5 | ~07:47 | perielad2 | **999362** | `ai_stars_debited` + DB commit (`db2fcf65`) |
| Controlled Try On −10 | ~07:47 | perielad2 | **999352** | job `e495b6e3` · `stars_charged_amount=10` · `debited` |
| Re-login | 07:54 | perielad2 | **999352** UI | confirms DB; no manual credit/debit |

fashionriseapp fabric ~07:49: **470→465** (−5) UI refreshed immediately (API healthy).

### Why perielad2 needed re-login (refresh defect)

Debits were real; UI stayed stale. Same minute as Model B API restart (05:47 UTC): perielad2 `/auth/me` **502**, FE `void refreshUser()` swallowed failure. fashionriseapp ran after recovery → `/me` **200**. Not different spend rules.

### Fix (wallet refresh harden + GA)

| Layer | Change |
| --- | --- |
| BE fabric response | `ai_stars` / `ai_stars_unlimited` snapshot on AI generate |
| BE `/auth/me` | reconcile stale DB unlimited under finite override; publish effective flag |
| FE | `refreshWalletAfterSpend` (snapshot + `/me` retries) on fabric / Magic / Fitting Room |
| FE `apiRequest` | `cache: 'no-store'` so `/auth/me` cannot reuse a pre-debit response |
| Model B allowlist | **empty = everyone** when flag on (FR-aligned); missing plate → ordinary Try On |
| Private Magic prep | remains **false** |

### Rollout flags (post-deploy target)

| Flag | Value |
| --- | --- |
| `TRY_ON_PERSON_MODEL_B_LOOK_ENABLED` | **true** |
| `TRY_ON_PERSON_MODEL_B_LOOK_OWNER_ALLOWLIST` | **empty** (public GA) |
| `TRY_ON_PERSON_PRIVATE_MAGIC_PREP_ENABLED` | **false** |
| Stars costs | magic/try-on **10** · fitting_room **20** · fabric **5** (unchanged) |


### Production / merge / deploy

| Item | State |
| --- | --- |
| PRs | [#568](https://github.com/perielad2-netizen/FashionRise/pull/568)/[#569](https://github.com/perielad2-netizen/FashionRise/pull/569) wallet refresh · [#570](https://github.com/perielad2-netizen/FashionRise/pull/570) public GA **MERGED** · merge **`6dbf0a24`** (2026-11-29 08:11 Asia/Jerusalem / 06:11 UTC) |
| BE tip | `/opt/fashionrise/src` @ **`6dbf0a24`** · backup `/root/fashionrise-backups/model-b-public-20261129T061140Z/` · API + `ai-worker@{1..3}` restarted |
| FE tip | `/var/www/fashionrise/releases/6dbf0a2-model-b-public` · prior `6367b6d-stars-wallet-refresh` · `/version.json`=`6dbf0a2` |
| Migration head | **049** (unchanged) |
| Runtime | `MODEL_B_LOOK_ENABLED=true` · allowlist **empty** (GA) · private prep **false** · random user `try_on_model_b_look_available=True` |
| peri reconcile | DB `ai_stars_unlimited` cleared **true→false** under finite override (effective spend unchanged) · balance **999352** |
| Health | `8010/health` **ok** |

### Safety

P1 cancel/debit harden preserved · Apple purch/credit **true** · Google purch/credit **false** · reconcile **on** · APPLY **true** · interval **300s** · authorized unlimited emails preserved · finite override for purchase testers preserved · no historical charges · no native builds · migration **049**.

### Remaining

1. Owner Web retest: fabric/Magic/Try On header updates without re-login.
2. Owner Web retest: Try On with Magic plate uses Model B; without plate uses ordinary path.
3. Optional: clear stale `ai_stars_unlimited=true` on perielad2 via `/me` reconcile (privilege unchanged).

---

## P2 — Shared Model B merge, deploy, owner validation (2026-11-29 Asia/Jerusalem) — LIVE (historical)

PM approved [#563](https://github.com/perielad2-netizen/FashionRise/pull/563). Merged onto `main` preserving P1 Stars harden + Fabric debit commit fix. Owner-only polished Magic reuse enabled for **one** controlled Try On validation.

### PeriShilat wallet (read-only — privileges unchanged)

| Check | Result |
| --- | --- |
| Account | `PeriShilat` / `perielad2@gmail.com` |
| DB `ai_stars_unlimited` | **true** (stale flag) |
| `email_has_finite_override` | **true** |
| `user_has_unlimited_stars()` | **false** (finite override wins) |
| Balance before controlled Try On | **999362** |
| Balance after | **999352** (−10 Magic-bucket debit) |

### Milestone / commits / deploy

| Item | State |
| --- | --- |
| PR | [#563](https://github.com/perielad2-netizen/FashionRise/pull/563) **MERGED** · tip **`0e38d69b`** · merge **`71d68722`** (2026-11-29 07:47 Asia/Jerusalem / 05:47 UTC) |
| BE tip | `/opt/fashionrise/src` @ **`71d68722`** · backup `/root/fashionrise-backups/model-b-unify-*` + `.env` · API + `ai-worker@{1..3}` restarted |
| FE tip | Unchanged **`db2fcf65`** (Fabric debit FE) — no FE delta in this tip |
| Migration head | **049** (unchanged) |
| Preserved | P1 cancel/debit harden · Fabric Stars `db.commit()` after debit · FR Model B prompt v5 / flags untouched |

### Rollout flags (owner-only — not public GA)

| Flag | Value |
| --- | --- |
| `TRY_ON_PERSON_MODEL_B_LOOK_ENABLED` | **true** |
| `TRY_ON_PERSON_MODEL_B_LOOK_OWNER_ALLOWLIST` | **`perielad2@gmail.com`** (empty still = nobody for others) |
| `TRY_ON_PERSON_PRIVATE_MAGIC_PREP_ENABLED` | **false** |
| Queued-job gate | Worker re-checks flag + allowlist before provider; missing Magic plate aborts with `MAGIC_LOOK_PLATE_REQUIRED` (no Max/realism/retry) |

### Controlled one-call validation (authorized)

| Field | Value |
| --- | --- |
| Job | **`e495b6e3-be0b-4484-8ef1-e08ab1dc6d4e`** |
| Path | non-smart `provider=openai` · shared Model B renderer |
| Magic plate | **`a4d643a3-c458-41ac-ad8d-ca9b79a17dcb`** (front · design `26b9f024-…` · rev **7431** · fp match) |
| Person | croquis `2b336b91-…` / asset `5e43de81-…` (original photograph) |
| Prompt / path | **`fitting-room-model-b-sunburst-v5`** · `openai_model_b_sunburst_raw` · garment_input **`magic_look_plate`** |
| Provider | exactly **one** images.edit · soft estimate **12¢** · usage-derived **7¢** (non-authoritative) · `no_automatic_paid_fallback=true` |
| Stars | **charged_amount=10** · evidence **`debited`** · **999362→999352** |
| My Looks | private look id = job id · `looks_eligible=true` · `social_published=false` · `designer_reward_eligible=false` |
| Artifacts | `/opt/cursor/artifacts/p2-model-b-owner-validate.png` · FR golden compare `/opt/cursor/artifacts/p2-model-b-fr-golden-e0b44edf.png` · evidence JSON `/opt/cursor/artifacts/p2-model-b-one-edit-evidence.json` |

### Safety flags (unchanged billing)

Apple purch/credit **true** · Google purch/credit **false** · Google reconcile **on** · APPLY **true** · interval **300s** · costs magic=10 croquis=10 pdf=50 fabric=5 fitting_room=20 · no pricing changes · no native builds · no public Model B GA.

### Remaining blockers

1. PM / owner visual compare Try On `e495b6e3` vs FR golden `e0b44edf` — quality acceptance.
2. Keep allowlist owner-only until broader rollout authorized.
3. Public GA / FE surfacing later — not this tip.

### Exact next action

Owner reviews returned image vs Fitting Room golden. If accepted: decide whether to widen allowlist or keep owner-only. If rejected: keep flag/allowlist as-is; do not regenerate Magic plate without new authorize.

---

## Stars fabric debit fix (2026-11-29 Asia/Jerusalem) — LIVE

Owner AI fabric on Web `fa42267e` (~07:10 Asia/Jerusalem / 05:10 UTC) logged `ai_stars_debited cost=5 remaining=999362` but balance stayed **999367**. Fabric asset persisted.

### Root cause

`create_fabric_asset_from_png` commits the fabric row early. `debit_stars` then UPDATEs `ai_stars` in the request session but **never commits**. Request-scoped `get_db()` only closes the session (no auto-commit) → Stars debit rolls back; fabric remains.

### Fix

| Layer | Change |
| --- | --- |
| BE `fabric_ai_service.create_ai_fabric_asset` | `db.commit()` immediately after successful fabric Stars debit |
| FE `ColorAndMaterialsPanel` | `refreshUser()` after successful AI fabric create |

### Billable audit (costs unchanged)

| Feature | Cost | Debit path | Commit status |
| --- | --- | --- | --- |
| Magic | 10 | AI worker `debit_magic_stars_on_success` | worker commit — OK |
| Try On | 10 | same Magic settle path | worker commit — OK |
| Fitting Room | 20 | same Magic settle path | worker commit — OK |
| Croquis | 10 | croquis worker | commits after debit — OK |
| Fabric | 5 | sync `/fabrics/ai-generate` | **fixed** — commit after debit |
| PDF | 50 | `debit_pdf_stars_on_success` | commits after debit — OK |

Unlimited exemptions, finite overrides (`AI_STARS_FINITE_OVERRIDE_EMAILS`), and P1 cancel-refund harden (`d11a7bab` logic on tip) preserved. No historical wallet adjustments, pricing, billing-flag, or native changes.

### Verification

| Suite | Result |
| --- | --- |
| `tests/test_fabric_ai_generate.py` | **PASS** (incl. debit+commit + `/auth/me`) |
| `ColorAndMaterialsPanel.test.tsx` | **PASS** (`refreshUser` after AI fabric) |
| Focused `test_ai_stars.py` subset | **PASS** |

### Production / merge / deploy

| Item | State |
| --- | --- |
| PR | [#565](https://github.com/perielad2-netizen/FashionRise/pull/565) **MERGED** · tip **`db2fcf65`** · merge **`3e6c1dc0`** (2026-11-29 07:42 Asia/Jerusalem / 05:42 UTC) |
| BE tip | `/opt/fashionrise/src` @ **`db2fcf65`** · backup `/root/fashionrise-backups/stars-fabric-debit-20261129T054152Z/` · `fashionrise-api` + `ai-worker@{1..3}` restarted |
| FE tip | `/var/www/fashionrise/releases/db2fcf65-stars-fabric-debit` · prior `fa42267e-stars-cancel-hotfix` · `/version.json`=`db2fcf65` |
| Health | `http://127.0.0.1:8010/health` **ok** · `/ready` **database=ok** |
| Migration head | **049** (unchanged) |
| Safety flags | Apple purch/credit **true** · Google purch/credit **false** · Google reconcile **on** · APPLY **true** · interval **300s** · fabric=5 magic=10 croquis=10 pdf=50 fitting_room=20 · unlimited/finite overrides unchanged · APNs/FCM/Web Push/live comments unchanged · Android Alpha + Apple review undisturbed |
| Remaining | Owner Web retest: AI fabric should drop balance by **5** (finite override accounts) and header should refresh. No historical clawback for the 07:10 miss. |
| Exact next action | Owner acceptance on production Web (`/version.json`=`db2fcf65`) |

## P1 — Stars cancel-refund final hardening (2026-11-29 Asia/Jerusalem) — ENGINEERING CHECKPOINT

PM accepted deployed cancel-after-success protection (#562 / `fa42267e`). This turn hardens the same rail without a new ledger/reservation architecture and without overwriting P2 Try On unify (#561 / #563).

### Repository reconciliation

| Ref | Commit | Role |
| --- | --- | --- |
| Production BE (hardening) | **`d11a7bab`** | ORM freshness + cancel/debit concurrency harden — **LIVE** |
| Production FE | **`fa42267e`** | Original cancel-after-complete FE protection — unchanged this tip |
| PR #562 | **MERGED** → main merge commit **`73a13dfc`** (2026-11-29 04:46 Asia/Jerusalem / 02:46 UTC) | Hotfix + hardening + docs now on `main` |
| Prior tip before harden | **`7d0b2528`** / code **`fa42267e`** | Historical deploy evidence retained |
| Pre-merge `main` | **`8bc3904a`** | #558 baseline |
| #560 audit | cherry-picked as `e333ad21` | Historical prod evidence retained below |
| #559 | #558 deploy-docs sibling | Preserved historically; product code already on main via #558 |
| #561 / #563 | separate Try On↔Fitting Room Model B unify | **Not modified** |

### Hardening changes (this tip)

| Area | Change |
| --- | --- |
| ORM freshness | Wallet helpers (`debit_stars` / `credit_stars_split` / clawback / restore / `assert_can_spend`) use `FOR UPDATE` + `execution_options(populate_existing=True)`. |
| Cancel locks | `cancel_ai_job`: advisory → job `FOR UPDATE` + `populate_existing` → user `FOR UPDATE` + `populate_existing` → siblings same. |
| Debit settle | `debit_magic_stars_on_success`: same advisory first; column-only re-reads for cancel/status (no full-row refresh — preserves worker `result_data`); User `populate_existing`; dual/already-charged via column SELECTs so identity map is not clobbered. |
| Cancel vs worker | If cancel already committed, debit aligns in-memory job to **`failed` + `cancel_requested`** so worker commit cannot resurrect `completed`. |
| Lock order | Cancel and debit both take owner advisory **before** wallet/job row locks — no inversion. |
| Refund evidence | Unchanged: refund only from verified `stars_charged_amount` + real charge evidence (never sibling/unlimited/legacy bare markers). |
| P4 residual | Concurrent-spend / insufficient-balance after enqueue still delivers the look without charge (`ForbiddenError` swallowed) — **documented, not fixed** (no reservation system). |

### Verification (mocked providers only)

| Suite | Result |
| --- | --- |
| `tests/test_ai_stars.py` | **PASS** |
| `tests/test_ai_stars_cancel_concurrency_pg.py` (new) | **PASS** — cancel-wins · completion-wins · wallet populate_existing after concurrent balance change · repeated cancel no duplicate refund · dual concurrent one charge · advisory exclusive outcome |
| Full suite | Not run (targeted only) |

### Production / merge / deploy state

| Item | State |
| --- | --- |
| Current milestone | P1 wallet hotfix **final hardening LIVE** + **#562 merged to main** |
| PR | [#562](https://github.com/perielad2-netizen/FashionRise/pull/562) **MERGED** · tip **`8934ef32`** · merge **`73a13dfc`** |
| BE tip | `/opt/fashionrise/src` @ **`d11a7bab`** · backup `/root/fashionrise-backups/stars-cancel-harden-20261129T024507Z/` · `fashionrise-api` + `ai-worker@{1..3}` restarted · orphan worker **inactive** |
| FE tip | Unchanged `/var/www/fashionrise/releases/fa42267e-stars-cancel-hotfix` · `/version.json`=`fa42267e` (no FE delta in hardening) |
| Health | `http://127.0.0.1:8010/health` **ok** · `/ready` **database=ok** |
| Migration head | **049** (unchanged — no migration in this hardening) |
| Safety flags | Apple purch/credit **true** · Google purch/credit **false** · Google reconcile **on** · APPLY **true** · interval **300s** · reward boundaries unchanged · unlimited/finite overrides unchanged · APNs/FCM/Web Push/live comments unchanged · Android Alpha + Apple review undisturbed |
| Remaining blockers | (1) Owner genuine Magic −10 / Try On −10 / FR −20 acceptance — **not** waited on for this engineering checkpoint. (2) P4 concurrent-spend / insufficient-balance delivery risk (no reservation). |
| Exact next action | Owner acceptance ops (genuine AI only) · P2 Try On unify (#561/#563) remains separate for PM review |

### Deploy evidence — original hotfix (2026-11-29 ≈ 04:21–04:22 Asia/Jerusalem / 02:21–02:22 UTC)

| Step | Evidence |
| --- | --- |
| PR | [#562](https://github.com/perielad2-netizen/FashionRise/pull/562) · branch `cursor/web-stars-cancel-refund-hotfix-77c6` · code tip **`fa42267e`** |
| BE tip | `/opt/fashionrise/src` @ **`fa42267e`** · backup `/root/fashionrise-backups/stars-cancel-hotfix-20261129T022110Z/` · `fashionrise-api` + `ai-worker@{1..3}` restarted |
| FE tip | `/var/www/fashionrise/releases/fa42267e-stars-cancel-hotfix` · prior `8bc3904a-universal-reward-popup` · `/version.json`=`fa42267e` |
| Orphan worker | queue idle → `systemctl stop` + `disable` `fashionrise-ai-worker.service` · `@1..3` **active** |
| Health | `http://127.0.0.1:8010/health` **ok** · `/ready` **database=ok** |
| Prod smoke | cancel on completed Fitting Room `e0b44edf-…` → status stays `completed`, Stars unchanged, `cancel_after_complete_ignored=true` (no refund) |

### Corrections shipped in `fa42267e` (preserved)

| Layer | Change |
| --- | --- |
| BE `cancel_ai_job` | Completed successful deliveries are financially final — cancel is harmless/idempotent, **no Stars refund**, assets/status preserved. Serialize with `pg_advisory_xact_lock` + `FOR UPDATE`; re-read job+wallet under lock. |
| BE charge evidence | `stars_charged_amount` + `stars_charge_evidence` (`debited` / `sibling_marker` / `unlimited_exempt` / `already_charged`). Refunds only from verified positive charged amount — never invent from current prices or bare legacy markers. Dual/smart: one refund max per logical op. |
| BE unlimited | Unlimited exemptions mark `unlimited_exempt` with amount 0 — cancel never credits. |
| FE `closeMagicPanel` | Cancel only when `capturing` / `submitting` / `polling`. Completed / My Looks / close → local close only. |
| FE Fitting Room | `cancelRunning` cancels in-flight job only — never `resultJobId` after done. |
| FE wallet | Existing `refreshUser` after billable success + token-identity stale `/me` guard preserved. |
| Ops | Orphan `fashionrise-ai-worker.service` shares SKIP LOCKED queue with `@1..3` (no unique ownership). Drain when idle → stop/disable; keep `@1..3`. |

### Tests at `fa42267e` (mocked providers; no live OpenAI/FASHN)

`backend/tests/test_ai_stars.py` + `useStudioEditor.magicStarsRefresh.test.tsx`: Magic −10 · Try On −10 · Fitting Room −20 · close/cancel-after-complete preserves debit · legacy cancel after complete harmless · dual one charge / no double refund · unlimited no credit · legacy marker no invent-refund · cancel mid-flight no charge · finite override remains finite · FE close completed skips `cancelAiJob` · FE in-flight close still cancels. `tsc --noEmit` + prod FE build pass.

### Restrictions preserved

No retro charges · no manual wallet adjust · no pricing / unlimited / reward / purchase-reconcile changes · no native builds · Apple review + Android Alpha undisturbed · #558 reward confirmations preserved · **no durable ledger / reservation** in this P1.

### perielad2 vs fashionriseapp — cancel difference (confirmed)

| Check | Result |
| --- | --- |
| Account config | **Not** the cause of cancel-after-success. perielad2 is finite via override; fashionriseapp is normal finite. Both can be charged. |
| Job types | Same `sketch_polish` / `personal_try_on` paths. Fitting Room on perielad2 **never** posts cancel after complete (debit sticks) — FR close path did not call cancel. |
| API sequence | perielad2: complete → image fetch → `POST …/cancel` within seconds (closeMagicPanel / View in My Looks). fashionriseapp Magic `0b619e19-…`: complete + `stars_debited`, **no cancel**. |
| Client builds | Same web tip / native 308 & 206 can send cancel; difference is **navigation / panel-close client state**, not wallet class. Dual Magic shows paired sibling cancel timestamps. |
| Hotfix scope | BE protects **every** user regardless of FE; FE stops new web clients from sending the bad cancel. |

### Production acceptance (owner genuine ops only — no synthetic AI)

After BE+FE live: Magic −10 · Try On Person −10 · Fitting Room −20 · close / My Looks must **not** restore balance.

### Next accounting phase (P4 / later — separate PR)

Append-only `stars_wallet_transactions` ledger · concurrent-spend / insufficient-balance reservation · exact debit evidence · refund attribution · admin wallet/reward integrity monitoring — design already in §8 below; **do not** implement in this hotfix.

---

## P1 — Stars wallet & AI usage integrity audit (2026-11-29 Asia/Jerusalem) — STOP FOR PM (accepted)

Read-only production investigation. **No wallet mutations, pricing changes, unlimited/finite config changes, synthetic jobs, native builds, or purchase-semantics edits.** Apple purch/credit ON; Google purch/credit OFF; reconcile APPLY **true** / **300s** preserved. Coordinate with #558 without unrelated changes.

### 1. Confirmed root cause (perielad2@gmail.com)

**Not** an unlimited-wallet exemption and **not** an API↔worker settings split.

| Fact | Evidence |
| --- | --- |
| Finite override active | `.env` `AI_STARS_FINITE_OVERRIDE_EMAILS` contains `perielad2@gmail.com` · effective `user_has_unlimited_stars` = **False** on API code path |
| Still listed in unlimited emails | `AI_STARS_UNLIMITED_EMAILS` includes perielad / perielad2 / yanivprbk — **override wins** |
| DB flag stale | `users.ai_stars_unlimited=true` for owner, but override forces finite |
| Incident mechanism | Successful Magic / Try On **debit** → client fetches image → **`POST …/cancel`** → `ai_cancel_refund` restores Stars → wallet returns to prior balance (often **999397**) |
| FE trigger | `closeMagicPanel` and `cancelMagicWait` both call `cancelAiJob` on stored job ids — including after success (e.g. close panel / “View in My Looks”) |
| BE defect | `cancel_ai_job` refunds whenever `result_data.stars_debited=true`, **even if `status=completed`** and the look was already delivered |
| Fitting Room contrast | Fitting Room completion **kept** the 20★ debit (no cancel-on-close) — matches owner seeing Magic “stick” at 999397 while Fitting Room can move the wallet |

### 2. Actual production job & wallet evidence (Israel 03:37–03:55 ≈ UTC 01:37–01:55)

Owner id `54880c4a-…`. Costs live: Magic **10**, Fitting Room **20**, Fabric **5**.

| Time UTC | Event | Job | Debit log | Cancel/refund | Net |
| --- | --- | --- | --- | --- | --- |
| 01:33:52 | Try On completed | `cb2b2abd-…` `personal_try_on` | **−10** → 999387 (orphan worker pid 3332385) | 01:34:01 `POST …/cancel` **+10** → 999397 | **0** (free delivered look) |
| 01:34:37 | Magic completed | `c0255736-…` `sketch_polish` front | **−10** → 999387 | 01:34:46 cancel **+10** → 999397 | **0** |
| 01:37:54 | Magic completed | `712cff3f-…` `sketch_polish` front | **−10** → 999387 | 01:37:55 cancel **+10** → 999397 | **0** |
| 01:47:18 | Fabric | (API process) | **−5** → 999392 | — | **−5** |
| 01:49:42 | Try On cancel refund | `71b4fc7d-…` | prior debit then | **+10** → 999397 | restores above fabric |
| 01:50:24–31 | Magic + cancel | `a4d643a3-…` | **−10** then **+10** | | **0** |
| 01:51:25–28 | Fitting Room | `e0b44edf-…` | charged (**stars_debited=true**, no cancel) | none | **−20** (wallet math 999397→999377 consistent) |

`fashionriseapp@gmail.com` Magic `0b619e19-…` completed with `stars_debited=true`, **no cancel** — balance **480→470** (correct).

Do **not** treat `stars_debited=true` alone as proof of a durable ledger debit (unlimited skip and dual sibling mark-without-debit paths exist). Verified owner Magic/Try On charges in this window use `ai_stars_debited` log lines + subsequent `ai_cancel_refund`.

### 3. API vs worker configuration comparison

| Check | Result |
| --- | --- |
| Source commit | `/opt/fashionrise/src` @ **`8bc3904a`** (post-#558) |
| Env file | `/opt/fashionrise/src/backend/.env` (mode 600, fashionriseapp) |
| Systemd `EnvironmentFile` | **None** on API / `ai-worker@*` / standalone worker |
| Process environ `AI_STARS_*` | **Absent** — all processes load same `.env` via Settings |
| Costs | magic=10, croquis=10, pdf=50, fabric=5, fitting_room=20, starting=10 — **agree** |
| Finite override | **perielad2 only** — API `get_settings()` matches file |
| Workers | `fashionrise-api` (uvicorn×2) · `fashionrise-ai-worker@{1,2,3}` · **plus orphan** `fashionrise-ai-worker.service` (MainPID **3332385**, since 2026-11-28 17:53 UTC) still debiting |
| Croquis / Tech Pack units | **No** dedicated systemd units; croquis/techpack run via API / in-process paths on this host |
| Settings cache | `lru_cache` get_settings — same file for all; restart history shows coordinated API+worker restarts at #558 cutover **01:45 UTC** |

**API vs workers do not disagree on effective unlimited for perielad2** (both finite via override).

### 4. Fleet-wide account & usage audit (read-only)

#### Account classes (effective)

| Class | Accounts (notable) |
| --- | --- |
| Finite override | **perielad2@gmail.com** (DB unlimited flag true + env unlimited list, override forces finite) |
| Authorized unlimited | **perielad@gmail.com**, **yanivprbk@gmail.com** (env list + DB flag) |
| Normal finite | Remaining users (many starter **10★** / test accounts) |
| Inconsistent config | Owner: DB `ai_stars_unlimited=true` while override makes effective unlimited **false** — display path uses **effective** via `public_balance` / auth serialization |

#### Verified credit systems present (not a full historical reconstruction)

| Source | Rows / notes |
| --- | --- |
| `star_payouts` | weekly/community/supporter/commenter + **12** fitting-room designer (+2) — amount column `amount` |
| `iap_purchases` | **10** rows — **all Sandbox** (iOS+Android); separate from production store revenue |
| `iap_stars_adjustments` | **4** Google RTDN clawbacks on owner |
| `admin_stars_grants` | **0** |
| `reward_confirmations` | **2** (post-#558) |
| Durable **AI debit ledger** | **Does not exist** — wallet is `users.ai_stars` + job JSON flags |

#### Completed-then-refunded jobs (free successful delivery proxy)

| Email | sketch_polish | personal_try_on | Notes |
| --- | --- | --- | --- |
| perielad2 | 25 | 18 | **Finite** — refunds real Stars |
| yanivprbk | 11 | 3 | Unlimited — refund path no-ops wallet |
| perielad | 0 | 5 | Unlimited |

Finite job-row proxy (current prices; **dual can double-count**): **~430★** associated with completed+refunded rows for perielad2 alone. Dual ops with **2** refunded siblings: **16** ops → finite excess-refund risk proxy **~110★** (second 10★ refund on a single logical charge). **Not** an authoritative missing-Stars ledger — evidence-bounded upper proxies only.

Historical completed jobs with **null** `stars_debited` (pre-marker / unlimited-era) **cannot be reliably reconciled** — do not invent charges.

### 5. Confirmed vs suspected accounting defects

| ID | Status | Defect |
| --- | --- | --- |
| A | **Confirmed** | `debit_stars` returns without deducting when unlimited; callers may still `_mark_job_stars_debited` (sibling already-charged path; unlimited exemption) — marker ≠ cash debit |
| B | **Confirmed (code)** | `debit_magic_stars_on_success` catches `ForbiddenError` and delivers completed output **without** charge |
| C | **Confirmed** | Dual Magic marks multiple `stars_debited=true`; cancel can **refund per sibling** at **current** `feature_cost` → multi-refund vs one logical debit |
| D | **Confirmed** | Cancel refund uses **current** `feature_cost`, not original charged amount |
| E | **Confirmed (pattern)** | Debit/credit use `SELECT … FOR UPDATE` + SQL `update`; cancel refund path is safer than identity-map-only, but **no immutable txn ledger** for audit |
| F | **Confirmed (incident)** | FE cancels **completed** jobs on panel close / navigate → BE refunds after delivery |
| G | **Confirmed (ops)** | Orphan standalone `fashionrise-ai-worker.service` still running alongside `@1..3` |
| H | **Suspected / unbounded** | Pre-billing completed jobs without markers — cannot quantify without fabricating history |

### 6. Affected users & Stars (evidence-bounded)

| Cohort | Impact |
| --- | --- |
| **perielad2** (finite override) | Primary victim of refund-after-success; incident window Magic/Try On nets **0** after cancel; Fitting Room **−20** retained; fabric **−5** then mixed with later refunds |
| **fashionriseapp** | Control — Magic **−10** correct |
| Unlimited owners (perielad, yaniv) | Completed+refunded rows exist but wallet debit/refund skipped — **display** can still look odd if FE shows finite numbers while `ai_stars_unlimited` effective true |
| Other finite users | No completed+refunded rows in current DB snapshot beyond owner |

**Do not** auto-claw back ~430★ proxy from owner without explicit PM recovery policy (includes dual overcount and historical UX).

### 7. Immediate safe correction recommendation (awaiting PM authorize)

1. **BE:** `cancel_ai_job` must **not** credit Stars when the job already `completed` with a delivered result, unless cancel was recorded **before** debit (true abandon race). Prefer refund tied to a single logical operation id / original debit amount.  
2. **FE:** `closeMagicPanel` / post-success navigation must **not** call `cancelAiJob` for completed jobs; only in-flight cancel (`cancelMagicWait`) should.  
3. **Dual:** one refund max per `magic_operation_id` / smart op; clear sibling markers without N× credits.  
4. **Ops:** stop/disable orphan `fashionrise-ai-worker.service` (keep `@1..3` only) after confirming no unique queue ownership.  
5. **Do not** change `AI_STARS_UNLIMITED_EMAILS` / finite override / prices / retroactive charges in this step.  
6. **Do not** interrupt #558 reward confirmation stack or store review/Alpha.

### 8. Proposed durable wallet accounting (design only → **P4 CLOSED**)

**Shipped in [#577](https://github.com/perielad2-netizen/FashionRise/pull/577) / alembic `050` / tip `ebdb3921` — owner smoke + reconcile PASS (2026-11-29). Remaining from this design: Admin read-only integrity views.**

Add append-only `stars_wallet_transactions` **alongside** existing `iap_purchases`, `iap_stars_adjustments`, `star_payouts`, `admin_stars_grants`, `reward_confirmations`:

- Immutable id · user_id · type (debit/credit/clawback/restore/grant/reward/cancel_refund/exemption) · signed amount · feature · logical_operation_id · advertised_cost · charged_amount · balance_before/after · debt_before/after · idempotency_key · exemption_reason · related_txn_id · created_at  
- Every real `debit_stars` / `credit_stars_split` / clawback / restore writes one row in the same DB transaction  
- **No fabricated historical backfill** — optional best-effort import from IAP/payout tables only where amounts are evidenced  
- Admin read-only views: issued / purchased / earned / consumed / refunded / debt / expected vs actual usage / exemptions / discrepancies / per-user history — **separate** from provider $ cost and store revenue

### 9. Required tests & deployment plan (after PM approve)

**Tests (no live providers):** finite Magic −10; Fitting Room −20; each billable feature; unlimited exemption; finite override wins API+worker; insufficient Stars; concurrent ops; reward+usage concurrency; success charged once; failure not charged; cancel refund ≤ original / never after successful delivery; dual charge+refund once; fallback no double charge; worker retry; stale FE balance; account switch.

**Deploy plan (separate PR from #558):** FE cancel hygiene + BE cancel refund guard (+ dual single-refund) → targeted tests → production BE+FE → verify owner Magic leaves balance decreased without cancel refund → then optional ledger migration in a follow-up PR.

### Pricing vs UI (production)

| Feature | Advertised / charged |
| --- | --- |
| Magic / dual Magic / Try On / smart OpenAI→FASHN | **10** once per logical success |
| Fitting Room | **20** flat per successful preview |
| Croquis | **10** |
| Fabric | **5** |
| PDF / Tech Pack AI | **50** (`pdf`) |

Intermediate realism / fallback jobs must not extra-charge (code intent present; ledger would make this auditable).

## LIVE — PR #558 reward integrity + universal popups + streak tracker (2026-11-29 Asia/Jerusalem)

PM-authorized implementation on **[#558](https://github.com/perielad2-netizen/FashionRise/pull/558)** (`cursor/web-universal-reward-popup-77c6`). No second implementation PR.

### Production audit (confirmed; no financial mutation)

| Finding | Evidence |
| --- | --- |
| Weekly Top Designer 50★ | Credited — wallet **999347 → 999397** · payout + claim present |
| Missing weekly/streak payouts | **None** |
| Duplicate `payout_key` | **None** |
| Owner streak | `current_streak=14` · `reward_streak=6` |
| False UI 7/7 | Used visit streak / wrong `cycle_day` source — **not** a missing 10★ credit |
| First legitimate streak 10★ | Expected **2026-11-30 UTC** if continuous eligible visits |
| Unclaimed weekly awards | **3** totaling **120★** (obligation pending claim, not missing) |

**Root cause (confirmed):** reward progress UI/API used visit streak instead of **`reward_streak`**. No compensation / backfill / activation-date change authorized.

### Architecture shipped in #558

| Layer | Detail |
| --- | --- |
| Migration **049** | `reward_confirmations` + debt split columns · **backfill `login_streak` only** (no historical weekly claim re-queue) |
| Enqueue integrity | Requires matching `StarPayout` (user/reason/amount) · same transaction as payout+wallet credit · idempotent `payout_key` |
| Debt accuracy | Popup stores/shows `stars_settled_debt` vs `stars_wallet_credit` (IAP refund debt policy preserved) |
| API | `GET …/rewards/confirmations/pending` · `POST …/{uuid}/ack` (ownership + idempotent ack) |
| FE host | `RewardPopupHost` — claim then celebrate, sequential, stale-request guards, claim survives confirmation-endpoint failure |
| Celebrate UI | Premium ConfirmDialog body — icon, title, **+N Stars**, credit/debt notes, Awesome! |
| Streak tracker | Replaces `Login streak x/7` with **Daily Login Streak** seven-cell tracker (checks / next / gift) · shared Web/PWA/Capacitor |
| Check-in | AuthProvider: visibility + Capacitor resume + UTC midnight + bounded retries · refreshes tracker + popup queue |
| Nginx SoT | `deploy/nginx-allowlists/competitions.conf.snippet` + `assert_competitions_allowlist.sh` · docs `PROPOSED-NGINX-COMPETITIONS-ALLOWLIST.md` |
| Gates preserved | Weekly ON / launch **2026-11-15** · Streak ON / start **2026-11-17** · Apple purch/credit ON · Google purch/credit OFF · reconcile APPLY **true** / **300s** |
| Native builds | **None** — Android VC **308** Alpha + iOS **1.0.2/206** Waiting for Review unchanged; old clients still check-in/claim; new popups await updated FE/native WebView |

### Admin reward integrity monitoring (design only — not in #558 scope)

Recommend a **read-only** Admin 2.0 panel separate from purchase revenue:

- Weekly: earned / claimed / unclaimed · outstanding ★ obligations
- Streak: eligible cycles vs credited payouts · **do not infer** cycles without ledger evidence
- Confirmations: unacked queue depth · orphan detection (confirmation without payout = bug)
- Duplicates: `payout_key` uniqueness already enforced — surface any IntegrityError rate
- Per-user history: awards + `star_payouts` + debt settlement lines
- Keep promotional earned Stars **out of** store revenue charts

### Verification (targeted)

- BE: `tests/test_reward_confirmations.py` (days 1–14, miss reset, pre-activation, disabled gate, idempotency, ownership, debt split, payout evidence)
- FE: tracker + popup host + streak helpers + Runway board strip
- `tsc --noEmit` clean · nginx assert on competitions snippet **PASS**

### Deploy authorization (PM)

Merge **#558** → alembic **049** → BE → nginx competitions allowlist apply+assert → FE deploy → health check. **Stop before new AAB/IPA.**

### Exact next action

1. ✅ Land/merge #558  
2. ✅ Production: migration 049 + nginx confirmation routes + FE  
3. ✅ Observe owner real streak credit on **2026-11-30 UTC** — **P3 CLOSED** (see section above)

## LIVE — Reward integrity investigation (2026-11-29 Asia/Jerusalem) — PM REVIEW BEFORE ANY RECOVERY

Owner report (~**03:07** Asia/Jerusalem): weekly **50★** dialog + perceived **7-day streak** without **10★** streak credit.

### Effective production gates (Settings / `.env`)

| Flag | Live value |
| --- | --- |
| `FASHIONRISE_WEEKLY_REWARDS_ENABLED` | **true** |
| `FASHIONRISE_WEEKLY_REWARDS_LAUNCH_WEEK_START` | **`2026-11-15`** (Sunday UTC launch boundary) |
| `FASHIONRISE_STREAK_REWARDS_ENABLED` | **true** |
| `FASHIONRISE_STREAK_REWARDS_START_DATE` | **`2026-11-17`** |
| Apple purchasing/credit | **true / true** (preserved) |
| Google purchasing/credit | **false / false** |
| Google reconcile APPLY / interval | **true / 300** |

UTC day of incident: **2026-11-29**. Streak eligibility uses **UTC calendar date** (Israel 03:07 = **01:07 UTC** — same UTC day).

### Affected owner account (from award + check-in records)

| Field | Value |
| --- | --- |
| Account | **`perielad2@gmail.com`** / `PeriShilat` · `54880c4a-1ef1-42c7-aebe-e1afd42e9aef` · `OWNER` |
| Weekly award | Week **`2026-11-22`** · category **`top_designer`** · **50★** · key `competition:2026-11-22:g0:top_designer` |
| Claimed | **Yes** — `claimed_at` **2026-11-29 01:05:10Z** (~03:05 Asia/Jerusalem) |
| Payout | **Yes** — `star_payouts` row + journal `ai_stars_credited amount=50 settle_debt=0 remaining=999397 debt=0 reason=competition_top_designer` |
| Wallet | `ai_stars=999397` · `ai_stars_iap_debt=0` (pre-claim implied **999347** +50) |
| Streak row | `current_streak=14` · `reward_streak=6` · `last_checkin_date=2026-11-29` · `last_reward_checkin_date=2026-11-29` · `lifetime_checkins=14` |
| Streak check-in API | `POST /competitions/streak/check-in` **200** at **01:05:06Z** (same session as claim) |
| 10★ streak payout | **Does not exist** (and **not yet due** — see root cause) |

### Fleet integrity (read-only)

| Check | Result |
| --- | --- |
| `login_streak` rows in `star_payouts` | **0** (no user has ever been paid a streak cycle) |
| Users with `reward_streak >= 7` | **0** |
| Max `reward_streak` | **6** (`perielad2`) · then **5** (`perielad`, `yanivprbk`) |
| Claimed weekly awards without payout | **0** |
| Orphan competition payouts | **0** |
| Duplicate `payout_key` | **0** |
| Unclaimed weekly awards (week 2026-11-22) | **3** — `yanivprbk` top_design 50 · `perielad` community_champion 50 · `fashionriseapp` top_supporter 20 (**unclaimed ≠ missing**) |
| Potential missing streak ★ from `floor(reward_streak/7)` | **0** |
| Misleading UI (shows cycle day 7 while reward cycle ≠ 7) | **`perielad2` only** — UI day **7** from `current_streak=14`, reward day **6** |
| Day-level check-in history table | **None** — do **not** fabricate missed days; cannot prove absolute calendars before `last_*` columns |

Classification: weekly claim for owner = **successfully paid**. Streak 10★ = **not missing ledger credit** (ineligible until `reward_streak` hits 7). Unclaimed week awards = **outstanding obligations pending claim**, not lost Stars. No evidence of duplicate payouts.

### Root cause (historical — fixed in #558)

1. Server pays streak Stars only when `reward_streak % 7 == 0` (gated). Visit `current_streak` can include pre-activation days.
2. **Previously** API/UI `cycle_day` tracked visit streak → false **7/7** at `reward_streak=6`.
3. No streak celebrate UI (silent `fetchMe` only).
4. `reward_streak=6` continuity implies ~**2026-11-24** first continuous eligible day — insufficient evidence to invent earlier reward days.

### Correction status

1. ✅ `cycle_day` / tracker use **`reward_streak`**
2. ✅ Universal post-credit popups + premium seven-day tracker
3. ✅ Debt-aware celebrate copy
4. ⏳ Admin integrity panel — design only (see #558 section)
5. ✅ No streak/wallet backfill — first 10★ due **2026-11-30 UTC** if continuous
6. ✅ Targeted BE/FE regression coverage

### Safety / out of scope this pass

Read-only investigation + docs only. No deployments. iOS **1.0.2/206** remains **Waiting for Review**. Android **VC 308** Alpha unchanged.

## LIVE — iOS App Review submitted (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Version | **FashionRise 1.0.2** · CFBundleVersion **206** · commit **`2af5d36c`** |
| Submitted | **2026-11-28 22:29 Asia/Jerusalem** |
| Status | **Waiting for Review** |
| Submission ID | **`273fcc52-d5fe-466c-9b69-d661506e55ce`** |
| Release | Automatic after Apple approval (as authorized) |
| Physical acceptance | **COMPLETE** — Android + iOS + Web + PWA all passed |
| Unchanged | No new builds · no app code · no deploys · Apple billing preserved · Google PURCHASING/CREDIT **false** · RECONCILE/APPLY **true** · INTERVAL **300** |

## LIVE — Commercial release advance (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Physical acceptance | **COMPLETE** — owner confirmed **Android + iOS + Web + PWA** all passed |
| Source commit | **`2af5d36c`** (#549 live comments · #551 tap-dest · #550 APNs h2) — **no new builds / no app code changes** |
| iOS App Store | **1.0.2 / CFBundleVersion 206** · **submitted** 2026-11-28 **22:29** Asia/Jerusalem · status **Waiting for Review** · submission ID **`273fcc52-d5fe-466c-9b69-d661506e55ce`** · automatic release after approval |
| Android Alpha | Play **alpha** closed track · release **`308 (1.0)`** **live** · Google Play confirms **12 testers** continuously opted in for **one day** · estimated testing completion **2026-12-11** (subject to continuous participation) · tester group preserved · **no** new track |
| Apple billing | **PRESERVED** as live: `IAP_APPLE_PURCHASING_ENABLED=true` · `IAP_APPLE_CREDIT_ENABLED=true` |
| Google billing | **PRESERVED**: PURCHASING/CREDIT **false** · RECONCILE/APPLY **true** · INTERVAL **300** |

### What's New (paste into ASC 1.0.2)

```text
FashionRise 1.0.2

• Live social comments — see new comments and likes update while you browse
• Smarter notification navigation — taps open the right design and comment destination
• More reliable iOS push delivery and destination handling
• Stability and polish across Design Studio, FashionRise feed, and friends
```

### Exact App Store Connect submit (owner — App Manager / Admin)

1. Open [App Store Connect → FashionRise (Apple ID `6832116469`)](https://appstoreconnect.apple.com/apps/6832116469) → **iOS App** → version **1.0.2** (create the version if missing; do **not** reopen closed **1.0** / **1.0.1**).
2. **Build** → select **206** (commit `2af5d36c` / Codemagic `6b0b2f08639b7b011204916a`). Wait until the build is **Ready to Submit** (export compliance answered).
3. Verify metadata before submit:
   - Privacy Policy URL → `https://fashionrise.app/privacy` (live **200**)
   - Support / marketing URLs as already configured
   - Screenshots (iPhone; iPad if the listing requires them)
   - Age rating / content rights / DSA trader contact complete
   - Consumables `stars_50` / `stars_150` / `stars_500` attached with this version if still required for first public IAP
   - App Review contact + demo credentials (or public email register) so reviewers can sign in
4. **App Review Information → Notes** (suggested):

```text
FashionRise is an AI fashion design studio. Stars are consumable in-app credits (StoreKit) used for AI features such as Magic.

Review path:
1) Create / sign in with email
2) Open FashionRise feed and a design — comments/likes update live
3) From a notification (if available) or Friends — confirm tap opens the correct design/comment
4) Stars shop — StoreKit sheet for stars_50 / stars_150 / stars_500; purchase credits Magic usage

No custom checkout. Apple IAP only. Privacy: https://fashionrise.app/privacy
```

5. **Pricing and Availability** / version release → choose **Automatically release this version** after Apple approval.
6. **Add for Review** → **Submit to App Review**.
7. Optional automation later: create an ASC **App Manager/Admin** API key (not the IAP-only `4N9N354RG3`) and store it for agents — do **not** rebuild IPA `206`.

### Remaining launch blockers

| Blocker | Owner action |
| --- | --- |
| Apple App Review | Wait for **Waiting for Review** → review outcome on submission **`273fcc52-d5fe-466c-9b69-d661506e55ce`** (auto-release when approved) |
| Play Alpha closed testing | Keep **12** continuous testers through estimated **2026-12-11** · do not replace list / recreate track |
| Play production | **Not authorized** — Alpha closed only; public Google purchasing/credit stay **false** |
| New binaries | **Do not** start Codemagic rebuilds unless Apple/Play rejects the existing binary |

## LIVE — Android AAB VC 308 (#549 + #551) (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Commit | **`2af5d36c`** (`main` — live comments **#549** + tap-dest harden **#551**) |
| Codemagic | workflow `fashionrise-android-play-internal` · build **[6b0b30f1ac831da2867f025a](https://codemagic.io/app/6af02a273091aee27fc6ea0d/build/6b0b30f1ac831da2867f025a)** · index **67** · **finished** |
| versionCode | **308** (`PROJECT_BUILD_NUMBER=108` + offset **200**) · versionName **1.0** · package `app.fashionrise.studio` |
| AAB artifact (Codemagic) | [app-release.aab](https://api.codemagic.io/artifacts/3f973d20-37d2-43eb-8635-31f7e658073f/e06e12cb-bb1a-4766-8774-6ed1fbf5ae33/app-release.aab) |
| AAB artifact (VPS) | `/var/www/fashionrise/artifacts/android/FashionRise-2af5d36c-vc308-alpha.aab` |
| Preserved | Signing · R8 · FCM · Google Play Billing · native permissions · validated VC **303** functionality |
| Play Alpha closed | **Live** — track `alpha` release **`308 (1.0)`** · **12 testers** continuously opted in for **1 day** (Play Console) · estimated completion **2026-12-11** (subject to continuous participation) · group `testers-community@googlegroups.com` · **do not** recreate track / replace testers |
| Manual re-upload (only if Console UI diverges) | Play Console → **Testing → Closed testing (Alpha)** → create release → upload the AAB above → retain existing testers → review/rollout **without** starting a new track |
| Finance | Google PURCHASING/CREDIT **false** · RECONCILE/APPLY **true** · INTERVAL **300** |
| Parallel | Built alongside iOS IPA **206** without interrupting it |

## LIVE — iOS notification physical acceptance CLOSED (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Checkpoint | **CLOSED** — then expanded: owner confirmed **all** physical acceptance across **Android + iOS + Web + PWA** |
| Receipt | Native APNs alert received (iOS) · Android FCM + Web/PWA contracts accepted |
| Tap navigation | Opens **correct design** + **correct comment destination** |
| Follow-through | IPA **206** TF · Android Alpha **VC 308** · App Store submit **manual** (see Commercial release advance) |
| Unchanged | APNs production · HTTP/2 · auth/signing · Apple billing preserved · Google reconcile APPLY=true / 300s · Google purchasing+credit **false** |
| Out of scope | New Codemagic builds · Play production · replacing Alpha testers |

## LIVE — Consolidated iOS IPA (#549 + #551) (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Commit | **`2af5d36c`** (`main` merge of #551 atop #549) |
| Marketing | **1.0.2** |
| Codemagic | workflow `fashionrise-ios-app-store` · build **[6b0b2f08639b7b011204916a](https://codemagic.io/app/6af02a273091aee27fc6ea0d/build/6b0b2f08639b7b011204916a)** · index **39** · **finished** |
| CFBundleVersion | **206** (`PROJECT_BUILD_NUMBER=106` + offset **100**) |
| IPA artifact | [App.ipa](https://api.codemagic.io/artifacts/34bbbf25-dde1-4e3c-ae33-fc1c59fa6300/8657702a-f901-4ee1-b910-1a8e5632e7a2/App.ipa) |
| Publish | ASC upload for TestFlight processing · `submit_to_testflight=false` · `submit_to_app_store=false` |
| FE tip | `/version.json`=`2af5d36` · release `2af5d36-live-comments-tap-dest` |
| Contains | Live comments poll (**#549**) + tap-dest extract/BE defaults (**#551**) + APNs h2 (**#550**) |

## LIVE — iOS notification tap destination #551 (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Root cause (demonstrated) | Controlled probes used `url=/studio/runway`; builders defaulted missing url to rankings |
| Fix | Default `/studio/fashionrise` · nest APNs `data.url` · FE `extractNotificationDestinationUrl` **explicit fields only** (`url`/`path`/`link` + nested `data.*`) — no arbitrary userInfo scan |
| Cap shapes | Android flat FCM extras ≠ iOS `userInfo`/`aps` bag — verified in Cap plugin source |
| Physical | Owner acceptance on build **205** closes the nav checkpoint (IPA still ships harden + #549 together) |

## LIVE — Live social comments sync PR #549 (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#549 MERGED** `af94b280` · **web FE tip** `af94b28-live-comments` · `/version.json`=`af94b28` |
| Architecture | Shared React **3s** poll via `listGalleryComments` — Web / PWA / Android / iOS shells |
| Bounded corrections | Per-comment like in-flight guard · seq-aware revert · empty snapshot force-syncs parent count |
| Coexist | Bundled with **#551** into consolidated IPA **206** + Android AAB **VC 308** |
| Unchanged | Finance/billing/wallets/schema · Google purchasing/credit **false** |

## LIVE — iOS APNs delivery root cause + VPS fix (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Symptom | Two TestFlight iPhones (notifications ON) exchanged comments — **no native alerts**; Android on same FashionRise accounts **did** receive |
| Root cause | Production API venv had `httpx` **without** HTTP/2 extra (`h2` missing). `_send_apns` failed before contacting Apple: journal `apns_send_failed err=ImportError` |
| Not the cause | Sandbox flag (already `false`) · topic/key/team · nginx Capacitor CORS · missing iOS registration · wrong IPA entitlements · Android FCM |
| Config (effective) | `NATIVE_PUSH_IOS_ENABLED=true` · `NATIVE_PUSH_APNS_USE_SANDBOX=false` · topic `app.fashionrise.studio` · Key ID `8DHL67FA3U` · Team `3U3MA53L9P` · `.p8` mode 0640 group-readable · capability `ios_enabled:true` |
| Devices | **android 12 / 4 users** · **ios 2 / 2 users** — `perielad@` + `perielad2@` iOS **1.0.2 (205)** dest **v2**; `perielad2@` also keeps Android (platforms do **not** replace each other) |
| Registration | OPTIONS/POST `/push/native/devices` **200/201** from iPhone clients; `capacitor://localhost` CORS **OK** |
| Signed IPA | `/var/www/fashionrise/artifacts/ios/FashionRise-3527d410-ios-1.0.2-b205.ipa` · `aps-environment=production` · App Store distribution · bundle/team match |
| VPS fix | `pip install 'httpx[http2]>=0.26.0,<0.28.0'` → installed `h2`/`hpack`/`hyperframe` · `systemctl restart fashionrise-api` |
| Controlled probe | `_send_apns` to both iOS tokens → **Apple accepted** (`ok=True`, `gone=False`) — confirm on-device banner next |
| Repo harden | `requirements.txt` now pins `httpx[http2]`; `_send_apns` logs `apns_http2_unavailable` + Apple `reason` · **#550 MERGED** |
| Unchanged | Android FCM · Web Push · finance/reconcile gates · no new IPA/AAB |
| Next | Human confirm both TestFlight phones show the controlled probe + a real comment; then resume normal social QA · tap-dest follow-up on **#551** (independent) |

## LIVE — iOS TestFlight IPA — marketing train 1.0.2 (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Blocker | ASC **90186** — train **1.0.1** closed for new submissions (build `6b0b1ae8…` IPA **built** as 1.0.1 / CFBundleVersion **204**, ASC publish failed) |
| Fix | Bump `IOS_MARKETING_VERSION` / `EXPECTED_IOS_MARKETING_VERSION` / Xcode `MARKETING_VERSION` → **1.0.2** |
| Preserved | Xcode **26.5** (ITMS-90725 is Apr 2027 warning only) · APNs production entitlements · App Store signing · auth · Apple IAP gates · `submit_to_app_store=false` · `submit_to_testflight=false` |
| Prior IPA artifact | Still downloadable from failed publish build (not on ASC) |
| Rebuild | One new Codemagic `fashionrise-ios-app-store` after merge — ASC upload for TestFlight processing only |

## LIVE — Android notification acceptance COMPLETE (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Checkpoint | **COMPLETE** — PM confirmed **all 10** Android physical-device notification acceptance checks **passed** |
| Accepted build | **versionCode=303** · versionName **1.0** · Codemagic build **`6b0b151bb8635dd0d8dee1b5`** (index **65**) |
| Latest AAB | **versionCode=308** on commit **`2af5d36c`** (#549+#551) — see LIVE Android AAB VC 308 · **no Play upload** |
| Contract | Unified destinations from **#545** / `e1256d48` (no account Web Push suppression) |
| Play upload | **Not done** (sideload / internal artifact only) |

## LIVE — Web/PWA notification acceptance verification (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| FE tip | `/version.json`=`e1256d48` · release `e1256d48-push-dest-contract` |
| SW / handlers | Live `push-sw-handlers.js` **byte-identical** to repo · `Cache-Control: no-store` on `sw.js` / handlers / version |
| Contract tests | SW fixtures **3/3** · FE `pushDestination` + `notificationNavigation` + Login OAuth next **PASS** |
| SPA Settings | Live bundle: per-browser copy (“this browser only”) · **no** `prefer_native_push` / delivery-preference UI |
| Backend | alembic **048** · VAPID **enabled** · capability android+ios **true** · web subs **4** · native devices **10** (v2:**4** / v1:**6**) |
| Nginx | devices allowlist **PASS** |
| Human browser receipt | Still recommended on desktop Chrome/PWA for tap→exact destination; automated contract + live asset parity **PASS** |

## LIVE — Push destination contract #545 shipped (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#545 MERGED** `e1256d48` (final: drop account `prefer_native_push`; v1 keeps `friends=1`) |
| FE | `/var/www/fashionrise/current` → `e1256d48-push-dest-contract` · `/version.json`=`e1256d48` |
| BE | `/opt/fashionrise/src` @ **`e1256d48`** · API + AI workers restarted |
| Migration | **048** applied (`destination_contract_version` on `native_push_devices`) · alembic head **048** |
| Delivery | Web Push + native both fan out · per-browser toggle only · no UA/#544 suppress · no account prefer-native |
| Capability | `android_enabled=true` · `ios_enabled=true` · VAPID public key served · nginx devices allowlist **PASS** |
| Finance | **UNCHANGED / CLOSED** · Google PURCHASING/CREDIT **false** · RECONCILE/APPLY **true** · INTERVAL **300** |
| Android AAB (accepted) | Codemagic **[build 6b0b151bb8635dd0d8dee1b5](https://codemagic.io/app/6af02a273091aee27fc6ea0d/build/6b0b151bb8635dd0d8dee1b5)** · **versionCode=303** · **PM acceptance PASS** · **no Play upload** |
| Android AAB (latest) | Codemagic **[build 6b0b30f1ac831da2867f025a](https://codemagic.io/app/6af02a273091aee27fc6ea0d/build/6b0b30f1ac831da2867f025a)** · **versionCode=308** · commit **`2af5d36c`** · **no Play upload** |
| AAB artifact (303) | VPS `/var/www/fashionrise/artifacts/android/FashionRise-e1256d48-vc303-internal.aab` |
| AAB artifact (308) | [app-release.aab](https://api.codemagic.io/artifacts/3f973d20-37d2-43eb-8635-31f7e658073f/e06e12cb-bb1a-4766-8774-6ed1fbf5ae33/app-release.aab) |
| iOS IPA | Consolidated TF **1.0.2 / CFBundleVersion 206** · build **[6b0b2f08639b7b011204916a](https://codemagic.io/app/6af02a273091aee27fc6ea0d/build/6b0b2f08639b7b011204916a)** · commit **`2af5d36c`** · no App Store submit |

## LIVE — Google Play financial reconcile APPLY on + GPA.3363 recovered (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Gates | `PURCHASING=false` · `CREDIT=false` · `RECONCILE_ENABLED=true` · **`APPLY=true`** |
| Interval | **`IAP_GOOGLE_FINANCIAL_RECONCILE_INTERVAL_SECONDS=300`** (was 3600) · limit **50** |
| First apply tick | **17:27:11Z** · `dry_run=false` · `stars_recovered=50` · `apply_enabled=true` |
| GPA.3363 | status **refunded** · clawed **50** · one `iap_stars_adjustments` `CANCELED` · balance_after **999347** |
| Peri wallet | **999347** (from 999397) |
| Idempotent | Next tick **17:32:12Z** · `dry_run=false` · `stars_recovered=0` · counts `{ok:1}` |
| Yaniv GPA.3387 | **active** · clawed **0** · wallet untouched |
| Sandbox | Recovered order environment **Sandbox** · `production_scanned=0` on apply run |
| Manual claw / RTDN / AAB | **None** |
| Checkpoint | **CLOSED** — do not modify financial config or run further refund experiments |

## LIVE — Unified notification destinations PR #545 (final corrections) (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Problem | Native comment tap opens Runway **rankings**, not the exact design/comment |
| Contract | `docs/deploy/PUSH-DESTINATION-CONTRACT.md` — shared BE / SPA / SW + fixtures |
| Delivery | Web Push + native both fan out; **no** account `prefer_native_push`; per-browser Settings toggle only |
| Dest contract | Migration **048** = `destination_contract_version` only · v1 keeps `friends=1` · item/comment → Social feed · v2 full typed URLs |
| Upgrade | Existing token re-registers `destination_contract_version=2` + `app_version` from `App.getInfo` (no logout/reinstall) |
| Rollout | Merge #545 → web SPA/SW + BE + migrate 048 → health → **one** Android AAB VC>252 (no Play upload, no iOS IPA) |
| Gates / billing | **Unchanged** by this PR |

## LIVE — License testers + native FCM (archive note) (2026-11-28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| License testers (VPS) | `fashionriseapp@gmail.com`, `perielad@gmail.com`, `perielad2@gmail.com`, `yanivprbk@gmail.com` + preserved `perielad2+iap-sandbox@gmail.com` |
| Public gates | `PURCHASING=false` · `CREDIT=false` · Sandbox credit only via allowlist |
| Native social FCM | **Confirmed** — Yaniv received real comment as native notification (also Chrome → duplicate; prefer-native preference addresses) |

## LIVE — Push + reconcile readiness complete for PM gate (2026-11-27 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| #540 | **MERGED** `2b9b0a38` — tap-open (no FCM `click_action`) + GPA.3329 · VC 241 AAB |
| #541 | **MERGED** `e240512a` — friend request/accept → `notify_user` · `/studio/fashionrise?friends=1` · VC 252 AAB |
| #542 | **MERGED** `28f21a15` — Admin snapshot monitoring · classification/debt/activation runbook · read-only backlog script |
| BE deploy | `/opt/fashionrise/src` @ **`28f21a1`** · API + AI workers restarted · runtime `fcm_no_click_action=PASS` · gates assert **PASS** |
| FE deploy | `/var/www/fashionrise/current` → `ba11fda2-friend-alerts` · `/version.json`=`ba11fda2` |
| Nginx | devices allowlist assert **PASS** (upsert/concurrent path preserved) |
| Tap | Device confirmed notification tap **opens** FashionRise (OPEN_URI removal validated) |
| Destination / VC | `/studio/runway` absolute proof + installed `versionCode` on latest successful tap **still unconfirmed** |
| Social producers | likes · comments · comment-likes · scores · **friend request** · **friend accepted** — all via shared `notify_user` |
| AAB | VC **241** tap-open · VC **252** friend alerts at `/var/www/fashionrise/artifacts/android/FashionRise-ba11fda2-vc252-internal.aab` |
| GPA.3329 | Scoped automated reconcile apply **DONE** · wallet **999397→999347** · clawed **50** · `orders_reconcile` · post dry-run `already_recovered` · GPA.3393 once |
| Backlog (read-only, live) | Android **4** Sandbox · outstanding **50** on **active** `GPA.3387-8819-3710-21379` · recoverable refund Stars **0** · debt **0** · `findings_review` **0** · fail streak **0** |
| Gates | `RECONCILE_ENABLED=true` · `APPLY=false` · `PURCHASING=false` · `CREDIT=false` |
| Ops doc | `docs/deploy/GOOGLE-PLAY-RECONCILE-OPERATOR.md` |
| Push operational? | **Partial** — open works; full workflow needs destination+VC proof + real social-event device validation (install VC ≥252 for friends dest) |
| Permanent auto-apply | **OFF** — readiness complete for PM review; do **not** enable until activation procedure + dual-sign |

## LIVE — Push tap defect + GPA.3329 scoped recover (2026-11-27 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Device receipt | **Confirmed** 15:40 IL · SM-S921B VC **230** · title “FashionRise push test” · body runway tap copy · FashionRise icon · settings survived restart/re-login |
| Tap | **FAILED** on VC 230 payload — notification did **not** open the app |
| Tap root cause | FCM `click_action: "OPEN_URI"` with no MainActivity intent-filter → system tray cannot resolve Activity. Registration/delivery ≠ interaction. |
| Fix | BE: omit custom `click_action` (`build_fcm_message_body`) · FE: early listeners + `notificationNavigation` · tests · offset **140** |
| PR | **#540** MERGED |
| BE deploy | `/opt/fashionrise/src` @ **`864bbc25`** · API restarted · runtime assert no `click_action` |
| FE deploy | `/var/www/fashionrise/releases/864bbc25-push-tap-open` · `/version.json` → **`864bbc25`** · nginx devices allowlist assert **PASS** |
| Controlled retest FCM | Sent **only** to Peri `b96f7f58-…` · title “FashionRise push test” · body “Tap-open retest — should open Runway.” · url `/studio/runway` · **no** `click_action` · FCM **ok** |
| AAB | Codemagic build **`6b098ae56649b1e24f3aacbd`** (index **63**) · **versionCode=241** · versionName **1.0** · offset **140** · VPS `/var/www/fashionrise/artifacts/android/FashionRise-864bbc25-vc241-internal.aab` |
| Social paths | Likes / comments / comment-likes / scores → same `notify_user` → `_send_fcm`. Friend-request alerts: **shipping** in follow-up. |
| Push operational? | Tap **opens** confirmed later same day; destination absolute proof still pending |
| GPA.3329 apply | **DONE** · recovered **50** · wallet **999397→999347** · clawed **50** · post dry-run `already_recovered` · GPA.3393 still once |
| Persistent gates | purchasing **false** · credit **false** · reconcile apply **false** |
| Permanent auto-apply | **Not enabled** — readiness blockers below; needs separate PM approval |

### Device retest (operator)

1. Prefer install Internal AAB **VC 241** when ready (bundled FE). Interim: VC **230** can validate **open** after BE fix (tap may still race on cold start without pending-nav AAB).
2. App states: foreground / background / removed from recents / locked→unlock / after restart+re-login.
3. Tap the “Tap-open retest” notification → FashionRise opens → lands on **`/studio/runway`**.
4. Repeat tap once; no duplicate navigation storm.
5. Optional bounded social: like/comment from a second test account to Peri only — same infrastructure; do not broadcast.

### Permanent hourly reconcile readiness (assessment only — NOT enabled)

| Topic | Status |
| --- | --- |
| Candidate selection | Fair cursor + refunded/outstanding stars; order-scoped path proven (GPA.3329) |
| Batch limits | Default 50 / max 200 — OK |
| Cluster locking | Advisory lock + purchase-token lock + durable message id — OK |
| Provider outages / retry | Failed runs + exponential backoff 15m…6h — OK |
| Refund without revoke | `review` (no blind deduct) — documented |
| Partial / ambiguous refunds | Explicit `review` reasons in `classify_recovery` + operator doc — OK |
| Insufficient balance / debt | `ai_stars_iap_debt` + runbook scenarios — documented (no customer-facing policy change) |
| Monitoring | `admin_reconciliation_snapshot` backlog/fail streak/lock skips — #542 |
| Duplicate RTDN + reconcile | Idempotent message ids — OK |
| Historical backlog | Read-only: recoverable refund Stars **0**; outstanding 50 is **active** (not refund) |
| Ledger / audit | `GooglePlayReconcileRun` / findings + clawback fields |
| Emergency disable | `IAP_GOOGLE_FINANCIAL_RECONCILE_APPLY=false` (current) |
| **Verdict** | Engineering readiness **complete**. Permanent apply still **OFF** pending PM dual-sign per `GOOGLE-PLAY-RECONCILE-OPERATOR.md`. |

## LIVE — VC 230 push registration + controlled FCM test (2026-11-27 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Device retest | ~15:31 IL / 13:31Z · SM-S921B · Settings Notifications **ON** (green) |
| HTTP | OPTIONS **200** → POST **201** (after brief 401 refresh) → GET **200** confirm |
| DB | Peri (`54880c4a-…`) · **1** android row · id `b96f7f58-…` · token fp `dC5Y…EC0g` (len 142) · created **13:33:24Z** · **no duplicate tokens** |
| Other devices | One other android row for a different account — **not** targeted |
| Race note | Concurrent POST during toggle hit `uq_native_push_devices_token` → intermittent **500**; final state healthy. Fix: IntegrityError recovery in `upsert_native_device` |
| Controlled FCM | Sent **only** to Peri device `b96f7f58-…` via `_send_fcm` · **FCM accepted=`true`** · token_gone=`false` · title “FashionRise push test” · url `/studio/runway` |
| Device receipt | **Separate** — operator must confirm notification appeared on phone (not proven by FCM HTTP alone) |
| Push operational? | Registration **verified**. Full workflow **not** closed until device receipt confirmed |
| #536 / FE / nginx | MERGED · FE `/version.json`=`ec595a0` · nginx devices assert **PASS** · SoT `deploy/nginx-allowlists/` |
| Refund | GPA.3329 still `recover_full` would **50** · wallet **999397** · apply **not** executed · gates unchanged |
| AAB | No rebuild (VC **230**) |

## LIVE — PR #536/#537 nginx devices + FE deploy (2026-11-27 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PRs | **#536** MERGED (`f0d415da`) · **#537** MERGED (`ec595a04`) sparse-safe assert |
| BE | `/opt/fashionrise/src` @ **`ec595a0`** · API restarted · reconcile once script deployed |
| FE | `/var/www/fashionrise/releases/ec595a0-push-nginx-devices` · `/version.json` → **`ec595a0`** · assert-prod-vite-flags **pass** |
| Nginx | LIVE devices allowlist · SoT `deploy/nginx-allowlists/native-push.conf.snippet` · assert **PASS** |
| Smoke | OPTIONS devices **200** CORS · unauth POST **401** · unknown path **403** |
| AAB | unchanged VC **230** (no native rebuild) |
| Push status | **OPEN** — awaiting VC 230 device retest + DB row + gated delivery |
| Refund | GPA.3329 dry-run via `run_google_play_reconcile_once.py --order-id` → `recover_full` would **50** · **apply not executed** |
| Gates | purchasing **false** · credit **false** · reconcile apply **false** · native Android push **true** · reconcile enabled **true** |

## EXTERNAL OPS — Google Play payments (2026-11-27 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| 15% service fee program | **Registered** in Play Console (confirmed by operator) |
| Payments-account warning | **Pending bank account verification** (awaiting verification deposit) |
| Relation to push / Stars | **None evidenced** — separate external ops; do not treat as root cause for nginx 403 or refund clawback |

## PLAN — Automated order-scoped reconcile for GPA.3329 (awaiting PM apply approval)

| Field | Value |
| --- | --- |
| Service | `google_play_reconcile.reconcile_android_purchases` (same service as hourly worker) |
| Operator entry | `backend/scripts/run_google_play_reconcile_once.py --order-id GPA.3329-8879-2128-29183` |
| Dry-run (done) | `recover_full` · would **50** · order **REFUNDED** · entitlement **canceled** · reason `full_refund_and_entitlement_canceled` · wallet **999397** · debt **0** · prior GPA.3393 clawed **50** |
| Refund vs revoke | Classification requires **authoritative full refund** (`REFUNDED` + refund total) **and** entitlement canceled/404. Refund-without-revoke → `review` (no blind deduct). This order is revoke+full → `recover_full`. |
| Debt / shortfall | Clawback engine / ledger path; wallet has headroom (999397 ≥ 50); `ai_stars_iap_debt=0` |
| Concurrent safety | Cluster advisory lock (`_hold_cluster_lock`) + purchase-token lock + durable `orders-reconcile:{token}` message id |
| Gates during apply | persistent apply **false** · purchasing **false** · credit **false** · process-local `IAP_GOOGLE_FINANCIAL_RECONCILE_APPLY_ORDER_ID` only |
| Proposed apply (NOT executed) | See command below — **requires separate PM approval** |
| Scheduler | Hourly `run_google_play_reconcile_tick` calls the same service with fair cursor; while apply gate is OFF it only dry-runs. Controlled apply ≠ proof unattended recovery is live. |

```bash
# Dry-run (safe — already verified)
cd /opt/fashionrise/src/backend
sudo -u fashionriseapp env PYTHONPATH=/opt/fashionrise/src/backend \
  /opt/fashionrise/.venv/bin/python scripts/run_google_play_reconcile_once.py \
  --order-id GPA.3329-8879-2128-29183

# Apply ONLY after PM approval (process-local scoped; persistent gate stays false)
sudo -u fashionriseapp env PYTHONPATH=/opt/fashionrise/src/backend \
  /opt/fashionrise/.venv/bin/python scripts/run_google_play_reconcile_once.py \
  --order-id GPA.3329-8879-2128-29183 \
  --authorize-apply-stars 50 \
  --apply
```

Do **not** use `run_google_play_recover_order.py` for this validation — that path was already proven on GPA.3393; this exercise validates the automated reconcile service entrypoint.

## INVESTIGATE — Push nginx 403 + new refund GPA.3329 (2026-11-27 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Device / FE | Internal AAB **VC 230** · tip **`0b197880`** · Settings ~14:55 IL / 12:55Z · notice *Got a device token but the server rejected registration* |
| Push root cause | **Nginx allowlist gap** — only `GET /api/v1/push/native/capability` was allowlisted. `OPTIONS/POST/GET/DELETE /api/v1/push/native/devices` hit `location /api/ { return 403 }` (nginx HTML). Capacitor Origin `https://localhost` preflight failed → **POST never reached FastAPI** · access log: many `OPTIONS …/devices` **403** · zero POSTs · `native_push_devices=0` |
| Not the cause | Auth/session · schema · FCM token (token stage succeeded) · feature flag (`android_enabled:true`) · outbound delivery gate |
| Sign-in-again | **Not applicable** — gateway 403, not 401 |
| Fix | **LIVE nginx** + **repo SoT** `deploy/nginx-allowlists/native-push.conf.snippet` · assert `deploy/nginx-allowlists/assert_native_push_allowlist.sh` · backup `/root/nginx-fashionrise.app.bak-native-devices-20261127T130828Z` · smoke OPTIONS **200** CORS · unauth POST **401** · unknown path **403** · FE classifies HTTP 403 vs 401 (no AAB) |
| New refund | **`GPA.3329-8879-2128-29183`** · PeriShilat · `stars_50` · Sandbox · purchased **12:54:48Z** · wallet **999397** (expect **999347** after claw) · status **active** · clawed **0** |
| Play / dry-run | `orders.get` **REFUNDED** · entitlement canceled · decision **`recover_full`** · would **50** · `apply_enabled=false` · stars_recovered **0** |
| RTDN | `one_time_purchased` unmatched only — **no** cancel/void RTDN (same Sandbox gap as GPA.3393) |
| Prior GPA.3393 | Still **refunded** / clawed **50** / exactly-once · do **not** re-apply |
| Auto recover blocked by | **Configuration** — `IAP_GOOGLE_FINANCIAL_RECONCILE_APPLY=false` (detection works; application gated). Not an implementation defect for this order. |
| Payments warning | Separate external Google Play payments-account issue — **no evidence** it caused push 403 or refund clawback skip |
| Exact next action | Deploy nginx devices allowlist → device retest VC 230 · **PM authorize** scoped recover for GPA.3329 only · keep persistent apply/purchasing/credit **OFF** |

### Controlled recovery (GPA.3329) — automated service path (awaiting apply approval)

Use `run_google_play_reconcile_once.py --order-id …` (see **PLAN — Automated order-scoped** above). Do **not** re-run the manual `run_google_play_recover_order.py` path for this order. Expect wallet **999397→999347** if no intervening activity; post dry-run `would_recover=0`.

## LIVE — PR #534 merge + scoped refund recover + AAB VC 230 (2026-11-27 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#534** **MERGED** · tip **`0b197880`** · no GitHub Actions checks on repo (mergeable clean; local pytest + vitest green) |
| BE | `/opt/fashionrise/src` @ **`0b197880`** · API + `ai-worker@{1..3}` restarted · gates unchanged |
| FE | `/var/www/fashionrise/releases/0b197880-push-refund-diag` · `/version.json` → **`0b197880`** · diagnostics strings present |
| AAB | Codemagic **`fashionrise-android-play-internal`** build **`6b09777488816b2b9071db30`** (index **62**) · **versionCode=230** · versionName **1.0** · commit **`0b197880`** · packaged `version.json` **`0b197880`** · offset **130** |
| AAB artifact (Codemagic) | UI `https://codemagic.io/app/6af02a273091aee27fc6ea0d/build/6b09777488816b2b9071db30` · API artifact `https://api.codemagic.io/artifacts/e40aa2b5-413f-4c83-b94d-b620244d3ed1/c8dcb08c-1426-4214-b3d0-2cf6013c7e6d/app-release.aab` (requires Codemagic auth) |
| AAB on VPS (operator path) | `/var/www/fashionrise/artifacts/android/FashionRise-0b197880-vc230-internal.aab` (not publicly routed by nginx SPA; scp/rsync for testers) |
| Refund recover | Order **`GPA.3393-4815-4520-53687`** · dry-run `recover_full` would **50** · process-local `APPLY_ORDER_ID` apply · recovered **50** · post dry-run `already_recovered` / would **0** · wallet **999397→999347** · purchase status **refunded** · clawed **50** · audit `orders_reconcile` **applied** |
| Persistent gates | purchasing **false** · credit **false** · `IAP_GOOGLE_FINANCIAL_RECONCILE_APPLY` **false** (never enabled) · scoped env cleared after script |
| RTDN gap | Pub/Sub healthy (test + `one_time_purchased` **200**). Refund at 11:42:52Z produced **no** cancel/void POST — Google did not deliver RTDN for this Sandbox refund+revoke. Reconcile remains the fallback (used here). |
| Push | **OPEN** — install VC **230** → Settings toggle → use stage-aware notice · success only when token + POST devices + DB row + toggle survives restart + real push received |
| Exact next action | Device install VC 230 · capture failing stage if still broken · do **not** enable persistent financial apply / purchasing / credit |

## QA — Push registration + refund recovery (2026-11-27 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Installed Android target (pre-fix) | Internal AAB **VC 219** (`6b09658ff0062a24ddbc607f`) — FirebaseInitProvider + `google_app_id` `1:873511357568:android:a03620834a029aa950aa65` + FCM plugin present; R8 keeps Firebase |
| BE / FE tip (pre-fix) | **`d9b6e8b9`** · capability `android_enabled:true` · `NATIVE_PUSH_ANDROID_ENABLED=true` |
| Push failing stage | **FCM token acquisition** — zero `POST /push/native/devices` · `native_push_devices=0` · Settings shows `registration_failed` after permission+capability succeed |
| Push not caused by | Feature flag off · missing google-services in AAB · backend confirm regression · separate auto vs manual path (both share `syncNativePushAfterAuth`) |
| Push fix shipped | Stage-aware diagnostics + actionable Settings/Runway errors + safe logs (token fingerprint only) + one FCM register retry · **VC 230 AAB** · **not declared fixed until real-device validation** |
| Refund order | `GPA.3393-4815-4520-53687` · PeriShilat · `stars_50` · Sandbox |
| Play authority | `orders.get` **REFUNDED** + full refund 19.9 ILS · `products.get` purchaseState **canceled** · identity match |
| RTDN | Only `one_time_purchased` (unmatched race) — **no** cancel/void RTDN for this refund |
| Recovery (authorized) | Scoped process-local apply · clawed **50** · balance **999347** · exactly-once proven |
| Gates (unchanged) | purchasing **false** · credit **false** · reconcile apply **false** · native Android push **true** |

## LIVE — PR #532 Google Play reconcile + auto FCM (2026-11-27 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#532** **MERGED** · merge tip **`d9b6e8b9`** |
| Pre-merge fix | Session-level cluster lock on dedicated connection (survives `db.commit()`) · `skipped_backoff` does **not** reset failure backoff |
| BE | `/opt/fashionrise/src` @ **`d9b6e8b9`** · Alembic **047** · API + `ai-worker@{1..3}` restarted |
| FE | `/var/www/fashionrise/releases/d9b6e8b9-android-push-fcm` · `/version.json` → **`d9b6e8b9`** |
| Prod dry-run | `run_google_play_reconcile_once.py` → **success** · `dry_run=true` · `scanned=1` · `stars_would_recover=0` · `stars_recovered=0` · **zero unexpected recoveries** |
| Gates | `IAP_GOOGLE_PURCHASING_ENABLED=false` · `CREDIT=false` · `IAP_GOOGLE_FINANCIAL_RECONCILE_APPLY=false` |
| AAB | Codemagic **`fashionrise-android-play-internal`** on **`main`** · build **`6b09658ff0062a24ddbc607f`** · `ANDROID_VERSION_CODE_OFFSET=120` (stamp > prior VC **167**) · Alpha / 15 testers / R8 / signing preserved |
| Exact next action | When AAB finishes → upload Internal / sideload for Yaniv FCM auto-register · keep apply **OFF** |

## FIX — PR #532 PM review corrections A–E (2026-11-27 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#532** · `cursor/web-android-push-refund-unlimited-77c6` → merged |
| A — Scheduling | Hourly cluster tick — **session-level** advisory lock on dedicated connection + last-run + backoff · fair cursor · apply **false** |
| B — Admin | Persisted runs/findings (Alembic **047**) — no live Play on page load · Sandbox vs Production |
| C — Financial | Authoritative full refund + identity match · re-check at apply · failed rows retryable · legacy path gated · actual Stars after lock |
| D — Native push | Auto FCM when OS granted + not opted out · backend-confirmed enabled state |
| E — Ship | Merged · deployed · AAB building from merged tip |

## FIX — Google Play financial reconcile + Android push/unlimited (2026-11-27 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Refund semantics (Google) | Refund-only **without revoke** may emit neither RTDN nor Voided Purchases — **not** assumed Pub/Sub failure ([voided-purchases](https://developers.google.com/android-publisher/voided-purchases), [orders](https://developers.google.com/android-publisher/api-ref/rest/v3/orders)) |
| Authority | `orders.get` = financial state · `products.get` = entitlement · clawback only when **authoritative full refund** + canceled/404 entitlement + identity match |
| Owner order `GPA.3369-0332-8762-49726` | `orders.get` → **`REFUNDED`** + full `refundEvent` (10:18:03Z, OTHER, 19.9 ILS) · entitlement **canceled** · ledger already `refunded` / clawed **50** / wallet **999347** |
| Dry-run (read-only) | Decision **`already_recovered`** · `stars_would_recover=0` · apply flag **OFF** · no further wallet mutation |
| Hypothetical pre-recovery | Would classify **`recover_full`** (full refund + canceled entitlement) |
| Duplicate safety | Clawback engine + durable message ids — outstanding=0 blocks second deduct; unit test covers RTDN after orders reconcile |
| Yaniv `GPA.3387-…` | `orders.get` **`PROCESSED`** · entitlement purchased · dry-run **`ok`** (successful buy; Play Points overlay unrelated) · unlimited shop blocks new buys |
| Native push | Auto-register when OS granted + not opted out · backend confirmation required · Web Push / iOS / logout isolation preserved |
| Admin | Persisted reconcile snapshot on overview + `GET /admin/iap/google/reconcile` (dry-run only) |
| Periodic | **Hourly** cluster worker (not every AI tick); **mutations require** `IAP_GOOGLE_FINANCIAL_RECONCILE_APPLY=true` (currently **false**) |
| Revenue | Sandbox still excluded from Production revenue |
| Gates / Alpha | Public purchasing/credit **OFF** · Alpha 114 + 15 testers untouched · iOS purchasing unchanged |
| Exact next action | Keep apply **OFF** until PM authorizes · ship FE + BE from #532 · AAB only after client push final |

## FIX — Android native edge-to-edge UI regression (VC >145) (2026-11-27 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Symptom | Device VC **145**: native ActionBar/title + distorted icon, large top gap, white system bars, clipped viewport |
| Cause | PR **#526** `EdgeToEdge.enable` + padding `android.R.id.content` with systemBars **double-applied** insets (Capacitor StatusBar overlay + CSS `safe-area-inset-*` already apply once) |
| Fix | Revert `MainActivity` to empty `BridgeActivity`; restore Alpha `styles.xml`; `postSplashScreenTheme` → `AppTheme.NoActionBar`; **keep R8** minify/shrink |
| Preserve | FCM, Play Billing, RTDN, deep links, signing · Alpha closed **114** + 15 testers untouched |
| Gates | `PURCHASING=false` · `CREDIT=false` · license testers only |
| AAB | Codemagic Internal `ANDROID_VERSION_CODE_OFFSET=60` (must exceed **145**) |
| Exact next action | Merge fix → Internal AAB → install · confirm chrome matches Alpha · then sandbox buy/refund |

## LIVE — Android RTDN (API) + billing verify (gates OFF)

| Field | Value |
| --- | --- |
| Tip | `f7f2fb2c` (#526+#527) · RTDN OIDC live · test notification `applied` |
| Gates | `IAP_GOOGLE_PURCHASING_ENABLED=false` · `CREDIT=false` |
| Play SA / FCM | verification_configured · FCM auth OK |

## LIVE — Android App Links + Play Billing verify (gates OFF)

| Field | Value |
| --- | --- |
| Assetlinks | Play App Signing SHA-256 live (apex + www) |
| Play SA | `/var/lib/fashionrise/secrets/google-play-sa.json` · products ACTIVE |
| Gates | `IAP_GOOGLE_PURCHASING_ENABLED=false` · `CREDIT=false` |

## LIVE — Android FCM (API + Codemagic inject ready)

| Field | Value |
| --- | --- |
| Status | **LIVE (API)** + Codemagic `ANDROID_GOOGLE_SERVICES_JSON` in `fashionrise_native` |
| Capability | `android_enabled: true` · project `fashionrise-e2f01` |
| Merged | PR **#523** / docs **#524** |

## LIVE — Real AI financial reporting activated (2026-11-27 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Status | **LIVE** — provider sync **ON**; Admin AI & Costs / Revenue show actual OpenAI + FASHN balance |
| Activation PR | **#520** · `cursor/web-ai-financial-activate-77c6` (cluster advisory lock + one-shot sync script) |
| Schema PR | **#512** · Alembic **045** (already applied) |
| BE tip | **`b3c8a35f`** @ `/opt/fashionrise/src` · `APP_REVISION` stamped · API + `ai-worker@{1..3}` restarted |
| Project | `proj_KLM1MVrEHCZcpqKwLRZejesm` via `OPENAI_BILLING_PROJECT_ID` |
| Credentials | `OPENAI_ADMIN_API_KEY` (Costs API only; ≠ generation key) · existing `FASHN_API_KEY` reused |
| Flags | `OPENAI_COST_SYNC_ENABLED=true` · `OPENAI_COST_SYNC_LOOKBACK_DAYS=180` · `FASHN_CREDIT_SYNC_ENABLED=true` · `FASHN_OPERATOR_CREDIT_USD=0.075` · `FASHN_LOW_CREDITS_THRESHOLD=50` · `AI_COST_SYNC_INTERVAL_SECONDS=3600` |
| Cluster sync | Postgres advisory lock + DB interval — **one** hourly cycle across all three AI workers (not per-worker) |
| Initial sync | OpenAI **success** · **899** daily line rows · FASHN **success** · **1** credit snapshot |
| OpenAI project total (≤180d actual) | **$49.59552137** |
| OpenAI this month (Nov 2026 UTC) | **$24.78105136** |
| OpenAI today (UTC) | **$0.00** (Costs API lag / incomplete day — not treated as zero spend forever) |
| OpenAI history span | 180 distinct days · `2026-05-31` → `2026-11-26` UTC buckets |
| FASHN remaining credits | **870** on-demand (subscription **0**) · snapshot est. value **$65.25** at $0.075/credit |
| FASHN ledger consumption | **10** actual credits · estimated **$0.75** (not cash invoice) |
| Recorded ops | `ai_provider_operations`: OpenAI **15** · FASHN **4** · `fashn_prediction_costs` rows **4** |
| FASHN cash invoices | **unavailable** (no public invoice API) — use `operator_expense_records` / `fashn_invoice` when verified |
| Store net proceeds | **unavailable** (Apple/Google not imported) |
| Safety | No paid AI generations for activation · generation key unchanged · secrets not committed · no provider pricing/auto-top-up changes |
| Exact next action | Hard-refresh `/admin` → AI & Costs / Revenue. Optional: enter verified FASHN invoice rows when available. |

### Credential setup (AI financial sync) — completed in prod

Do **not** paste secrets into chat, commits, or Admin API responses.

1. **OpenAI Admin key (Costs API only)** — set as `OPENAI_ADMIN_API_KEY`; project id `OPENAI_BILLING_PROJECT_ID`; generation traffic stays on `OPENAI_API_KEY`.
2. **FASHN credits** — existing `FASHN_API_KEY`; operator rate `FASHN_OPERATOR_CREDIT_USD=0.075`; low-credit alert threshold 50.
3. **Sync** — enabled with hourly central tick; one-shot: `python scripts/run_ai_cost_sync_once.py` from `/opt/fashionrise/src/backend`.
4. **Still unavailable without invoices** — FASHN actual cash; Apple/Google net proceeds.

## LIVE — Stable Admin mobile UX (sticky + Customers toolbar) (2026-11-26 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Status | **LIVE** — sticky filters fixed + compact Customers search (no giant input) |
| PR | **#514** · branch `cursor/admin-overview-sticky-fix-77c6` (includes cherry-picks of #509+#511 UX) |
| Supersedes open | #509 (sticky), #511 (Customers toolbar) — same UX onto `main` tip |
| Deployed FE SHA | later tips superseded; see share-caption / classification deploys above this section historically |
| BE | Sync now **ON** — see **LIVE — Real AI financial reporting** |
| Fixes | Slim sticky title; mobile Audience/Range selects; Customers search height capped at 44px; labeled Classification/Sort |

## ARCHIVE — Admin OpenAI + FASHN AI financial intelligence (migration 045) — implemented then activated

| Field | Value |
| --- | --- |
| Status | **Activated** — see LIVE section above (was fail-closed OFF until 2026-11-27) |
| Branch | `cursor/admin-ai-financial-intel-77c6` |
| Alembic | **045** revises **044** — `provider_pricing_versions`, `fashn_prediction_costs`, `ai_provider_operations`, `openai_cost_daily`, `fashn_credit_snapshots`, `operator_expense_records`, `provider_sync_runs` |
| OpenAI | `GET /v1/organization/costs` sync client; project vs org-unattributed separation; idempotent daily upsert |
| FASHN | `GET /v1/credits` balance snapshots; `x-fashn-credits-used` ledger (idempotent per prediction); missing header → **unavailable** (not zero) |
| Admin UI | Revenue → income vs expenses (operating mode); AI & Costs → actual vs estimated provider cards, by feature/classification, daily OpenAI trend when synced |
| Sync flags (default in code) | still default `false` in repo Settings — **production overrides to true** |
| Safety | No paid AI generations in tests; admin key never used for image generation; secrets redacted from sync errors; no auto top-up |

### Credential setup (AI financial sync)

**Completed in production 2026-11-27** — see LIVE section above. Repo Settings still default sync flags to `false`; production `.env` overrides. Never paste secrets into chat, commits, or Admin API responses.

### Admin classification UX (same tip)

- Proposed classification select now forces readable ink color (Android blank-select fix) and shows **Selected: …** under the control.  
- Submit stays visually disabled until reason (≥3 chars) + confirm; failures render inside the customer drawer.

## LIVE — Admin 2.0 + ADD-ONLY Stars grants joint deploy (#503+#504) (2026-11-25/26 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Status | **LIVE** — analytics Admin 2.0 + grant ledger schema + nginx allowlist. **Stars grants NOT operational** (financial allowlist empty) |
| Approved tip | **`78771a0b`** (`78771a0b3e86dce4999f26fa014334fdc1197929`) — #503 `05e93b26` + #504 `6abc0d10` + docs tip #507 only |
| Deployed FE SHA | **`78771a0b`** |
| Deployed BE SHA | **`78771a0b`** (`/opt/fashionrise/src` detached HEAD; `backend/REVISION`) |
| FE release | `/var/www/fashionrise/releases/78771a0b-admin20-503-504` · symlink `current` |
| Previous FE | `/var/www/fashionrise/releases/e0ee7bed-web-stars-restriction` (**preserved**) |
| Public `/version.json` | `{"app":"78771a0b","sha":"78771a0b","builtAt":"2026-11-25T22:17:29.622Z"}` |
| Alembic | **042 → 043 → 044** applied; head **`044`** |
| Migration effects | All **69** accounts remain **`UNCLASSIFIED`**; **0** classification events; **0** grant ledger rows; wallet checksum **`69\|3000509`** unchanged vs pre-migrate |
| DB backup | `/var/backups/fashionrise/admin20-503-504-preserve-20261125T221345Z/fashionrise_beta.dump` · **211 MB** · `pg_restore -l` **425** TOC lines · pre checksum `users-stars-checksum-pre.txt` |
| Preserve bundle | Same dir — nginx sites-available copy, prior BE tree tarball, `.env` (root-only), `ROLLBACK.sh`, FE prior path |
| Nginx | Admin allowlist expanded (overview, reports, metrics dictionary, customers, customer detail, classification + dry-run + options, grants config/history, per-user grants, idempotency). **Deny fallback is plain prefix** `location /api/v1/admin/ { return 403; }` (**not** `^~`). Regex locations **quoted** so `{36}` quantifiers parse. Authorization forwarded. Methods limited per route. |
| Cloudflare | Origin pull (AOP) unchanged; edge probes: allowlisted admin paths → **401** unauth; unknown `/api/v1/admin/*` → **403**; no unrestricted admin prefix. No CF WAF rule changes required for this allowlist. |
| Health | `fashionrise-api` + `fashionrise-ai-worker@{1..3}` **active**; `/health` **ok**; Alembic current **044** |
| Financial auth | **`ADMIN_STARS_GRANT_ACTOR_IDS` unset/empty** — fail-closed. Admin JWT grant POST → **403** Financial admin required. Ordinary customer → **403** Admin access required. Unauth → **401**. |
| Admin API smoke (minted short-lived `is_admin` JWT; no browser session UI) | Overview `customers`/`all` **200** (unavailable markers present); customers `customers` **0** items (all unclassified); customers `all` **69**; pagination **200**; detail **200** UNCLASSIFIED; reports/dictionary/options/dry-run/grants config+history **200**; dry-run suggestions only (**0** events written) |
| Browser authenticated Admin UI | **Not exercised** in this run (no interactive operator session). API verification above stands in for read paths. |
| Deployment-induced wallet mutations | **0** |
| Administrative grants created | **0** |
| Existing app smoke | Gallery **200**; auth/me **401**; auth/stars **401**; IAP apple status **200**; push capability/vapid **200**; web Stars copy still “Stars can only” + App Store/Play; native configs **unchanged** |
| Vite gates preserved | Registration UI **false**; Magic/Front-Back/Dual Magic **true**; croquis notice SHA256 match prior tip; SW safety **ok** |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/e0ee7bed-web-stars-restriction /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Rollback BE (app only; keep Alembic **044**) | `tar -C /opt/fashionrise/src -xzf /var/backups/fashionrise/admin20-503-504-preserve-20261125T221345Z/backend-src-working-tree.tgz && systemctl restart fashionrise-api fashionrise-ai-worker@{1..3}` |
| Rollback nginx | `cp -a /var/backups/fashionrise/admin20-503-504-preserve-20261125T221345Z/nginx-sites-available.fashionrise.app.conf /etc/nginx/sites-available/fashionrise.app && nginx -t && systemctl reload nginx` |
| Do **not** | Auto-downgrade **044**; restore DB dump over newer customer writes without separate recovery authorization; set `ADMIN_STARS_GRANT_ACTOR_IDS` or perform live grants without new PM OK |
| Known limitations | Stars Grants UI visible to admins but mutations fail-closed; all accounts still UNCLASSIFIED until operators classify; no interactive browser Admin UI session in this deploy; pre-deploy BE tree had local uncommitted drift on `f34bd487` branch — replaced by clean `78771a0b` |
| Exact next action | **STOP.** Separate authorization required to (1) set `ADMIN_STARS_GRANT_ACTOR_IDS` owner UUIDs and (2) run a controlled live grant validation. Do not classify production accounts or grant Stars until then. |

## MERGED — Admin ADD-ONLY Stars grants (PR #504) (2026-11-25 Asia/Jerusalem) — DEPLOYED (see LIVE above)

| Field | Value |
| --- | --- |
| Status | **MERGED + DEPLOYED** with #503 — financial mutations remain fail-closed |
| Merged SHA | **`6abc0d10`** |
| Merged at | 2026-11-26 00:01 Asia/Jerusalem (`2026-11-25T22:01:10Z`) |
| Prior #503 merge | **`05e93b26`** |
| Production tip | **`78771a0b`** · Alembic **044** |
| Design | Positive-only ADD; uncertain-retry preserves key; authoritative current wallet; read-only reconcile; FinancialAdminUser UUID allowlist |
| Exact next action | See **LIVE — Admin 2.0** section — grants not enabled until financial UUID allowlist authorized |

## MERGED — FashionRise Admin 2.0 foundation (PR #503) (2026-11-25 Asia/Jerusalem) — DEPLOYED (see LIVE above)

| Field | Value |
| --- | --- |
| Status | **MERGED + DEPLOYED** with #504 |
| Merged SHA | **`05e93b26`** |
| Merged at | 2026-11-25 23:55 Asia/Jerusalem (`2026-11-25T21:55:16Z`) |
| Design doc | [`docs/ADMIN-2.0-BUSINESS-INTELLIGENCE.md`](./ADMIN-2.0-BUSINESS-INTELLIGENCE.md) |
| Production tip | **`78771a0b`** · Alembic **043**+**044** |
| Exact next action | See **LIVE — Admin 2.0** section |

## CLOSED — Web-only Stars purchase restriction (2026-11-25 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Status | **CLOSED** — FE tip live + authenticated prod browser verification + docs tip merged |
| Product decision | Browser/PWA must **not** offer Stars checkout; purchases only via native mobile stores |
| Implementation | `StarsShopModal` web branch → **Get more Stars** panel; Capacitor `isNativeShell` / `isNativeIosStarsShop` / `isNativeAndroidShell` isolation |
| Unrecognized native | Capacitor native shell that is neither iOS nor Android → balance-only safe UI (**no** web store promo, **no** payment) |
| App Store URL | Verified `https://apps.apple.com/app/id6832116469` (ASC Apple ID `6832116469`); Open link `aria-label` descriptive |
| Google Play | **Coming soon** (closed testing — no public listing link) |
| Native iOS | Unchanged StoreKit / Capgo path (`stars_50` / `stars_150` / `stars_500`); disabled gates respected |
| Native Android | Unchanged catalog preview; Play Billing **not** added |
| Payment gates | **Unchanged** — no production IAP / checkout env flips |
| Baseline test compare | `d3bdb570` vs PR: **0 newly introduced deterministic failures**; Techpack PDF validity desktop case is **flaky** on both revisions |
| Focused Stars/IAP | **25 passed** (Capacitor-mocked platform helpers) |
| Build / SW / Vite flags | Production build + SW safety + prod Vite asserts **ok** |
| Feature merge | [#500](https://github.com/perielad2-netizen/FashionRise/pull/500) → `main` @ **`31e0edc3`** (impl `cb4bf659`) |
| Tip SHA | **`e0ee7bed`** (`e0ee7bed6c72164c370bc4db454148d56d1e5c33`) — #500 + status tip #501 only; no unrelated product commits |
| Production release dir | `/var/www/fashionrise/releases/e0ee7bed-web-stars-restriction` |
| Previous FE release | `/var/www/fashionrise/releases/f8d73dc9-ios-profile-kbd` (`f8d73dc9`) |
| Public `/version.json` | `{"app":"e0ee7bed","sha":"e0ee7bed","builtAt":"2026-11-25T19:52:32.189Z"}` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/f8d73dc9-ios-profile-kbd /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Vite / feature flags | Preserved tip allowlist: `REGISTRATION=false`, Magic/Front-Back/Dual Magic **on**, Croquis notices SHA256 match tip `f8d73dc9`; assert-prod-vite-flags **pass** |
| Visual checkpoint | Early dark captures = mid-animation (`starsFade` 280ms / `starsSheet` 420ms). Post-animation desktop 1280×800 / tablet 768×1024 / mobile 390×844: backdrop+modal computed opacity **1**; balance, Get more Stars, Apple **Open**, Google Play **Coming soon** readable; no overflow. **No app code change** (timing-only). Artifacts: `stars-shop-{desktop,tablet,mobile}-postanim.png` |
| Public smoke | Home/login/register **200**; title `FashionRise · App e0ee7bed`; tip assets `index-C0oqSWFS.js` + SW precache; App Store **301→200**; loopback API health/ready **ok**; **0** new console errors |
| Authenticated prod browser | Authorized owner account: login → Studio → Stars Shop (balance **∞ unlimited**, Get more Stars, App Store `id6832116469`, Google Play **Coming soon**, **no** cart/checkout) → My Stars & Billing (web purchase message) → close → Studio resumed. **No** purchases, Stars spend, or paid AI. Artifacts: `prod-auth-stars-shop.png`, `prod-auth-billing.png`, `prod-auth-studio-resumed.png` |
| Backend | **Unchanged** — no API/worker restart; `fashionrise-api` ActiveEnter `2026-11-24 14:11:15 UTC`; BE tree tip still `f34bd48` |
| Native apps | **Unchanged** — no Codemagic / ASC / Play submit |
| Native rebuild | **Not required** for this browser-only FE tip; future native builds must retain platform branches |
| Platform isolation | Web → Get more Stars + store links; iOS → StoreKit; Android → catalog / Coming soon billing; unrecognized native → balance-only |
| Pending Android | Native push + Google Play Billing remain separate future tasks |
| Docs tip | [#502](https://github.com/perielad2-netizen/FashionRise/pull/502) |
| Exact next action | **STOP** — milestone CLOSED. Next product work = Android native push / Play Billing when PM authorizes (separate PRs). |

## LIVE — iOS profile card + keyboard chat (2026-11-24 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Symptom | TF: designer profile clipped to empty banner; chat/comment composer under soft keyboard (iOS only) |
| Fix | Profile panel `flex: 0 0 auto` (no nested scrollport); native iOS Capacitor keyboard height → `--fr-visible-height` |
| Merged | [#498](https://github.com/perielad2-netizen/FashionRise/pull/498) → `main` @ **`f8d73dc9`** / merge **`41f097b2`** |
| Tip | FE `/var/www/fashionrise/releases/f8d73dc9-ios-profile-kbd` · `/version.json` → **`f8d73dc9`** |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/10b10cc2-friends-circle-best /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| TestFlight | Needs new Codemagic **FashionRise iOS** IPA on `main` (Capacitor freezes `dist/` at build) — Xcode **26.5** |

## LIVE — Friends circle designer cards (2026-11-24 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Change | Friends circle: **no self** · **one best look per friend** (likes→rating→recency) · designer-card UI |
| Tip | BE `gallery_service.py` on `/opt/fashionrise/src/backend` · FE `/var/www/fashionrise/releases/10b10cc2-friends-circle-best` · `/version.json` → **`10b10cc2`** |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/bc7f350f-immersive-tools-grid /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Rollback BE | restore `gallery_service.py.bak.pre-circle-best` · `systemctl restart fashionrise-api` |

## LIVE — Immersive Freeform tools grid (2026-11-24 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Change | Equal-cell tools dock (8 tools + Min + Exit) — **no clip / no scroll** (Mobbin Freeform/Notes) |
| Tip | FE `/var/www/fashionrise/releases/bc7f350f-immersive-tools-grid` · `/version.json` → **`bc7f350f`** |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/51879af6-immersive-compact-bar /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## LIVE — Immersive compact sketch + view (2026-11-24 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Change | Min/Exit on sketch tools row; view = zoom + icon-only fit (**no scroll**) |
| Tip | FE `/var/www/fashionrise/releases/51879af6-immersive-compact-bar` · `/version.json` → **`51879af6`** |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/ec783b78-immersive-view-nowrap /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## LIVE — Immersive view strip nowrap (2026-11-24 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Change | Zoom + Page/Width/100%/Center + Min/Exit forced onto **one** nowrap strip (no under-fit wrapping) |
| Merged | [#496](https://github.com/perielad2-netizen/FashionRise/pull/496) → `main` @ **`ec783b78`** |
| Tip | FE `/var/www/fashionrise/releases/ec783b78-immersive-view-nowrap` · `/version.json` → **`ec783b78`** |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/3c5f3f65-immersive-view-row /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## LIVE — Immersive zoom/fit + Min/Exit one row (2026-11-24 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Change | Zoom + Fit chips + Min/Exit share one view dock; tools row is drawing-only |
| Merged | [#495](https://github.com/perielad2-netizen/FashionRise/pull/495) → `main` @ **`3c5f3f65`** |
| Tip | FE `/var/www/fashionrise/releases/3c5f3f65-immersive-view-row` · `/version.json` → **`3c5f3f65`** |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/b187d9be-immersive-toolbar-color /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## LIVE — Immersive full-canvas color + Mobbin toolbar (2026-11-24 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Symptom | Full-page: Choose any color / brush color untappable; zoom/Center/Materials/Save looked like bare text |
| Root cause | Color picker portaled to `document.body` outside native Fullscreen host |
| Fix | `useModalPortalRoot()` → fullscreen element; ImmersiveToolbar view/action chip docks |
| Merged | [#494](https://github.com/perielad2-netizen/FashionRise/pull/494) → `main` @ **`b187d9be`** |
| Tip | FE `/var/www/fashionrise/releases/b187d9be-immersive-toolbar-color` · `/version.json` → **`b187d9be`** |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/1637cf0b-social-preserve-kbd /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## LIVE — Social preserve + keyboard first-tap (2026-11-24 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Merged | [#493](https://github.com/perielad2-netizen/FashionRise/pull/493) into `main` + keyboard first-tap (`d9d692ac`) |
| Social | Soft-unpublish (`visibility=private`) keeps likes/comments/ratings; look detail **My Looks** back; Bio label + tier **Top designer** (not ICON) |
| Keyboard | Shared `installKeyboardSafeActionGuards()` — first tap on Post/Send/Save while keyboard open submits |
| Tip | BE soft-unpublish on API host · FE `/var/www/fashionrise/releases/1637cf0b-social-preserve-kbd` · `/version.json` → **`1637cf0b`** |
| SHA | **`1637cf0b`** on `main` |

## LIVE — Create Model photo preview card (2026-11-23 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Symptom | Create Model preview looked like a phone and overlapped Change photo |
| Root cause | Selected file was often a Try On Person **screenshot**; preview `<img>` lived inside a `<button>` — Android WebView does not reliably honor `overflow:hidden` on buttons |
| Fix | Mobbin-style clipped **DIV** portrait card (`aspect-ratio 3/4`) + separate Change photo; copy steers users to camera photos not screenshots |
| Tip | FE `/var/www/fashionrise/releases/de5b5ac-create-model-photo-card` · `/version.json` → `de5b5ac` |

## LIVE — Create Model unify + Try On / My Looks mobile (2026-11-23 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Symptom | Two Create Model entry points felt inconsistent; upload preview overlapped Change photo; Try On compare labels ambiguous; My Looks detail cramped on Android |
| Root cause | Both entries already shared one wizard — perceived moderation gaps were provider/photo variance, not dual pipelines. Preview `max-height` exceeded `.photoHit` without `overflow: hidden`. My Looks / Create Model fixed dialogs could be trapped by screen transforms. Try On compare cycle labels described next action poorly. |
| Fix | Canonical `@/shell/createModel` barrel for both entry points; contained photo frame; body scroll lock + Escape; My Looks detail **portaled** + safe-area; clearer Try On compare labels + scrollable side-by-side; sunburst prompt **v5** (leg colors ≠ skin tone) |
| Tip | BE `/opt/fashionrise/src` @ **`1e894f3`** · FE `/var/www/fashionrise/releases/1e894f3-create-model-unify-mobile` · `/version.json` → `1e894f3` |
| Safety | Same personal-croquis API + provider moderation for both entries; blocked attempts not charged; no moderation bypass |
| Native | Web/PWA assets sufficient for browser + Capacitor WebView after FE deploy; no native package rebuild required for these UI fixes |

## LIVE — Create Model upload 422 + Android modal portal (2026-11-23 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Symptom | Create Model → **Personal croquis upload failed** (Android native + web entry points) |
| Root cause | `POST /api/v1/personal-croquis/photos` → **422** — BE required Form `sex` after male/female work; Capacitor Android build still omits `sex` (`Origin: https://localhost/`) |
| Logs | 2026-11-23 **11:20:36 / 11:20:47 / 11:27:35 UTC** (≈13:20–13:27 IST) — adults/storage/upload consent **200**, photos **422** |
| Fix | `sex` Form optional again (Try On still requires via picker/PATCH); clearer upload error mapping; Create Model dialog **portaled to `document.body`** (My Models `modelsRise` transform trapped `position:fixed`) |
| Tip | BE `/opt/fashionrise/src` @ **`f071385f`** · FE `/var/www/fashionrise/releases/f071385f-create-model-upload-hotfix` · `/version.json` → `f071385f` |
| Native | Installed Android APK upload works again without `sex`; sex picker UI needs a later store rebuild. Web/PWA gets portal + errors now. |
| PR | [#491](https://github.com/perielad2-netizen/FashionRise/pull/491) |
| Backup | BE `/root/backups/create-model-hotfix-*` · FE previous current pointer under `/root/backups/fe-current-before-f071385f-*` |

## LIVE — Share design approve before My Designs (2026-11-22 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Feature | Share sends a **pending invite**; recipient Accept/Decline in My Designs → Waiting for you. Copy + fabric/model grants only on Accept |
| API | `POST …/designs/{id}/share` · `GET …/designs/shares/incoming` · `POST …/shares/{id}/accept` · `POST …/shares/{id}/reject` |
| Tables | Alembic **039** + **040** (`status`, `source_title`, `responded_at` on `design_share_transfers`) |
| UX | Share dialog: “invite to approve”; inbox Accept/Decline on My Designs |
| Loop | After accept: Open → edit → Magic → publish → Share back (each send needs approval again) |
| Tip | BE `/opt/fashionrise/src` @ **`2f77f667`** (alembic **040**) · FE `/var/www/fashionrise/releases/2f77f667-share-copy-delete` · `/version.json` → `2f77f667` |
| Delete copy | Recipient can delete their shared copy via My Designs trash; sender original untouched (fixed `envelope: true` block) |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/61fb0ceb-design-share-approve /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| PR | [#482](https://github.com/perielad2-netizen/FashionRise/pull/482) |

## LIVE — Create Model nginx consent/upload allowlist (2026-11-22 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Symptom | Create Model → **Unable to reach FashionRise. Check that the API is running.** |
| Root cause | `OPTIONS/POST /api/v1/personal-croquis/consent/upload` missing from nginx allowlist → **403** (CORS preflight fails; UI maps to “API not running”) |
| Fix | Live nginx: exact `location = …/consent/upload` + `…/{uuid}/publish`; docs `PROPOSED-NGINX-PERSONAL-CROQUIS-ALLOWLIST.md` |
| Verify | `OPTIONS …/consent/upload` with `Origin: https://localhost` → **200** |
| FE/BE deploy | **Not required** — edge-only; retry Upload & Generate on Android |
| Backup | `/root/nginx-fashionrise.app.bak-consent-upload-*` on VPS |

## LIVE — Model B Fitting Room for everyone (2026-11-21 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Verdict | Owner floral + pink heels test **approved** → Model B rolled out to **all users** |
| Merge | [#477](https://github.com/perielad2-netizen/FashionRise/pull/477) **MERGED** `2b737170` |
| FE tip | `/var/www/fashionrise/releases/695ca0dc-model-b-ga` · `/version.json` → `695ca0dc` |
| BE tip | `/opt/fashionrise/src` @ **`2b73717`** |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/1f104378-identity-keyboard /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Behavior | When `FITTING_ROOM_LOOK_MODEL_B_SUNBURST_ENABLED=true` and allowlist **empty**, Model B is the **default** single-look Fitting Room path (no checkbox; prefer flag not required) |
| Optional restrict | Non-empty allowlist still limits to listed users (ops kill-switch) |
| Prod flags | `ENABLED=true` · allowlist **empty** · `IDENTITY_LOCK=false` · `MODEL_COMPARE_LIVE_HTTP=false` |
| UX | Existing upload / design / consent / Stars / results unchanged; experiment checkbox removed |
| Exact next action | Owner tests Fitting Room on **iOS + Android**; watch Stars + heels/dress fidelity |


## Deployed — Fitting Room Model B sunburst path (flags OFF) · PR #474 (2026-11-21 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Merge SHA | **`a0a13d623363f8319f0688ba84ab3e5532bda1da`** (#474) · docs order: #473 (Stage 2) then #474 |
| Deployed SHA | **`1be3d2a0aad28f7412b5428498cf9f144a095196`** tip (`a0a13d62` #474 + docs #475) on `/opt/fashionrise/src` |
| Backup | `/root/fashionrise-backups/pr474-model-b-20261121T194227Z/` — prior BE `31af6ca6` + `.env` |
| Migration | Still **`038` (head)** — no new Alembic in #474 |
| Decision | **Model B — `gpt-image-2.6-sunburst`** preferred candidate; code path live but **disabled** for customers |
| Implementation | Shared helper + path `openai_model_b_sunburst_raw` + footwear prompt clause; FR job lifecycle / Stars / consent / idempotency unchanged |
| Effective flags | `FITTING_ROOM_LOOK_MODEL_B_SUNBURST_ENABLED=false` · allowlist **empty** · `IDENTITY_LOCK=false` · `MODEL_COMPARE_LIVE_HTTP=false` · Direct Edit V2 **true** · look model still **`chatgpt-image-latest`** |
| Verification | Local: Model B **8** + FR/compare regression **78** passed; ruff clean on new files; GitHub Actions **no workflows/checks** on this repo. Prod: API/workers **active**, `/health`+`/ready` ok, preflight **401** unauth, `look_model_b` defaults false, compare ledger still **1** op (`d6d6c075…`), **0** FR jobs / star payouts / IAP adj in deploy window, **no** paid OpenAI/FASHN log hits, FE has **no** `prefer_model_b_sunburst` |
| Not done (STOP) | Model B **not** enabled · allowlist empty · **no** owner real-image heel test · **no** customer rollout |
| Exact next action | **Separate authorize:** enable Model B for owner allowlist only, then **one** Fitting Room generation with original person + floral design — verify pink heels, dress, shoulders, face, pose, background before any public rollout. |

## Completed — Stage 2 one bounded live A/B/C compare · PR #470 / docs [#473](https://github.com/perielad2-netizen/FashionRise/pull/473) (2026-11-21 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Code SHA | **`31af6ca635166b499cbfe0029f89c69785ac77b9`** (no new code deploy) · Alembic **038** |
| Operation | **`d6d6c075-2ae1-4ab9-8a8a-3dab67524cd5`** · idempotency `e1341dbf-2d80-4b65-8ee0-dc89ca87edab` · owner **NoaPeri** |
| Inputs | Same person photo + same FashionRise look plate (Look · Nov 20, 2026 front / gallery `bcd7ca04…`) for all arms · consent `fitting-room-model-compare-v1` |
| Wall time | ~116.6 s total HTTP |
| Arm A | OpenAI **`chatgpt-image-latest`** · status **ok** · 46992 ms · est **6¢** · private `…/results/…/A` · 1024×1536 |
| Arm B | OpenAI **`gpt-image-2.6-sunburst`** · status **ok** · 26428 ms · est **6¢** · private `…/results/…/B` · 1024×1536 |
| Arm C | FASHN **`tryon-max`** quality 2k · status **ok** · 39505 ms · **4 credits ≈ 32¢** · private `…/results/…/C` · 1696×2528 |
| Budget | **1** op claimed · **3** provider calls dispatched · **0** retries · `authorization_exhausted=true` |
| Stars | **unchanged** (`stars_touched=false`; owner wallet still unlimited) |
| Storage | `private_fitting_compare/<owner>/<op>/arm_{A,B,C}.png` — not public StaticFiles; owner-auth GET only |
| Safety after | `LIVE_HTTP=false` again · `ENABLED=true` · allowlist NoaPeri · identity lock **false** · Direct Edit V2 **true** · paid path **armed=false** |
| Human review | **Model B preferred** for outfit fidelity (see Model B section above). Gray boots remained vs pink heels — prompt-only footwear clause in #474. **No second paid compare.** Identity lock remains **false**. |

## Validated — Owner-only model-compare preflight (LIVE_HTTP off) · PR #470 (2026-11-21 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Code SHA | **`31af6ca6`** · docs [#471](https://github.com/perielad2-netizen/FashionRise/pull/471)/[#472](https://github.com/perielad2-netizen/FashionRise/pull/472) merged (docs-only) |
| Preflight (before Stage 2) | Owner `enabled=true`, `live_http=false`, `armed=false`, `owner_allowlisted=true`, gates ready, ledger empty |
| Outcome | Superseded by Stage 2 section above (one paid op consumed; live HTTP re-disabled) |

## Deployed — Fitting Room model-compare infrastructure (fail-closed) · PR #470 (2026-11-21 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | [#470](https://github.com/perielad2-netizen/FashionRise/pull/470) merged → `main` @ **`81f015e7`** (approved head `58acb9e8`); docs tip then **`31af6ca6`** |
| Deployed SHA | **`31af6ca635166b499cbfe0029f89c69785ac77b9`** on `/opt/fashionrise/src` |
| Backup | `/root/fashionrise-backups/pr470-20261121T180009Z/` — `.env` + DB dump |
| Migration | **`037` → `038`** · ledger table created |
| Initial flags | Compare disabled / empty allowlist → later raised to owner preflight (section above) |

## Deployed — Fitting Room identity lock (face pixel composite) (2026-11-21 Asia/Jerusalem) — ROLLED BACK composite

| Field | Value |
| --- | --- |
| Branch | `cursor/web-fitting-identity-preserve-77c6` |
| Symptom | Direct-edit v2 (#468) kept garment quality but still changed the person’s face |
| Root cause | `chatgpt-image-latest` / `gpt-image-2.6-sunburst` have **no** `input_fidelity`; no clothing mask for those models. Prompt-only identity is insufficient — the model rewrites face pixels. |
| Fix | `look_identity_lock.py`: after `images.edit`, **composite original face/hair pixels** from the person photo (registered + feathered). Hard gate → `LOOK_IDENTITY_REJECTED` (no Stars, no paid fallthrough). |
| Flags | `FITTING_ROOM_LOOK_DIRECT_EDIT_V2_ENABLED` + `FITTING_ROOM_LOOK_IDENTITY_LOCK_ENABLED` |
| Path | `chatgpt_direct_edit_v2_identity` — person×2 + garment, prompt `fitting-room-identity-v1`, then face composite |
| Cost | Still **1** `images.edit` on success (composite is local) |
| Production state now | **Identity lock OFF** (`FITTING_ROOM_LOOK_IDENTITY_LOCK_ENABLED=false`); Direct Edit V2 remains **ON**. Composite path not used pending model compare. |

## Deployed — Fitting Room direct-edit v2 A/B (2026-11-21 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | [#468](https://github.com/perielad2-netizen/FashionRise/pull/468) → `main` @ **`225da5c2`** |
| Flag | `FITTING_ROOM_LOOK_DIRECT_EDIT_V2_ENABLED=true` (web test) |
| Path | `chatgpt_direct_edit_v2` — person + original design; model `chatgpt-image-latest` |
| Follow-up | Identity still drifted → identity-lock branch above |

## Deployed — Fitting Room boots + Magic Dual Back lock (2026-11-20 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PRs | [#455](https://github.com/perielad2-netizen/FashionRise/pull/455) boots multi-piece · [#456](https://github.com/perielad2-netizen/FashionRise/pull/456) Dual Back true-rear lock → `main` @ **`eab251ed`** |
| Fitting Room | Dress + boot collage was dropping the boot (Max apparel-only). Outfit Max/OpenAI prompts keep footwear; tag boots as **shoes** |
| Magic Back | Back hoodie invented holes; rear shoes looked like front shoes. **BACK OUTPUT LOCK** — figure faces away, continuous back panels, rear footwear |
| Tip | BE `/opt/fashionrise/src` @ **`eab251ed`** · FE `/var/www/fashionrise/releases/eab251ed-boots-back` · `/version.json` → `eab251ed` |
| Verify | `curl -sS https://fashionrise.app/version.json` → `eab251ed`; fitting-room preflight `401`; Dual Back notes mention TRUE rear |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/f0ebb2c0-admin-mobile /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Rollback BE | `cd /opt/fashionrise/src && sudo -u fashionriseapp git checkout --detach f0ebb2c0 && systemctl restart fashionrise-api fashionrise-ai-worker@{1..3}` |

## Deployed — Social Try on me: real fabric + design colors (2026-11-18 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | [#439](https://github.com/perielad2-netizen/FashionRise/pull/439) merged → `main` @ **`43ecb57c`** (branch `cursor/web-look-tryon-fabric-color-77c6`; last BE commit **`d3a832f1`**) |
| Symptom | A FashionRise look tried on a real person came out sketched / painted and off-color (green two-tone dress) |
| Root cause 1 | The look pipeline was chosen only from a client tag (`source: fashionrise_look`). Real jobs arrived untagged (`garment_category: auto`, no source), so the raw illustration went straight to generic FASHN Max, which copies the painted rendering onto the person |
| Root cause 2 | The legacy color sampler returned nothing on real look plates, so no color lock ever ran |
| Root cause 3 | The old normalize step still produced illustration-like fabric and downsized the reference before Max |
| Fix — detect | `look_plate_detect.py`: the server recognises a look plate from the image itself (1024×1536 canvas, plain paper background, centred full-length figure). The client tag is no longer load-bearing |
| Fix — real fabric | `look_garment_normalize.py`: one OpenAI edit turns the illustration into a studio product photo on a mannequin (same cut, layers, neckline, hem); FASHN Max then gets that photo at native 1024×1536 instead of the drawing |
| Fix — colors | `look_color_lock.py`: palette is measured per garment band/panel from the design; the product photo is graded back to it deterministically (no model call), and the final photo is graded again when Max drifts. The final grade is hue/chroma only (lighting untouched), limited to pixels the try-on changed, and skips skin, including skin seen through sheer fabric |
| Fix — final lock on real photos | First prod runs skipped the final lock (`reason: misaligned`, `median_diff` 19–29): Max answers in its own aspect bucket (1616×2512 in → 1696×2528 out) with the scene 1–2 % off. The lock now registers the person photo onto the result and compares with a shift tolerance (`d3a832f1`) |
| Stars | Flat **20** on success (unchanged) |
| AI cost | Look path: **1 OpenAI `images.edit` high quality (≈5.5¢)**, +1 only when the first output has no garment, then **1 FASHN Max quality 2k (4 credits ≈ 32¢)**. Both color locks are local Pillow, no cost. ≈85–90 s end to end |
| Live evidence | Jobs `387c9fdc` (19:34 UTC, untagged → `look_detected_by: content`) and `dc51c3f9` (20:02 UTC): `materialize_then_max`, 1 OpenAI call, product lock applied (chroma drift 5.0 → 0.55 / 5.3 → 0.65), result is a sewn moss bodice over layered sheer forest tulle with the high-low hem |
| Not verified live | No paid try-on was run after `d3a832f1`. The registered final lock was replayed offline on the stored prod results (`dc51c3f9`: `median_diff` 29 → 4, drift 7.7 → 3.6; `387c9fdc`: drift 2.2, left untouched) using stand-in person frames, because the uploaded person photo is not stored. Check `result_data.look_color_lock_final` on the next real job |
| Limits | Color lock needs a chromatic garment: neutral / skin-toned looks get no palette (`no_palette`, e.g. job `7f4c360e`) and rely on Max alone. Detection is a layout heuristic for the 1024×1536 look export. The final lock skips itself when registration fails or the aspect gap exceeds 6 %, and does nothing when drift is under 6. Max is stochastic: silhouette details can still vary run to run. `look_quality.illustrated_texture_suspected` is telemetry only and false-positives on tulle. If Max fails, the OpenAI try-on fallback re-renders the whole person |
| Tests | `tests/test_look_color_lock.py`, `tests/test_look_plate_detect.py`, `tests/test_fitting_room.py` (59 pass). Full backend suite: 96 failures + 2 errors, identical set before and after this work |
| Tip | BE `/opt/fashionrise/src` @ **`d3a832f1`** (backend tree identical to `main` `43ecb57c`) · API + AI workers restarted 20:09 UTC · FE unchanged by this fix |
| Verify | `curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:8010/api/v1/ai/fitting-room/preflight` → `401`; `ai_jobs.result_data` shows `fitting_room_look_path: materialize_then_max`, `look_materialize.color_lock`, `look_color_lock_final` |
| Rollback — switches | In `/opt/fashionrise/src/backend/.env`, then `systemctl restart fashionrise-api fashionrise-ai-worker@{1..3}`: `FITTING_ROOM_LOOK_COLOR_LOCK_ENABLED=false` (no grading), `FITTING_ROOM_LOOK_MATERIALIZE_ENABLED=false` (looks fall back to the OpenAI direct try-on, `openai_look_direct_fallback`), `FITTING_ROOM_LOOK_DETECT_ENABLED=false` (untagged looks go to generic Max as before) |
| Rollback — final lock only | `cd /opt/fashionrise/src && sudo -u fashionriseapp git checkout --detach cf8fdaa2 && systemctl restart fashionrise-api fashionrise-ai-worker@{1..3}` |

## Deployed — Fitting Room result stays in wait modal (2026-11-18 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Branch | `cursor/web-look-tryon-fabric-color-77c6` · tip **`1a624210`** |
| PR | [#439](https://github.com/perielad2-netizen/FashionRise/pull/439) |
| Change | When Fitting Room AI try-on finishes, the open wait overlay swaps to the preview (Download / Share / View all / Close) instead of closing and forcing a scroll |
| Tip | FE `/var/www/fashionrise/releases/1a62421-fr-preview-modal` · `/version.json` → `1a62421` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/68de2f8-friends-sent /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Hotfix — Friends search nginx allowlist (2026-11-18 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Symptom | Find friends Search showed **No designers** plus Studio toast *“sketch is unchanged”* |
| Cause | Nginx allowlisted only list/request/accept/delete — `GET /friends/search` and `POST /friends/{id}/reject` fell through to `location /api/ { return 403 }` |
| Fix | Live nginx allowlist for `/api/v1/friends/search` + `/reject`; FE no longer paints a fake empty Results list on search errors |
| Note | Contains search is already case-insensitive (`ILIKE`); DB has `PeriShilat` / `NoaPeri` for `peri` |

## Deployed — Friends find-by-name + scroll + entry points (2026-11-18 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Branch | `cursor/web-friends-find-scroll-77c6` · tip **`2ea87567`** |
| PR | [#437](https://github.com/perielad2-netizen/FashionRise/pull/437) |
| Change | Friends page scrolls; **Find friends** contains search → request sent; incoming **Approve/Reject** + open profile; entry from Profile, Runway, account menu (`?friends=1`) |
| API | `GET /friends/search?q=` · `POST /friends/{id}/reject` |
| Tip | BE `/opt/fashionrise/src` @ **`2ea87567`** · FE `/var/www/fashionrise/releases/2ea87567-friends-find-scroll` · `/version.json` → `2ea87567` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/cd612dec-fr-wait-results /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Rollback BE | `cd /opt/fashionrise/src && git checkout --detach aa01b25d && rsync -a --delete --exclude .env --exclude __pycache__ --exclude .venv backend/ /opt/fashionrise/backend/ && systemctl restart fashionrise-api` |

## Deployed — Social Try on me photoreal normalize pipeline (2026-11-18 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Branch | `cursor/web-look-tryon-photoreal-77c6` |
| Problem | `openai_look_direct` still pasted illustrated fabric onto real people (graphic folds / flat paint). Prior productize→Max flattened RGBA→opaque RGB and covered sheer legs. |
| Fix | New `look_garment_normalize.py`: design-spec normalize (OpenAI, `background=transparent`, **no** high `input_fidelity`) → **alpha openness mask** from the look plate → light-studio composite → **FASHN Max** try-on (`normalize_then_max`), OpenAI try-on fallback. Soft quality now flags `illustrated_texture_suspected` + sheer/color. |
| Stars | Flat **20** on success (unchanged) |
| AI cost | **+1 OpenAI images.edit** normalize per Social look success, then **1 FASHN Max** (or OpenAI try-on if Max fails). Optional **+1** normalize style retry only when the product still scores as illustrated. No Stars change. |
| Live visual note | Bounded normalize calls on the green dress produced garment-only plates with openings preserved, but OpenAI still tends to emit digital-illustration fabric on the intermediate plate; Max is relied on for photographic drape on the person. Full end-to-end person try-on needs hands-on QA. |
| Limitations | Intermediate normalize is not fully photographic with current `gpt-image-2.5-sunburst`; sheer/openness is heuristic; soft check is deterministic and advisory (no auto-regenerate). |
| Tip | BE `/opt/fashionrise/src` @ **`aa01b25d`** · FE `/var/www/fashionrise/releases/cd612dec-fr-wait-results` · `/version.json` → `cd612dec` |
| Verify | `curl -sS http://127.0.0.1:8010/api/v1/ai/fitting-room/preflight` → Not authenticated; `look_garment_normalize.py` present |
| PR | **#436** merged → `main` @ **`aa01b25d`** |
| Rollback BE | `cd /opt/fashionrise/src && git checkout --detach 8492c358 && systemctl restart fashionrise-api fashionrise-ai-worker@{1..3}` |

## Deployed — Social Try on me look fidelity (2026-11-18 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#435** merged → `main` @ **`c4a027ee`** (feature tip **`4a0e7dfb`**) |
| Problem | Productize→FASHN Max for Social looks baked opaque skirts, washed silhouette, and still fought two-tone color |
| Fix | Social look plates used **OpenAI direct** (`openai_look_direct`) — superseded by normalize→Max above |
| Stars | Flat **20** on success (unchanged) |
| Tip | BE `/opt/fashionrise/src` @ **`8492c358`** · FE `/var/www/fashionrise/releases/cd612dec-fr-wait-results` · `/version.json` → `cd612dec` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/a6de9825-report-hide-feed /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — FashionRise Try on me → Fitting Room UX (2026-11-18 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#435** · branch `cursor/web-feed-tryon-fitting-77c6` · tip **`cd612dec`** (UX) / **`4a0e7dfb`** (fidelity) |
| CTA | Immersive feed **Try on me** pill (Doji-style) + rail Shirt control; plants look image into Fitting Room outfit session |
| Flow | Fetch `/gallery/{id}/image` → IndexedDB outfit piece → navigate `/studio/fitting-room` → user adds photo → Try on |
| Gate | Hidden when Fitting Room UI flag is off |
| Tip | FE `/var/www/fashionrise/releases/cd612dec-fr-wait-results` · `/version.json` → `cd612dec` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/a6de9825-report-hide-feed /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — Reported look feed leak + durable reporter hide (2026-11-18 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#434** · branch `cursor/web-report-hide-feed-77c6` · tip **`a6de9825`** |
| Symptom | `@yanivprbk` Look · Nov 07 still in FashionRise Social; re-report → “You already reported this look” |
| Root cause | Report `e1963b58…` stayed **`open`**; look `4bf34777…` stayed **`moderation_status=ok`**. Email was **viewed** (Gmail prefetch) but **Discard was never clicked** for that report. Reporter hide was client-only, so refresh brought the look back. |
| Immediate | Applied Discard in prod → report **`actioned`**, look **`rejected`** (gone from all `ok` feeds) |
| Code | Server excludes the viewer’s `content_reports` from Discover/circle/following/top/public/profile feeds; FE treats already-reported **409** as hide+thanks |
| Tip | BE `/opt/fashionrise/src` @ **`a6de9825`** · FE `/var/www/fashionrise/releases/a6de9825-report-hide-feed` · `/version.json` → `a6de9825` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/ff763c5d-avatar-follow-report /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Rollback BE | `cd /opt/fashionrise/src && git checkout --detach 3e59f59 && systemctl restart fashionrise-api` |

## Deployed — Navbar avatar + Top Follow + report/bio typing (2026-11-18 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#430** merged → `main` @ **`ff763c5d`** |
| Why bugs persisted | #430 was open/unmerged while camera work shipped; live tip never had these fixes |
| Navbar avatar | GlobalHeader shows `/profiles/me` photo; updates via `myProfileAvatarStore` after Change photo |
| Top 10/20/50 | Pink **Follow** under Ratings on Runway rank rows |
| Report details | Scrim **never** dismisses safety sheet (tap-to-type no longer returns to feed); close via X/Done only |
| Bio | `user-select: text` on studio inputs + safer edit-sheet dismiss |
| Tip | FE **`ff763c5d`** · `/var/www/fashionrise/releases/ff763c5d-avatar-follow-report` · `/version.json` → `ff763c5d` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/0e5257be-android-camera /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Native | Web deploy covers PWA/Android WebView loading live site; store APK/AAB still need rebuild for bundled `dist/` |

## Deployed — Android CAMERA permission crash loop P0 (2026-11-18 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#431** merged → `main` @ **`0e5257be`** |
| Symptom | Fitting Room → Take photo → Android CAMERA permission → Back → “FashionRise keeps stopping” |
| Prior PRs | **#419** / **#423** — JS Back / `exitApp` / filePickerGuard only; did not remove native `CAMERA`; web deploy alone does not update installed APK/AAB |
| Suspected root cause | Declared `android.permission.CAMERA` while capture is HTML `capture="environment"` → Capacitor `ACTION_IMAGE_CAPTURE`. Capacitor prompts only when CAMERA is *defined*; Back/deny + capture without grant matches MediaStore `SecurityException` guidance. No in-app `getUserMedia` / `@capacitor/camera`. |
| Logcat | Not captured in agent VM (`adb devices` empty). Strong in-repo hypothesis; Samsung Logcat still useful if any crash remains. |
| Fix | `CAMERA` → `tools:node="remove"` · `npm run check:android-camera-perm` · local `versionCode` **21** · Codemagic offset **20** |
| FE tip | **`0e5257be`** · `/var/www/fashionrise/releases/0e5257be-android-camera` · `/version.json` → `0e5257be` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/3e59f594-report-discard /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Android debug APK | VPS `/var/www/fashionrise/artifacts/android/FashionRise-0e5257be-camera-debug.apk` · **no CAMERA** in `aapt` · `versionCode=21` (sideload QA) |
| Play AAB / Codemagic | **Not started** from this agent (no Codemagic API token). Start **FashionRise Android (Play AAB)** on tip `0e5257be` for Internal testing. |
| iOS | No change required — keep `NSCameraUsageDescription` (do **not** mirror Android CAMERA removal) |
| Next action | Sideload debug APK or install Codemagic Internal AAB on Samsung · Take photo / Back cancel / gallery cancel / immediate retry |

## Fix — Report discard keep-private + confirm Send (2026-11-17 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Discard | Soft-hide from Social (`rejected`) · **owner keeps paid look** · **republish blocked** |
| Why not delete | User paid Stars for Magic; private My Looks stay; only Social publish is revoked |
| Report UI | Reason → details + **Send report** (details required for “Something else”) |
| Moderation view/email | Shows reporter details text |
| Branch | `cursor/web-report-discard-keep-77c6` |

## Fix — Look Details rename keyboard black square (2026-11-17 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Bug | My Looks → look details → rename: Android keyboard opens with large black/navy void (same class as Friends add-user) |
| Root cause | Fixed overlay + tall `100svh` dialog + soft keyboard scroll; `#root` keyboard-safe height left empty band |
| Fix | `--fr-visible-height` + `data-fr-keyboard` · `.fr-keyboard-overlay` clips overlays while typing · Look Details / Save Design / profile edit / report / Create Model / chat sheets |
| Also audited | Friends add (kept) · ConfirmDialog / SaveDesignDialog · FriendProfile edit · ReportLookSheet · CreateMyCroquisWizard |
| Native | **Rebuild Android APK/AAB** — shell bundles `dist/` |
| Branch | `cursor/web-look-rename-keyboard-77c6` |

## Ops — Magic AI workers ×3 (option A) LIVE (2026-11-17 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#427** · branch `cursor/web-ai-workers-x3-77c6` |
| Change | Parallel AI workers via systemd template `fashionrise-ai-worker@{1,2,3}` (replaces single `fashionrise-ai-worker`) |
| Why | One worker = Magics run one-by-one (~15–20 min for 25th user). Three workers ≈ 3 Magics at once (~5–7 min for 25th) |
| Script | `deploy/enable_ai_worker_instances.sh` · unit `deploy/systemd/fashionrise-ai-worker@.service` |
| Guide | `docs/deploy/AI-WORKER-PARALLEL-CAPACITY.md` (A now · B when downloads/Magic wait grow) |
| Option B trigger | ~**10k+ downloads** *or* regular **10+ Magics at once** / P95 wait **&gt; ~3–4 min** → Vultr **8 vCPU / 16 GB ~$96/mo** dedicated workers |
| Vultr 8/16 | High Performance **~$96/mo**; CPU Optimized **~$160–180/mo** (OpenAI $ separate) |
| Rollback | `bash deploy/enable_ai_worker_instances.sh 1` on VPS |
| Verify | `systemctl is-active fashionrise-ai-worker@{1,2,3}` → all active |

## Deployed — Social look report / moderation intake (2026-11-17 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#425** → `main` @ **`342d96db`** |
| Tip | FE **`ada9adf`** · BE tip with signed moderation links · Alembic **037** |
| Change | FashionRise Social **Report** → reasons → thank you; look hidden from reporter only (not deleted) |
| Email | View look · **Keep design (OK)** · **Discard design (abuse)** — signed `/api/v1/moderation/reports/{id}/…` links (14d TTL) |
| Discard | Sets `moderation_status=rejected` (hidden from all feeds); **does not delete** gallery row/images |
| Keep | Marks report `dismissed`; look stays `ok` |
| Nginx | gallery report POST + moderation `(view\|image\|keep\|discard)` GET |
| Not yet | Block/mute · admin inbox UI |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/556348e9-camera-back /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Ops — Free capacity wins on current VPS (2026-11-17 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#426** → `main` |
| Cost | **$0** (same Vultr box) |
| Nginx | Allowlisted `POST /api/v1/gallery/impressions` + `GET /api/v1/push/native/capability` (were **403** → client retries / “slow” feel) |
| API | `fashionrise-api` uvicorn **`--workers 2`** (was 1) |
| Kernel | `vm.swappiness=10` (prefer RAM over swap when possible) |
| Not fixed by this | Shared box with PickWise · OpenAI Magic latency · need paid scale for 1M downloads |
| Rollback API | set `--workers 1` in `/etc/systemd/system/fashionrise-api.service` · `daemon-reload` · `restart fashionrise-api` |
| Rollback nginx | restore `/var/backups/fashionrise/nginx-free-capacity-*.conf` |

## Deployed — Android camera Back crash-loop fix (2026-11-17 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#423** → `main` @ **`ce5f2933`** (code tip **`556348e9`**) |
| Tip | FE **`556348e9`** · `/var/www/fashionrise/releases/556348e9-camera-back` |
| Root cause | Capacitor Back handler called `exitApp()` while CAMERA permission / capture was open → Activity finished mid `filePathCallback` → next Camera tap crashed (“keeps stopping” loop) |
| Fix | Disable Capacitor back handler while picker open · never `exitApp` on root Back (`minimizeApp`) · clear guard on input change/cancel or real resume |
| Verify web | `/version.json` → `556348e9` |
| **Android** | **Must rebuild APK/AAB** — store shell ships bundled `dist/` (not live web). Until then the device still runs the old back/exit path |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/49485aca-followers-profile /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Ops — Public registration email verification ON (2026-11-17 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Change | Prod `EMAIL_VERIFICATION_REQUIRED=true` (same SMTP as forgot-password: `smtp.gmail.com` / `fashionriseapp@gmail.com`) |
| Effect | New email/password signups stay `verification_pending` until inbox link confirmed; login blocked until verified |
| Status API | `/api/v1/auth/registration/status` → `requires_email_verification: true`, `email_delivery_configured: true` |
| Does not change | Existing accounts already marked verified · Google OAuth (Google already proves email) · weekly/streak Stars still **OFF** |
| Rollback | Set `EMAIL_VERIFICATION_REQUIRED=false` in `/opt/fashionrise/src/backend/.env` · `systemctl restart fashionrise-api` · backup `*.pre-email-verify-*` |
| Helps | Stops throwaways that cannot receive mail (`@example.com`, fake addresses). Does **not** stop real disposable Gmails |

## Deployed — Streak-only + Followers → profile LIVE (2026-11-17 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#421** → `main` @ **`7f8a792e`** (code tip **`49485aca`**) |
| Tip | FE **`49485aca`** · `/var/www/fashionrise/releases/49485aca-followers-profile` |
| Change | CompetitionStrip = `Login streak x/7` only · Followers list row opens that designer’s profile (Follow button unchanged) |
| Verify | `/version.json` → `49485aca` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/9ad718c1-android-tester /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Native | Hard-refresh / SW clear; Capacitor rebuild picks up with next shell build |
| Rewards | **OFF** |

## Deployed — Android tester batch LIVE (2026-11-17 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#419** → `main` @ **`0e99c85c`** (code tip **`9ad718c1`**; includes deleted-look fix from #418) |
| Tip | BE+FE **`9ad718c1`** · FE `/var/www/fashionrise/releases/9ad718c1-android-tester` |
| Change | Top Designs plural + one look/user + hide score≤0 + clickable look thumbs · Fitting Room camera back-button guard · Runway → FashionRise Social CTA · profile published-look modal (like/rate/comment after contests) · CompetitionStrip weekly login on Runway · deleted looks stay off feed/profile |
| Verify | `/version.json` → `9ad718c1` · API `/health` + `/ready` ok |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/59497766-deleted-look-feed /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Rollback BE | `cd /opt/fashionrise/src && git checkout --detach 59497766 && systemctl restart fashionrise-api` |
| Native | **Capacitor rebuild required** for camera back-button fix (WebView `App.backButton` + file-picker guard) |
| Rewards | Weekly/streak Stars remain **OFF** (check-in UI now mounted; payouts still gated) |

## Deployed — Deleted look black feed fix LIVE (2026-11-17 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#418** `cursor/web-deleted-look-feed-77c6` @ **`59497766`** (superseded live by android-tester batch) |
| Tip | BE+FE **`59497766`** · FE `/var/www/fashionrise/releases/59497766-deleted-look-feed` |
| Change | My Looks delete also unpublishes Runway; gallery feeds filter tombstoned looks; immersive cards hide when look media 404s (no black empty reel) |
| Verify | `/version.json` → `59497766` · API `/health` ok |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/1c8d7a2e-modals-mobbin /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Rollback BE | `cd /opt/fashionrise/src && git checkout --detach 5744b290 && systemctl restart fashionrise-api` |
| Native | Capacitor rebuild still needed for shell UI |
| Rewards | **OFF** |

## Deployed — Modals Mobbin pink-glass sweep LIVE (2026-11-17 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#417** → `main` @ **`24af8c38`** (Magic theme included; #416 closed as superseded) |
| Tip | FE **`1c8d7a2e`** · `/var/www/fashionrise/releases/1c8d7a2e-modals-mobbin` |
| Change | Confirm/share/avatar/color/gradient · techpack sheets · Runway sheet/chat · About/menus · auth cards · studio side panels → Create Model pink-glass; Magic generating/result included |
| Verify | `/version.json` → `1c8d7a2e` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/5744b290-magic-results /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Native | Capacitor rebuild still needed for shell UI |
| Rewards | **OFF** |

## Deployed — Magic results Mobbin + download toast LIVE (2026-11-17 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#414** → `main` @ **`5744b290`** |
| Tip | BE+FE **`5744b290`** · FE `/var/www/fashionrise/releases/5744b290-magic-results` |
| Change | Mobile Magic Front/Back hero · download success toast · clearer stale-consent publish error |
| Publish root cause | Android Capacitor embeds old `dist/`; BE expects `runway-share-2026-11-17` — **rebuild Android/iOS from `5744b290`+** to publish again |
| Verify | `/version.json` → `5744b290` · API health ok |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/4dc61d39-legal-consent /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Rewards | **OFF** |

## Deployed — Legal consent UX #411 LIVE (2026-11-17 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Merges | **#411** → `ed89d050` · docs **#412** → `main` @ **`4dc61d39`** |
| Tip | BE+FE **`4dc61d39`** (code from `ed89d050`) · FE `/var/www/fashionrise/releases/4dc61d39-legal-consent` |
| Alembic | Live head **`036`** (`create_model_upload` CHECK) |
| Consent integrity | **233** rows unchanged post-migrate: `adults_beta` 27 · `croquis_storage` 25 · `croquis_ai_provider` 21 · `runway_share` 8 · `try_on_person` 152 |
| Notices LIVE | adults/storage/AI `…-2026-11-17` (SHA `579a9d61…` / `0bf393b8…` / `5cdb56d7…`) · upload `1134d156…` · public-publish `bac02828…` |
| Verify | `/version.json` → `4dc61d39` · API health ok · FE bundle embeds `adults-beta-2026-11-17` / `create-model-upload-2026-11-17` / `runway-share-2026-11-17` · `POST /gallery` unauth → 401 |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/56177590-android-batch /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Rollback BE | restore `.env.pre-036-consent` · `git checkout --detach 5617759` · `alembic` stay on 036 (safe) or only if empty upload rows · restart `fashionrise-api` |
| Rewards | Weekly/streak Stars remain **OFF** |
| Native | Pre-`ed89d050` Android/iOS shells **break** Create Model / Runway publish until rebuilt from `4dc61d39`+ with rotated `fashionrise_native` notices — **Codemagic not started** |
| Legal gaps | **No Terms of Service page** · **No in-product content-reporting/takedown process** |
| Next | Owner smoke Create Model + Runway consent on web · authorize Codemagic Android/iOS rebuilds when ready |

## Preview — My Looks Look Details Mobbin polish (2026-11-16 23:45 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Branch | `cursor/web-look-details-mobbin-77c6` |
| Preview | https://fashionrise.app/preview-looks-detail/ |
| Change | Image-first Look Details sheet, circular action icons, pink-glass Create Real Design CTA |
| Prod | Unchanged until approve |

## Deployed — Profile followers nginx allowlist LIVE (2026-11-17 00:20 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Change | Nginx allowlist `GET /api/v1/profiles/{id}/followers` + `/following` (was 403 → generic sketch error in Followers sheet) |
| Config | `/etc/nginx/sites-available/fashionrise.app` · docs `PROPOSED-NGINX-PROFILE-FOLLOWERS-ALLOWLIST.md` |
| Verify | Public `https://fashionrise.app/api/v1/profiles/…/followers` → **200** |

## Deployed — Social feed sync + Runway boards LIVE (2026-11-17 00:13 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PRs | **#399** + **#400** → `main` @ **`d01d8fb1`** |
| Tip | BE+FE **`d01d8fb1`** · FE `/var/www/fashionrise/releases/d01d8fb1-social-feed-sync` |
| Change | Honest chat `comments_count`; profile Follow syncs FashionRise cards; Followers sheet; weekly boards score engagement this week + enroll catch-up |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/46db3f72-open-conflict-force /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Rollback BE | `cd /opt/fashionrise/src && git checkout --detach 46db3f72 && systemctl restart fashionrise-api` |

## Deployed — Open OCC force-rebase + Look Details LIVE (2026-11-16 23:57 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PRs | **#397** (open force-rebase) + **#396** (Look Details Mobbin) → `main` @ **`46db3f72`** |
| Tip | FE **`46db3f72`** · `/var/www/fashionrise/releases/46db3f72-open-conflict-force` |
| Change | Replace-and-open force-rebases over OCC (no Keep/Use loop for sticky drafts like Sketch Nov 13); Look Details image-first sheet |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/aead4db5-open-conflict-resume /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — Open design resumes after draft conflict LIVE (2026-11-16 23:42 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#394** merged → `main` @ **`aead4db5`** |
| Tip | FE **`aead4db5`** · `/var/www/fashionrise/releases/aead4db5-open-conflict-resume` |
| Change | Replace-and-open stashes the design; after Keep device / Use cloud, open resumes automatically |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/256706e9-studio-create-wow /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Superseded | By **`46db3f72`** open force-rebase (conflict resume caused endless Keep/Use loop) |

## Deployed — Studio Create glow icons + themed sheets LIVE (2026-11-16 23:35 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#392** merged → `main` @ **`256706e9`** |
| Tip | FE **`256706e9`** · `/var/www/fashionrise/releases/256706e9-studio-create-wow` |
| Change | Gradient/glow paint icons; Models · Brush · Materials dark pink-glass Create theme; dock tab glyphs |
| Preview | `/preview-studio/` removed after promote |
| Series | **Studio-page Mobbin polish loop complete** (FashionRise → Home → Friends → Profile → Stars → Designs → Looks → Models → Fitting → Create Model → **Create Studio**) |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/f5a0cccb-create-model-mobbin-polish /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — Create Model wizard Mobbin polish LIVE (2026-11-16 23:00 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#390** merged → `main` @ **`f5a0cccb`** |
| Tip | FE **`f5a0cccb`** · `/var/www/fashionrise/releases/f5a0cccb-create-model-mobbin-polish` |
| Change | Brand-first Create Model dialog, photo hit target, pink Upload & Generate |
| Preview | `/preview-create/` removed after promote |
| Series | **Studio-page Mobbin polish loop complete** (FashionRise → Home → Friends → Profile → Stars → Designs → Looks → Models → Fitting → Create) |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/9d3fec3a-fitting-room-mobbin-polish /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — Fitting Room Mobbin polish LIVE (2026-11-16 22:55 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#389** merged → `main` @ **`9d3fec3a`** |
| Tip | FE **`9d3fec3a`** · `/var/www/fashionrise/releases/9d3fec3a-fitting-room-mobbin-polish` |
| Change | Brand-first Fitting Room header, pink Try on, image-first outfit/saved tiles |
| Preview | `/preview-fitting/` removed after promote |
| Series | Continuing: Create |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/bace650e-my-models-mobbin-polish /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — My Models Mobbin + croquis crop fixes LIVE (2026-11-16 22:50 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#388** merged → `main` @ **`bace650e`** |
| Tip | FE **`bace650e`** · `/var/www/fashionrise/releases/bace650e-my-models-mobbin-polish` |
| Change | My Models image-first tiles (no name/Publish); Profile Looks + FashionRise immersive `object-fit: contain` |
| Preview | `/preview-models/` removed after promote |
| Series | Continuing: Fitting → Create |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/38e52ab3-my-looks-mobbin-polish /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — My Looks Mobbin redesign LIVE (2026-11-16 22:28 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#387** merged → `main` @ **`38e52ab3`** |
| Tip | FE **`38e52ab3`** · `/var/www/fashionrise/releases/38e52ab3-my-looks-mobbin-polish` |
| Change | Image-first My Looks tiles, side chrome then corner fav/delete, no Front/Back badges |
| Preview | `/preview-looks/` removed after promote |
| Series | Continuing: Models → Fitting → Create |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/76e4f736-my-designs-mobbin-polish /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — My Designs Mobbin redesign LIVE (2026-11-16 22:15 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#386** merged → `main` @ **`76e4f736`** |
| Tip | FE **`76e4f736`** · `/var/www/fashionrise/releases/76e4f736-my-designs-mobbin-polish` |
| Change | Image-first My Designs tiles, pink Open, icon Delete, working-draft hero |
| Preview | `/preview-designs/` removed after promote |
| Series | Continuing: My Looks → Models → Fitting → Create |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/d89bbf3a-stars-mobbin-polish /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — Stars Mobbin redesign LIVE (2026-11-16 21:57 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#384** merged → `main` @ **`d89bbf3a`** |
| Tip | FE **`d89bbf3a`** · `/var/www/fashionrise/releases/d89bbf3a-stars-mobbin-polish` |
| Change | CapCut-style Stars sheet: FashionRise eyebrow, large balance hero, pack grid |
| Preview | `/preview-stars/` removed after promote |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/77dce926-profile-mobbin-polish /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — Profile Mobbin redesign LIVE (2026-11-16 21:52 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#383** merged → `main` @ **`77dce926`** |
| Tip | FE **`77dce926`** · `/var/www/fashionrise/releases/77dce926-profile-mobbin-polish` |
| Change | Centered designer Profile hero, wrap-safe stats, stacked CTAs, Looks empty card |
| Preview | `/preview-profile/` removed after promote |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/f2121f17-friends-mobbin-polish /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — Friends Mobbin redesign LIVE (2026-11-16 21:45 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#382** merged → `main` @ **`f2121f17`** |
| Tip | FE **`f2121f17`** · `/var/www/fashionrise/releases/f2121f17-friends-mobbin-polish` |
| Change | Responsive Friends manage: hero card, stacked Add form, avatar circle rows, empty invite state |
| Preview | `/preview-friends/` removed after promote |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/305dbe2e-home-mobbin-polish /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — Home Mobbin redesign LIVE (2026-11-16 21:34 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#381** merged → `main` @ **`305dbe2e`** |
| Tip | FE **`305dbe2e`** · `/var/www/fashionrise/releases/305dbe2e-home-mobbin-polish` |
| Change | Brand-first Home, edge-to-edge sketch→look stage, Start creating primary, 2×2 Your studio tiles |
| Preview | `/preview-home/` removed after promote |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/1f750e3d-fashionrise-mobbin-polish /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — FashionRise feed Mobbin polish LIVE (2026-11-16 21:23 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#380** merged → `main` @ **`1f750e3d`** |
| Tip | FE **`1f750e3d`** · `/var/www/fashionrise/releases/1f750e3d-fashionrise-mobbin-polish` |
| Change | Reels-style FashionRise chrome (rail, rose avatar ring, caption, immersion). Top wordmark removed so it does not cover the look. |
| Preview | `/preview-fashionrise/` removed after promote |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/38648d70-runway-mobbin-polish /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — Runway Mobbin polish LIVE (2026-11-16 21:08 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Tip | FE **`38648d70`** · `/var/www/fashionrise/releases/38648d70-runway-mobbin-polish` |
| Change | Mobbin-inspired Runway awards rail, podium top-3, segmented scopes, week chip polish; group chip hidden |
| Preview | `/preview-mobbin/` removed after promote |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/ff2ed43e-runway-category-boards /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — Runway category profile boards (2026-11-16 20:46 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Tip | BE+FE **`ff2ed43e`** · FE `/var/www/fashionrise/releases/ff2ed43e-runway-category-boards` |
| Change | Weekly category chips open live **profile leaderboards** (`GET /competitions/categories/{id}/board`) · Runway visual polish |
| Nginx | Category board path allowlisted |
| Empty state | Board shows “No scores yet…” until week engagement accumulates |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/5d076e1c-runway-cats-crop /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Rollback BE | `cd /opt/fashionrise/src && git checkout --detach 5d076e1c && systemctl restart fashionrise-api` |

## Deployed — Runway weekly categories + thumb crop (2026-11-16 20:38 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| Tip | **`5d076e1c`** → `/var/www/fashionrise/releases/5d076e1c-runway-cats-crop` · public `/version.json` |
| Change | Always-visible weekly categories (Top Design / Designer / Community Champion / Supporter / Commenter / Rater); rank thumbs `object-fit: contain` (heads not cropped) |
| Nginx | `/api/v1/competitions/{status,awards,streak,streak/check-in}` allowlisted · CompetitionStrip loads |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/28642b6a-runway-vs-fashionrise /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Deployed — FashionRise ≠ Runway split (2026-11-16 20:33 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#377** merged → `main` @ **`28642b6a`** |
| FE tip | **`28642b6a`** → `/var/www/fashionrise/releases/28642b6a-runway-vs-fashionrise` · public `/version.json` |
| BE tip | unchanged |
| Change | **FashionRise** immersive feed (`/studio/fashionrise`) separate from **Runway** rankings Top 10/20/50 + Friends/Following + weekly award categories |
| Smoke | loopback `:8099` `/studio/home` · `/studio/fashionrise` · `/studio/runway` **200** · public `version.json` sha `28642b6a` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/021c3cd1-android-nav-safe-avatar /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Product correction — FashionRise ≠ Runway (2026-11-16 Asia/Jerusalem)

| Surface | Role |
|---|---|
| **FashionRise** | Instagram-style immersive social feed (`/studio/fashionrise`) — Discover / Following / Friends circle |
| **Runway** | Rankings + weekly competitions (`/studio/runway`) — Worldwide Top **10 / 20 / 50**, Friends, Following, award categories (Top Design / Designer / Community Champion / Supporter / Commenter / Rater) |
| Nav | Separate **FashionRise** + **Runway** items · Home featured CTA → FashionRise feed |
| Note | Earlier PM “FashionRise social surface (not Runway 2.0)” prompts conflated the feed onto the Runway nav destination; this restores the product split |

## Android QA — Runway label + safe-top + avatar (2026-11-16 Asia/Jerusalem)

| Item | Fix |
| --- | --- |
| Nav | Sidebar label restored to **Runway** (was “FashionRise”) |
| Top margin | `--fr-safe-top` floor for Capacitor (`fr-native-shell` / Android) so header + immersive feed clear the status bar |
| Profile photo | Absolutize avatar URLs for native API base; letter fallback when `<img>` fails |

## Codemagic Android → linux_x2 (2026-11-16 Asia/Jerusalem)

| Item | Value |
| --- | --- |
| Change | `fashionrise-android-play-internal` `instance_type`: `mac_mini_m2` → **`linux_x2`** |
| Unchanged | Android signing, env group, AAB scripts/artifacts; iOS stays `mac_mini_m2` |
| Build | Manual start only — **not** auto-triggered |

## Deployed — profile lightbox + GlobalHeader non-feed (2026-11-16 19:33 Asia/Jerusalem)

| Field | Value |
| --- | --- |
| PR | **#373** merged → `main` @ **`3efcbd87`** |
| FE tip | **`1f8ea2f0`** → `/var/www/fashionrise/releases/1f8ea2f0-profile-header-nav` · public `/version.json` |
| BE tip | unchanged (`43ab55dd`) |
| Change | Profile photo lightbox; Designer Card Back removed; GlobalHeader on profile + Friends; feed stays immersive |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/c1fed241-friends-profile-full /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

**Last updated:** 2026-11-17 (**#414 LIVE** tip `5744b290` · Magic hero + download toast · Alembic **036** · Android rebuild still needed for consent · rewards **OFF**.)

**Phase:** FashionRise Social **LIVE**. FashionRise feed and Runway rankings are separate surfaces (#377). Rewards remain **OFF**. Legal consent upload vs publish standardization awaits PM deploy approval on `cursor/web-legal-consent-ux-77c6`.

## Discover all-published #366 — BE LIVE (2026-11-16)

| Item | Result |
|---|---|
| Bug | Feed showed ~5 looks while 8 public exist (7-day cut + creator soft-cap; FE end-of-feed when page `< 24`) |
| Merge | [#366](https://github.com/perielad2-netizen/FashionRise/pull/366) → `main` @ **`43ab55dd`** (includes #371/#372) |
| Why regress | #371 BE `11d1b685` checkout replaced an earlier live Discover patch that was **not** on `main` |
| Backend | Detached **`43ab55dd`** · API active · `/health` 200 · Alembic **035** |
| Frontend | Unchanged tip **`c1fed241-friends-profile-full`** |
| Smoke | Discover **8** = newest **8** · `weekly_rewards_enabled=false` |
| Preserve | `/var/backups/fashionrise/pm-discover-366-preserve-20261116T171715Z` |
| Rollback BE | `cd /opt/fashionrise/src && git checkout --detach 11d1b685 && systemctl restart fashionrise-api` |

## Friends → full designer profile hotfix — FE LIVE (2026-11-16)

| Item | Result |
|---|---|
| Bug | Manage Friends nested the profile inside Friends chrome — Collection clipped / felt locked |
| Fix | Friend row → same `viewingDesigner` full-screen path as Discover · [#372](https://github.com/perielad2-netizen/FashionRise/pull/372) → `main` @ **`c1fed241`** |
| Frontend | `/var/www/fashionrise/releases/c1fed241-friends-profile-full` · public `/version.json` sha `c1fed241` |
| Backend | Unchanged **`11d1b685`** · Alembic **035** |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/11d1b685-designer-profile-premium /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Gates | Rewards OFF |

## Designer profile premium #371 — PRODUCTION LIVE (2026-11-16)

| Item | Result |
|---|---|
| Merge | [#371](https://github.com/perielad2-netizen/FashionRise/pull/371) → `main` @ **`11d1b685`** (fast-forward) |
| Scope | Luxury Designer Card · Edit sheet · Collection preview · look-chip photos · legacy `/static/uploads` avatars preserved · account-delete unlinks owner private avatar only |
| Preserve | `/var/backups/fashionrise/pm-designer-profile-371-preserve-20261116T170531Z` · prior BE `1cac14f0` · FE `322ea225-avatar-crop` |
| Alembic | Remains **035** · no migration |
| Backend | Detached **`11d1b685`** @ `/opt/fashionrise/src` · `fashionrise-api` **active** · `/health` **200** · `/ready` database ok · OpenAPI `GalleryRead.avatar_url` present |
| Frontend | `/var/www/fashionrise/releases/11d1b685-designer-profile-premium` · nginx symlink + reload · public `/version.json` sha `11d1b685` |
| Reward flags | `FASHIONRISE_WEEKLY_REWARDS_ENABLED=false` · launch week `""` · streak rewards OFF · competition `weekly_rewards_enabled=false` |
| Smoke | Discover **200** with `avatar_url` for NoaPeri · avatar JPEG **200**/54KB · public profile **200** · user gallery **200** · Fitting Room preflight **401** (auth) · designs/my **401** · Studio/home **200** |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/322ea225-avatar-crop /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Rollback BE | `cd /opt/fashionrise/src && git checkout --detach 1cac14f0 && systemctl restart fashionrise-api` |
| Next | Hard-refresh Android QA on My Profile + Discover avatar chips. Keep rewards **OFF**. |

## FashionRise Social — scope & progress

| PR | Scope | Status |
|---|---|---|
| **PR1** | FashionRise naming + Home featured entry above Create · side menu after Create · Following feed tab · designer profile (follow, reputation, published looks) · keep publish/`destination:'runway'` | **Merged** — #349 → `main` @ `fac4940d` |
| **PR2** | Fair Discover feed (7-day eligibility, cold-start exposure, engagement/impressions, creator diversification) · preserve Following / Friends / Top | **Merged** — #352 → `main` @ `fad2ae3c` |
| **PR3** | Automatic weekly competitions (Sun 00:00 UTC) · groups ≤50k · 50/20 Star awards · daily login streak (7→10) · worldwide Runway stays global | **Merged** — #353 → `main` @ `02882f65` · Alembic **032** · **not deployed** |
| **PR4** | Editable designer profile · My Models → FashionRise publish with explicit likeness consent · erase removes public copy · My Profile entry | **Merged** — #354 → `main` @ **`b6e70054`** · tip `b9011701` · Alembic **033** · **not deployed** |
| **Docs** | Social readiness plan after #354 | **Merged** — #355 → `main` @ **`82e93008`** |
| **Safety** | Durable public My Models cleanup + explicit Stars reward gates (weekly + streak) · symlink/quarantine/streak-boundary amend | **Merged** — #356 → `main` @ **`bd315691`** · tip `ab891ce0` · Alembic **034** · **not deployed** |
| **Docs status** | #356 merge + VPS staging-isolation STOP | **Merged** — #357 → `main` @ **`29e426eb`** |
| **035 fix** | Gallery check allows croquis-only My Models rows · **non-destructive downgrade** (refuse if croquis-only rows exist) | **Merged** — #358 → `main` @ **`e3809250`** · tip `4badbb8e` · Alembic **035** · **not deployed** |
| **Docs #358** | Merge status + NO-GO handoff | **Merged** — #359 → `main` @ **`73f13af3`** · tip `0c643d32` |
| **Prod preflight** | Read-only VPS release preflight (no mutations) | **COMPLETE 2026-11-16** · [#360](https://github.com/perielad2-netizen/FashionRise/pull/360) → `main` @ **`fc75fe46`** |
| **Prod DB backup** | One authorized `pg_dump -Fc` of `fashionrise_beta` | **COMPLETE** · `…/pm-pre-social-mig-backup-20261116T125955Z/fashionrise_beta.dump` |
| **Prod Social deploy** | Migrate **030→035** + BE/FE **`82e58571`** · rewards FALSE | **LIVE 2026-11-16** · smoke PASS · **0** Social star payouts |
| **UX hotfix #363** | Immersive full-viewport Discover · gallery `username` · auto Discover page · Follow cache keyed by viewer+designer | **MERGED + DEPLOYED** → `main` @ **`1cac14f0`** · tip `6c293475` · FE `1cac14f0-immersive-363` · Alembic **035** unchanged |
| **Reel chrome** | Pure algorithmic Discover only · no Following/Friends/Top/Top10–50 filters · full-bleed look · Reels chrome | **FE DEPLOYED** · `1ba10665-reel-chrome-365` · PR [#365](https://github.com/perielad2-netizen/FashionRise/pull/365) open · rollback `1cac14f0-immersive-363` |

**Product rules (publishing vs competition):** Users may publish **anytime**. A design enters the **current** competition week immediately and competes only that week (no auto re-entry). Sunday starts a new week and locks the previous week’s winners. Discover’s rolling 7-day freshness stays independent of the contest clock.

**Out of scope for Social track:** weekly themes, Fashion Battles/Remix/Wardrobe/AI Stylist, paid likes/boosts, new Stars billing, weekly app releases for competitions, Sunday-only publishing, private queues, scheduled reposts.

**Exact next step:** Hard-refresh Android QA on Designer Card + Discover avatar chips. Keep weekly/streak rewards **OFF**.

## Release roadmap (source of truth)

| Track | Status | Notes |
|---|---|---|
| **P4 Stars wallet ledger** | **CLOSED** | [#577](https://github.com/perielad2-netizen/FashionRise/pull/577) · alembic **050** · tip **`ebdb3921`** · owner smoke + reconcile **PASS** (2026-11-29) |
| **iOS App Store** | **Already published** | Live store app exists. Do **not** start a new 1.0 TestFlight / Codemagic IPA “first release” path. |
| **Android test app** | **Current gate** | Build from `main` (`b6e70054+`); Fitting Room UI default **ON** in `.env.native`. |
| **QA V2 Batches A–E** | **Merged** | Code on `main`; Android device validation still required before the next store milestone. |
| **AI Fitting Room** | **LIVE / ENABLED** | F1–F5 + Stars confirm + **gallery or camera** · FE tip **`7dfc22a9`** · BE `FITTING_ROOM_*` **ON** on VPS. |
| **Studio fabrics** | **LIVE** | Tip **`e9bbc42c`** · 12 starters (leather in / velvet out) · scale on select · #351 merged |
| **FashionRise Social** | **LIVE** · #349–#363 + **#371 designer profile** · Alembic **035** · rewards OFF · Reels chrome | Prod BE+FE **`11d1b685`** · rollback FE `322ea225-avatar-crop` · rollback BE `1cac14f0` |
| **Admin Stars / reward integrity** | **Recommended next (PM)** | Read-only Admin 2.0 monitoring from §8 / reward-integrity design — issued/purchased/earned/consumed/debt vs ledger |
| **iOS 1.0.1** | **Later** | Prepare only **after** Android QA approval. |
| **Gates** | Apple Stars purch/credit **ON** · Google purch/credit **OFF** · Fitting Room UI **ON** · weekly/streak rewards **LIVE** (post-#558) · native push foundation LIVE |

**Stop line:** No Codemagic iOS builds · no App Store submissions · no live push enable · no Stars purchasing enable · **no live weekly/streak Stars awards** · no further VPS mutations without PM authorize.

## FashionRise reel chrome #365 — FE LIVE (2026-11-16)

| Item | Result |
|---|---|
| Tip | **`40f68321`** · PR [#365](https://github.com/perielad2-netizen/FashionRise/pull/365) (open; FE tip deployed for QA) |
| Frontend | `/var/www/fashionrise/releases/40f68321-reel-chrome-365` · nginx symlink + reload · public `/version.json` sha `40f68321` |
| Backend | Unchanged · still **`1cac14f0`** · Alembic **035** · rewards OFF |
| UX | One algorithmic Discover feed (Reels-style) · Following/Friends/Top optional lists in ⋯ · full-bleed look · chrome inside image · username-only meta |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/1cac14f0-immersive-363 /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| QA note | Hard-refresh / clear site data if SW serves prior tip |

## FashionRise immersive UX #363 — PRODUCTION LIVE (2026-11-16)

Conditional PM approval correction applied, merged, and deployed BE+FE together (no Alembic change).

| Item | Result |
|---|---|
| Merge | [#363](https://github.com/perielad2-netizen/FashionRise/pull/363) → `main` @ **`1cac14f0`** · tip **`6c293475`** (viewer-scoped Follow cache) |
| Preserve | `/var/backups/fashionrise/pm-immersive-363-preserve-20261116T134350Z` · prior BE `82e58571` · FE `82e58571-social-035` · `.env` copy |
| Alembic | Remains **035** · no migration |
| Backend | Detached **`1cac14f0`** @ `/opt/fashionrise/src` · `fashionrise-api` **active** · `/health` **200** · OpenAPI `GalleryRead.username` present |
| Frontend | `/var/www/fashionrise/releases/1cac14f0-immersive-363` · nginx symlink + reload · loopback `:8099` **200** · public `version.json` sha `1cac14f0` |
| Reward flags (unchanged) | `FASHIONRISE_WEEKLY_REWARDS_ENABLED=false` · launch week `""` · `FASHIONRISE_STREAK_REWARDS_ENABLED=false` · start date `""` · `NATIVE_PUSH_*=false` · Fitting Room **ON** |
| API smoke | Discover rows include real usernames · competition `weekly_rewards_enabled=false` · Fitting Room preflight **200** · designs/my **200** · `star_payouts=0` |
| Mobile Playwright (~360px) | **21/21 PASS** — first look fills viewport · no Social fashion / Fair Discover copy · swipe · overlay Like/Rate/Comment/Follow · `@NoaPeri` · menu Profile/Looks/Create · nav exit · Studio + Fitting Room load |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/82e58571-social-035 /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| Rollback BE | `cd /opt/fashionrise/src && git checkout --detach 82e58571 && systemctl restart fashionrise-api` |
| Verdict | **Immersive FashionRise UX is LIVE.** Rewards stay **OFF**. |

## FashionRise Social — disposable isolated validation (2026-11-16) — PASS / PROD NO-GO

| Item | Result |
|---|---|
| #357 merge SHA | **`29e426eb`** |
| Source main SHA (validation base) | **`29e426eb`** (includes #356 @ `bd315691`) |
| Architecture | Local PostgreSQL 16 on agent host · DBs `fashionrise_disp_social_qa` + `fashionrise_disp_mig030_qa` · storage `/tmp/fr-disp-social/storage` · API `127.0.0.1:18010` · FE Vite `127.0.0.1:5177` · synthetic users/assets only |
| Isolation evidence | Never `fashionrise_beta` · never VPS `45.63.98.209` / `:8010` / `fashionrise.app` · AI/FASHN/IAP/push keys empty · `AI_WORKER_ENABLED=false` · reward flags FALSE + empty boundaries · no prod `.env` copy |
| Alembic empty→034 | **PASS** then upgraded to **035** after croquis-check finding |
| Alembic 030→034 (synthetic legacy) | **PASS** (legacy user/gallery survived) then **035** |
| Finding | Migrated DBs kept `ck_gallery_items_design_or_look` (design\|look only) after #033 added `croquis_id` — My Models publish failed on real Alembic DBs (create_all tests missed it) |
| Fix | Alembic **035** replaces check with design\|look\|**croquis** · model CheckConstraint aligned · **#358** |
| 035 downgrade (amended) | **Non-destructive:** if any gallery row is croquis-only, raise `RuntimeError` and stay on **035** — never auto-DELETE gallery/likes/comments/ratings/impressions/public images. Empty incompatible set → restore original check safely. Upgrade 034→035 unchanged. |
| Alembic-path regression | Disposable PG `fashionrise_disp_035_qa`: 034→035 insert croquis-only + look-only · 035→034 refuses with croquis-only present (content preserved) · downgrade succeeds after authorized test cleanup — **PASS** |
| BE/FE smoke | Register/login · profile edit · publish looks · Discover · Following · Friends circle · Top · competition group · My Models publish/erase · unpublish · account delete · FE home load — **PASS** |
| Cleanup / quarantine | Simulated unlink FAIL then retry SUCCESS · quarantine stays `quarantined` (not done) · private croquis retained · valid model key removed |
| Competition / streak | Explicit `tick_competitions` ×2 + streak check-in · **0** `star_payouts` · streak `rewards_enabled=false` · `stars_awarded=0` |
| Disposable cleanup | Prior social DBs dropped · 035 path test DB may remain local-only · **no VPS touch** |
| Verdict | Disposable Social stack **validated**. **Production remains NO-GO** — #358 now merged; still needs separate PM prod authorize. |

## FashionRise Social — PRODUCTION LIVE (2026-11-16)

PM-authorized coordinated rollout completed in one run. Pre-change backup retained; rewards remain OFF.

| Item | Result |
|---|---|
| #361 merge / pinned main | **`82e58571`** |
| Backup reconfirm | Path/size/SHA-256 matched prior record · Alembic was **030** |
| Preserve | `/var/backups/fashionrise/pm-social-deploy-preserve-20261116T130503Z` · prior BE `df93307a` · FE `e9bbc42c` · `.env` copy |
| Migration | Quiet window (API/worker stopped) · `alembic upgrade head` **030→035** · current **035** · check `ck_gallery_items_design_look_or_croquis` |
| Backend | Detached checkout **`82e58571`** @ `/opt/fashionrise/src` · `fashionrise-api` + `ai-worker` **active** · `/health` **200** |
| Reward flags (explicit) | `FASHIONRISE_WEEKLY_REWARDS_ENABLED=false` · launch week `""` · `FASHIONRISE_STREAK_REWARDS_ENABLED=false` · start date `""` · Fitting Room **unchanged** (`FITTING_ROOM_ENABLED=true`) |
| Frontend | Release `/var/www/fashionrise/releases/82e58571-social-035` · nginx symlink + reload · loopback **200** |
| Smoke (synthetic users only) | Auth register/login/me · profile edit · Discover/Following/`circle`/Top10 · Friends · competition status (`weekly_rewards_enabled=false`) · streak check-in (`rewards_enabled=false`, `stars_awarded=0`) · My Looks · designs/my · personal-croquis · Fitting Room preflight · My Models publish reject-missing · impressions · **PASS** |
| Stars payouts | **`star_payouts` count = 0`** before and after smoke |
| Cleanup queue | Table present · pending empty at deploy · module importable |
| Synthetic cleanup | `pm_social_smoke*@example.com` users deleted after smoke |
| Remaining | No restore drill · no isolated staging · rewards intentionally OFF · Android QA continues separately |
| Verdict | **FashionRise Social is LIVE.** Weekly/streak Stars remain **OFF**. |

## FashionRise Social — authorized production DB backup (2026-11-16) — DONE (pre-deploy)

Authorized scope: merge docs **#360** + **one** complete `fashionrise_beta` custom-format dump + non-destructive archive verification. **No** Alembic change, deploy, restart, `.env` edit, restore, or cron change.

| Item | Result |
|---|---|
| #360 merge | **`fc75fe46`** · tip `4147da97` |
| Target | Local peer `postgres` → DB **`fashionrise_beta` only** · Alembic **030** before/after |
| Method | `pg_dump -Fc` (did **not** run unmodified `deploy/backup_postgres.sh` — wrong default DB/path/format) |
| Destination (host-only) | `/var/backups/fashionrise/pm-pre-social-mig-backup-20261116T125955Z/fashionrise_beta.dump` · dir **0700** · file **0600** root:root |
| Completed (UTC) | **2026-11-16T13:00:02Z** · duration ~7s · `pg_dump` exit **0** |
| Size / checksum | **180,501,856** bytes · SHA-256 **`198ecc92211a2a91aa6d0c6686dcc6afa4c85cf066d5c030ac79786ac630bd83`** |
| PostgreSQL | **16.15** (Ubuntu 16.15-0ubuntu0.24.04.1) |
| `pg_restore --list` | exit **0** · TOC has `alembic_version`, `users`, `gallery_items`, `personal_croquis`, `user_consent_events` · **42** TABLE DATA entries · Social tables absent (expected at 030) |
| Restore drill | **NOT performed** — list verifies readability only |
| Post-backup prod | Alembic still **030** · `/health` **200** · `fashionrise-api`/`postgresql`/`nginx` **active** · BE **`df93307a`** · FE **`e9bbc42c`** unchanged |
| Data handling | Backup **stays on VPS** · not copied to GitHub/agent · no credentials in docs |
| Remaining blockers | No isolated staging · large tip jump · must set reward flags FALSE on deploy · **no verified restore drill** |
| Next | Separate PM authorize migrate **030→035** + BE/FE deploy |

## FashionRise Social — read-only production preflight (2026-11-16) — NO-GO

Authorized scope: merge docs **#359** + **read-only** VPS inspection only. **No** `pg_dump` / migrate / deploy / restart / `.env` edit performed.

| Area | Finding |
|---|---|
| #359 merge | **`73f13af3`** (docs-only) · tip `0c643d32` |
| Repo main / Alembic | **`73f13af3`** · single head **035** · chain 030→035 |
| Prod host | `appserver` / `45.63.98.209` · disk **44G/112G used (64G free, 41%)** |
| Prod BE | **`df93307a`** (detached HEAD @ `/opt/fashionrise/src`) · unit `fashionrise-api` **active** · WD `/opt/fashionrise/src/backend` · `:8010` |
| Prod FE | **`e9bbc42c-leather-scale-ux`** → `/var/www/fashionrise/current` · nginx root OK · tip unchanged vs prior inspection |
| Prod Alembic | **`030`** (`fashionrise_beta`, size **275 MB**) · Social tables **absent** (no impressions/competitions/star_payouts/login_streaks/cleanup queue/croquis_id) |
| Gallery | **7** rows · all design\|look · **0** croquis-only · check still `ck_gallery_items_design_or_look` |
| Health | Local `GET /health` **200** `{"status":"ok"}` · openapi/docs **200** · gallery **200** · profiles/me **401** · public `/api/v1/health` **403** (edge) · loopback `:8099` **200** |
| Feature gates (prod `.env`) | `ENVIRONMENT=production` · `FITTING_ROOM_ENABLED=true` · `AI_WORKER_ENABLED=false` · `NATIVE_PUSH_IOS/ANDROID=false` · **all `FASHIONRISE_*_REWARDS_*` UNSET** (code defaults FALSE when new BE lands) · `LOCAL_STORAGE_ROOT=/var/lib/fashionrise/storage` (**1.5G**) · `OPENAI_API_KEY` empty · `FASHN_API_KEY` present |
| Unexpected drift | **None** vs prior report (still BE `df93307a` / FE `e9bbc42c` / Alembic **030** / Social not live) |
| Staging | **None** — no `/opt/fashionrise-staging`; smoke-loopback proxies **same** prod API/FE |
| Backup script | Present: `/opt/fashionrise/src/deploy/backup_postgres.sh` → default `/var/lib/fashionrise/backups` (**directory missing**) · **no cron/timer** for FashionRise dumps |
| Newest DB dump | `/var/backups/fashionrise/public-reg-stage1-20261111T190454Z/fashionrise_beta.sql.gz` + `.dump` · **~113h old** (2026-11-11 19:05 UTC) · ~156–157 MB · **gzip -t OK** · **`pg_restore -l` OK** · **not a verified restore drill** |
| Code/FE rollback assets | FE releases retained (`5bf9f879`, `7dfc22a9`, …) · `/var/backups/fashionrise` deploy snapshots · **no** current `/var/lib/fashionrise/backups` dump set |
| Migration review 030→035 | Additive creates/indexes + check swaps · prod schema matches **030** baseline · **035** preserves design/look rows · **034** creates cleanup queue + streak reward columns · low row counts → short locks; brief API quiet window recommended, not multi-hour downtime |
| Schema rollback after migrate | Prefer **leave Alembic forward** · redeploy prior BE/FE · **035/033 downgrades fail-closed** with croquis/consent data · restoring an older dump after new user writes **loses those writes** (not zero-data-loss) |
| Verdict | **NO-GO for migrate/deploy.** Preflight complete. Blockers: **no fresh pre-change DB backup**, no restore drill, no isolated staging, reward flags must be set explicitly FALSE on deploy, large code jump `df93307a`→`e3809250+`. |

### Recommended production sequence (only after separate PM OK)
1. ~~Fresh `pg_dump -Fc` of `fashionrise_beta`~~ **DONE** — `…/pm-pre-social-mig-backup-20261116T125955Z/fashionrise_beta.dump`
2. Snapshot/preserve current BE SHA `df93307a` + FE symlink `e9bbc42c` (+ prior FE dirs)
3. Brief quiet window → `alembic upgrade head` (**030→035**) → confirm `alembic current=035`
4. Deploy BE @ `e3809250`/`fc75fe46+` with **explicit** `FASHIONRISE_WEEKLY_REWARDS_ENABLED=false`, `FASHIONRISE_STREAK_REWARDS_ENABLED=false`, empty launch boundaries; **keep** Fitting Room gates unchanged
5. Deploy matching FE Social tip; `nginx -t` + reload only as needed for FE symlink
6. Smoke Social + cleanup queue + confirm **zero** weekly/streak payouts + Fitting Room/Studio/auth OK

## FashionRise Social — #358 MERGED (2026-11-16) — PROD NO-GO

| Status | Detail |
|---|---|
| Merge | **#358** → `main` @ **`e3809250`** (merge commit) · tip **`4badbb8e`** · PM-approved |
| Alembic on `main` | Single head **035** (`035_gallery_croquis_check`) · linear **030→031→032→033→034→035** · no extra heads |
| Pre-merge verify | Focused BE **25 passed** (incl. Alembic-path 034↔035) · `alembic heads` → **035** |
| Upgrade | 034→035 replaces `ck_gallery_items_design_or_look` with design\|look\|**croquis** |
| Downgrade | **Non-destructive:** croquis-only rows → `RuntimeError`, stay on 035; no auto-DELETE of gallery/engagement/media |
| Disposable Social E2E | Prior isolated local validation **PASS** (rewards FALSE, 0 payouts) — not re-run |
| Alembic-path regression | Disposable PG 034→035 inserts · refuse 035→034 with croquis-only · clean downgrade — **PASS** |
| Production now | Still Alembic **030** · BE tip `df93307a` · FE tip `e9bbc42c` · Social **NOT DEPLOYED** (read-only VPS inspection; unchanged) |
| Safety flags (code defaults) | `FASHIONRISE_WEEKLY_REWARDS_ENABLED=false` · `FASHIONRISE_STREAK_REWARDS_ENABLED=false` · launch boundaries **empty** |
| Hard stop | No VPS migrate/deploy · no live Stars · no purchasing/push/Codemagic/store · no Android QA disruption |
| Next | **Separate PM production authorization** for first prod operation (backup → 030→035 → BE/FE → smoke) |

## FashionRise Social — #356 MERGED + staging isolation STOP (2026-11-16)

| Status | Detail |
|---|---|
| Merge | **#356** → `main` @ **`bd315691`** (merge commit) · tip **`ab891ce0`** · PM-approved |
| Alembic on `main` | Head **034** (`034_public_cleanup_reward_gates`) — queue table + `reward_streak` / `last_reward_checkin_date` |
| Local reconfirm | BE `test_public_cleanup_reward_gates` + `test_competition_hardening` **26 passed** · FE `tsc --noEmit` green · Runway/Auth vitest **21 passed** |
| Public cleanup | Durable `public_media_cleanup_queue` · symlink check before `resolve()` · quarantine unmappable keys · never silent discard |
| Reward gates | Weekly + streak defaults **FALSE** · empty launch boundaries · `credit_payout_idempotent` blocks pre-launch weekly credit · streak payouts require activation date |
| Staging isolation probe | VPS `appserver` / `45.63.98.209` has **one** FashionRise runtime: `ENVIRONMENT=production`, DB **`fashionrise_beta`**, nginx **`fashionrise.app`**, API `:8010`, FE `/var/www/fashionrise/current` → `e9bbc42c`. No `/opt/fashionrise-staging`, no staging DB, no separate staging secrets/storage. `fashionrise-smoke-loopback` (:8099) proxies the **same** prod API/FE. |
| Staging actions | **STOPPED** — would modify production. No backup / migrate / deploy / smoke performed on the VPS. |
| Production now | Still on Alembic **030**, BE tip `df93307a`, FE tip `e9bbc42c` · Social **not** live · reward flags unset/FALSE |
| Blocker | Need an isolated FashionRise staging (separate DB + storage + `.env` + API/FE or confirmed disposable clone) before STEP 2 can complete |
| Next | PM provides staging isolate **or** explicitly authorizes a disposable local/container staging plan · then migrate **034** + smoke with flags FALSE · then separate PM prod authorize |

## FashionRise Social — PM go / no-go report (post-read-only preflight)

| Item | Result |
|---|---|
| Main HEAD | **`73f13af3`** (#359 docs) · Social code via #358 @ **`e3809250`** |
| Alembic on `main` | Head **035** · single linear chain · no conflicts |
| Feature/safety PRs | #349–#359 **merged** |
| Disposable validation | Isolated local Social E2E **PASS** · Alembic-path 034↔035 **PASS** |
| Read-only prod preflight | **COMPLETE** — baseline matches prior report · migrations compatible · **no mutations** |
| Weekly / streak rewards | Prod flags **UNSET** · code defaults **FALSE** · must set explicitly on deploy · disposable **0** payouts |
| Production backup | **Fresh `-Fc` dump COMPLETE** (2026-11-16T13:00:02Z) · `pg_restore --list` OK · **restore drill not verified** |
| Remaining blockers | No staging isolate · large BE tip jump · explicit reward env lines · no restore drill |
| Verdict | **Superseded — Social LIVE** after PM-authorized migrate/deploy @ **`82e58571`** / Alembic **035**. Rewards remain OFF. |

### Exact proposed production rollout order (only after separate PM OK)
1. Read-only preflight + verify backup tooling (`deploy/backup_postgres.sh` / `pg_dump` of `fashionrise_beta`)
2. Production PostgreSQL backup; confirm restore point
3. `alembic upgrade head` **030 → 035** (031→032→033→034→**035**); confirm `alembic current=035`
4. Deploy matching BE at `e3809250` (or PM-pinned tip) with reward flags **FALSE** and launch boundaries **empty**
5. Deploy matching FE tip with Social surfaces; keep Stars award messaging gated off
6. Smoke FashionRise Social: Discover / Following / worldwide Top / profiles / My Models publish-unpublish / erase / account-deletion cleanup
7. Verify public cleanup queue (valid keys drain; quarantine stays unresolved)
8. Verify weekly rewards **OFF** · streak rewards **OFF** · **zero** competition/streak payouts
9. Confirm Fitting Room, Studio, and authentication unaffected
10. Only later (further PM OK): set launch Sunday + enable weekly/streak flags

### Production rollback (if a future authorized deploy fails)
| Layer | Action |
|---|---|
| FE | `ln -sfn` prior release under `/var/www/fashionrise/releases/…` · `nginx -t` · reload |
| BE | Redeploy prior API checkout/unit; leave Alembic **035** in place if applied (additive) — do **not** force-downgrade; 035→034 refuses when croquis-only gallery rows exist |
| Rewards | Keep `FASHIONRISE_*_REWARDS_ENABLED=false`; empty launch boundaries |
| Data | Preserve user gallery/engagement; unpublished gallery rows + pending/quarantined cleanup queue for operator follow-up · restore from pre-migrate `pg_dump` if schema must revert |

## FashionRise Social — production readiness plan (do not deploy)

Covers merged **#349 / #352 / #353 / #354** (+ docs #355). **Separate PM authorization required before any production step.**

### Safety defaults (unchanged until explicit PM OK)
- No production deploy · no live weekly Stars awards · no Stars purchasing · no push activation · no Codemagic/iOS builds or store submissions · Android QA builds remain on current gate
- Reward flags default **FALSE** even after safety PR merges

### Pre-activation: durable public image cleanup (implemented in safety PR)
| Item | Detail |
|---|---|
| Was | Best-effort post-commit unlink that could silently orphan public files |
| Now | Durable `public_media_cleanup_queue` + validated public-only unlink + automatic retry on competition tick loop |
| Gate | Safety PR **merged** · **isolated staging** verify required before Social prod activation |

### Migrations
1. Backup DB
2. `alembic upgrade head` through **034** on production (031 → 032 → 033 → **034** public cleanup queue)
3. Confirm `alembic current` = **034** before cutting traffic to new API
4. Keep `FASHIONRISE_WEEKLY_REWARDS_ENABLED=false` and `FASHIONRISE_STREAK_REWARDS_ENABLED=false` until PM launch OK; set `FASHIONRISE_WEEKLY_REWARDS_LAUNCH_WEEK_START` to the first Sunday UTC week that may receive prizes

### Deploy order
1. **DB migrate to 034** (additive queue table + prior Social migrations)
2. **Backend API** including safety tip (cleanup + reward gates)
3. **Frontend tip** (Discover / Following / Top / My Profile / My Models + non-misleading streak/prize UI)
4. Smoke Social surfaces with reward flags **FALSE**
5. Only later (separate PM OK): enable weekly/streak flags + launch week boundary

### Existing production data compatibility
- Additive migrations only; existing gallery looks / friends / profiles continue
- Pre-033 rows: `croquis_id` NULL (looks/designs unchanged)
- New consent purpose ignored until My Models publish is used
- Competition/streak tables empty until first tick / first check-in — no backfill of past weeks required for “start clean”

### Feature coherence (Discover · Following · rankings · profiles · My Models)
| Surface | Behavior after activation |
|---|---|
| Discover | Fair 7-day ranking + impressions (#352) |
| Following | Follow graph feed (#349) |
| Worldwide Top | Global likes/ratings unchanged by weekly groups (#353) |
| Profiles | Public stats + published looks; private inventory hidden; My Profile edit (#349/#354) |
| My Models publish | Explicit consent → public copy → same Discover / Top / competition enrollment paths (#354) |
| Erase / unpublish | Gallery row removed immediately; public bytes via durable cleanup (blocker above) |

### Safe first-week competition initialization (no retroactive Stars)
1. Deploy with **settlement Stars OFF** or competition tick **not** awarding until PM greenlight (keep status GET read-only; do not run settle cron that credits until authorized)
2. On first authorized open: create **current** Sunday-UTC week only — do **not** invent historical weeks for prize catch-up on first boot
3. If catch-up settle is enabled later: only settle weeks that existed with live contest participation after go-live; never credit pre-activation historical activity
4. Enrollment remains publish/like/comment/rate going forward; worldwide Runway rankings stay global

### Seven-day login streak — no repeat payouts
- Same UTC day: `FOR UPDATE` + early return · `rewarded_this_checkin=false` · **0 Stars**
- Reward only when `current_streak % 7 == 0` via `credit_payout_idempotent` with unique `payout_key` (`streak:{user}:{date}:cycle{n}`) · unique `star_payouts.payout_key` prevents double credit under concurrency
- Verify in staging: double check-in same day · two parallel check-ins · seventh-day reward once only

### Rollout / rollback
| Step | Action |
|---|---|
| Rollout | Migrate **034** → BE → FE tip → smoke feeds/profile/My Models (flags FALSE) → (later) enable settlement Stars under separate PM OK |
| FE rollback | `ln -sfn` prior tip under `/var/www/fashionrise/releases/…` · `nginx -t` · reload (Social UI absent / older tip) |
| BE rollback | Redeploy prior API build; leave **034** in place if already applied (additive) — do **not** downgrade if queue / `croquis_public_share` consent rows exist |
| Competition OFF | Disable settle/tick credit path; status GET stays read-only · no prize cron |
| Data | Gallery rows for My Models can be unpublished via API; durable queue drains orphans |

### Verification already on `main` (pre-deploy)
- #356 local reconfirm: BE cleanup/gates + competition hardening **26 passed** · FE `tsc` green · Runway/Auth **21 passed**
- #354 local: BE `test_profile_models_publish` **5 passed** · FE `tsc` green · RunwayScreen **13** + AuthProvider **6**
- #353 local: competitions/streak hardening suites previously green
- GitHub Actions check runs: **none configured** on these branches
- Staging VPS validation: **blocked** — no isolated FashionRise staging (prod-only host)

### Next engineering action
1. ~~PM merge production-safety PR~~ **DONE** — #356 @ **`bd315691`**
2. ~~Docs #357~~ **DONE** @ **`29e426eb`**
3. ~~Disposable isolated Social validation~~ **DONE** (local) — found/fixed croquis gallery check as **035**
4. ~~PM re-approve + merge amended #358~~ **DONE** — #358 @ **`e3809250`** · tip `4badbb8e` · Alembic **035**
5. **Separate PM authorization** for production activation (backup → migrate **030→035** → BE/FE); keep live Stars OFF until a further OK

## FashionRise Social PR4 — Profile editor + My Models publish (2026-11-16) — MERGED / #354

| Status | Detail |
|---|---|
| Profile | Self edit display name / bio / avatar via existing `PUT /profiles/me` + uploads · FriendProfilePanel editor when `isSelf` |
| My Profile | FashionRise header **My Profile** for every signed-in user (incl. zero published) · opens own panel + Edit form · follow preserved for others |
| Privacy | Public `GET /profiles/{id}` never returns private design inventory (`designs_count=0`) · no email/account secrets |
| My Models | `POST/DELETE /personal-croquis/{id}/publish` · accepted generated still only · copies to public uploads · never private asset URLs · never auto-publish / fitting-room photos |
| Erase P0 | Permanent My Model erase also removes owned FashionRise gallery row + public upload copy · repeated erase safe · cannot re-publish erased · private models unaffected |
| Account delete | Captures croquis-linked public upload keys before user CASCADE · unlinks after commit |
| Consent | New purpose `croquis_public_share` · explicit checkbox · Alembic **033** |
| Feeds | Published models enter existing Discover / worldwide / competition enrollment paths unchanged |
| QA | BE `tests/test_profile_models_publish.py` **5 passed** · FE `tsc --noEmit` green · RunwayScreen **13** + AuthProvider **6** (reconfirmed at merge) |
| Merge | **#354** → `main` @ **`b6e70054`** · tip **`b9011701`** · Alembic **033** |
| Constraints | No reward/group/streak changes · Android QA isolated · no iOS/store/push/purchase/prod deploy |
| Production | **Not deployed** · no live Stars awards |
| Next | Durable public-image cleanup PR → then PM-authorized Social activation |

## FashionRise Social PR3 — Weekly competitions + streak (2026-11-16) — MERGED / #353

| Status | Detail |
|---|---|
| Clock | Sunday 00:00 UTC → next Sunday 00:00 UTC (exclusive) · background tick settles **all outstanding** past weeks in order |
| Publishing | **Anytime** — enters current week only · no Sunday-only gate · no auto re-entry · profile visibility retained |
| Enrollment | Auto on **publish / like / comment / rate** (same write txn) — FashionRise screen **not** required |
| Groups | ≤50k/group · `FOR UPDATE` week lock · conditional capacity bump · sticky · least-filled preference |
| Awards | Top Design / Designer / Community Champion (50★) · Supporter / Commenter / Rater (20★) · one award/user · max 50★ · idempotent `star_payouts` |
| Abuse | Shared `qualifying_comments()` for **Top Design / Designer / Champion / Commenter** · ≥12 chars · de-dupe · ≤2/design/viewer · supporter/rater capped per designer · prize scoring only |
| Runway | Top 10/20/50 + Discover/Following/Feed stay **worldwide** (unchanged ranking behavior) |
| Streak | Auth shell foreground visit · UTC day · `FOR UPDATE` same-user check-in · 7→10★ |
| Settlement | Concurrent workers: week row lock · idempotent `star_payouts` · catch-up past weeks |
| Reads | `GET /competitions/status` is **read-only** (no enroll / settle / Stars side effects) |
| API | `GET /competitions/status` · `GET /competitions/awards` · `GET|POST /competitions/streak*` · Alembic **032** (unchanged) |
| FE | Competition strip · AuthProvider streak check-in |
| QA | Design-score spam regression · threaded settle/check-in · prior award/streak suites green |
| Merge | **`02882f65`** on `main` · local BE 19 + FE 18 focused checks green · no GitHub Actions checks configured on branch |
| Production | **Not deployed** · no live competition settlement / Stars awards from this merge |
| Constraints | No store/push/Stars purchase · Android QA isolated |
| Next | Covered by **PR4** profile + My Models publish |

## FashionRise Social PR2 — Fair Discovery (2026-11-16) — MERGED / #352

| Status | Detail |
|---|---|
| Product | Global **Discover** tab (default) — fair ranking across creators |
| Ranking | 7-day eligibility · cold-start exposure · engagement / unique impressions · ≤2 looks/creator **per page** · exclude-based load-more |
| Impressions | **IntersectionObserver** (≥55% visible) only — never on API batch load · unique viewer×design · no self · savepoint upsert + **SQL `col=col+1`** aggregate bumps (multi-viewer safe) |
| Candidates | Under 10k: full 7-day pool · over 10k: **per-day stratified quota** (cold-start first) — not newest-only cut |
| API | `GET /gallery?sort=discover&exclude=` · `POST /gallery/impressions` · Alembic **031** |
| Preserved | Following · Friends circle Feed · Top 10/20/50 · existing publish/`destination:'runway'` |
| Merge | **#352** → `main` @ **`fad2ae3c`** |

## FashionRise Social PR1 — feed / profiles / nav (2026-11-16) — MERGED / #349

| Status | Detail |
|---|---|
| Product | FashionRise social surface (not Runway 2.0) |
| FE | Home featured FashionRise above Create · nav FashionRise after Create · Following tab (`sort=following`) · designer profile follow + stats |
| Reuse | Existing `/gallery`, `/profiles/{id}/follow*`, Friends circle, publish consent |
| Merge | **#349** → `main` @ **`fac4940d`** (PM approved) |

## Studio fabrics — leather + scale-on-select (2026-11-16) — tip LIVE / #351

| Status | Detail |
|---|---|
| Change | Add **black leather** + **brown leather** · remove **blue velvet** (and charcoal wool) · keep 12 · scale panel on select under Create/Upload · preview + slider only (no Fine/Medium/Coarse) |
| Staples | Blue denim · White silk · Black cotton · Brown corduroy · Black leather · Brown leather · Blush chiffon |
| Kept AI | Gold glitter · White lace · Offwhite satin · Stockings · Stitch jeans |
| Merge | **#351** → `main` @ **`f710af8d`** |
| Production FE tip | **`e9bbc42c`** → `/var/www/fashionrise/releases/e9bbc42c-leather-scale-ux` · prior `5bf9f879-fabric-scale-12` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/5bf9f879-fabric-scale-12 /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Studio fabrics — 12 starters + universal pattern scale (2026-11-16) — tip prior / #350

| Status | Detail |
|---|---|
| Change | Dropped weak procedural first-6 · 12 image starters · pattern scale for **all** fabrics · AI/upload in same grid · Fine/Medium/Coarse + live preview · larger pink Create/Upload |
| Staples | Blue denim · White silk · Black cotton · Brown corduroy · Blush chiffon · Charcoal wool |
| Kept AI | Gold glitter · Blue velvet · White lace · Offwhite satin · Stockings · Stitch jeans |
| Merge | **#350** → `main` @ **`5bf9f879`** |
| Production FE tip (superseded) | **`5bf9f879`** → `/var/www/fashionrise/releases/5bf9f879-fabric-scale-12` · prior `79d9876c-brush-preview-white` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/79d9876c-brush-preview-white /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Fitting Room — camera + gallery (2026-11-16) — tip LIVE / #346

| Status | Detail |
|---|---|
| Change | My Photo + clothing: gallery **and** camera (`capture=environment`) · per-piece Replace/Camera |
| Native | iOS usage strings · Android `CAMERA` permission |
| Merge | **#346** → `main` @ **`7dfc22a9`** |
| Production FE tip | **`7dfc22a9`** → `/var/www/fashionrise/releases/7dfc22a9-fitting-room-camera` · prior `e75ad0c3-brush-size-preview` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/e75ad0c3-brush-size-preview /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Studio polish — brush size preview contrast (2026-11-16) — tip LIVE / #344

| Status | Detail |
|---|---|
| Bug | Light Brush sheet size preview looked white-on-white; hard to see Size changes (gold/cream/white) |
| Fix | Stroke uses real brush color · dark checker preview wells · contrast edge for near-white |
| Merge | **#344** → `main` @ **`e75ad0c3`** |
| Production FE tip | **`e75ad0c3`** → `/var/www/fashionrise/releases/e75ad0c3-brush-size-preview` · prior `d5a3ebf9-friends-keyboard` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/d5a3ebf9-friends-keyboard /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Runway bugfix — Friends keyboard black square (2026-11-15) — tip LIVE / #342

| Status | Detail |
|---|---|
| Bug | Runway → Friends → Add friend by username: keyboard opens with large black/navy void; typing does nothing |
| Root cause | Soft keyboard shrank `#root` via `--fr-vv-height` **and** Friends padded by the same occlusion (`keyboardPad`) + `scrollIntoView(center)` |
| Fix | Keep layout height while editable focused · remove Friends `keyboardPad` · `scrollIntoView(nearest)` + re-focus |
| Merge | **#342** → `main` @ **`d5a3ebf9`** |
| Production FE tip | **`d5a3ebf9`** → `/var/www/fashionrise/releases/d5a3ebf9-friends-keyboard` · prior `df93307a-magic-both-sleeves` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/df93307a-magic-both-sleeves /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## GitHub open issues — IRRELEVANT (owner 2026-11-15)

**Directive:** Treat the following open GitHub issues as **outdated / irrelevant**. Do **not** triage, implement, reopen discussion, or prioritize them. Agent tokens cannot close GitHub issues (403); owner will close later from a PC. **No merges** associated with this cleanup.

| # | Title (snapshot) | Status |
|---|---|---|
| 166 | P0: Regular OpenAI Try On fails for everyday top/shorts after FASHN changes | **IRRELEVANT — ignore** |
| 164 | FASHN fidelity: preserve swimwear cut/gradient + remove amount from button | **IRRELEVANT — ignore** |
| 161 | P0 FASHN mobile review: Confirm unreachable + verify garment plate fidelity | **IRRELEVANT — ignore** |
| 159 | P0: Fashion Magic rejects `reference_model_id=personal` | **IRRELEVANT — ignore** |
| 158 | P0: Create My Croquis blocked — Vite consent notice env | **IRRELEVANT — ignore** |
| 156 | P0 Try On Person: swimwear moderation + contradictory prompt | **IRRELEVANT — ignore** |
| 154 | Try On Person V2: garment print/accessory fidelity | **IRRELEVANT — ignore** |
| 151 | P0: My Croquis library tab | **IRRELEVANT — ignore** |
| 148 | P0 Studio: personal croquis switch draft conflict | **IRRELEVANT — ignore** |
| 135 | Create My Croquis V1 planning | **IRRELEVANT — ignore** |
| 131 | Release checkpoint: reconcile issues/PRs baseline | **IRRELEVANT — ignore** |
| 124 | P0: Fractional measurements + artwork vs specs | **IRRELEVANT — ignore** |
| 83 | Future: Create Real Design tech-pack PDF | **IRRELEVANT — ignore** |
| 54 | P1: Magic image edit fails for swimwear/shorts | **IRRELEVANT — ignore** |
| 42 | Matching rear croquis + independent Front/Back | **IRRELEVANT — ignore** |
| 18 | Registration — invites vs public signup | **IRRELEVANT — ignore** |
| 17 | WEB-V3B: Delete saved designs from My Designs | **IRRELEVANT — ignore** |

## Magic bugfix — missing short sleeve (2026-11-15) — tip LIVE / #339

| Status | Detail |
|---|---|
| Bug | Studio had **both** short metallic sleeves filled; Magic Look dropped the hip/bent-arm sleeve (one-shoulder) |
| Root cause | `detectBilateralSleevesFromFills` required page-edge fills (22%/78%); short croquis sleeves (~30–70%) never got keep-both · enhancement “match the better side” encouraged dropping the weaker sleeve |
| Fix | Soften detection (~30%/70% + lobes) · `sleeves_both=1` + leading keep-both note · enhancement copy keeps both drawn sleeves |
| Merge | **#339** → `main` @ **`df93307a`** |
| Production FE tip | **`df93307a`** → `/var/www/fashionrise/releases/df93307a-magic-both-sleeves` · prior `82ae0ab3-fitting-room-exif` |
| Production BE | **`df93307a`** @ `/opt/fashionrise/src` · `fashionrise-api` + `fashionrise-ai-worker` **active** · `/health` ok · `/ready` database ok |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/82ae0ab3-fitting-room-exif /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## Fitting Room bugfix — result rotated 90° (2026-11-15)

| Status | Detail |
|---|---|
| Bug | Portrait phone JPEGs display upright in UI (EXIF) but try-on used sideways pixels → result flipped 90° |
| Fix | FE bakes EXIF via `createImageBitmap`→PNG · BE `_decode_png` runs `ImageOps.exif_transpose` → upright PNG |
| Branch | `cursor/web-fitting-room-exif-77c6` |

## Studio bugfix — Fill wiped charcoal/airbrush (2026-11-15)

| Status | Detail |
|---|---|
| Bug | Fill soft-clipped shade strokes (`garmentMask`) via destination-in → charcoal/airbrush looked deleted |
| Fix | Disable garment soft-clip in paint path · charcoal/airbrush defaults `garmentMask=false` |
| Branch | `cursor/web-fill-preserve-shade-77c6` |

## Studio polish — remove rect area erase (2026-11-15)

| Status | Detail |
|---|---|
| Change | Removed dotted-square **Rectangular eraser** from FloatingToolRail + ImmersiveToolbar (minimized + full) |
| Keep | Freehand **Eraser** · Fill · Eyedropper · Clear |
| Guard | `selectTool('rectErase')` remaps to `'erase'` |
| Branch | `cursor/web-remove-rect-erase-77c6` |

## Studio polish — fill toast + brush color (2026-11-15) — tip LIVE / PR #334

| Status | Detail |
|---|---|
| Tip | **`52355f1e`** → `/var/www/fashionrise/releases/52355f1e-brush-fill-color` · prior `751fe332-fitting-room-enable-333` |
| Fill | Removed redundant **Region filled / Got it** notice after successful flood fill |
| Brush color | Brush modal no longer uses native `<input type="color">` (Android Hebrew system picker); opens **`ProfessionalColorPicker`** — same **Choose color** as Materials |
| PR | [#334](https://github.com/perielad2-netizen/FashionRise/pull/334) `cursor/web-brush-fill-color-77c6` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/751fe332-fitting-room-enable-333 /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |

## AI Fitting Room — LIVE (2026-11-15)

| Status | Detail |
|---|---|
| Scope | **F1–F5** only (My Photo · Choose Clothing · AI Try-On · Build Outfit · Save/Share). No Wardrobe / Stylist / shopping / new billing. |
| Merge | **#332** (`1b12f6ab`) F1–F5 + FASHN Max swimwear · **#333** (`751fe332`) Stars confirm + FE enable + clean Try on label — **both on `main`** |
| Production FE tip | **`751fe332`** → `/var/www/fashionrise/releases/751fe332-fitting-room-enable-333` · public `/version.json` matches · prior tip `adf65fde-fitting-room-stars-confirm` |
| Production BE | `FITTING_ROOM_ENABLED=true` · `FITTING_ROOM_LIVE_HTTP=true` · `AI_STARS_FITTING_ROOM_COST=10` · `AI_STARS_TRY_ON_PERSON_COST=20` · FASHN Max live (owner allowlist) · Nginx allowlist **`/api/v1/ai/fitting-room/*`** |
| Stars | Flat **20** per successful try-on · Magic-style **`AiSpendConfirmDialog`** before enqueue · pink **Try on** / **Retry** labels have **no −20 text** · no charge on failure · no “−20 on success” generating copy |
| FE flags | `isFittingRoomUiEnabled()` defaults **ON** when unset · `.env.native` + `.env.production.example` set `VITE_FITTING_ROOM_UI_ENABLED=true` |
| BE flags (repo) | `FITTING_ROOM_*` remain fail-closed **OFF** in code defaults; **ON** only via VPS `.env` |
| Key UX locks | Person + clothing: **gallery or camera** (not camera-only) · no Left/Right compare slots · Saved: Download / Share / Delete · no Back to Studio · no header concept/Stars cost note |
| Quality path | OpenAI try-on first · moderation / blocked → silent **FASHN Try-On Max** (quality·2k, preserve skin, ignore props) especially swimwear/lingerie · v1.6 fallback |
| Core code | BE `backend/app/services/fitting_room.py` + routes/schemas/worker · FE `FittingRoomScreen.tsx` · `fittingRoomStore` · `fittingRoomApi` · `fittingRoomUi.ts` |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/adf65fde-fitting-room-stars-confirm /var/www/fashionrise/current && nginx -t && systemctl reload nginx` (or earlier `b69ffb25-looks-magic-top-clip-331` if Fitting Room must be absent) |
| Android | Native shell builds from `main` include Fitting Room entry (Home/Studio gates) against prod API |
| Out of scope | Fabricate AI results · charge Stars on failure · migrations · Android/iOS store submit · Wardrobe/Stylist |

### Fitting Room implementation checklist (do not re-litigate)

- [x] F1 person photo session (IndexedDB)
- [x] F2 clothing / outfit pieces session
- [x] F3 AI try-on job + poll + result image
- [x] F4 build outfit collage input
- [x] F5 save / share / download (no compare slots)
- [x] Flat 20 Stars debit-on-success only
- [x] Stars confirm dialog (Magic pattern)
- [x] OpenAI → FASHN Max moderation fallback
- [x] Nginx `/ai/fitting-room/*` allowlisted
- [x] FE enabled for web tip + Android `.env.native`
- [x] Merged to `main` (#332 + #333)

## Android QA polish (2026-11-14) — #322 LIVE

| Status | Detail |
|---|---|
| Tip | **`4c5b859c`** · FE `/var/www/fashionrise/releases/4c5b859c-runway-feed-top-home-322` |
| Runway | Separate tabs: **Feed** (friends circle) · **Top** (worldwide 10/20/50) · **Friends** |
| Push | Toggle locked OFF while server flags disabled — no fake “on” state |
| Home | Logo plate removed; PM-authorized sketch→AI look hero gallery |
| Flags | **`NATIVE_PUSH_*` remain OFF** |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/1a8e6121-native-nav-push-303 /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| **Exact next step** | Hard-refresh Android WebView to `4c5b859c`; retest Feed/Top/Home |

## Native nav + push foundation (2026-11-14) — #303 LIVE

| Status | Detail |
|---|---|
| Merge | **#303** + build hotfix **#320** on `main` tip **`1a8e6121`** |
| Scope | Stay-in-app Capacitor URL policy/deep links + fail-closed native push (Alembic **030**, `/push/native/*`, FE `nativePush.ts`) |
| Flags | **`native_push_android_enabled=false`** · **`native_push_ios_enabled=false`** (no live FCM/APNs send) |
| Docs | `docs/NATIVE-NAV-PUSH-AUDIT.md` · `docs/deploy/NATIVE-PUSH-OPERATOR.md` |
| Out of scope | Flipping enable flags · store submit · Stars billing |

## Web tip deploy (2026-11-14) — #303 LIVE

| Status | Detail |
|---|---|
| Tip | **`1a8e6121`** (includes #318+#319+#303+#320) |
| FE | `/var/www/fashionrise/releases/1a8e6121-native-nav-push-303` · public `/version.json` matches · prior `fe0dba34-android-qa-318-319` |
| BE | API+worker on same tip · Alembic **030** (`native_push_devices`) · `/health` ok · runtime push flags **False/False** |
| Vite gates | Front/Back+Magic+Dual **ON** · Registration UI assert **false** |
| Not enabled | Live FCM/APNs · Codemagic store builds · Stars purchasing |
| Rollback FE | `ln -sfn /var/www/fashionrise/releases/fe0dba34-android-qa-318-319 /var/www/fashionrise/current && nginx -t && systemctl reload nginx` |
| **Exact next step** | Android QA on tip `1a8e6121`; enable `NATIVE_PUSH_*` only after operator FCM/APNs setup + explicit approval |

## Android QA — Home + Runway polish (2026-11-14) — #319

| Status | Detail |
|---|---|
| Home | Removed duplicate **Create** destination row — pink **Start creating** is the only create CTA; nav is My Designs / My Looks / Runway (/ My Models); tighter hero copy |
| Runway | Worldwide Top **10 / 20 / 50** selector; inline ranked board with #1 glow + crown badges; My circle kept; CTA label **Start creating** |
| API | `sort=top10` limit raised to **50** (was hard-capped at 10) |
| Out of scope | Fake designer bios / verified badges · billing · push · iOS builds |

## Android QA — header overlap + download toast (2026-11-14) — #318 MERGED

| Status | Detail |
|---|---|
| Trigger | Confirmed Android screenshots: Stars badge overlaps FashionRise wordmark; My Looks Download saves to Gallery with no success UI |
| P1 Header | `GlobalHeader` narrow grid + ellipsis wordmark + capped Stars badge (`toLocaleString` for long balances e.g. 1,000,019); brand preserved |
| P2 Download | My Looks detail: sticky footer toast `Saving image…` → `Saved to your gallery ✓` (gallery/web only); Share sheet = info copy (not success); errors clear; in-flight ref + disabled actions |
| Out of scope | Billing · push · iOS builds |

## Superseded note (2026-11-14) — iOS 1.0 TestFlight RC start was incorrect

An earlier status block asked to start a Codemagic iOS 1.0 TestFlight RC on `bd87bfe9`. That instruction is **cancelled**. Preflight YAML notes remain historical only; do not execute them as the next action.

## QA V2 Batch E (2026-11-14) — COMPLETE

| Status | Detail |
|---|---|
| Baseline | `main` includes #314 / #315 / #316 |
| Merged | **V2-0030** #309 · **V2-0032** #310 · **V2-0026** #311 · **V2-0031** #312 · **V2-0021** #313 · **V2-0010** #314 · docs #315–#316 |
| Planning | #308 |
| Gallery note | V2-0031 UI shipped; `AUTHORIZED_HOME_EXAMPLES` empty — **activation pending** authorized marketing pairs |
| Gates | Push / Stars billing / store submit / #303 merge — **unchanged (OFF / open separately)** |
| **Exact next step** | Android device QA (not iOS Codemagic) |

## QA V2 Batch D (2026-11-14) — MERGED #307

| Status | Detail |
|---|---|
| Merge | `6103f489` on `main` |
| IDs | **V2-0017** |
| Fixes | Dual Magic Back Front `pair_reference_base64` + prompt-identity bind; stronger pair prompts; Back-only retry preserves good Front |

## QA V2 Batch C (2026-11-14) — MERGED #306

| Status | Detail |
|---|---|
| Merge | `597d24a3` on `main` |
| IDs | V2-0001–0004, 0006, 0022–0025, 0027–0029, **V2-0034** |
| Fixes | More outside-dismiss; hover-gated selection; Save label; global Settings panel; autosave width; brush tip/color/texture/scale/hints; airbrush draft presence; **personal My Model FRONT-only**; full per-ID ledger |

## QA V2 Batch B (2026-11-14) — MERGED #305

| Status | Detail |
|---|---|
| Merge | `a78dfc89` on `main` |
| IDs | V2-0007–0011, **V2-0033** |
| Head amenity | recursive `fr-dl/` cache write; #303 push reconcile note |

## QA V2 Batch A (2026-11-14) — MERGED #304

| Status | Detail |
|---|---|
| IDs | V2-0005, 0012–0016, 0018–0020 |

## Native navigation & push foundation (2026-11-13) — IN PROGRESS / FAIL-CLOSED

| Status | Detail |
|---|---|
| Baseline | `main` `d7f61f9e` |
| Branch | `cursor/web-native-nav-push-77c6` |
| Nav fixes | Central `urlPolicy` + deep-link/click guard; `allowNavigation: []`; Privacy relative `/privacy`; Android App Links intent filter; iOS entitlements + `UIBackgroundModes` |
| OAuth | Android Google one-time handoff **unchanged** (reused securely) |
| Native push | Table `native_push_devices` (Alembic **030**); `/push/native/*` API; FE `nativePush.ts`; Runway toggle routes native vs Web Push; logout cleanup |
| Review fixes | AppDelegate Capacitor APNs callbacks; push destinations exclude reset/verify/OAuth/tokens; Debug=`development` / Release=`production` entitlements; coexistence docs |
| Flags | `NATIVE_PUSH_ANDROID_ENABLED` / `NATIVE_PUSH_IOS_ENABLED` default **false** — incomplete infra cannot break Web Push |
| Operator | `docs/deploy/NATIVE-PUSH-OPERATOR.md` · AASA/assetlinks **templates only** (no live fingerprints committed) |
| Audit table | `docs/NATIVE-NAV-PUSH-AUDIT.md` |
| Store / push prod | **Do not** Codemagic IPA/AAB · **do not** enable native push in production until authorized |
| **Exact next step** | Merge #303 with flags false → QA web push regression → operator secrets + staging native enable → one consolidated iOS build after QA |

## Mobile QA fixes (2026-11-13) — password reset · overlays · Stars UX

| Status | Detail |
|---|---|
| Trigger | Tester feedback 2026-11-13 (reset link → Studio skip; dual menus; hard-to-find Stars) |
| Password reset | `ResetPasswordPage` keeps the compact form when a hash token is present even if already signed in; opening the link does **not** redeem; redeem stays POST single-use |
| Overlays | Shell coordinates nav drawer ↔ account menu (mutual close + Escape); account menu outside-click |
| Stars UX | Global header Stars badge → Stars Shop; account menu **My Stars & Billing** (balance + live `/auth/stars` costs + ops estimate); no invented purchase history |
| Platform gates | iOS StoreKit path unchanged; Android Play Billing still not enabled; web checkout still gated |
| Native release | **Do not** start Codemagic IPA/AAB / store submit until QA consolidates |
| Remaining | In-app purchase history UI needs a future authoritative API; Android Play products still staged |
| **Exact next step** | Continue QA on web FE tip · then one consolidated native build |

## Public email registration (2026-11-11) — LIVE · IMMEDIATE ACCESS

| Status | Detail |
|---|---|
| Product | Create Account → email/username/password → **immediate Studio session** (no email verification) |
| Production BE | **`8979550c`** @ `/opt/fashionrise/src` · Alembic **028** · API+worker **active** |
| Production FE | **`8979550c`** @ `/var/www/fashionrise/releases/public-reg-immediate-8979550c` |
| Flag | `EMAIL_VERIFICATION_REQUIRED=false` · verification endpoints retained for future |
| Mode | **`REGISTRATION_MODE=public`** · status `registration_available=true` |
| Prod e2e | register→session→`/me`→login→duplicate 409 · starting Stars **10** · Google enabled · logo unchanged |
| Nginx | Cloudflare `real_ip` + register/status/verify/resend · `TRUST_PROXY_HEADERS=true` |
| Backup | `/var/backups/fashionrise/public-reg-immediate-20261111T192748Z/` |
| IAP gates | purchasing **false** · credit **false** · unverified **false** |
| Activation | `docs/deploy/PUBLIC-EMAIL-REGISTRATION-ACTIVATION.md` |
| **Exact next step** | Owner smoke Create Account on fashionrise.app · then Codemagic IPA when ready |

## Brand icon refresh (2026-11-11) — #288 MERGED · FE LIVE

| Status | Detail |
|---|---|
| Approved HEAD | `505826c4112a304a87c51585af09f883105a1965` (unchanged at merge) |
| Merge | Squash **#288** → `main` **`42a4bce263beb5fc2e1ecd8b9143df33ec67e258`** |
| Production FE | **`42a4bce2`** · `/var/www/fashionrise/releases/42a4bce2-brand-icon-refresh-288` · public `/version.json` matches · prior `23c5cb2c-magic-stars-refresh-283` |
| Rollback | `/var/backups/fashionrise/brand-icon-refresh-288-deploy-20261111T173715Z/ROLLBACK.sh` |
| Live verify | favicon-32 + header mark hashes match release · Home `fashion_rise_login.png` SHA identical to prior release · IAP status purchasing/credit **false** · `.env` unverified Sandbox **false** |
| Source | PM-approved `web-ui/branding-src/fashion_rise_app_icon_1024.png` (exact artwork; exterior flood-fill matte) |
| Native AppIcon | In repo / merge; **needs new Codemagic IPA** for TestFlight / ASC (not started) |
| **Exact next step (PM)** | Create one FashionRise iOS App Store IPA from latest `main`, then visually verify icon on TestFlight + processed ASC build before selecting for 1.0 |
| Stop line | No Codemagic in this turn · no backend · no IAP gate flip · no App Review |

## iPad simulator picker hotfix (2026-11-11) — #287 MERGED

| Status | Detail |
|---|---|
| Merge SHA | `4e9b182041936ba92c2c408a547dcee110dd2e3e` |
| Live failure | Codemagic had `iPad Pro 13-inch (M5)` / `iPad Air 13-inch (M4/M3)` but picker only matched `(13-inch)` parenthesized names |
| Fix | `_IPAD_13_NAME` accepts both `iPad Pro (13-inch) (M4)` and `iPad Pro 13-inch (M5)`; still rejects 11″ / mini / 12.9″; Pro preferred over Air |
| Unchanged | IPA workflow · device family 1,2 · VNC helpers · PNG dimension rules · IAP gates OFF |
| **Next step** | Re-run Codemagic **FashionRise iPad Screenshots** with VNC |
| Stop line | No Codemagic start · no App Review · no backend deploy |

## iPad App Store screenshots via Codemagic (2026-11-11) — #285 MERGED

| Status | Detail |
|---|---|
| Approved HEAD | `b61ddff8efe119868d7617898539216cd3b2c289` (unchanged at merge) |
| Merge | Squash **#285** → `main` **`385a2215b94d2195ddcd36d4aaf9e57cc5d8b73e`** |
| Device family | **iPhone + iPad** remains (`TARGETED_DEVICE_FAMILY=1,2`) |
| Workflows | App Store IPA workflow unchanged · **FashionRise iPad Screenshots** in `codemagic.yaml` |
| Gates | purchasing **false** · credit **false** · unverified Sandbox **false** |
| Docs | `docs/deploy/IPAD-SCREENSHOTS-CODEMAGIC.md` |

## Stale Stars after Magic (2026-11-11) — #283 MERGED · FE LIVE

| Status | Detail |
|---|---|
| Approved HEAD | `6cf5dfdc5d6a60edd2abab6b6f97a063debfbb28` (unchanged at merge) |
| Merge | Squash **#283** → `main` **`23c5cb2c12d7b60d85e17ac52b27ca729f5bbcf4`** |
| Production FE | **`23c5cb2c`** · `/var/www/fashionrise/releases/23c5cb2c-magic-stars-refresh-283` · public `/version.json` matches · prior `03cd74ac-buying-ui-c1-280` |
| Rollback | `/var/backups/fashionrise/magic-stars-refresh-283-deploy-20261111T071536Z/ROLLBACK.sh` |
| Fix | Refresh authoritative `/me` after billable Magic success (single/dual/recover/retry); AuthProvider compares **token values**; no optimistic debit; fail/cancel do not fabricate |
| Validation | Vitest Magic Stars + AuthProvider isolation **10/10** · API `/health`+`/ready` **200** · gates purchasing/credit/unverified **false** |
| Stop line | No backend ledger change · no new sandbox buys · no public gate flip · **no Codemagic yet** · no App Review |

## App Store release prep (2026-11-11) — REMAINING FOR 1.0

| Status | Detail |
|---|---|
| Merged on main | #278–#285 · **#287** · **#288** · **#289** (public email registration) · brand icon · iPad Screenshots · Magic Stars |
| Production FE | **`8979550c`** (immediate Create Account live) |
| Production BE | **`8979550c`** · Alembic **028** · `REGISTRATION_MODE=public` · verification off · `TRUST_PROXY_HEADERS=true` |
| Production BE gates | purchasing **false** · credit **false** · unverified **false** |
| Currency USD↔ILS | **Likely** Sandbox storefront split until `currencyCode` / Sandbox Apple ID country confirm |
| **Exact next step** | Owner smoke Create Account on fashionrise.app · Codemagic IPA when ready |
| Then | Codemagic **App Store IPA** from approved `main` → ASC metadata/DSA → PM gate flip + 1.0 submit |
| Stop line | No public payment activation · no App Review until checklist green |

## Apple Stars IAP — C1 Sandbox first purchase (2026-11-10) — AUDIT PASS

| Status | Detail |
|---|---|
| Tester | `perielad2@gmail.com` · sandbox allowlist · finite override · effective unlimited **false** |
| Purchase | **Sandbox** `stars_50` · txn `2000001264125176` · **50** Stars credited exactly once · status `active` |
| Ownership | ASN `app_account_token` matches server token for user · bundle `app.fashionrise.studio` |
| Idempotency | Second confirm ~3s later · **no** second credit · unique `(ios, transaction_id)` |
| Wallet | Live `ai_stars=1000039` · debt **0** |
| Audit doc | `docs/deploy/APPLE-STARS-IAP-C1-SANDBOX-RESULTS.md` |

## Studio UX fixes (2026-11-10) — PR #278/#279 MERGED · FE LIVE

| Status | Detail |
|---|---|
| Merge | **#278** `90d30bfd` · **#279** `5c71e30e` (main tip) |
| Production FE | **`7594c90e`** · `/var/www/fashionrise/releases/7594c90e-studio-chat-clear-fb-278` |
| Production BE | tip includes techpack reclaim overlay; API + worker **active** |
| Scope | Runway chat above sheets · Clear on tool rail · Front\|Back toggle · smart Back Magic · stale techpack reclaim |

## Stars shop polish (2026-11-10) — MERGED · DEPLOYED · TF READY

| Status | Detail |
|---|---|
| Merge | Squash **#276** → `main` **`1fea9dedb12d3cef756c7c9d2a3881fb888726cb`** (reviewed HEAD `c981328f`) |
| Production BE | **`1fea9ded`** @ `/opt/fashionrise/src` · API + worker **active** · `/health` ok · `/ready` database ok |
| Production FE | **superseded for test** by **`7594c90e`** (prior `/var/www/fashionrise/releases/1fea9ded-stars-shop-polish`) |
| Alembic | **027 (head)** |
| Apple gates | purchasing **false** · credit **false** · unverified sandbox **false** |
| Finite override | **`AI_STARS_FINITE_OVERRIDE_EMAILS=` empty** (feature available, unused) |
| Owner wallets | Existing sandbox testers left at **999999** — **not** modified |
| New finite tester | Invite pending for owner-controlled `perielad2+iap-sandbox@gmail.com` · code at `/var/lib/fashionrise/invites/perielad2-iap-sandbox.code` (not printed) · on `IAP_APPLE_SANDBOX_TESTER_EMAILS` (count **4**) · account **not yet registered** |
| Expected wallet after register | ordinary user · not unlimited · **ai_stars=10** · debt **0** · non-admin |
| Codemagic | **Ready** — branch **`main`** @ **`1fea9ded`** · workflow **`fashionrise-ios-app-store`** · version **1.0** · build# `PROJECT_BUILD_NUMBER+100` (**>117**) · one IPA only |
| Codemagic result | **Not started** (no CM API). Owner starts **one** build after registering the finite tester |
| Backup | `/var/backups/fashionrise/stars-shop-polish-276-20261110T200258Z/` |
| Stop line | No real-money purchases · no public purchasing · no App Review submit |

### Owner next actions

1. Read invite code from VPS `/var/lib/fashionrise/invites/perielad2-iap-sandbox.code` (do not paste into chat).
2. Register via `POST /api/v1/auth/register` (web `/register` UI is off) with that email + invite + chosen password → starting Stars **10**.
3. Codemagic → branch **`main`** (`1fea9ded…`) → **FashionRise iOS (App Store IPA)** → Start **once** → ASC Ready to Test (build **>117**).
4. Install TF · sign in as new finite tester · sandbox 50-Star matrix (10→60; duplicate no-op; Magic −10→50).

## Paid-Stars iOS release build (2026-11-10) — DEPLOYED · CODEMAGIC READY

| Status | Detail |
|---|---|
| Merge | Squash **#274** → `main` **`d7a3cfcdcbce005e97cb32ef2547cdfd59f4f8c1`** |
| Production BE | **`d7a3cfcd`** @ `/opt/fashionrise/src` · `fashionrise-api` + `fashionrise-ai-worker` **active** · `/health` ok · `/ready` database ok |
| Production FE | **`d7a3cfcd`** · `/var/www/fashionrise/releases/d7a3cfcd-ios-stars-sandbox-allowlist` · Vite Front/Back+Magic+Dual ON, registration OFF |
| Alembic | **027 (head)** unchanged |
| Apple gates | `IAP_APPLE_PURCHASING_ENABLED=false` · `IAP_APPLE_CREDIT_ENABLED=false` · `IAP_ALLOW_UNVERIFIED_SANDBOX=false` |
| Sandbox allowlist | `IAP_APPLE_SANDBOX_TESTER_EMAILS` configured (count=3; values not logged) · anon/public status OFF · tester status ON · outsider OFF · Production confirm denied for tester |
| Sandbox credit harden | Allowlisted DB email **and** verified Apple env **`Sandbox`** required when public credit OFF |
| Product IDs | `stars_50` / `stars_150` / `stars_500` |
| Native shop | Capgo `@capgo/native-purchases` **7.19.3** · Pod present · localized StoreKit Buy UI |
| Codemagic | **Ready to start** — branch **`main`** @ **`d7a3cfcd`** · workflow **`fashionrise-ios-app-store`** (UI: FashionRise iOS (App Store IPA)) · version **1.0** · build# `PROJECT_BUILD_NUMBER+100` (>20) · single `App.ipa` · signing `app_store` + `codemagic access` · no beta/App Store submit |
| Codemagic result | **Not started** (no CM API token). Owner starts **one** build only. |
| Backup | `/var/backups/fashionrise/ios-stars-sandbox-allowlist-20261110T174648Z/` |

### Codemagic manual start (owner)

1. Open [Codemagic](https://codemagic.io/apps) → FashionRise app.
2. Select branch **`main`** (confirm tip **`d7a3cfcd…`** / latest merge of #274).
3. Workflow **FashionRise iOS (App Store IPA)** (`fashionrise-ios-app-store`).
4. Start **once**. In logs confirm `CFBundleVersion = PROJECT_BUILD_NUMBER + 100` and exactly one `App.ipa` uploaded.
5. App Store Connect → wait **Processing → Ready to Test**. Do **not** start a second build/upload.

### Real-iPhone sandbox sequence (Sandbox Apple ID · TestFlight build · allowlisted FashionRise email)

1. **StoreKit load** — Open Stars shop → packages show App Store localized prices · Buy enabled for allowlisted account only.
2. **Sandbox purchase** — Buy `stars_50` · complete Apple Sandbox sheet (no real money).
3. **Verified credit** — Balance +50 · confirm 200 · `iap_purchases` active.
4. **Spend Stars** — Magic / Fabric / Model debit.
5. **Duplicate confirm** — same txn → `already_processed`.
6. **Interrupted recovery** — kill mid-confirm → reopen → credit once.
7. **Refund / debt** — if Sandbox tooling allows; else skip.

### Exact next actions

1. **Owner:** Start the Codemagic workflow above on `main` @ `d7a3cfcd` (**one** build).
2. Install TestFlight build · run sandbox sequence · then submit **FashionRise 1.0 + three consumables** together (public gates still OFF until PM signs off).

## Apple Stars IAP — Phase C1 signed ASN V2 validation (2026-11-10) — DONE (processing)

| Status | Detail |
|---|---|
| Production BE | **`2894a83d`** (ASC API **#271** + ASN env-peek **#272**) · Alembic **027** · health/ready OK |
| ASC API | Key ID `4N9N354RG3` · `.p8` installed under `/var/lib/fashionrise/secrets/apple-iap/` · Issuer in prod `.env` |
| Official TEST request | **One** Sandbox `request_test_notification` — token redacted `0a04b1…1162` |
| Apple first delivery | Reached nginx/FastAPI · **422** (env peek bug) · Get-Status attempt result **`UNSUCCESSFUL_HTTP_RESPONSE_CODE`** |
| Hotfix | **#272** — peek `data.environment` for ASN V2; crypto unchanged |
| Processing proof | Replayed Apple’s signedPayload locally after fix → **HTTP 200** · `notification_type=TEST` · `processing_state=ignored` · Sandbox · uuid suffix `c147ba11` |
| Financial invariants | notifications**=1** (TEST only) · purchases**=0** · adjustments**=0** · purchasing/credit **false** |
| Apple Get-Status note | Still reports the original failed attempt (no second TEST requested). Future Apple retries of same UUID should idempotent-2xx |
| Next PM checkpoint | Controlled StoreKit sandbox purchase path with credit gate still OFF or PM-gated · then TestFlight/release build (Codemagic) — **not** started here |

## Apple Stars IAP — Phase B end-to-end (2026-11-10) — DEPLOYED GATES OFF

| Status | Detail |
|---|---|
| Merged | Squash **#268** → `main` **`b6c614d2dd601f61b4f28934126613fddbbada63`** (approved HEAD `7be029a9`; Asia/Jerusalem ~17:48) |
| Production BE | **`b6c614d2`** · `/opt/fashionrise/src` · `fashionrise-api` + `fashionrise-ai-worker` **active** · `/health` ok · `/ready` database ok |
| Production FE | **`b6c614d2`** · `/var/www/fashionrise/releases/b6c614d2-apple-iap-phase-b` · public `/version.json` matches · Vite flags: Front/Back+Magic+Dual ON, registration OFF |
| Alembic | **`027` (head)** — upgrade `025 → 026 → 027` applied; `users.ai_stars_iap_debt`, `iap_apple_notifications`, `iap_stars_adjustments` verified |
| Gates (prod `.env` + runtime) | `IAP_APPLE_PURCHASING_ENABLED=false` · `IAP_APPLE_CREDIT_ENABLED=false` · `IAP_ALLOW_UNVERIFIED_SANDBOX=false` (explicitly set, not missing) |
| Status endpoint | `GET /api/v1/shop/iap/apple/status` → `purchasing_enabled=false`, `credit_enabled=false`, `verification_configured=true` (local + public) |
| Nginx | Added exact locations: `app-account-token`, `apple/status`, `apple/notifications` (kept `confirm`/`restore`). Auth `/stars` already present |
| Cloudflare | Forged ASN POST returns **app** 403 signature failure (route reachable in probe). Path-exact Access/WAF exception still owner-confirm before Apple cutover |
| Unsigned ASN | Rejected; **0** notification/purchase/adjustment rows; **0** bad debt rows |
| Account-token | Unauthenticated → **401** (auth required). Authenticated smoke deferred (no paid/session exercise) |
| Backup / rollback | `/var/backups/fashionrise/apple-iap-phase-b-268-20261110T154937Z/` · `fashionrise_beta.sql.gz` (~153MB, gzip -t ok) + custom format dump + `ROLLBACK.sh` (code/nginx/FE; **do not** auto-downgrade 027 with payment data) |
| Prior prod tip | BE `65239732` · FE `b1dc83a7-fill-cutout-holes` |
| Hotfixes | FE `npm ci` needed `chown` on `web-ui` after root checkout (permission); no payment-logic changes |
| Native iOS | TestFlight IPA **not** rebuilt — Capgo/native shop UI **not** validated on device by this web deploy |
| Outstanding App Store Connect | Sandbox ASN V2 URL + App Store Server API key (or ASC UI TEST) · products/agreement/sandbox testers as needed |
| Next | Complete Phase C1 owner actions above → single Sandbox TEST → then PM-gated sandbox purchase path · **no** Codemagic/submit yet |
| Docs | `docs/deploy/APPLE-STARS-IAP-PHASE-B.md` · `docs/deploy/PROPOSED-NGINX-SHOP-ALLOWLIST.md` |

## Apple Stars IAP — Phase A (merged 2026-11-10)

| Status | Detail |
|---|---|
| Scope | Apple StoreKit 2 / App Store Server Library JWS verification + idempotent Stars credit |
| Merged | Squash **#267** → `main` **`bd94f8b4`** (PM authorized merge; **no production deploy/enable**) |
| Verify | Official `SignedDataVerifier`; Stars from **verified** `productId` only (`stars_50/150/500`) |
| Ownership | Verified `appAccountToken` **required** and must match account |
| Gates | Split purchasing vs credit — both default OFF |
| Idempotency | Unique `(platform, transaction_id)` + Postgres concurrent confirm test |

Audit archive: `docs/deploy/APPLE-STARS-IAP-AUDIT.md` (merged via **#266**).

## Codemagic iOS — permanent 90189 / unique build fix (2026-11-09)

| Status | Detail |
|---|---|
| Symptom | Codemagic reported **Redundant Binary Upload (90189)** for `1.0 (20)` while App Store Connect still accepted **1.0 (20)** into internal Testing |
| Root cause A | **Duplicate IPA publish**: `codemagic.yaml` staged/collected the same `App.ipa` from **3** paths; `app-store-connect publish` defaults to `**/*.ipa`, so one run uploaded the same CFBundleVersion twice (1st OK → 2nd 90189) |
| Root cause B | **Sticky floor** (`MIN_IOS_BUILD_NUMBER`) is not a unique id; ASC latest+1 alone can lag and reuse |
| Fix | Exactly **one** IPA artifact (`$CM_BUILD_DIR/web-ui/ios/App/build/ios/ipa/App.ipa`); no staging copies. Stamp `CFBundleVersion = PROJECT_BUILD_NUMBER + 100` (require positive `PROJECT_BUILD_NUMBER`; **fail closed** if ASC ≥ stamp — raise offset). Verify via exact `Payload/*.app/Info.plist` (version + marketing **1.0** + bundle id). Remove main-merge floor auto-bump workflow/script |
| Scripts | `scripts/codemagic-set-ios-build-number.sh` · `scripts/ios_cfbundle_version.py` · `scripts/codemagic-verify-ios-ipa.sh` · `scripts/assert-codemagic-ios-yaml.py` |
| Preserved | `xcode: 26.5` · bundle `app.fashionrise.studio` · `codemagic access` · `fashionrise_native` · manual builds · ASC upload without beta/App Store review · no FE/BE/Stars/IAP edits |
| Verified (local) | YAML assert + CFBundleVersion unit tests |
| Merged | Squash **#255** → `main` **`8e3d2981`** (2026-11-09) |
| Next action | When ready, **manually** start **one** Codemagic iOS build on `main`. Do **not** auto-trigger; confirm single IPA + `CFBundleVersion = PROJECT_BUILD_NUMBER + 100` in logs |

## Runway clean look restore (2026-11-08)

| Status | Detail |
|---|---|
| Symptom | Live Runway showed old roadmap chips (Circle feed / Top 10 / Friends / Like · Score / Comments / Push on) + inline Top 10 strip |
| Cause | Cleanup lived only on `cursor/web-runway-top10-circle-popup-77c6` + `cursor/web-runway-clean-push-toggle-77c6` (PRs **#239** / **#240**, unmerged). Later FE tip from **main** restored the chip hub |
| Fix | Re-apply clean `RunwayScreen.tsx` / `.module.css` / tests from tip `032c56d8` onto current main — Feed hub CTAs open scrollable Top 10 / My circle sheets; push is `role="switch"`; roadmap chip row removed |
| Verified | `vitest` `RunwayScreen.test.tsx` **7/7 pass**; live bundle has `runway-push-toggle` / `runway-open-top10` / Show Top 10 |
| FE tip LIVE | `/var/www/fashionrise/releases/bfe510b6-runway-restore-clean` · prior `6d3e30b6-default-ai-fabrics` · rollback `/var/backups/fashionrise/runway-restore-clean-20261108T1848Z/ROLLBACK.sh` |
| Next action | Merge restore PR **#247** so `main` matches the live clean hub (PRs **#239/#240** can close as superseded) |

Codemagic iOS (separate track): build **#5** IPA OK (~16.52 MB); ASC upload-prep PR may still be open — no TestFlight review from Codemagic yet.

## Codemagic iOS — first ASC / TestFlight upload prep (2026-11-08)

| Status | Detail |
|---|---|
| Build #5 | **Succeeded** — signed **App.ipa** (~**16.52 MB**) generated, verified in Artifacts, and downloaded (artifact-path fix from #245) |
| Planned | Enable `publishing.app_store_connect` with `auth: integration` → existing **`codemagic access`** key; **upload IPA only** |
| Explicitly off | `submit_to_testflight: false` · `submit_to_app_store: false` · **no** `beta_groups` · **no** `triggering:` (manual builds only) |
| Build number | **Superseded 2026-11-09** — see **Codemagic iOS — permanent 90189 / unique build fix** (`PROJECT_BUILD_NUMBER + 100`, ASC fail-closed; single IPA artifact) |
| Preserved | `xcode: 26.5` · App Store signing · bundle `app.fashionrise.studio` · env group `fashionrise_native` · IPA verify |
| Verified (local) | YAML parse; publishing block present with integration auth and both submit flags false; no beta_groups; no triggering |
| Next action | Use the 2026-11-09 90189 fix PR; do not raise sticky floors again |

Prior: #5 IPA download OK · #4 artifact miss → #245 · #3 iOS **15.0** · #243 Xcode **26.5** · #242 YAML. Workspace `App.xcworkspace` · scheme **`App`** · ASC Apple ID **`6832116469`**.

Production web/BE tips above are **unchanged** by this ASC upload-prep change.

**Production (`https://fashionrise.app`, behind Cloudflare Access + Authenticated Origin Pulls):**

| Layer | Revision |
|---|---|
| Frontend (`web-ui`) | **`3a01c179`** — release `/var/www/fashionrise/releases/3a01c179` · body measurement profiles. FRONT_BACK/MAGIC/DUAL **ON**, REGISTRATION **OFF**.
| Backend (FastAPI + PostgreSQL) | overlay tip **`3a01c179`** · V4 PDF modules retained · Try On **`v2.7`** · Alembic **`017`**.
| AI worker | `fashionrise-ai-worker` · croquis **v5** unchanged |
| Database | `fashionrise_beta` — Alembic **`017`** (body measurement profiles) |
| Nginx | photos `client_max_body_size` **25m** · FE `current` → **`3a01c179`** · techpacks measurement-profiles + apply-body-profile allowlisted |
| AI spend | **#175 unlock preserved**: ceiling **`$100000`** · per-run **`$1000`** · day **`$100000`** · max exposure **100000¢** · gens/day **OFF** · Max soft budget **100000**. |

## Create Real Design — named body profiles LIVE (2026-11-06)

Friendly UX: save full body measurements under a name (Me / Mom / client) and reuse across outfits. Generate AI PDF applies the profile; AI detects garment piece count from the Magic look and fills flats/BOM/construction. Advanced details stay optional. App/BE **`3a01c179`** · Alembic **`017`**. Rollback `/var/backups/fashionrise/techpack-measure-profiles-20261105T225536Z`. PR **#200**.

## AI Create Fabric — LIVE FE/BE (2026-11-05)

Studio Fabrics → **Create with AI**: fabric-only prompt + optional palette color → seamless tile in My Fabrics; `prompt_short` feeds Magic/Try On. Unrelated prompts rejected; missing color returns a clear message. App/BE **`e377b7f1`** · Alembic **`016`**. Rollback `/var/backups/fashionrise/ai-fabric-create-20261105T220154Z`.

**Nginx:** `POST /api/v1/fabrics/ai-generate` allowlisted (was 403 under fabrics catch-all). Rollback `/var/backups/fashionrise/ai-fabric-nginx-20261105T220551Z`.

## Try On erase-shoes apparel span — LIVE FE (2026-11-05)

Deleting shoes (back croquis) still blocked Try On: shoe **FillOps** + full shoe strokes remain in the document after ink-erase punches capture alpha, so live maxY stayed at the feet while the swimsuit hem did not. Completeness now uses apparel-body fills only and drops geometry below that hem. App **`3ee39a54`** (supersedes crumb-only **`ad8e7772`**). Rollback `/var/backups/fashionrise/tryon-erase-shoes-apparel-20261105T214101Z`.

## Fill flush under outline — LIVE FE (2026-11-05)

Bucket fill stopped short of visible ink because the flood barrier includes a 2px gap-close dilate (+ AA fringe). New fills expand under outline ink before contour persist so color meets the stroke (ink still paints on top). App **`0cb34bf1`**. Rollback `/var/backups/fashionrise/fill-flush-outline-*/ROLLBACK.sh` → **`0ec4d653`**. Re-tap Fill on older regions to refresh.

## Try On shade-erase paper-frame hem — LIVE FE (2026-11-05)

Shade eraser tips outside 768×1024 no longer flip garment capture to the extended-paper frame (which letterboxed fills and failed completeness with “lost lower parts”). `resolveExportFrame` ignores shade/highlight; Magic/Try On capture force `frame: 'legacy'` after the ink/fills gate. App **`b8c599b2`**. Rollback `/var/backups/fashionrise/tryon-paper-frame-*/ROLLBACK.sh` → **`d18ad628`**.

## Try On shade-bounds + Flip hide — LIVE FE (2026-11-05)

Shade/highlight eraser overshoot no longer blocks Try On Person capture; paper-corner Flip is hidden when no published rear croquis exists (My Croquis / personal). App **`d18ad628`** (PR #188). Rollback `/var/backups/fashionrise/tryon-flip-hotfix-*/ROLLBACK.sh` → **`70eb0fcd`**.

## Charcoal V3 pencil-tip — LIVE FE (2026-11-05)

Hard graphite tip/core with soft radial vanish and tip→tail lift. New strokes use `charcoalRenderer: 3`; V1/V2 saved strokes unchanged. Airbrush/Ink paint unchanged.
App **`7c44fbeb`**. Rollback `/var/backups/fashionrise/charcoal-v3-*/ROLLBACK.sh` → **`0739fbd2`**.

## Charcoal Shading V2 — LIVE FE (2026-11-05)

### Hotfix — false Draft recovery conflict (2026-11-05)
Selecting Charcoal/Airbrush then drawing opened **Draft recovery conflict**; **Keep this device** showed **Save failed**.
**Cause:** FE `draftContentFingerprint` only sorted top-level keys. Professional stroke fields (`garmentMask` / `charcoalRenderer`) changed insertion order after `parseStudioDraftDocument`, so PUT **200** extract ≠ send fingerprint → false conflict. BE already uses deep `sort_keys`.
**Fix:** deep-canonicalize nested objects in `draftContentFingerprint` (Python-equivalent). Ink/Airbrush paint unchanged.


### Root cause (V1 charcoal)
Stamp-based `paintCharcoal` used `stampCenters()` + overlapping radial gradients. Slow pointer motion stacked more dabs → darker blobs; edges looked like spray/smoke instead of fashion graphite.

### Fix
| Area | Change |
|---|---|
| Renderer | **Charcoal V2** — concentric full-path feathered ribbon mask → colorize once (`destination-in`) → single composite alpha. Density independent of sample rate. |
| Versioning | Stroke field `charcoalRenderer`: absent/`1` = legacy stamp (saved art), new charcoal = `2`. |
| Defaults | Charcoal size **18px**, flow **0.42**, softness **0.82**, texture **0.14**, multiply + Shadows + garment clip. Ink stays ~1.75px. Per-kind size memory. |
| Garment mask | Soft clip to fill alpha when enabled + fills exist; freehand otherwise. Does not alter fills. |
| Airbrush / Ink | **Unchanged** rendering. |
| Visual fixtures | Offline `@napi-rs/canvas` PNGs under `/opt/cursor/artifacts/charcoal-v2/` |

### Safety
| Field | Value |
|---|---|
| FE release | `/var/www/fashionrise/releases/0739fbd2` |
| Prior FE | **`3f196e9a`** (Charcoal V2) ← **`69ab52b4`** ← **`f8bc3b82`** |
| Rollback | `/var/backups/fashionrise/charcoal-draft-fp-*/ROLLBACK.sh` → **`3f196e9a`** |
| BE / Alembic / spend | unchanged |
| Agent paid AI calls | **0** |
| Tests | draft fingerprint charcoal regression + conflict/persistence suites pass; `tsc` clean |

### Owner acceptance (manual)
Hard-refresh until App SHA **`0739fbd2`**. Open a filled dress → select **Charcoal** → draw folds. Expect **no** Draft recovery conflict after save. Save status should settle to cloud-saved. Shade quality as Charcoal V2.

## Professional Sketch Engine V1 — LIVE FE (2026-11-05)

### Delivered
| Area | Change |
|---|---|
| Brushes | **A** tapered ink (perfect-freehand) · **B** charcoal (now V2 ribbon) · **C** soft airbrush |
| Layers | Logical **ink / shade / highlight**; shade·highlight erase does **not** punch base fills or croquis |
| Export / Magic | `paintInkStrokes` / `compositeFillAndInkLayers` composite the same shade→ink→highlight stack |
| Persistence | Optional stroke + brush-engine fields; legacy drafts open unchanged |
| UI | Brush picker with stroke previews; Layer chips; Advanced flow/softness/texture/blend |

### Safety
| Field | Value |
|---|---|
| FE release | superseded by Charcoal V2 above |
| Prior FE | **`ac3e219c`** ← **`900bda6b`** |
| Rollback | `/var/backups/fashionrise/sketch-engine-v1-*/ROLLBACK.sh` |
| BE / Alembic / spend | unchanged |
| Agent paid AI calls | **0** |
| Tests | `professionalBrushes` + export/draft/flood suite; `tsc --noEmit` clean |

### Owner acceptance (manual)
Outline with Ink → base fill → Airbrush shadows (Multiply) on Shadows layer → Charcoal folds → Highlights → erase Shadows only → undo/redo → save/reopen → Front/Back → Magic capture → mouse/stylus/tablet.

## #180 P0 Mobile Regression, Smart Failures & Recovery — LIVE (2026-11-02)

### Owner mobile evidence (Israel evening ≈ 19:44–19:47 UTC)
1. **Modal footer clipped** under Android Chrome / Samsung Internet bottom toolbar (`MagicLookPanel`).
2. **Green open-leg** Smart Try-On → spinner → truthful failure (no image).
3. **Green swimwear** Smart Try-On → same failure (no image). Save in My Looks untestable on new runs.

### Production job diagnosis (read-only; App `c3658dad`)
| Case | Primary job | Error | Stage | Prep / realism / Max | Structure guard | Spend |
|---|---|---|---|---|---|---|
| Open-leg (gfp `ada57815fdf2`) | `88701ff0…` (+ retry `0c0cbf86…`) | `PROVIDER_MODERATION_BLOCKED` / sexual | **output** | **none** | did not block | released · est. 40¢ · actual null · provider_called |
| Swimwear (gfp `017c981d1ecf`) | `97e372c3…` | same | **output** | **none** | did not block | same |

**Root cause:** #179 deliberately excluded **all** `PROVIDER_MODERATION_BLOCKED` from Max. Both owner failures were **OpenAI output-stage** moderation on the generated try-on pixels — not structure-guard false positives, not input moderation, not Max provider errors. Max never ran; **0** FASHN Max API calls for these ops.

**Product decision (#180):** Allow Max only when moderation stage is **`output`** (uploads accepted; Max uses independent prep→realism→Max and never replays blocked OpenAI pixels). **Input** moderation and `PROVIDER_OUTCOME_UNKNOWN` remain excluded.

### Fixes
| Area | Change |
|---|---|
| Mobile modal | `position:fixed` overlay · `svh`/`dvh` + safe-area · scrollable `panelBody` · sticky/flex footer always above chrome |
| Max eligibility | Output-moderation → Max; input-moderation / unknown → terminal |
| Smart recovery | `smart:` ops use Smart stage recovery (not dual Front/Back); Stop waiting copy truthful |
| Max idempotency | Canonical key `try_on:fashn_max:smart:{op}`; recover existing Max under spend lock; reconciliation-required blocks re-pay |
| Fidelity tests | Deterministic high-slit + swimsuit non–false-positive assertions (no conditional skips) |

### My Looks (no new paid calls)
Historical smart Max `ce83af19…` / `941b3a08…`: `get_look` OK · `image_available` · listed in My Looks · `experiment_excluded=false` · normal result (no experiment controls).

### Deployed
| Field | Value |
|---|---|
| App / FE / BE tip | **`513e2813`** (`513e28133d4271a21897adf8a8704fcf198aa87b`) |
| API / worker | restarted · `/health` ok · Alembic **`015`** |
| #175 spend env | verified unchanged |
| Max env | enabled + live unchanged |
| Rollback | `/var/backups/fashionrise/smart-tryon-180-20261102T201046Z/ROLLBACK.sh` → FE **`c3658dad`** |
| Agent paid calls | **0** |
| Prod pytest | `test_smart_tryon_harden_179` + `test_smart_tryon_openai_max_178` → **29 passed** |

### Hotfix — pale bridal OpenAI try-on lost cleavage/sleeve (2026-11-04) — LIVE `11cefc2b`
Owner peach gown (#F8F4F0): OpenAI `50f80224` filled deep V + dropped a sleeve. Root cause: pale fills vanish on white flatten (~5× less contrast). **Fix:** charcoal matte for OpenAI garment input only; prompt **`try-on-person-v2.2`**; upper geometry hints (pale / plunging V / both sleeves); FE skips outline `#111111` as solid fill.

### Hotfix — bikini bottoms false neckline blocked Max (2026-11-04) — LIVE BE `0b19625b`
Owner retest after sexual→Max: OpenAI input sexual → prepare OK → realism `0f887181` completed with **FIDELITY_NECKLINE_CHANGED on bottoms** (waist tip vs hips) → `block_fashn` → no Max. **Fix:** neckline gate skips `category=bottoms`; generative fidelity failures recover to local productize so Max can still enqueue.

### Hotfix — sexual/input moderation → garment→Max (2026-11-04) — LIVE `968a7838`
Owner: basic purple swimwear on new croquis was OpenAI **input** `sexual` — not our classifier inventing “sexual”. Product rule restored: moderation fail (input or output) → independent garment realism → Max. Prior #180 “output-only” gate left these on “did not finish”.

### Hotfix — Try On input safety messaging (2026-11-04) — LIVE FE `77b6837e`
Owner Smart Try-On on the new beach croquis failed twice (`dfac6af6`, `fe4adeb5`) with OpenAI **input**-stage `sexual` moderation. Max correctly stayed off (#180). UI had been showing generic “did not finish”. Now shows explicit safety-check guidance (try another croquis photo / simplify sketch).

### Hotfix — Create My Croquis silent Upload & Generate (2026-11-04) — LIVE FE `dd234423`
Owner mobile (Samsung, ~21:28 Israel): Upload & Generate disabled briefly then re-enabled with **no new croquis** and no visible error. Nginx access log: **`POST /api/v1/personal-croquis/photos` → 413** (phone JPEG >12m). Edge HTML 413 never became a FastAPI JSON detail, so the wizard showed nothing useful above the fold.
**Fix:** on-device compress/downscale under 8 MB before upload; Preparing/Uploading label on the primary button; clear 413 alert above the actions; nginx photos body limit **12m→25m**. Backup `/var/backups/fashionrise/croquis-upload-413-20261104T193657Z/ROLLBACK.sh`.

### Hotfix — silhouette lock Max enqueue (2026-11-03) — LIVE App `22bbf719`
Owner App `7169194f` retest (same green open-leg sketch): OpenAI output-mod → realism **locked** (`d0b6510c`, `structure_preserving_local`) → **POST /personal-try-on 422** “sketch-like garment plate” → “Did not finish”. Root cause: `decode_data_url_png` RGBA-re-encoded productize RGB back to the source-plate SHA, and sketch_prep shares the productize SHA. **Fix:** preserve original PNG bytes on decode; skip sketch-like SHA / soft fidelity when `structure_preserving_local`. BE-only deploy **`22bbf719`**.

### Hotfix — silhouette lock for open-leg dresses (2026-11-03)
Owner App `241ce14d` croquis-conditioned realism still reinvented the dress as a jumpsuit; fidelity passed because the product was mis-labeled high-slit. **Fix:** (1) detect photoreal jumpsuits with sustained dual columns; (2) when Studio geometry is a high-slit/open-leg dress, **skip generative realism** and lock the product plate to the Studio silhouette (`structure_preserving_local`); (3) if generative still runs and contradicts, recover to the locked plate instead of shipping pants. Total garment-type redesign is fail-closed.

### Hotfix — croquis-conditioned garment realism (2026-11-03)
OpenAI garment realism was inventing pants from open-leg dress plates because Studio context was only a downscale of the isolated garment (no figure). **Fix:** compose accepted personal croquis under the garment capture → Image 1 on-figure layer; Image 2 isolated plate for colors; prompt **v6** requires removing the croquis/figure from the product OUTPUT. Geometry/contradiction still use the isolated plate (figure legs must not false-trigger trousers).

### Hotfix — modal fit + open-leg dress→pants (2026-11-03) — LIVE App `995337ca`
Owner App `125a6a01` result: (1) Try On preview **CSS-cropped** head/hem in the modal — stage did not bound height so `object-fit:contain` could not shrink. Fixed: stage `max-height: min(64dvh, 640px)` + image `width/height 100%` contain. (2) Green open-leg dress still rendered as **pants via Max** because geometry never set `looks_like_high_slit_dress` (hints empty → realism/Max invented trouser legs). Fixed: open-leg detection no longer requires the trousers classifier first; owner fixture `b1bcbc86` asserts dress/slit hints + contradiction guard.
**Deployed:** FE/BE **`995337ca`** · backup `/var/backups/fashionrise/p0-180-modal-openleg-deploy-20261103T061902Z/ROLLBACK.sh` → FE **`ca11c33f`** · `/health` 200 · runtime fixture high_slit=True trousers=False · **0** agent paid calls.

### Hotfix — adults attestation (2026-11-03)
Owner morning retest on App `513e2813` failed in ~2s: **400** `Adults-only beta attestation…` (no AI job). Cause was the old **24h** `adults_beta` max-age, not Smart Try-On/Max.
**Product change:** adults-only confirmation is now **account-level for the current notice version** (`MY_CROQUIS_ADULTS_ATTESTATION_MAX_AGE_SECONDS=0`). No daily re-check after the checkbox. Re-attest only if the notice version/text changes. Preflight still reports `adults_attestation_valid`; Smart Try-On refreshes only when missing.

### Owner verify (STOP — owner paid visual tests only)
1. Hard-refresh until App tip **`22bbf719`** is live (Settings / health). FE build may still show **`7169194f`**.
2. Desktop + Samsung: Try On Person modal shows **full person** (head + hem) with footer actions visible — no CSS crop.
3. Same green open-leg dress sketch → OpenAI may output-mod; realism should **lock silhouette**; Max must **enqueue** (no “Did not finish” / sketch-like 422) and keep the open-leg dress (not pants).
4. Green swimwear → automatic Max on output-moderation when OpenAI refuses.
5. Ordinary closed dress OpenAI success → **no** Max.
6. Existing My Looks smart Max entries still list after reload.
7. Mid-run **Stop waiting** → Recover resumes the durable stage without a second paid start.

## #179 Unified Smart Try-On hardening — LIVE (2026-11-02)

### Owner evidence addressed
- Open-leg / slit dresses misread as trousers during garment realism (missing Studio geometry in realism `design_bits`).
- Smart Max results stamped `looks_eligible=true` / `experiment=false` were invisible in My Looks because `_experiment_lane_excluded` blanket-banned Max providers.
- Normal Smart Try-On leaked owner-experiment metadata (provider/prompt/cost/verdicts) when Max delivered the result.
- `Cancel wait` aborted polling only but sounded like a charge cancel.
- Client `smart_fallback=true` could authorize Max without server proof of a matching failed OpenAI primary; moderation refusals auto-routed to Max (#178) — now blocked.

### Fixes
| Area | Change |
|---|---|
| Garment structure | High-slit dress keeps `one_piece` prep; realism injects `openai_trouser_design_hints` from Studio context; dress↔trousers contradiction blocks FASHN (`STRUCTURE_CATEGORY_CONTRADICTION`) |
| Special silhouette | Narrow open-leg dress guidance only when geometry is confident (not ordinary garments) |
| My Looks | Smart public Max eligible; owner experiment / private / rejected stay out; Save verifies `GET /looks/{id}` before navigate |
| UX | Normal result = image + Compare / Download / Save / Back; experiment UI only when `experiment===true`; spinner unchanged; **Stop waiting** copy |
| Recovery | Persist smart operation + job ids; stop waiting does not cancel provider work |
| Max auth | `_authorize_smart_max_fallback` requires matching primary OpenAI job (user/croquis/fingerprint/revision/op id) + eligible technical failure; moderation / unknown excluded; duplicate Max recovered not regenerated |
| Billing | `user_visible_charge_units=1` remains metadata only — no fake debit system; #175 spend ceilings preserved (not public customer limits) |

### Deployed
| Field | Value |
|---|---|
| App / FE / BE tip | **`c3658dad`** (`c3658dadb530b20c444d76bb8430a291c85da398`) |
| API / worker | restarted · `/health` ok · preflight 401 unauth |
| Alembic | **`015`** unchanged (no migration) |
| #175 spend env | verified preserved |
| Max env | enabled + live unchanged |
| Rollback | `/var/backups/fashionrise/smart-tryon-179-20261102T192321Z/ROLLBACK.sh` → FE **`74623a58`** |
| Agent paid calls | **0** |

### Owner verify (STOP — owner may run paid paths; agent made none)
1. Hard-refresh until App **`c3658dad`**.
2. Ordinary closed dress / standard silhouette → Try On Person → OpenAI success unchanged (no Max).
3. Prior completed smart Max result → **Save in My Looks** → appears after refresh (jobs `ce83af19…` / `941b3a08…` should list).
4. Open-leg/slit green dress → realism should preserve dress+slit (or clean failure on contradiction) — do **not** expect auto-Max solely after OpenAI moderation.
5. Owner FASHN experiment lane still shows Accepted/Rejected; normal Smart result does **not**.
6. **Stop waiting** mid-generation → Recover later without a second paid start.

## #178 Smart Try On (OpenAI → Max Balanced 1k) — LIVE (2026-11-02)

### Design
1. User clicks **Try On Person** (one button).
2. OpenAI regular try-on runs first (existing path).
3. On terminal OpenAI failure (moderation / provider / timeout / failed), automatically:
   prepare plates → OpenAI realism → fidelity gate → auto-accept → **FASHN Try-On Max Balanced 1k**.
4. User sees only generic spinner **"Generating your try-on preview..."** then result or clean failure.
5. Owner experiment (manual v1.6 / Max / Accept / reuse) remains allowlist-gated and separate.

### Orchestration
Staged through existing async jobs in one FE modal lifecycle (not a single synchronous HTTP call). Shared `smart_operation_id` + `smart_pipeline` metadata for diagnostics. `user_visible_charge_units=1` — failed OpenAI reservations release on definite refusal; Max is the delivered try-on when fallback wins.

### Deployed
| Field | Value |
|---|---|
| App / FE / BE tip | **`74623a58`** (`74623a58e458078c0576c880d4d6d513849ed3bf`) |
| API / worker | restarted · `/health` ok |
| Alembic | **`015`** unchanged |
| #175 spend env | verified preserved |
| Max env | enabled + live unchanged |
| Rollback | `/var/backups/fashionrise/smart-tryon-178-*/ROLLBACK.sh` → FE **`55118842`** |
| Agent paid calls | **0** |

### Owner verify (STOP — owner may run paid paths; agent made none)
1. Hard-refresh until App **`74623a58`**.
2. Normal OpenAI success: filled ordinary garment → Try On Person → result without Max.
3. Fallback: design that OpenAI refuses → same button → spinner only → Max result (or clean failure if both fail). No Accept dialog / no provider names.
4. Owner experiment still available via **Owner FASHN experiment** when allowlisted.

## #177 Owner experiment activation fix — LIVE (2026-11-02)

### Symptom
Product Owner on App **`45221226`** saw only the normal FASHN v1.6 Accept flow — no **Owner experiment** section.

### Root cause (no secrets)
1. **Allowlist mismatch:** `FASHN_TRY_ON_MAX_OWNER_ALLOWLIST` matched a different older account, not the active try-on Product Owner (verified by email fingerprint only).
2. **Coupled gate:** FE showed the whole experiment panel only when `fashn_max_owner_allowed` was true, and that flag required allowlist **and** Max configured **and** Max live. Max flags were already `true` in prod — the allowlist miss was decisive; the coupled gate would still hide v1.6 experiment knobs if Max live were ever off.

### Fix
| Change | Detail |
|---|---|
| Preflight | `fashn_owner_experiment_allowed` = allowlist only; `fashn_max_owner_allowed` = allowlist ∧ Max configured ∧ Max live |
| FE | Panel when `owner_experiment_allowed`; Max radio selectable only when `max_owner_allowed`; otherwise explicit unavailable status |
| Cache | Clear Try On preflight / owner gates on account change; always refresh preflight on FASHN start |
| Prod allowlist | Appended active Product Owner email + username + uuid facets (idempotent; no PII logged) |
| Max flags | Unchanged — already `FASHN_TRY_ON_MAX_ENABLED=true` · `FASHN_TRY_ON_MAX_LIVE_HTTP=true` |

### Deployed
| Field | Value |
|---|---|
| App / FE / BE tip | **`55118842`** (`55118842a66f7601583b24a76be2dc057e3b7a38`) |
| API / worker | restarted · `/health` ok · preflight returns owner/Max gates |
| Alembic | **`015`** unchanged |
| #175 spend env | verified preserved |
| Max env | enabled + live unchanged; allowlist entry count increased |
| Rollback | `/var/backups/fashionrise/owner-experiment-177-*/ROLLBACK.sh` → FE **`45221226`** + prior BE files + prior allowlist |
| Agent paid calls | **0** |

### Owner verify (STOP — no agent paid generation)
1. Hard-refresh until App **`55118842`**.
2. Magic → FASHN Try On → **Owner experiment** visible with Reuse accepted / FASHN v1.6 / FASHN Try-On Max / Balanced·Quality / Max prompt.
3. First Max Balanced 1K: load accepted garment → select **FASHN Try-On Max** → **Balanced** · **1k** → Accept & Try On Max → mark verdict. Ordinary accounts must not see the section.

## #176 Try-On quality optimization + OpenAI refusal diagnosis — LIVE (2026-11-02)

### OpenAI refusal (≈18:20 Asia/Jerusalem)
| Job | UTC | Evidence |
|---|---|---|
| `d275a0b2-ab89-43fe-a3bf-9fadb55bc701` | 16:20:16 | `PROVIDER_MODERATION_BLOCKED` · stage **`output`** · categories **`["sexual"]`** · HTTP **400** · prompt **`try-on-person-v2.1`** · req `req_bb81704c…` |
| `c1a0be2a-ad0d-4afd-af3a-b496c8a0752b` | 16:17:35 | same pattern · req `req_a5967de4…` |

Request **reached OpenAI**. Hints were color/topology/upper-plane only — **no** high-slit dress geometry hints (continuous-fill dress; #174 slit classifier N/A). **Not** an input-image reject. No app defect to “fix” the provider block; FE/BE now show clearer **output** safety copy. Design preserved.

### FASHN v1.6 adapter vs docs
Confirmed: `tryon-v1.6` · `category` one-pieces (swimwear) · `garment_photo_type=flat-lay` · `segmentation_free=true` · `mode=balanced` · `moderation_level=permissive` · `num_samples=1` · `return_base64=true` · **no prompt field**.

### Owner Max visibility
Root cause: experiment panel required `hasRealistic` so Max/v1.6 controls were invisible before product generation. Fixed: show when `fashn_max_owner_allowed`; Accept still needs accepted product bytes.

### Owner comparison workflow
1. Reuse accepted realism job (exact product SHA / fingerprint / croquis bind) — no OpenAI regen.
2. Choose v1.6 or Max; set category/seg/mode/seed (v1.6) or Balanced/Quality 1k + prompt (Max).
3. Confirm estimate → one Try On → private result + Accepted/Rejected/Unreviewed.

### Deployed
| Field | Value |
|---|---|
| App / FE / BE tip | **`45221226`** (`45221226b98036f3c8f1c02d03cc210c5b83c43b`) |
| API / worker | restarted · `/health` ok · new routes return **401 Not authenticated** (reach FastAPI) |
| Alembic | **`015`** unchanged |
| #175 spend env | verified preserved |
| Rollback | `/var/backups/fashionrise/tryon-quality-176-*/ROLLBACK.sh` → FE **`1cf0e2b3`** + prior BE files |
| Agent paid calls | **0** |

### Owner verify (STOP — no agent paid generation)
1. Hard-refresh until App **`45221226`**.
2. Magic → FASHN Try On → owner experiment panel visible **before** Generate (v1.6 + Max).
3. Load an accepted garment (no OpenAI regen) → pick one of five comparison configs → Accept & Try On → mark verdict.
4. Optional: OpenAI Try On on filled green dress — if refused, expect clearer **output safety** copy; design unchanged.

## #175 Owner spend unlock — LIVE (2026-11-02)

### Symptom
Try On failed with: **“Max exposure exceeds per-run Create My Croquis spend limit.”**  
Cause: #173 raised `MY_CROQUIS_AI_MAX_EXPOSURE_CENTS` to **200** while `MY_CROQUIS_AI_MAX_USD_PER_RUN` stayed **$1.00** (100¢). Settled spend was only ~**$2.66** — not a real ceiling hit.

### Owner decision
Single-user beta — remove practical spend blocks (high positives; zero still fail-closes providers).

### Applied on VPS `.env` (API + worker restarted)
| Key | Value |
|---|---|
| `MY_CROQUIS_AI_SPEND_CEILING_USD` | `100000.00` |
| `MY_CROQUIS_AI_MAX_USD_PER_RUN` | `1000.00` |
| `MY_CROQUIS_AI_MAX_USD_PER_USER_DAY` | `100000.00` |
| `MY_CROQUIS_AI_MAX_EXPOSURE_CENTS` | `100000` |
| `MY_CROQUIS_AI_MAX_GENERATIONS_PER_USER_DAY` | `0` |
| `FASHN_TRY_ON_MAX_SOFT_BUDGET_CREDITS` | `100000` |
| `TECHPACK_AI_SPEND_CEILING_USD` / per-run / day | `100000` / `1000` / `100000` |

Rollback: `/var/backups/fashionrise/owner-spend-unlimited-175-*/ROLLBACK.sh`

### Owner verify
Retry the same Try On (no FE rebuild required). Spend-limit modal should not appear.

## #174 Open personal underlay + high-slit dress Try On — DEPLOYED (2026-11-02)

### Bugs
1. **Open from My Designs** with a personal-croquis save showed ink without the croquis underlay when the Studio pin was already the same id/version (`applyDocument` cleared the object URL; the load effect did not re-run).
2. **Regular OpenAI Try On** turned high-slit dresses into jumpsuit/pants. Image 2 is garment-only (no croquis pixels by design). Geometry mis-classified thigh-high slits as trousers and injected “jumpsuit — not a dress”; V2 also fought designed openings (“expose body beyond image 1”).

### Fix
1. FE: `personalUnderlayReloadToken` bumped in `applyDocument` and included in the personal underlay load effect deps.
2. BE: detect `looks_like_high_slit_dress` (connected hip + later asymmetric dual lobes) → dress/slit hints instead of trousers/jumpsuit.
3. Prompt **`try-on-person-v2.1`**: fashion slits/cutouts from image 2 are opaque garment styling; do not convert a slit dress into trousers/jumpsuit. No V3 swimwear wording.

### Deployed

| Field | Value |
|---|---|
| App / FE / BE tip | **`1cf0e2b3`** (`1cf0e2b3b8fcaf603448e56db66b6a0d28713965`) |
| API / worker | `fashionrise-api` + `fashionrise-ai-worker` restarted · `/health` ok |
| Alembic | **`015`** unchanged |
| Rollback | `/var/backups/fashionrise/underlay-dress-174-*/ROLLBACK.sh` → FE **`751840fb`** + prior BE files |

### Owner verify (STOP — no agent paid Try On)
1. Hard-refresh until App **`1cf0e2b3`**.
2. My Designs → Open **green leg open dress** (or any My Croquis save) → croquis underlay must appear; Models shows Active on Create My Croquis.
3. Regular Try On on the high-slit green dress — expect dress + slit, not pants/jumpsuit (owner-paid only).

## #173 Owner-only FASHN Try-On Max experimental lane — DEPLOYED (2026-11-02)

### Product decision
Owner-authorized paid model evaluation. Soft budget ~**90** FASHN credits. Compare **v1.6** vs **Try-On Max** on the same accepted realistic garment + person photo. Do not auto-accept Max results into My Looks.

### Implementation
1. New adapter `fashn_try_on_max_provider.py` — documented Max schema only (`product_image`, `generation_mode`, `resolution`, `prompt`, `seed`, `num_images`, `return_base64`).
2. Provider `fashn_max` reuses Accept + frozen `approved_garment_pieces` (no OpenAI garment regeneration).
3. Server owner allowlist `FASHN_TRY_ON_MAX_OWNER_ALLOWLIST` (empty = nobody). FE gated by preflight `fashn_max_owner_allowed`.
4. Defaults: Balanced · 1k · seed 42 · outputs 1 · fixed/editable experiment prompt.
5. Results stamp `experiment=true`, `looks_eligible=false` — excluded from My Looks gallery.
6. v1.6 adapter / OpenAI Try On / Fashion Magic / Accept nginx path unchanged.

### Deployed

| Field | Value |
|---|---|
| App / FE / BE tip | **`751840fb`** (`751840fbeb887ca9ac3ab4b274469f1aaba38c58`) |
| API / worker | `fashionrise-api` + `fashionrise-ai-worker` restarted · `/health` ok |
| Alembic | **`015`** unchanged |
| Max flags | `FASHN_TRY_ON_MAX_ENABLED=true` · `LIVE_HTTP=true` · owner allowlist armed |
| Soft budget | 90 credits · spend ceiling raised to **$15** for evaluation (was $5) |
| Provider calls during impl | **0** |
| Rollback | `/var/backups/fashionrise/fashn-tryon-max-exp-173-*/ROLLBACK.sh` → FE **`c0e2cb8d`** + prior BE/env |

### Owner test
1. Hard-refresh until App **`751840fb`**.
2. Personal croquis → Magic → FASHN Try On → generate/accept realistic garment (reuse existing Accept if still open).
3. Owner experiment panel appears: choose **FASHN v1.6** or **Try-On Max** (Balanced default or Quality; 1k default).
4. Tap **Accept & Try On** / **Accept & Try On Max (balanced|quality)**. Soft credit estimate is in the confirmation copy.
5. Results are private comparison only — not My Looks.

---

## My Designs personal croquis thumbnails — DEPLOYED (2026-11-02)

### Defect
My Designs cards for `model=personal` (and the Studio working-draft card) rendered garment ink only — no My Croquis underlay. Stock Female/Male library croquis still composited correctly.

### Root cause
`previewReferenceUrl` / `renderPreviewBlob` only resolved static `canvasSrcForModel` assets. `personal` returns `null` there; authenticated underlay fetch was Studio-only. Working-draft props also omitted `personalCroquisId` / `personalCroquisVersion`.

### Correction
1. `resolvePreviewReferenceUrl` loads the exact pinned personal version asset via `getPersonalCroquisVersion` + owner-bound cache (same path as Studio).
2. `PreviewRenderer` carries `ownerId` into thumbnail renders.
3. My Designs working-draft card passes personal pins through the preview key/snapshot.
4. Fail-soft: missing pin / erased asset → ink-only thumbnail (no throw).

### Deployed

| Field | Value |
|---|---|
| App / FE | **`c0e2cb8d`** (`c0e2cb8d8ba6d1dd2024bc252a9bcabacf2a58bb`) |
| BE / worker / Alembic | Unchanged (`071ea03d` stack + Alembic **`015`**) |
| Nginx FE root | `/var/www/fashionrise/current` → **`c0e2cb8d`** |
| Provider calls | **0** |
| Rollback | `/var/backups/fashionrise/my-designs-personal-preview-20261102T153344Z/ROLLBACK.sh` → FE **`071ea03d`** |

### Owner next
Hard-refresh until App **`c0e2cb8d`**. Open My Designs — “green leg open dress” and Current sketch (My Croquis) should show the body underlay like stock Female/Male cards. No re-save required for already-saved personal designs (pins were already stored).

---

## #172 P0 Final structure-review hardening — DEPLOYED (2026-11-02)

### Defect (Technical PM on #171)

`classify_structure_image_role()` could still label a legitimate full-body try-on photo as `isolated_garment` when the background is mostly white, clothing is dark, or little skin is recognized. That allowed plate geometry comparison to falsely fail (or soft-pass) a paid OpenAI Try On.

### Correction

1. OpenAI Try On completion stamps trusted server provenance `result_kind=openai_try_on_photo`.
2. Structure review **v3** never authorizes garment-mask comparison from white-bg / skin / opacity heuristics on those outputs.
3. Clear non-trouser source → `not_applicable`; clear trouser/jumpsuit source → `inconclusive` until garment-region isolation exists. No false structural failure; no fidelity certificate on the photograph.
4. Trusted isolated plate↔plate comparisons preserved (`result_kind` / `source_kind` = `isolated_garment_plate`).
5. Narrow 8-hint budget priority: trouser/jumpsuit geometry hints win over lower-priority color/print hints (FE + BE). V2 prompt unchanged.
6. Ordinary completed concept previews unchanged; FASHN Accept / nginx / capture safeguards preserved.

### Deployed

| Field | Value |
|---|---|
| App / FE / BE / worker SHA | **`071ea03d5c1f2e05d7d2ac6a713fb293fc9662a0`** (App **`071ea03d`**) |
| Alembic | **`015`** (unchanged) |
| Nginx Accept | Unchanged allowlist |
| Nginx FE root | **Fixed 2026-11-02 15:02 UTC** — live TLS `root` was still hardcoded to **`28bc5e8d`** (localhost API). Now **`/var/www/fashionrise/current` → `071ea03d`**. Backup `/var/backups/fashionrise/p0-172-nginx-root-fix-20261102T150208Z/` |
| Nginx allowlist | **Restored 2026-11-02 15:06 UTC** — truncated TLS config had dropped Looks/Croquis/Techpacks/cf-access allowlists; reload exposed 403s. Restored from #170 backup + Accept regex. Backup `/var/backups/fashionrise/p0-172-nginx-allowlist-restore-20261102T150630Z/` |
| Provider calls | **0** |
| Rollback | `/var/backups/fashionrise/p0-172-structure-harden-deploy-20261102T141257Z/ROLLBACK.sh` → FE **`e176f464`** |

### Remaining limitation

Automated fidelity still cannot certify OpenAI try-on photographs without garment-region isolation. No paid vision/segmentation added. Soft plate checks remain diagnostic only for trusted isolated plates.

### Owner next

**STOP before paid owner tests.** After hard-refresh to App **`071ea03d`**, owner may later re-test ordinary OpenAI Try On and green jumpsuit — expect normal `completed` preview (never false `completed_unverified` from white-bg photo pixels).

## #171 P0 Post-generation fidelity review correction — DEPLOYED (2026-11-02)

### Defect (Technical PM on #170)

`soft_try_on_structure_review()` treated full photoreal person images like isolated garment masks, and returned `unverified` for every non-trouser source — so ordinary tops/shorts/dresses became `completed_unverified`.

### Correction

1. Classify result images as isolated garment vs full scene; person photos → **`inconclusive`** (no pass/fail from skin/body/hair/background).
2. Non-trouser sources → **`not_applicable`** — ordinary OpenAI Try On stays **`completed`** with concept-preview disclaimers.
3. Only like-for-like isolated plate mismatches → **`failed`** / `fidelity_ok=false` / visible banner / excluded from My Looks gallery.
4. Additive trouser hints from Studio garment geometry preserved; **`try-on-person-v2`** base prompt unchanged.
5. #170 nginx Accept allowlist re-verified: direct API Accept probe → **401 Not authenticated** (reaches FastAPI, not edge 403). Prior owner Accept failures still **0 FASHN** credits; two realism attempts separately settled.

### Deployed

| Field | Value |
|---|---|
| App / FE / BE / worker SHA | **`e176f464478a3012534f1bb9bfd09de71e0a3a26`** (App **`e176f464`**) |
| Alembic | **`015`** (unchanged) |
| Nginx Accept | Still allowlisted; direct probe **401** (app), not edge 403 |
| Provider calls | **0** |
| Rollback | `/var/backups/fashionrise/p0-171-fidelity-review-deploy-*/ROLLBACK.sh` → FE **`dcee9eac`** |

### Remaining limitation

Automated fidelity cannot certify OpenAI try-on photographs without garment-region isolation. No paid vision/segmentation added. Soft plate checks are diagnostic only.

### Owner next

Hard-refresh new App SHA → ordinary top/shorts OpenAI Try On once (expect normal completed preview). Optionally re-check green jumpsuit OpenAI path (hints retained; no false person-mask failure). FASHN Accept on swimwear still requires explicit Accept.

## #170 P0 Garment identity fidelity + FASHN post-Accept failure — DEPLOYED (2026-11-02)

### Diagnosis (stored evidence only — **0** paid calls)

| Attempt | Realism job | Accept | FASHN job | Class | Credits |
|---|---|---|---|---|---|
| 1 | `95e8f3a7-…` (fp `08f488…`) | nginx **403** 12:59:33 UTC | **none** | **1 — local validation/enqueue (edge allowlist)** | **0 FASHN** · realism reservation **settled 8¢** (prior paid step) |
| 2 | `1011d39a-…` (fp `08f488…`) | nginx **403** 13:01:07 UTC | **none** | **1 — same** | **0 FASHN** · realism **settled 8¢** |

- `owner_accepted` stayed **false**; Accept never reached FastAPI; no `/v1/run`; no prediction IDs; nothing to recover from FASHN.
- Root cause: #169 shipped Accept route + FE, but nginx only allowlisted exact `POST .../garment-realism` (enqueue). Path `.../garment-realism/{uuid}/accept` fell through `location /api/v1/ai/ { return 403; }`. FE mapped bare 403 → “Something went wrong.”

### Trouser legs / green jumpsuit

| Stage | `08f488…` (failed FASHN review) | `ab5f725b…` / OpenAI `bf31ce76` |
|---|---|---|
| Studio UI | Long green legs visible | Long green legs |
| Captured garment / studio_context | **Bodice-only** (lower55%=0) | Full legs present |
| Prep plate | Bodysuit-like `one-pieces` | Legs retained through prep historically |
| Realism product | Swimsuit/bodysuit | n/a (OpenAI try-on) |
| OpenAI Try On result | n/a | Completed but **wide flares** (owner rejects) |

**Legs lost at/before garment capture input to prep** for `08f488` — not inside OpenAI realism. Prep then correctly classified the truncated plate as swimsuit-like `one-pieces`. OpenAI V2 flare on `bf31ce76` is model behavior given weak hints; garment PNG still had narrow legs.

### Fixes

1. Nginx regex allowlist `POST .../garment-realism/{uuid}/accept` + verifier/docs/tests.
2. Prep completeness + **jumpsuit/trousers fail-closed** (do not map to swimsuit `one-pieces`); bikini/two-piece preserved.
3. FE capture completeness vs live ink span; clearer Accept **403** message.
4. Additive OpenAI V2 trouser design hints (FE fills + BE garment geometry) — **prompt version stays `try-on-person-v2`**.
5. Soft post-generation structure review → `completed_unverified` when legs merged/flared; does not auto-refund.

### Owner next (single controlled test)

Hard-refresh new App SHA → same green jumpsuit → **Try On Person (OpenAI)** once. Expect trouser hints in job + no silent flare presented as faithful if soft review fails. For FASHN: jumpsuit should **block at prep** with an explicit message (use OpenAI path). Swimwear two-piece Accept should work after nginx fix.

### Deployed

| Field | Value |
|---|---|
| App / FE / BE / worker SHA | **`dcee9eac31ea6891177911896036542b321d4581`** (App **`dcee9eac`**) |
| Alembic | **`015`** (unchanged) |
| Nginx | Accept regex allowlisted (quoted) · health/ready **200** |
| Provider calls this window | **0** |
| Backup / rollback | `/var/backups/fashionrise/p0-170-jumpsuit-deploy-20261102T134040Z/ROLLBACK.sh` → FE **`6ef5c109`** |

### Rollback

`/var/backups/fashionrise/p0-170-jumpsuit-deploy-20261102T134040Z/ROLLBACK.sh` → FE **`6ef5c109`** + prior BE overlays + prior nginx.

## #169 Restore manual garment approval before FASHN — DEPLOYED (2026-11-02)

### Private diagnosis (stored artifacts only — **0** paid calls)

| Test | Jobs | Confirmed stage of redesign | Unknown |
|---|---|---|---|
| Brown/yellow-dot two-piece | try-on `eac2ad77…` · realism `d71f6619…` (v5) | **OpenAI realism** thickened bottoms vs Studio/prep plates (`FIDELITY_COVERAGE_EXPANDED` would now block). FASHN final further restyled (square neck / wider straps / thicker bottoms). | Exact strap geometry deltas in FASHN output not quantified beyond visual compare. |
| Deep-V narrow-strap one-piece | try-on `6c6bb772…` · realism `fe71c680…` (v5) | OpenAI product remained swimsuit-like. **FASHN** introduced midi skirt / extra fabric. | Which FASHN category/internal heuristic invented the skirt (category was already `one-pieces`, not `auto`). |

Prep plates matched Studio silhouette for both. FE-sent approved piece SHAs previously differed from product SHAs; server now binds FASHN garment bytes from the realism job after Accept.

### Behavior change

1. Magic → FASHN Try On → consent → prep → OpenAI realism → **owner review dialog** (sketch vs product; two-piece shows Top/Bottom).
2. Actions: **Accept & Try On**, **Regenerate Garment**, **Cancel** (no ¢ on buttons; costs in dialog body).
3. Only Accept stamps `owner_accepted` then enqueues FASHN. Cancel/close never starts FASHN.
4. Hard fidelity failures still show product when available; Accept stays disabled (server also rejects override).
5. Design/croquis edits invalidate pending approval. Regenerate uses a new idempotency key.
6. Ordinary OpenAI Try On V2 path unchanged and independent.

### Fidelity

- Added **`FIDELITY_COVERAGE_EXPANDED`** for skimpy triangle bottoms that grow absolute lower-band / opaque coverage (owner two-piece bottoms).
- Does **not** claim FASHN will preserve every detail after Accept — only that FASHN never runs on unapproved / fidelity-failed products.

### Tests / deploy

- BE `#169` + FASHN/try-on suite: **45 PASS** · FE review/dialog/layout + vite flags: **24+ PASS** · prod build gates **pass** · **0** operator-paid OpenAI/FASHN calls in implement/deploy window
- Accept route live: `POST /api/v1/ai/personal-try-on/fashn/garment-realism/{job_id}/accept`
- Rollback: `/var/backups/fashionrise/p1-169-manual-approve-deploy-20261102T124937Z/ROLLBACK.sh` → FE **`d6caad30`** + prior BE overlay files
- Deployed SHA: **`6ef5c109bd31634c2a76fb217d1636d4adf90141`** (App **`6ef5c109`**) · Alembic **`015`**

### Owner next

Hard-refresh App **`6ef5c109`** → Magics → **FASHN Try On**. After realism, compare sketch vs product. Reject/Regenerate if bottoms thicken or straps/neckline change. Accept only when product matches. Then judge FASHN final separately — Accept does not guarantee FASHN fidelity.

## #166/#168 P0 Restore regular OpenAI Try On (v2) — DEPLOYED (2026-11-02)

### Failed job (owner ~12:15 Asia/Jerusalem = 10:15 UTC)

| Field | Value |
|---|---|
| Job | `461c9419-ae6d-4ac3-a1c1-570a5adcff9a` · `personal_try_on` · **failed** |
| Provider | **`openai`** (not FASHN) · `prompt_version=try-on-person-v3` |
| HTTP | OpenAI **did** receive request · `400` · `code=moderation_blocked` |
| Rejection | `moderation_stage=input` · `categories=["sexual"]` · `request_id=req_707f74be1be74048897bdae9e15fc584` |
| Reservation | `0d53b2db-…` · **`released`** · `provider_called=true` · `actual_cost_cents=null` |
| Garment | Magenta V-neck top + coral/orange shorts + cap (ordinary opaque street clothes) |
| Photo | Same `source_asset_id=687d4307-…` as last successful ordinary Try On |

### Compare vs last successful ordinary OpenAI Try On

| | Success `12010ebc…` | Failure `461c9419…` |
|---|---|---|
| When | 2026-11-01 23:49 UTC | 2026-11-02 10:15 UTC |
| Provider / prompt | OpenAI · **`try-on-person-v2`** | OpenAI · **`try-on-person-v3`** |
| Photo | Same croquis source asset | Same |
| Outfit | Pink crop + dark shorts + cap | Magenta top + orange shorts + cap |
| Outcome | **completed** | **PROVIDER_MODERATION_BLOCKED** |

Fleet: **0/5** `try-on-person-v3` jobs succeeded — all `moderation_blocked` / `sexual` / `input`. V3 started failing at **00:14 UTC** (before App `e26b9a43` FASHN realism deploy at ~09:03 UTC).

### Did latest FASHN work cause this?

**No.** Routing stayed OpenAI (`provider=openai`). Failure mode is OpenAI input moderation under live prompt **v3** (#156 swimwear wording), not FASHN realism/prep. FASHN jobs in the same window completed normally.

### Fix

Restore live OpenAI Try On to **`try-on-person-v2`** (last known-good ordinary-outfit prompt). Keep V3 text archive-only. FASHN swimwear path / realism v5 / Magic / V5 croquis unchanged. No moderation bypass, no silent provider switch, no auto paid retry.

### Owner next

Hard-refresh App **`d6caad30`** → same magenta top / orange shorts / cap → Magic → **Try On Person** (OpenAI button, not FASHN). Expect a photoreal preview when the provider accepts. Swimwear remains on **FASHN Try On**.

### Tests / deploy

- BE personal try-on: **15 PASS** · FASHN realism suite: **17 PASS** · FE try-on/layout: **20 PASS** · **0** paid calls
- Rollback: `/var/backups/fashionrise/p1-168-try-on-restore-v2-deploy-20261102T112822Z/ROLLBACK.sh` → FE **`e26b9a43`** + prior BE `personal_try_on_provider.py`
- Deployed SHA: **`d6caad30f6ca72d67ecd40317c405785fbf06968`** (App **`d6caad30`**)

## #167 Reuse Fashion Magic design fidelity for FASHN realism — DEPLOYED (2026-11-02)

### Private diagnosis (failed realism `5842e98b…`, App `6c6140ef`, prompt v4)

| Check | Finding |
|---|---|
| Product PNG stored? | **No** — fidelity failed before save (`stored_files=[]`). Only width profiles + plates available. |
| Source tops plate | Separated purple cups, deep open V (`width_profile` tip **9** / mid **160** → tip ratio **0.056**) |
| OpenAI product profile | Tip **77** / mid **413** → tip ratio **≈0.186**, growth **≈3.31** |
| Gate that fired | Relative-only `top_growth >= 2.5` (absolute fill-in **0.70** did **not** fire) |
| Known #164 wrap (for scale) | Tip ratio **≈0.253**, growth **≈5.70** — clear redesign (asymmetric straps, lost gradient) |
| Verdict | **Borderline / likely false reject** of soft-edge photoreal tip thickening on separated-cup deep-V plates. Cannot visually confirm redesign without product bytes. Relative-only gate was too aggressive. |

### Fixes

1. **Realism prompt v5** — import Fashion Magic **`COVERAGE_PRESERVATION_CONTRACT`** + **`COLOR_FIDELITY_CONTRACT`** (swim openings, deep necklines, bikini cuts, midriff). Add authoritative geometry + product-only contracts. **Do not** copy FM illustration-style (non-photoreal) instruction.
2. **Studio croquis context** — downscaled full Studio capture attached as images.edit Image 2; plate (Image 1) remains silhouette/fill authority. Offline `local_design_identity_bits` mirrors FM structured coverage fields (no paid vision call).
3. **Neckline gate calibration** — reject only absolute V fill-in (`tip ≥ 0.70`) or wrap-class thickening (`tip ≥ 0.22` **and** growth `≥ 4.5`). Soft 2–3× tip growth on deep-V plates can pass; #164 wrap still fails.
4. **Persist failed products** — fidelity failures still save product PNG + `failed_product` URL for private diagnosis; FASHN remains blocked.
5. **Spinner costs** — remove ¢ from realism/FASHN progress hints; keep ¢ disclosure in the confirmation dialog before paid actions.

### Owner paid-test budget

Still max **2–3** owner-paid FASHN swimwear tests. If still not clearly good after this correction, discontinue personal swimwear try-on.

### Owner next

Hard-refresh App **`e26b9a43`** → purple bikini → Magic → **FASHN Try On**. Expect spinner “Generating realistic garment…” (no ¢) then FASHN credits hint without ¢. Confirmation dialog still shows stage costs. Final look must keep deep-V / separated cups / gradient while looking like photoreal fabric.

### Tests / deploy

- BE bikini/prep/realism/fidelity: **26 PASS** · FE layout CTA + try-on API: **13 PASS** · **0** paid calls in deploy window
- Rollback: `/var/backups/fashionrise/p1-167-fm-realism-fidelity-deploy-20261102T090347Z/ROLLBACK.sh` → FE **`6c6140ef`** + prior BE overlay
- Deployed SHA: **`e26b9a43dc16100f99e17c3e19b988ab4f2a870d`** (App **`e26b9a43`**)

## #166 FASHN requires OpenAI realism (no sketch-plate input) — DEPLOYED (2026-11-02)

### Root cause (owner App `c2d0ba41`, realism `9b837e89` → try-on `6f4c8c36`)

| Check | Finding |
|---|---|
| Realism stage ran? | Job completed, but provider was **`local_filled_plate_v1`** (`prefer_local_product=true`, **$0**) — **OpenAI images.edit did not run** |
| Realistic asset produced? | No — RGB re-encode of Studio plates (identical pixels/silhouette; hard outlines retained) |
| What FASHN received? | Approved piece SHAs **`e7da6229…` / `2d9e28d8…` = exact prep plates**, not OpenAI products. Linked via `garment_realism_job_id=9b837e89…` |
| Tops/bottoms | Two sequential FASHN credits; both used sketch-like plates |

**Why worse than prior:** #164 skipped OpenAI to protect cut/gradient, but FASHN then tried to dress the person from illustrated plates → flat/outlined garment look.

### Fixes

1. **Disable local plate skip** — `prefer_local_product` always false; realism always paid OpenAI **v4** (fabric, no sketch strokes).
2. **Server-bound FASHN inputs** — require `garment_realism_job_id`; load pieces from that job; reject non-`openai_garment_realism` / local / plate-SHA passthrough.
3. **CTA/costs** — button stays `FASHN Try On`; confirmation lists OpenAI + FASHN stages separately.

### Owner paid-test budget

Max **2–3** more owner-paid FASHN swimwear tests from this point. If still not clearly good, stop personal swimwear try-on and keep OpenAI croquis/mannequin only.

### Owner next

Hard-refresh App **`6c6140ef`** → purple bikini → Magic → **FASHN Try On** once. Expect status “Generating realistic garment (~N¢ OpenAI)…” then FASHN. Final look must be photoreal fabric (not sketch outlines) while keeping cut/coverage/gradient.

## #164 P1 FASHN bikini design fidelity + clean CTA — DEPLOYED (2026-11-02)

### Root cause (owner paid test App `a3ca2221`, realism `510101dc…` → try-on `fd053d92…`)

| Stage | Result |
|---|---|
| Studio sketch (purple two-piece bikini) | Deep-V top, intended bottoms coverage, purple gradient |
| Transparent capture + prep plates | **Faithful** (fill ≈ 0.885 / 0.845); two-piece tops→bottoms |
| OpenAI garment realism v2 | **Drift origin** — restyled deep-V into twisted/wrapped top; bottoms waist/coverage + gradient placement shifted |
| FASHN v1.6 | Applied the **already-restyled** product plates faithfully onto the person |

**Drift stage:** OpenAI realistic garment generation — not FASHN, not prep.

### Fixes shipped (App `c2d0ba41`)

1. **Local productize for dense filled plates** (`prefer_local_product`): skip OpenAI redesign; keep exact Studio cut/colors/gradient; realism estimate **$0**.
2. **Realism prompt v3** when OpenAI still needed: forbid invented twists/wraps; preserve neckline, waistline, coverage, gradient; inject dominant color hints.
3. **Fidelity:** `FIDELITY_NECKLINE_CHANGED` (+ asymmetry/color) blocks FASHN when OpenAI fills in a deep-V / invents redesign.
4. **CTA:** button label exactly **`FASHN Try On`**; combined OpenAI+FASHN estimate stays in confirmation copy only.

### Tests / deploy

- BE bikini/prep/realism/fidelity/try-on: **35 PASS** · FE layout CTA + try-on API: **15 PASS** · prod vite flags + notices **pass** · **0** paid calls in deploy window
- Rollback: `/var/backups/fashionrise/p1-164-bikini-fidelity-deploy-20261102T070311Z/ROLLBACK.sh` → FE **`a3ca2221`** + prior BE overlay

### Owner next

Hard-refresh until App **`c2d0ba41`**. Open the purple two-piece bikini sketch → Magic → confirm button reads **FASHN Try On** (no ~¢ on the button; cost still in the dialog text) → run once. Expect progress “Keeping exact Studio cut and colors…” then FASHN. Final person photo should keep deep-V top, bottoms coverage, and purple gradient — still photorealistic, not a sketch.

## P1 FASHN fidelity + one-click UX + mobile CTA — DEPLOYED (2026-11-02)

### Root cause (owner paid test jobs `fb55f220` → `0df11dea`)

| Stage | Artifact | Silhouette |
|---|---|---|
| Source sketch | immutable Studio capture | High-cut asymmetric one-piece swimsuit, blue→magenta gradient |
| Garment prep plate | offline flat-lay | **Preserved** swimsuit (category was wrongly `auto`) |
| OpenAI realism `fashn-garment-realism-v1` | product PNG | **Preserved** swimsuit |
| FASHN v1.6 with `category=auto` | final person image | **Changed** into asymmetric mini-dress / skirt hem |

**Actual transformation responsible:** FASHN Virtual Try-On with `category=auto`, not the realism stage. Realism was structurally faithful; FASHN reinterpreted high-cut leg openings as a handkerchief skirt.

### Fixes shipped (App `a3ca2221`)

1. **Category:** one-piece swimwear → FASHN `one-pieces` (never `auto`).
2. **Realism prompt v2:** explicit ban on dress/skirt conversion; preserve high-cut openings.
3. **Structural fidelity gate** before FASHN credits — fail closed on swimsuit→dress (does **not** claim perfect image fidelity; only silhouette class checks).
4. **One-click UX:** Magic → FASHN Try On (~combined ¢) runs prep → realism → fidelity → FASHN with progress hints; intermediate Accept dialogs removed from normal path.
5. **Mobile CTA:** ConfirmDialog uses `dvh` + `visualViewport` chrome inset so the pink primary stays tappable above browser toolbars.

### Costs shown

- Combined one-piece estimate ≈ **16¢** (realism 8¢ + FASHN 8¢); two-piece doubles both stages.
- No automatic paid regenerations / retries.

### Tests / deploy

- BE fidelity/prep/realism/try-on: **27 PASS** · FE dialog/layout/API: **18 PASS** · **0** paid calls in deploy window
- Rollback: `/var/backups/fashionrise/p1-fashn-fidelity-oneclick-deploy-20261102T054908Z/ROLLBACK.sh` → `7015ca3f`

### Remaining limitations

- Fidelity gate is geometric (not a generative guarantee). A technically valid image can still look imperfect while passing silhouette class checks.
- FASHN may still reinterpret unusual silhouettes; owner visual review in My Looks remains required.
- OpenAI Try On Person path unchanged.

### Owner next

Hard-refresh App **`a3ca2221`** → personal croquis → draw high-cut one-piece → Magic → **FASHN Try On (~16¢)** once → expect progress through realism/fidelity/FASHN → My Looks swimsuit (not a dress). Verify pink CTA fully tappable on Samsung Internet / Android Chrome.

## #161 P0 FASHN mobile review + realistic garment before try-on — DEPLOYED (2026-11-02)

Ships on top of #156/#158/#159 without overwriting V5 croquis, Fashion Magic, OpenAI Try On, or FASHN live-arm.

| Problem | Fix |
|---|---|
| Mobile garment-review dialog scrolled past Cancel / Confirm | `ConfirmDialog` viewport-bounded (`dvh` + safe-area), scrollable body, sticky footer; top/bottom previews with enlarge |
| Flat-lay sketch plates (often outline-only) went straight to FASHN | Prep fill retention + quality gate; paid OpenAI **`fashn-garment-realism-v1`** product image; owner Accept / Regenerate / Cancel; FASHN enqueue requires `approved_garment_pieces` |

| Item | Detail |
|---|---|
| App SHA | **`7015ca3f`** (`7015ca3f51676afb42f666bb6af2a49828b94702`) |
| Pipeline | Sketch → offline prep (free) → **Generate realistic garment** (OpenAI images.edit, paid) → owner review → **Accept & Run FASHN** (v1.6, paid) → My Looks |
| Costs shown | Realism **8¢ × pieces** · FASHN **8¢ × credits** · combined estimate before each paid step · no auto-retry / no silent accept |
| Nginx | Exact allowlist `POST /api/v1/ai/personal-try-on/fashn/garment-realism` |
| Tests | BE prep/realism/try-on/nginx **23 PASS** · FE ConfirmDialog viewport + try-on API + layout **14 PASS** · prod `ASSERT_PROD_CROQUIS_NOTICES=pass` · live OpenAPI route + **0** paid jobs in deploy window |
| Backup / rollback | `/var/backups/fashionrise/p0-161-garment-realism-deploy-20261102T014302Z/ROLLBACK.sh` → prior FE **`f102cbc4`** + prior BE/nginx |
| Preserved | V5 croquis · original photo binding · Magic · OpenAI Try On · FASHN key/`LIVE_HTTP` · single-checkbox consent · My Croquis / Designs / Looks · privacy/spend caps |

### Owner verification (first paid test is owner-initiated)
1. Hard-refresh App **`7015ca3f`** on phone (320–393 wide): Magic → **FASHN Try On** → footer Cancel / Generate always reachable; scroll sketches + enlarge top/bottom.
2. Draw filled opaque swimsuit (not outline-only). Prep must pass quality; then **Generate realistic garment** (~8¢/piece). Compare Step 1 sketch vs Step 2 product image; Regenerate or Cancel without FASHN spend.
3. Only after **Accept & Run FASHN** (~8¢/credit; two-piece = 2) expect photorealistic person wearing the approved garment in My Looks.

## #158+#159 P0 Create My Croquis notices + personal Fashion Magic — DEPLOYED (2026-11-02)

Owner found two production regressions while #156 FASHN swimwear work continued. Both fixed in one release on the FASHN branch (no overwrite of FASHN / V5 croquis prompt).

| Bug | Root cause | Fix |
|---|---|---|
| **#158** Create My Croquis blocked (“consent notices must be configured”) | `personalCroquisNotices.ts` used dynamic `import.meta.env[name]` — Vite production does not replace dynamic keys, so all three notices shipped empty | Static `import.meta.env.VITE_MY_CROQUIS_{ADULTS,STORAGE,AI}_NOTICE_TEXT`; prod build asserts non-empty + SHA256 match backend + embed in bundle (`COMPILED_NOTICES.json`) |
| **#159** Fashion Magic on personal croquis → `reference_model_id is not a recognized Studio model` | `doc.model=personal` sent as `reference_model_id`, but BE allowlist only had builtins/legacy/custom/blank | `PERSONAL_IDS={"personal"}` with `kind=personal`, `family=None`; vision/edit instructions preserve personal figure (no map to `female-straight`); single + dual enqueue paths covered |

| Item | Detail |
|---|---|
| App SHA | **`f102cbc4`** (`f102cbc46eee40598c26b7ccd1fea419f81723e4`) |
| Notice versions | `adults-beta-2026-11-01` · `storage-2026-11-01` · `ai-provider-2026-11-01` |
| Notice SHA256 (FE=BE) | adults `882c9ed4…` · storage `27882295…` · AI `c3226ed3…` |
| Tests | BE `test_reference_croquis_identity` **50 PASS** · FE notices+assert **22 PASS** · CreateMyCroquisWizard **4 PASS** · prod build `ASSERT_PROD_CROQUIS_NOTICES=pass` · **0** paid OpenAI/FASHN |
| Backup / rollback | `/var/backups/fashionrise/p0-158-159-deploy-20261102T012218Z/ROLLBACK.sh` → prior FE **`9aeea3f3`** + prior BE files |
| Preserved | FASHN live-arm (`key_present` / `FASHN_TRY_ON_LIVE_HTTP=true`) · croquis **v5** · Studio saves · My Croquis · My Looks · Try On Person · consent/finance controls |

### Owner verification (no agent-paid calls)
1. **Test A (#158):** Hard-refresh App **`f102cbc4`** → My Croquis → **Create New Croquis** → expect one-checkbox photo upload (not the “not ready yet” blocker). Do not need to upload.
2. **Test B (#159):** Open a saved personal croquis with a garment sketch → Magic → **Fashion Magic** → request must pass model validation (no `reference_model_id` error) and reach normal image-generation. Owner runs the paid polish after deploy.
3. Optional: still hard-refresh and run the first paid **FASHN Try On** swimwear test for #156 when ready.

## #156 P0 FASHN Try On v1.6 — LIVE-ARMED (awaiting owner first paid test) (2026-11-02)

OpenAI prompt tweaks stopped. Ordinary two-piece swimwear still fails OpenAI input moderation under V3. **FASHN Virtual Try-On v1.6** is now an explicit second Try On Person option.

| Item | Detail |
|---|---|
| Provider | `POST https://api.fashn.ai/v1/run` · `model_name=tryon-v1.6` · `moderation_level=permissive` · `num_samples=1` · `return_base64=true` · status poll · **no auto-retry** |
| Garment prep | Offline `fashn_garment_prep` → white flat-lay plate(s) from transparent Studio sketch (colors/shape preserved). Two-piece → **2 sequential credits** (tops then bottoms) — not a guess that one `auto` call applies both. |
| UX | Magic → **FASHN Try On** (when configured) → review prepared plate + cost → confirm → job. OpenAI **Try On Person** unchanged. Never auto-switch after refusal. |
| Consent | Separate `try-on-fashn-preview-v1` notice (FASHN-specific). |
| Spend | Shared croquis ceilings · idempotency `try_on:fashn:…` · reservation estimate = credits × `FASHN_TRY_ON_ESTIMATE_CENTS` (default 8¢) |
| Env | `FASHN_API_KEY` (secret) · `FASHN_TRY_ON_ENABLED` · `FASHN_TRY_ON_LIVE_HTTP` · estimate/base URL/poll timeouts |
| Tests | BE prep + try-on + nginx **17** PASS · FE API/layout **30** PASS · **0** paid calls |
| Deploy | App **`9aeea3f3`** · backup `/var/backups/fashionrise/try-on-fashn-20261102T010309Z` · nginx prepare allowlist live · `FASHN_TRY_ON_ENABLED=true` · `FASHN_TRY_ON_LIVE_HTTP=true` |
| Provider readiness | `key_present=true` · `fashn_configured=true` · `live_armed=true` · OpenAI try-on still live · **0** agent-paid FASHN calls |
| Owner first test | Hard-refresh App **`7015ca3f`** → personal croquis → draw opaque two-piece swimsuit → Magic → **FASHN Try On** → offline prep → **Generate realistic garment** (~16¢ for 2 pieces) → accept → FASHN (~16¢ / 2 credits) → My Looks. |

### Owner next (product acceptance)
1. Credits confirmed by owner.
2. Run the first paid FASHN swimwear test **in-app** after reviewing the plate cost (agent will not initiate paid calls).
3. #156 stays OPEN until that visual result is accepted.

## #156 P0 ordinary swimwear — provider suitability (2026-11-02) — OPEN (FASHN path shipping)

OpenAI prompt tweaks **stopped**. V3 is live and still unsuitable for ordinary two-piece swimwear. Specialist path: **FASHN AI** (see section above).

### 1) Latest production failure (safe diagnostics only)

| Field | Job ≈00:15 UTC | Follow-up ≈00:24 UTC |
|---|---|---|
| Job id | `d3e83594-57c3-4ea4-b3a3-fca2aa075e36` | `8ba362df-716c-458f-969c-5859772da3e2` |
| Created (UTC) | **2026-11-02 00:14:55Z** | 2026-11-02 00:24:16Z |
| Created (Asia/Jerusalem) | **2026-11-02 02:14:55** | 2026-11-02 02:24:16 |
| Prompt | `try-on-person-v3` | `try-on-person-v3` |
| Consent | `try-on-person-preview-v1` | same |
| Error | `PROVIDER_MODERATION_BLOCKED` | same |
| Provider rejection | `moderation_blocked` · HTTP **400** · stage **`input`** · categories **`["sexual"]`** · `req_d5eecc5453ad4ad2b05e744f760f954b` | same shape · `req_096d9dbafa5e4c0da8aef7342c893536` |
| Reservation | **released** · `actual_cost_cents` **null** · `provider_called` **true** · estimate 40¢ | same |
| App | **`e728a06c`** | same |

No new paid OpenAI retries by the agent. UI still shows the sanitized owner message; diagnostics stay in private `result_data.provider_rejection`.

### 2) FASHN AI evaluation (docs only — no network/paid FASHN calls)

| Topic | Finding |
|---|---|
| Best first endpoint for swimwear policy | **`tryon-v1.6`** — documents `moderation_level=permissive` (default) allowing swimwear/underwear while still blocking explicit nudity. `conservative` explicitly blocks swimwear. |
| Higher-fidelity candidate | **`tryon-max`** — better quality (up to 4K, prompt styling) but **no** documented moderation_level / swimwear policy control. Use after garment prep is proven, not as the first swimwear policy fix. |
| Model / person photo | Authorized original adult croquis photo maps cleanly to `model_image` (URL or data URI). Prefer **base64 + `return_base64: true`** so private photos are not left as long-lived CDN URLs. |
| FashionRise garment capture | Current capture is a **transparent Studio garment-only sketch PNG** (not a product / flat-lay / ghost-mannequin photo). FASHN examples and guides assume **product photographs**. **Do not assume the existing capture can be sent raw.** A legitimate product-image preparation step is required (e.g. composite two-piece onto a flat / ghost-mannequin style plate; two-piece may need one composite `one-pieces`-style plate or separate top/bottom runs). |
| Pricing (API on-demand) | **$0.075 / credit** · minimum purchase **100 credits ($7.50)**. v1.6 = **1 credit / output image**. Max = **1–5 credits** by `generation_mode` × `resolution` (× `num_images`). |
| Commercial rights | API plans include a **commercial use license** for generated images in products/PDPs/marketing per FASHN terms; uploader must hold rights / model consent (FashionRise already gates Try On with `try-on-person-preview-v1`). |
| Private-photo / retention | No training/fine-tune on Customer Content without separate opt-in. Base64 inputs deleted after processing (1-day backstop). Default CDN outputs ~3 days; `return_base64: true` → ~60 minutes. Request history retains parameters/URLs (base64 shown as placeholders). |
| Consent / ethics | FASHN ToS forbids misuse without consent of identifiable individuals; FashionRise must keep explicit user-triggered generation + existing adults/storage/AI consent — do **not** set `moderation_level=none` for this product. |

### 3) Preserve working FashionRise features

- Keep OpenAI Try On Person for clothing designs that already work.
- Add a **separate** FASHN adapter only for categories OpenAI rejects (or explicit routing), not a wholesale provider swap.
- Preserve V5 croquis, garment fidelity, My Looks, My Croquis, Fashion Magic, private photo binding, spend caps, safe failure UX, explicit user trigger.
- Do **not** disable moderation, auto-retry provider refusals, or introduce uncontrolled charges.

### 4) EXACT BLOCKER — owner configuration required

Prod `.env` and agent secrets have **no** `FASHN_*` credentials (OpenAI-only try-on stack). Integration and live swimwear validation **cannot** proceed without:

1. Create a FASHN account at [app.fashn.ai](https://app.fashn.ai).
2. Buy **API** credits under Billing → **FASHN API** (on-demand min **$7.50 / 100 credits**, or a commitment tier).
3. Create an API key at [app.fashn.ai/api](https://app.fashn.ai/api) (shown once).
4. Provide the key for server-side deploy only as e.g. `FASHN_API_KEY` (never client-side / never commit).
5. Explicitly authorize the first paid FASHN swimwear validation on the authorized original photograph + prepared garment plate.

Until those exist, **no adapter deploy and no mocked “success.”** #156 stays **OPEN**. Success = realistic Try On Person of an ordinary two-piece swimsuit on the authorized photo.

## CONFIG — daily AI generation quota disabled (2026-11-02)

Owner: **“Do not limit my ai tests.”** Prod was blocking after five Create My Croquis / Try On Person attempts with “Daily … generation limit reached.” That is an application count gate, not OpenAI moderation.

| Item | Detail |
|---|---|
| Change | Persistent `MY_CROQUIS_AI_MAX_GENERATIONS_PER_USER_DAY=0` in `/opt/fashionrise/src/backend/.env` |
| Effect | Count gate in `personal_croquis_generate` + `personal_try_on` is **skipped** when `max_gens > 0` is false — both flows |
| Restart | `fashionrise-api` + `fashionrise-ai-worker` · health/ready **ok** |
| Effective | `get_settings().my_croquis_ai_max_generations_per_user_day == 0` |
| Unchanged | App **`e728a06c`** · try-on **v3** · moderation handling · no auto-retry · Alembic **015** · historical reservations untouched |
| Money caps still on | Ceiling **`$5.00`** · per-user-day **`$5.00`** · per-run **`$1.00`** · max exposure **100¢** |
| Current spend (snapshot) | Settled actual **21¢** all-time / 24h · open/recon **0** · billable reservations last 24h **5** (count no longer blocks) · released 24h **5** |
| Backup / rollback | `/var/backups/fashionrise/ai-gen-quota-disable-20261102T001027Z/ROLLBACK.sh` |
| Owner next | Resume AI tests immediately; if a **money** cap blocks later, raise the cash budget intentionally — do not treat count as infinite spend. |

## #156 Try On Person swimwear moderation + clean mobile errors — DEPLOYED (2026-11-02)

Owner swimsuit Try On failed with provider **HTTP 400** `moderation_blocked` / `input` / `sexual`. Offline job `be37d55e…` (≈01:40 Israel): photo = authorized `croquis_source`; garment = transparent RGBA 1536×2048 (~98% alpha, no mannequin/paper); effective prompt was **V2** with contradictory “do not expose body beyond image 1”; spend reservation **released** at $0. Capture was not the corruption source; prompt contradiction was a concrete product defect. Which input bit the classifier is still not proven.

| Item | Detail |
|---|---|
| Prompt | **`try-on-person-v3`**: opaque fashion/swimwear lookbook; designed coverage authoritative; still forbids nudity / sheer intimate exposure / sexual framing; keeps V2 print/accessory fidelity |
| Errors | Owner UI: short “could not be rendered… continue editing or Fashion Magic”. Diagnostics (`code`/`stage`/`request_id`) stay in private `result_data.provider_rejection`. Mobile error text wraps/scrolls. |
| Spend | Definite HTTP 400 → reservation **released**, `actual_cost_cents` null, **no** automatic paid retry |
| Unchanged | V5 croquis · Fashion Magic · consent · My Croquis · #148 A→B · #154 compare/fidelity capture |
| Tests | BE try-on **12** PASS · FE error sanitize / capture / MagicLookPanel PASS · **0** paid calls |
| Deploy | FE+BE+worker **`e728a06c`** · backup `/var/backups/fashionrise/try-on-swimwear-20261101T235431Z` |
| Owner verify | Hard-refresh App **`e728a06c`**. Optional owner-paid swimwear Try On. Expect no self-contradictory coverage instruction; on any future provider refusal, a short readable message (no raw JSON). Acceptance of a realistic swimsuit result still depends on the image provider. |

## #154 Try On Person V2 — DEPLOYED (awaiting owner live review) (2026-11-02)

Owner accepted V1 realism. Next ask: preserve patterns/colors/shapes/accessories (pink checkers→stripes / missing cap), better original-vs-generated compare + private Save/Download via My Looks, and small My Croquis polish — without changing V5 croquis, Fashion Magic, photo binding, one-checkbox consent, or spend caps.

| Item | Detail |
|---|---|
| Diagnosis | Garment capture already includes strokes/fills; fidelity loss was primarily **provider prompt** (print topology / accessories under-emphasized). Capture also bumped to **2×** (1536×2048) so fine prints survive resize. |
| BE | Prompt **`try-on-person-v2`** (checker≠stripes; include hats/caps). Optional bounded `design_hints` frozen on the job. Consent still `try-on-person-preview-v1`. Photo still bound server-side to accepted croquis `source_asset_id`. |
| FE preview | Try-on panel: result → side-by-side original vs try-on → original → garment. **Download preview** + **Save in My Looks** reuse existing private looks path. |
| My Croquis | Retry Delete works after API error; Create New returns to gallery for preview/selection (no auto Studio jump). #148/#151 A→B pin save unchanged. |
| Unchanged | V5 croquis generator · Fashion Magic polish · owner-photo binding · one-checkbox consent · spend ceiling |
| Tests | BE `test_personal_try_on` **12** PASS (mocked) · FE MagicLookPanel/MyCroquis/hints/API **13** PASS · **0** paid `images.edit` |
| Deploy | FE+BE+worker **`fe1e9e8b`** · Alembic **015** · backup `/var/backups/fashionrise/try-on-v2-20261101T233405Z` |
| Owner verify | Hard-refresh until App **`fe1e9e8b`**. Personal croquis → redraw pink checkers + shorts + cap → Magic → **Try On Person** (owner-paid). Expect checkers (not stripes), cap present, colors preserved. Use **Compare original** / side-by-side, Download, Save in My Looks. My Croquis: Create New stays in gallery; Retry Delete after a forced error. Do **not** clear IndexedDB. |

## #148 + #151 Personal croquis A→B fix + My Croquis library — DEPLOYED (2026-11-02)

Owner reopen of #148: built-in↔personal fixed on App `6668e382`, but **personal A → personal B** still false-conflicted. #151 asks for a first-class **My Croquis** gallery beside My Designs / My Looks.

| Item | Detail |
|---|---|
| Root cause (#148 reopen) | BE `_studio_content_fingerprint` **omitted** `personalCroquisId` / `personalCroquisVersion`. Pin-only A→B (same strokes/model) looked like identical content → PUT **200** returned the **prior** pin → FE `acknowledgedFingerprint !== cloudFingerprint` → false Draft recovery. Distinct from the non-personal stray-pin bug. |
| Fix | BE fingerprint + normalize pins (personal only). FE `applyPersonalCroquisPin` is one atomic commit (`skipNextAutosaveRef`) + Keep/Clear when ink; wizard/gallery use `requestPersonalCroquisPin`. |
| My Croquis (#151) | Nav + `/studio/croquis` gallery: authenticated thumbnail preview, Use in Studio (exact accepted version), Delete with Studio-ref warning + private erase, Create New via existing one-checkbox wizard. No public photo URLs. |
| Try On (#149) | Unchanged — still binds server-side `source_asset_id` to the active selected personal croquis + garment-only snapshot. |
| Tests | FE: personal pin A→B fingerprint/persist, MyCroquisScreen, StudioPage notices — focused PASS. BE: fingerprint unit + concurrency pin-switch coverage. **0** paid OpenAI. |
| Deploy | FE **`85a50894`** · BE `design_service.py` pin fingerprint · backup `/var/backups/fashionrise/my-croquis-switch-20261101T224921Z` · Alembic untouched |
| Owner verify | Hard-refresh until App **`85a50894`**. Open **My Croquis** → preview A and B → **Use in Studio** on B → wait **Saved** → refresh still B → select A → **Saved** (no false conflict), with/without strokes (Keep/Clear). Create New + Delete from gallery; if Studio pins the deleted croquis, strokes remain / underlay unavailable. Try On Person still uses the active croquis photo. Do **not** clear IndexedDB. |

## #149 Try On Person — DEPLOYED (awaiting owner live review) (2026-11-01)

Owner-accepted Create My Croquis V5. Next product ask: sketch on personal croquis → Magic → choose **Fashion Magic** (unchanged illustration polish) or **Try On Person** (photorealistic garment on the original photo).

| Item | Detail |
|---|---|
| UX | Personal croquis + Magic → destination dialog. Built-ins keep existing Magic only. User can return to sketch and choose either path independently. |
| Capture | Transparent **garment-only** PNG (`garmentOnly`) — strokes/fills/fabrics, no paper/mannequin; frozen with `clientRevision` + fingerprint at enqueue. Mid-flight mannequin switch refuses try-on start. |
| BE | Job type `personal_try_on`; prompt `try-on-person-v1` (photo = identity/pose/background; garment = design). Server resolves `source_asset_id` from owned accepted croquis. Consent `try-on-person-preview-v1`. Spend via `PersonalCroquisSpendReservation` (`try_on:` idempotency). Private look image + My Looks + delete. |
| Unchanged | V5 croquis generator · Fashion Magic polish prompt · #148 draft pin hotfix |
| Tests | BE `test_personal_try_on` + nginx allowlist **11** PASS · FE garment capture / MagicLookPanel try-on / API client / Studio Magic regressions PASS · **0** paid `images.edit` by agent |
| Deploy | FE+BE+worker **`0676a9a6`** · Alembic **015** · nginx try-on allowlist · backup `/var/backups/fashionrise/try-on-person-20261101T182849Z` |
| Owner verify | Hard-refresh until App **`0676a9a6`**. Open accepted personal croquis → draw garment → Magic → **Try On Person** (owner triggers first paid call). Expect photorealistic preview of original person in the design; sketch + original photo unchanged. Fashion Magic still available. Built-in mannequin Magic unchanged. Do **not** treat deploy as successful realistic try-on until owner reviews a real result. |

## #148 Studio draft conflict / Keep-this-device Save failed (2026-11-01) — DEPLOYED

Owner: switch mannequin → **Draft recovery conflict** → **Keep this device** → **Save failed Retry**; **Use cloud draft** showed the new mannequin + Saved. Prod API window had **PUT 200s / 0× HTTP 409**.

| Item | Detail |
|---|---|
| Root cause | Stray `personalCroquisId` / `personalCroquisVersion` on **non-personal** models survived cloud writes and fingerprints, while `parseStudioDraftDocument` strips them on read → fingerprint mismatch after **PUT 200** opened a **false** Draft recovery conflict. No-ink `requestModelChange` only called `setModelState`, so leaving personal / carrying pins never cleared. Keep-this-device rebased the stale conflict snapshot and hit the same mismatch → Save failed. Use-cloud only replaced IndexedDB with the parsed server doc (pins already null, new model) → Saved. |
| Fix (FE-only) | Normalize/strip non-personal pins in fingerprints, serialize, editor commits, and rebase; no-ink model switch goes through `commitModelChange`; Keep uses **live canvas** + **one OCC rebase retry** (second concurrent race renews conflict); Use-cloud unchanged; local recovery never auto-erased. |
| Tests | Vitest: `personalCroquisPins`, `draftPersistence` (#148 model-switch), `conflictResolution` (Keep rebase + dual-race), undo/queue Studio — **95** focused PASS; broader Studio designs/frontBack/restore **53** PASS. |
| Deploy | FE release **`6668e382`**; backup `/var/backups/fashionrise/studio-draft-conflict-hotfix-20261101T180530Z`; BE/worker/Alembic untouched; **0** paid AI. |
| Owner verify | Hard-refresh until App **`6668e382`**. Single tab: switch Female Standing → Hand on hip (no ink) → expect **Saved** (no conflict). With ink: confirm keep/clear strokes still works. Optional: open conflict via two tabs; **Keep this device** should preserve model/strokes/Front-Back; **Use cloud** still available. Refresh must keep chosen model. Do **not** clear IndexedDB. |

## #135 Create My Croquis — V5 photo-faithful proportions (2026-11-01)

Owner V4 acceptance: house mannequin **style PASS**, pose mostly preserved, but figure was too tall/slim vs photographed person. V5 makes **image 1 (photo) authoritative for geometry** and **image 2 (house croquis) style-only**.

| Change | Detail |
|---|---|
| Prompt | **`croquis-lineart-v5`** — preserve relative widths, head-to-body, torso-to-leg; forbid auto-slim / leg lengthening; do not copy image 2 body shape |
| Removed | V4 “elongated fashion-figure silhouette” wording |
| Mode | `proportion_mode=photo_faithful` (default; not fashion_elongated) |
| Unchanged | consent · moderation=low via extra_body · spend bounds · private storage · transparent underlay · accept/delete |
| Tests | BE focused **42** · **0** paid `images.edit` |
| Owner eval | Hard-refresh App **`faa7d91d`** → Upload & Generate → compare proportions visually (not cm claims) |

## Try On Person — owner workflow (now live on App `e728a06c`, prompt v3)

1. Generate / accept a photo-faithful mannequin (Create My Croquis V5).
2. Draw a clothing design in Studio on that underlay.
3. Click **Magic** → **Try On Person** (or **Fashion Magic** for the illustration path).
4. FashionRise uses the privately stored **original photo** + **isolated garment artwork layer** to create a private photorealistic preview.
5. Review, download / My Looks, or delete — original photo and drawing are not overwritten.

Concept preview only — **not** a fit or measurement guarantee.

## Issue #128 / PR #130 — Magic source provenance closure — STOP for Technical PM final acceptance (2026-10-29)

Technical PM **PARTIAL PASS** on tip `983372f7` / implementation `4cb7d8f0` / blob `2b684a28` — structural + visual identity accepted; one narrow P0 remained: skip-path artifacts still attributed live `draft.front_job_id`/`look_id` when Magic source changed mid-run. This tip captures immutable generation-boundary Magic source IDs and uses them for paid-artifact provenance on **both** Professional completion paths (bind + identity-drift skip).

| Item | Detail |
|---|---|
| Tip / GitHub HEAD | `c16acf41013a39eb83b68ef40105fe3498f6cd06` |
| Implementation commit | `0561bb56cf49d69b9c2349a94dd54b79585a1f5f` |
| Implementation blob | `e04fdbcf6f5fba8dc868094c86874e365cebc321` (`techpack_ai.py`) |
| Prior accepted | `4cb7d8f0` / `2b684a28` structural+visual · `0e341c10` identity+PDF CAS · POM overlay |
| Branch | `cursor/web-techpack-meas-preserve-77c6` (descendant of prod BE **`311e259a`**) |
| PR | [#130](https://github.com/perielad2-netizen/FashionRise/pull/130) vs `cursor/web-techpack-be-prod-311e259a-77c6` @ `311e259a` |
| Production (unchanged) | FE **`bfbdd03f-decimal`** · BE+worker **`311e259a`** · Alembic **`011`** |
| P0 Magic provenance | `capture_generation_boundary` stores `look_id`/`front_job_id`/`back_job_id`. `_persist_professional_result(..., generation_boundary=)` sets artifact `source_job_id`/`look_id` from that snapshot (front\|\|back semantics unchanged). Live draft source IDs never rewrite historical paid rows. |
| Regressions (mocked) | Magic look/front swapped mid-run (independent session): private bytes retained; artifacts keep **original** source IDs; draft keeps **newer** source; artwork unbound; no PDF bind; cost retained; **exactly one** provider call. Happy path: provenance matches unchanged draft sources. |
| Preserved | Finished POM · concurrent measurement CAS · PDF CAS · structural artifact retention · gradient/visible-detail identity · cost without paid retry |
| Tests | Focused integrity+concurrent **18/18**. Broader Professional/PDF/p0/v3/async: **81 passed**, **1** baseline `test_partial_cost_preserved_on_failure` (`KeyError: 'status'`) on `311e259a`. |
| Lint | Ruff `techpack_ai.py` **9** (baseline parity). mypy **51** (parity). |
| Safety | **No deploy · no migration · no paid AI · no data restore · #125 / #129 independent** |
| Exact next action | **STOP** for Technical PM final acceptance of PR #130. **Do not deploy.** |


### Prior enrich fix (still in tip — PM accepted)

| Item | Detail |
|---|---|
| Code | `6ac13dc34903e03aa992769fb48721647abd4620` |
| Root cause | `_propose_finished_measurements` rebuilt from `empty_finished_measurements()` and only copied prior cells inside `set_calc` keys → shorts outseam/thigh/waistband dropped |
| Fix | Overlay entire existing `finished_measurements`; propose only when `value` empty; autofill category-swap keeps nonempty cells |
| FR-3958 forensics | All available snapshots post-08:11Z show blanks — **not recoverable; do not invent** |

## PR #123 review-guard closure — STOP for Technical PM (2026-10-28)

Technical PM reviewed clean PR #123 @ `43c8d376` → **HOLD — one focused P0 guard correction**. Prior invalidation/fingerprint/reviewer work stood; this tip closes the fail-closed source-pack guards.

### Guard correction (this tip)

| Control | Behavior |
|---|---|
| Run stage | `TechpackAIRun.stage` is authoritative (`professional` required). Disallowed stages (`basic`, `generate`, …) **fail closed** even for same-user/same-draft runs — no nested silent continue |
| Legacy blank | Empty stage allowed **only** when draft `ai.last_mode=professional` + `ai.last_run_id` matches the artifact run + run `completed` |
| Current source pack | Artifact `run_id` must equal draft `ai.last_run_id` (historical non-current Professional runs cannot dirty the pack) |
| Outfit reference | Artifact must appear in current garment illustration refs (unreferenced rows cannot invalidate) |
| Negatives | Non-Professional run · historical non-current run · unreferenced illustration — all 422, no revision bump |
| Positives | Valid Professional pathway + legacy blank-with-evidence preserved; PDF A→review→B / idempotent / history / zero-provider unchanged |

### Prior clean-replacement context (still in tip)

Technical PM reviewed prior PR #122 @ `8794583f` → **HOLD / CHANGES REQUIRED**. This clean replacement branch answers those P0/P1 items without private artifacts in git history.

### Owner smoke evidence still true (production, unchanged)

| Item | Result |
|---|---|
| Login after FE API-base fix | **PASS** |
| Reopen FR-3958 + Update PDF (No AI) → Rev **2** | **PASS** — 15p, `$0` assembly, source 250¢, same 7 images as Rev 1 |
| Paid provider calls | **0** |
| Source AI run / Rev 1 PDF | **Unchanged** (run `6b3bf6c3…`, export `b2a1922a…`) |
| Current export | Rev 2 `d19a5d0c…` still embeds wrong shorts detail (`7298860c…`, `proposed`) |

### PDF QA failures (Rev 2) — still open in production

| Sev | Defect |
|---|---|
| **P0** | Shorts detail page shows purple hoodie construction (artifact `7298860c…`) |
| **P1** | Outfit-level color list printed as garment color; layout/legend/provenance honesty |

### Clean replacement — what changed (NOT deployed)

| Item | Detail |
|---|---|
| Branch / PR | `cursor/web-techpack-pdf-qa-clean-77c6` · [#123](https://github.com/perielad2-netizen/FashionRise/pull/123) — descendant of prod BE `005034d5` (+ deploy docs); no private PDF/PNG/QA JSON in commits |
| Supersedes | Prior PR #122 / `cursor/web-techpack-pdf-qa-77c6` @ `8794583f` (private blobs in history — do not merge) |
| P0 review→PDF | `record_owned_artifact_review`: auth ownership checks → audit decision with **server-derived** `reviewer_user_id`/`username` → atomic `dirty_since_generation` + `outdated_export_id` + revision bump + `artifact_review_version` |
| P0 fingerprint | `_pdf_only_content_fingerprint` includes authoritative `TechpackAIArtifact` review tokens so PDF-only cannot reuse a pre-review export |
| P0 bytes | Illustration storage + historical PDF A preserved; **never** auto AI |
| P0 FE CTA | After review, GET draft shows `dirty_since_generation=true` → existing FE shows **Update PDF (No AI)** |
| P0 generic review API | `POST /techpacks/artifacts/{id}/review` — no hardcoded FR-3958 IDs in product modules; FR-3958 mark stays a bounded operator workflow after BE deploy |
| P0 git hygiene | Sanitized synthetic fixture UUIDs only; private offline evidence under `/opt/cursor/artifacts/fr3958-pdf-qa-clean/` (not in git) |
| P1 reviewer | No client `operator` field; identity from auth principal; auditable `operator_decisions` / `artifact_review_decisions` |
| P1 reapprove | Rejection and reapproval both reconcile `preview_include` / inclusion status |
| P1 colors | Live Garment color rows assert Lavender/purple + golden yellow; historical raw-color notes are not treated as live garment color |
| Private offline PDF | 14 pages · DESIGN CONCEPT · hoodie detail included · shorts detail EXCLUDED · purple+yellow colors · pdf_only `$0` / source 250¢ · **0** paid AI |

### Gates

| Gate | Result |
|---|---|
| `test_techpack_pdf_only_update` + `test_techpack_manufacturing_ready` + `test_techpack_p0_reliability` | **69 passed** (includes 3 negative + 1 legacy-blank guard tests) |
| Review→rebuild regression (wrong shorts art → reject → Update CTA → new PDF B excludes art; idempotent repeat; concurrent assembly; historical A; zero provider) | **PASS** |
| Guard negatives (non-Professional / historical / unreferenced) + legacy blank Professional evidence | **PASS** |
| Ruff F401/F821 on amended BE modules | **clean** |
| mypy `techpack_manufacturing` / schemas / routes | **clean** |
| mypy `techpack_service.py` | ~65 pre-existing union noise (no new blocker class) |
| Private offline FR-3958 PDF + page rasters + report | **PASS** @ `/opt/cursor/artifacts/fr3958-pdf-qa-clean/` |
| Production FE/BE/Alembic | **Preserved** — no deploy this turn |

### Sibling Issue #124 PRs (isolated — not this deploy)

| PR | Scope | Tip |
|---|---|---|
| [#126](https://github.com/perielad2-netizen/FashionRise/pull/126) FE measure decimal | `cursor/web-techpack-measure-decimal-77c6` | `bfbdd03f` |
| [#125](https://github.com/perielad2-netizen/FashionRise/pull/125) BE fidelity (closure/gradient) | `cursor/web-techpack-fidelity-b9f9-77c6` | `05118592` |

### Blocked / exact proposed deployment sequence (after Technical PM accept)

1. **Do not deploy** until acceptance. Do not rewrite historical exports. Do not run paid AI.
2. Controlled **BE + worker** deploy of this clean tip (force-checkout on VPS from `005034d5` lineage — **not** a blind GitHub merge into a stale PR base). FE stays **`13b26c3a-apifix`**. Alembic stays **`011`**.
3. Authenticated owner (or approved operator workflow) `POST /techpacks/artifacts/{7298860c…}/review` with `rejected_category_mismatch` — server dirties draft; FE shows **Update PDF (No AI)**.
4. Owner runs **Update PDF (No AI)** → new current PDF B excludes wrong shorts art; Rev 2 / Rev 1 remain downloadable; readiness DESIGN CONCEPT; assembly `$0`.
5. Rollback BE+worker → **`005034d5`** if needed. FE rollback → `69b83c01` only if FE regresses (unchanged by this PR).

## Completed-look UX + Update PDF (No AI) — deployed baseline (2026-10-28)

| Item | Detail |
|---|---|
| FE PR #120 | Deployed as **`13b26c3a-apifix`** (API-base fix-forward after missing `VITE_API_BASE_URL`) |
| BE PR #119 tip | Production **`005034d5`** (artwork provenance gate + docs) |
| Paid AI | **0** on PDF-only path |

### PR #119 artwork provenance / ownership gate (live)

| Control | Behavior |
|---|---|
| Source run | Owned completed Professional `TechpackAIRun` only |
| Illustrations | Server-owned `TechpackAIArtifact` rewrite before PDF assembly |
| Cost honesty | `assembly_cost_usd_cents=0` vs `source_run_cost_usd_cents` (QA branch also stamps PDF body) |

## PR #118 controlled deployment (2026-10-28) — STOP

Technical PM **ACCEPTED** manufacturing foundation. Deployed tip `2c8cb88e1571b01bd7ae6079e0543ddd754bfc7f` (reviewed closure `9ae1ead2` + docs/ruff tip commits) from production baseline `7af9c809` — **not** a blind GitHub merge into the stale PR base.

| Item | Detail |
|---|---|
| Lineage | `7af9c809` → … → `9ae1ead2` → tip `2c8cb88e` (ancestor-descendant; BE/docs only; no FE / no Alembic) |
| Deploy path | VPS `/opt/fashionrise/src` force-checkout tip · write `APP_REVISION`/`REVISION` · clear `__pycache__` · restart `fashionrise-api` + `fashionrise-ai-worker` |
| Deploy time | 2026-10-28 **12:08 Asia/Jerusalem** (10:08 UTC) |
| Health | `/health` ok · `/ready` database ok · both units **active** |
| Backup | `/var/backups/fashionrise/techpack-mfg-ready-deploy-20261028T100449Z/` (env, db dump/SQL, PDF meta, prior services) |
| Rollback | `…/ROLLBACK.sh` → **`7af9c809`** + restart API/worker |
| Pre-deploy gates | **46 passed** (`test_techpack_manufacturing_ready` + V2 PDF fixtures + P0 reliability) · ruff clean on `techpack_manufacturing.py` · mypy clean on `techpack_manufacturing.py` |
| Alembic | **`011`** confirmed post-deploy |
| Limits | `$50` ceiling · `$8`/run · `$20`/user/day · **6** images/run — confirmed unchanged |
| FR-3958 | Live draft assess → **`DESIGN_CONCEPT`** · **22** blocking/unresolved manufacturing issues (sample size, POM bands, ease, materials, closures, construction, unverified detail art, etc.) |
| Historical preserve | FR-3958 export `b2a1922a…` (10p / 13 366 568 B) + FR-D47D exports `07c5e48a…`/`cffdfb8a…`/`d1478343…` byte+page match backup; Download associations unchanged; offline PdfReader validation only (**no** live provider / regen) |
| Paid AI | **0** — no enqueue, no Professional generation, no historical PDF rewrite |
| FE | **Unchanged** at `69b83c01` |
| Blockers | FR-3958 remains DESIGN CONCEPT until designer confirms POMs/materials/closures/construction/sample size. No paid Professional regen authorized. |
| Exact next action | Owner/PM: hard-refresh FE; confirm Download still serves preserved FR-3958 / FR-D47D PDFs. Do **not** authorize paid regen unless explicitly scoped. Rollback if needed via backup `ROLLBACK.sh`. |

## Manufacturing-ready Tech Pack foundation (2026-10-28) — accepted & deployed

| Item | Detail |
|---|---|
| Trigger | FR-3958 (purple zip hoodie + yellow shorts) failed sample-development acceptance: implausible POMs, color-list “fabrics”, boolean closure, cross-garment detail sheet, readiness overstated by AI completion |
| Branch / PR | `cursor/web-techpack-mfg-ready-77c6` · [#118](https://github.com/perielad2-netizen/FashionRise/pull/118) · deployed from lineage `7af9c809` |
| Production | **Deployed** — FE `69b83c01` · BE+worker **`2c8cb88e`** · Alembic `011` · ceiling `$50` |
| Paid AI | **0** — offline fixtures + Mock paths only; existing FR-3958 / FR-D47D exports preserved |
| P0 Measurement integrity | Category-aware POM bands + body-vs-finished ease checks; contradictions flagged **NEEDS REVIEW** (values not silently corrected); sample size required |
| P0 Readiness levels | `DESIGN CONCEPT / DRAFT` · `SAMPLE-DEVELOPMENT READY` · `PRODUCTION APPROVED` (never auto). AI completion ≠ sample-ready |
| P0 Artifact quality | Cross-garment detail rejection; originals preserved; corrected preview excludes mismatches (no substitution, no regen) |
| P1 Materials / PDF | Color vs shell vs composition vs stretch/GSM; boolean closures normalized; larger detail sheets; no Piece A/B/C cutter rectangles; honest “no sewing pattern supplied” |
| Offline evidence | Fixture `backend/tests/fixtures/fr_3958_manufacturing_spec.json` · preview `backend/artifacts/manufacturing_previews/FR-3958_manufacturing_preview.pdf` |
| Tests | `test_techpack_manufacturing_ready.py` + V2 PDF fixtures + P0 reliability |
| Blockers for SAMPLE-READY on FR-3958 | Missing sample size; hoodie length 110 cm vs hip-length; shorts inseam 80 cm; waist 75 vs body 90 without stretch; zero-ease hip/chest with relaxed fit; shell/closure unconfirmed; shorts detail mismatch |
| Exact next action | Superseded by controlled deployment section above. |

## PR #118 PM amendment — CHANGES REQUIRED (2026-10-28) — STOP for acceptance

Technical PM reviewed `bfaf4651` and required fail-closed readiness, conservative artwork review, PDF/BOM fixes, and **real** private FR-3958 visual verification (not 1×1 / artifact-ID-only).

| Item | Detail |
|---|---|
| Parent review commit | `bfaf4651` |
| Amendment SHA | `c411ed17e3bf46e43b866738d85a60ad1f239aec` |
| Amendment branch / PR | `cursor/web-techpack-mfg-ready-77c6` · [#118](https://github.com/perielad2-netizen/FashionRise/pull/118) |
| Production | **Unchanged** — FE `69b83c01` · BE+worker `7af9c809` · Alembic `011` · ceiling `$50` · **no deploy** · **no migration** · **no historical export replacement** |
| Paid AI | **0** |
| Fail-closed readiness | `assess_manufacturing_readiness()` enforces category POMs + designer confirmation for finished measurements, fit/ease, materials, closures, construction, tolerances, conflict resolution. Checked QC checklist alone is **insufficient**. Never auto `PRODUCTION_APPROVED` |
| Artwork policy | Unverified detail art remains reviewable (`include=True`) but `manufacturing_evidence=False`. Artifact↔piece IDs / analysis text are **not** pixel proof. Rejected shorts detail stays excluded; originals preserved |
| PDF / BOM | `_SizedImage.wrap()` recomputes from immutable intended size; detail sheets on dedicated pages; BOM color-list rows → `Shell fabric — NOT CONFIRMED` (composition not invented); pattern review labels humanized |
| Offline tests | Negative incomplete trousers + hoodie → `DESIGN_CONCEPT`; positive complete confirmed trousers → `SAMPLE_DEVELOPMENT_READY` + `production_approved=False`; unmarked wrong-garment detail stays unverified and blocks sample-ready |
| Private visual QA | Real Magic `3958812c…` (1024×1536) + six stored artifacts from run `6b3bf6c3…`. Private PDF 14 pages rendered. Evidence under agent artifacts `fr-3958-mfg-private-qa/` (**not** committed to GitHub) |
| Private QA results | Hoodie/shorts flats PASS · hoodie detail readable + UNVERIFIED banner PASS · rejected shorts detail excluded PASS · BOM NOT CONFIRMED PASS · measurement warnings PASS · readiness DESIGN CONCEPT PASS |
| Known limitations | No automatic image-pixel garment classifier (conservative unverified state instead). Proposed backs remain unverified. FR-3958 still blocked for SAMPLE-READY until designer confirms POMs/materials/closures/construction/sample size |
| Exact next action | Superseded by readiness-gate closure below. |

## PR #118 readiness-gate closure (2026-10-28) — STOP for PM acceptance

Technical PM CONDITIONAL PASS on `c411ed17` with **deployment HOLD** pending fail-closed closure items.

| Item | Detail |
|---|---|
| Parent amendment | `c411ed17` |
| Closure tip | `9ae1ead23fe1d58ed612c1f48c57165fb40ae4a3` |
| Production | **Unchanged** — FE `69b83c01` · BE+worker `7af9c809` · Alembic `011` · ceiling `$50` · **no deploy** · **no migration** · **no historical PDF rewrite** |
| Paid AI | **0** |
| Outfit integrity | Empty / malformed / duplicate-id / unconfirmed-category outfits cannot reach SAMPLE-DEVELOPMENT READY |
| Provenance ≠ approval | `source=designer` alone is insufficient. Required POMs/materials/fit/closure/construction/tolerances need meaningful values **and** explicit confirmation; `review_status=open` / `needs_review` remain unconfirmed |
| Measurement exceptions | Narrow evidence-backed exceptions must match `code` + `piece_id` + `pom` + current `value_cm` (+ revision when set) with rationale; blanket `approve_all` rejected. Unmatched conflicts stay blocking |
| Mypy | `techpack_manufacturing.py` — **0 errors** (`mypy --follow-imports=skip`; no broad type suppression) |
| Tests | Prior suite preserved + new regressions (empty outfit, open-review designer provenance, scoped exception positive/negative) → **46 passed** with V2 PDF + P0 reliability |
| Private visual QA | Prior real-image 14-page FR-3958 evidence retained under agent artifacts (not in GitHub) |
| Known limitations | No automatic image-pixel garment classifier. Proposed backs unverified. Exception path covers measurement findings only (not materials/artwork). FR-3958 remains DESIGN CONCEPT until designer confirms fields |
| Exact next action | **STOP** for Technical PM acceptance of closure SHA. **Do not deploy.** |

## OWNER ACCEPTANCE PASS — Measurements & Details (FE)

Owner PASS on FE `69b83c01` for idle editor, Done save, reopen persistence, Generate-not-stale-Download after edit with existing Professional PDF.

## PR #116 Owner Acceptance PASS — Professional reliability

PM/owner acceptance **PASS** for PR #116 reliability work (structure gates, artifact binding, fair image budget, dirty invalidation, pattern honesty, fingerprint v2). Production baseline: FE `69b83c01` · BE/worker `0815433b` · Alembic `011`.

## PR #115 Professional quality audit — PM accepted

Evidence-only audit (`docs/TECHPACK-PROFESSIONAL-QUALITY-AUDIT.md`). Decision **NEEDS IMPROVEMENT**. Kept intact as historical evidence.

## FR-D47D controlled Professional validation — preflight (2026-10-28)

| Item | Detail |
|---|---|
| Mode | **Read-only preflight only** — no Generate, enqueue, paid OpenAI, PDF regen, or deploy |
| Target | Style **FR-D47D** · draft `6bc071d3…` · title “Look · Oct 26, 2026” |
| Structure | **2 pieces** — `top` (`piece-2df509ce`, label Top) + `trousers` (`piece-e51dce19`) · `piece_count=2` · not inconclusive |
| Magic | Front/look job present, completed, source image resolvable (~1.2 MB) · **no back** Magic |
| Historical PDF | Professional export `cffdfb8a…` · **`piece_count=1`** · still referenced as current `ai.export_id` · private file **present** |
| Dirty / Download | **`dirty_since_generation=false`** → UI would still treat one-piece pack as current Download |
| Active jobs | **None** (no queued / running / reconciliation_required) |
| Image plan (FE `propose_back:true`, max 6, no back) | Per garment: `flat_front` + `flat_back_proposed` + `detail_callouts` · pattern sheets skipped · **6 images** |
| Estimator | Deployed `estimate_professional_cents` → **413–796¢ (~$4.13–$7.96)** · within `$8`/run · operator remaining ~`$10.45` · user day remaining `$20` · **not a final charge guarantee** |
| Fingerprint | **v2 active** on code |
| Decision | **NO-GO** |
| Blockers | (1) Historical one-piece PDF still current Download / not marked dirty. (2) Legacy completed run has no structure/input fingerprints → `run_matches_draft_structure` would **reuse** that one-piece completed run instead of authorizing a new two-piece paid generate. |
| Paid AI | **0** |

### Exact next action (owner / PM) — superseded after hotfix

Preflight blockers (1)–(2) addressed by the historical-PDF validity maintenance below. Paid Generate remains **blocked** until an explicit single paid-run authorization is issued.

## FR-D47D historical PDF validity & reuse hotfix (2026-10-28)

| Item | Detail |
|---|---|
| Branch / PR | [`#117`](https://github.com/perielad2-netizen/FashionRise/pull/117) · `cursor/web-techpack-hist-pdf-validity-77c6` · base PR #116 tip `0815433b` |
| Commit / deploy | **`7af9c809`** · API + AI worker restarted · health OK |
| Root causes (preflight NO-GO) | (A) Live 2-piece FR-D47D still had `dirty_since_generation=false` with 1-piece export as current Download. (B) Legacy completed run without fingerprints: `run_matches_draft_structure` returned **True** → unsafe `reused_completed`. (C) FE idempotency `one-tap-{draft}-r{rev}` could replay the stale completed run. |
| Fix A | Authoritative `professional_pack_is_current_for_draft` + export `piece_count` contradiction; idempotent `reconcile_professional_export_validity` on GET draft / latest-run / enqueue |
| Fix B | `run_matches_draft_structure` **fail-closed** without positive fingerprint/piece_ids; reuse requires current pack evidence; never clear dirty for legacy mismatch |
| Fix C | Idempotency collision scopes a structure-bound key (`#s:{fp}`) for a new authorized intent; latest-run sets `pdf_ready=false` / `current_for_draft=false` while `historical_pdf_ready` remains |
| Offline tests | MockProfessionalProvider · `test_techpack_p0_reliability` + `pdf_ready_binding` **27 passed** · **$0** provider |
| Production verify (FR-D47D `6bc071d3…`) | GET reconcile → `dirty_since_generation=true`, `outdated_export_id=cffdfb8a…`, revision still **1**; export file **7,585,753** bytes intact; legacy run `72d563cc…` completed / cost **165¢** unchanged; `run_matches_draft_structure=false`; latest-run `pdf_ready=false` / `current_for_draft=false` / `historical_pdf_ready=true`; **0** queued/running; second reconcile write **false** |
| Migration | **None** — Alembic **`011`** |
| Paid AI | **0** |
| Backup / rollback | `/var/backups/fashionrise/techpack-hist-pdf-validity-deploy-20261028T071542Z/` · `ROLLBACK.sh` → **`0815433b`** |
| Post-fix preflight | **GO** for Download/reuse gates on FR-D47D. **Not** authorization to spend. |
| Exact next owner action | **Superseded** — owner issued single-run authorization; see live validation section below. |

## FR-D47D first authorized live Professional validation (2026-10-28)

| Item | Detail |
|---|---|
| Authorization | **EXACTLY ONE** paid Professional run · draft `6bc071d3-e150-44bb-af3f-f0fed632d5fc` · style **FR-D47D** · owner-approved · no retries · no Magic · no budget/config/code changes |
| Runtime lineage | FE `69b83c01` · BE+worker **`7af9c809`** · Alembic **`011`** · PR #116 PASS · PR #117 hotfix live |
| Pre-submit | Dirty=true · pieces `piece-2df509ce` top + `piece-e51dce19` trousers · Magic front resolves · no back · fingerprint **v2** · plan **6** images · estimate **413–796¢** · user-day remaining `$20` · allowlisted · **0** active runs · **GO** |
| Submit | Authenticated one-tap `generate-professional` · HTTP **202** · status **queued** (not reused) · auth TS **2026-10-28T07:40:53Z** · idempotency prefix `owner-auth-fr-d47d-live-20261028T074053Z-…` |
| New run | **`cb4a8efc-ff36-45ca-9751-97d8ce10ba0e`** · input fingerprint version **2** · planned images **6** · estimate **796¢** |
| Outcome | **completed** · `pdf_ready=true` · `current_for_draft=true` · progress ready · ~3.5 min wall time |
| New export | **`d1478343-205e-4f03-b964-3bd477281099`** · piece_count **2** · **9** pages · **10,659,152** bytes · Professional |
| Artifacts | 6/6 bound to correct piece IDs: front + proposed back + detail for top and trousers |
| Historical PDF | `cffdfb8a…` **intact** (**7,585,753** bytes, piece_count=1) · retained as `outdated_export_id` / prior run `72d563cc…` |
| Internal cost | Estimated **796¢** · recorded actual **250¢ ($2.50)** · billable status **recorded on run** |
| Provider calls (worker logs) | **2**× `chat/completions` (vision) · **6**× `images/edits` · all HTTP 200 · no failed paid sections (pattern sheets budget-skipped only) |
| OpenAI billing | Production key is `sk-proj-…` (project key). Dashboard credit balance **not readable** via API key (session/browser required). Owner starting screenshot **$14.17** (~09:36 Asia/Jerusalem). Ending balance **not captured here** — owner to supply post-run screenshot. Auto-reload settings **not modified**. Org/project title match to screenshot: **unconfirmed** (no org headers on Models API; balance comparison may not measure this run until owner confirms). |
| Private preserve | `/var/lib/fashionrise/storage/private_qa/fr-d47d-live-validation-20261028T0741Z/` (+ backup mirror under `/var/backups/fashionrise/…`) — Magic front, 6 flats, new+historical PDFs, meta. **Not** committed to GitHub. |
| Visual QA | **Ready for human review** · **NOT passed** merely because the run completed |
| Quality blockers | Human visual review of tunic/trousers flats, proposed backs, detail sheets, and 9-page PDF still required |
| Second run | **None** · STOP after this run |
| Exact next owner action | (1) Open the new PDF/export `d1478343…` and perform visual QA. (2) Capture OpenAI billing balance screenshot and compare to `$14.17`. (3) Do **not** authorize another paid generate unless a separate explicit authorization is issued. |

## Operator spend ceiling raise — $15 → $50 (2026-10-28)

| Item | Detail |
|---|---|
| Reason | UI showed “Operator techpack AI spend ceiling reached” because recorded spend **$7.05** + two-garment estimate upper **$7.96** ⇒ **$15.01** vs old ceiling **$15** |
| Change | **Only** `TECHPACK_AI_SPEND_CEILING_USD=50.00` (was `15`) |
| Unchanged | `TECHPACK_AI_MAX_USD_PER_RUN=8` · `TECHPACK_AI_MAX_USD_PER_USER_DAY=20` · `TECHPACK_AI_MAX_IMAGES_PER_RUN=6` · models · enablement/allowlist · all other env |
| Code / migrate / FE | **None** — env-only · no merge · no paid enqueue |
| Runtime after restart | API+worker healthy · settings report ceiling **50.0** · max run **8** · user day **20** · images **6** |
| Read-only gate check | Recorded spend **705¢** + estimate hi **796¢** = **1501¢** ≤ ceiling **5000¢** · challenge `ai_enabled=true` · message no longer ceiling-blocked |
| Paid AI this change | **0** |
| Backup / rollback | `/var/backups/fashionrise/techpack-spend-ceiling-50-deploy-20261028T080703Z/` · `ROLLBACK.sh` restores prior `.env` (ceiling `$15`) and restarts API+worker |
| Safety | Ceiling must not be set to `0` (disables Professional under current implementation) |
| Exact next owner action | Manual Generate AI PDF from the web UI for additional designs as desired; agent does not enqueue paid runs. |

## Professional Tech Pack P0/P1 reliability — PR #116 (landed)

| Item | Detail |
|---|---|
| Branch / PR | [`#116`](https://github.com/perielad2-netizen/FashionRise/pull/116) · `cursor/web-techpack-p0-reliability-be-77c6` |
| Initial deploy | **`bae05c56`** · backup `techpack-p0-reliability-deploy-20261027T201322Z` · rollback → `732bda9f` |
| Amendment deploy | **`270e87e2`** · backup `techpack-p0-amend-deploy-20261027T205258Z` · rollback → `bae05c56` |
| Fingerprint v2 deploy | **`0815433b`** · backup `techpack-p0-fpv2-deploy-20261028T052414Z` · rollback → `270e87e2` |
| Scope | Structure validation; remove `pieces[0]` fallback; fair image budget; repair invalidates Download; pattern `proposed_unverified`; PDF REVIEW; inconclusive reject; input fingerprint v2 |
| Workflow | Unchanged: **Generate AI PDF → Wait → Download PDF** |
| Migration | **None** (Alembic `011`) |
| Owner acceptance | **PASS** |
| Offline tests | **51 passed** (MockProfessionalProvider, $0) |

---

## Historical handoff archive (preserved)

> The following sections are preserved from prior status revisions so project decisions and milestones are not lost. Prefer the **Last updated** / production table above for current truth.

### Archived snapshot — techpack-quality-audit / owner PASS era

# FashionRise — project status & session handoff

**Purpose:** Single page to align **new chat sessions** and humans on **what exists**, **where it lives**, and **what to do next**.
**Maintenance:** After each meaningful milestone, update the **last updated** line, **milestone table**, and **suggested next steps**.

**Last updated:** 2026-10-27 (**OWNER ACCEPTANCE PASS** — Measurements & Details FE `69b83c01` / PR #114. Professional AI Technical Pack **quality audit complete** → **NEEDS IMPROVEMENT**. Backend **`732bda9f`** / worker unchanged / Alembic **`011`**. **0 paid AI calls**. Docs-only analysis branch — **no deploy**.)

**Phase:** Protected family beta. Create Real Design main workflow unchanged. Editor acceptance closed; Professional PDF quality gated on PM review of audit evidence.

**Production (`https://fashionrise.app`, behind Cloudflare Access + Authenticated Origin Pulls):**

| Layer | Revision |
|---|---|
| Frontend (`web-ui`) | **`69b83c01`** — Nginx `root` → `/var/www/fashionrise/current` → `releases/69b83c01`. Done closes only after latest editable snapshot is clean. Prior: `af1ddbb5` (PDF validity) ← `31c1de01` (quiet autosave) ← `ce752b43` (#113). |
| Backend (FastAPI + PostgreSQL) | **`732bda9f`** — **unchanged** (hash-matched `techpack_pdf.py` / `techpack_ai_professional.py` during audit). |
| AI worker | Standalone `fashionrise-ai-worker` — **unchanged** · `OPENAI_MODEL=gpt-6-luna` |
| Database | `fashionrise_beta` — Alembic **`011`** (no migration) |
| Nginx | `root /var/www/fashionrise/current;` · `index.html` / `version.json` / `sw.js` no-store |
| Deploy backup | `/var/backups/fashionrise/done-race-fe-deploy-20261027T164012Z` (rollback → prior FE `af1ddbb5`) |
| AI spend | Ceiling **`$15`**, max **`$8`/run**, **`$20`/user/day**, allowlist **3**, `OPENAI_REASONING_EFFORT=none`. **Audit paid calls: 0.** |

## OWNER ACCEPTANCE PASS — 2026-10-27 (Measurements & Details)

Owner confirmed PASS on production FE **`69b83c01`** for all four scenarios:

1. Open editor without flicker / write loops.  
2. Edit a measurement and close with Done.  
3. Reopen and confirm the saved value.  
4. Edit a design that already has a Professional PDF → UI shows **Generate AI PDF** (not stale Download).

Quiet autosave + PDF validity + Done/save race (PR #114) remain LIVE. **No further editor work** unless a new regression appears.

## Professional AI Technical Pack quality audit — 2026-10-27 (docs only)

| Item | Detail |
|---|---|
| Deliverable | [`docs/TECHPACK-PROFESSIONAL-QUALITY-AUDIT.md`](./TECHPACK-PROFESSIONAL-QUALITY-AUDIT.md) |
| Tip |  |
| Branch | `cursor/techpack-quality-audit-77c6` (from docs tip `ac76632a` / production FE lineage) |
| Decision | **NEEDS IMPROVEMENT** |
| Real PDFs inspected | **FR-7182** (pink striped dress, V3.1), **FR-D47D** (Magic = tunic+trousers but PDF = 1× dress), **FR-CF5A** (burgundy slip, V2 footer) |
| Not evaluable | **FR-3958** lavender hoodie + yellow shorts — draft only, **no** Professional export |
| Offline tests | `test_techpack_v3_professional` + `v31_one_tap` + `v2_pdf_fixtures` + `provenance` → **20 passed** (mock provider, $0) |
| Top P0 | Multi-piece identity collapse (FR-D47D); AI pattern rows labeled `approved_template` |
| Top P1 | silk≠cotton without REVIEW on stored FR-CF5A; sleeveless + sleeve length 60; long-sleeve assumption on ¾ tunic |
| Safety | No production code/deploy/migration; private PDFs not committed; **0 paid AI** |
| Blocked / unapproved | Fixes, regenerations, deploys, merges of stale `main` / unrelated PRs |

### Exact next action (PM)

1. Read the audit scorecards (especially FR-D47D P0 and FR-7182 `approved_template`).  
2. Choose: **targeted fix** (multi-piece generate gate + review_state default + PDF REVIEW/sleeve guards) **or** owner visual review of FR-7182 pages 1/3/5 first.  
3. Do **not** authorize paid Professional regenerations until that choice is explicit.

## Quiet autosave + PDF validity + Done race (2026-10-27) LIVE — owner accepted

| Item | Detail |
|---|---|
| PR / branch | FE [#114](https://github.com/perielad2-netizen/FashionRise/pull/114) · `cursor/web-techpack-autosave-quiet-77c6` · tip `69b83c010391cb14d937a0ba777a77a8de87be73` |
| Quiet autosave | Dirty-only 700ms debounce; no Saving/Saved chrome; fingerprint omits server `ai` |
| PDF validity | Local edits + server `dirty_since_generation` hide Download; sync after PATCH without form replace |
| Done-race root cause | `if (saved || !isEditorDirty())` closed after an older successful PATCH even when newer mid-flight edits remained |
| Done-race fix | Non-overlapping flush loop closes only when fingerprint is clean and saves settled; re-entry guard on Done/Escape; failure keeps editor + Retry |
| Tests (StrictMode, 390/768/1366) | Clean Done **0** PATCH; dirty Done **1**; A→Done→edit B mid-flight → B persisted before close (`maxInFlight=1`); B fail → stay open; Done during background PATCH → no overlap; repeated Done/Escape → no duplicate writes; prior quiet/PDF suites green (**73** related tests) |
| Production verify | `current`→`69b83c01`; version.json full SHA; health/ready OK; BE still `732bda9f` |
| Safety | FE-only; BE/worker untouched; **0 paid AI** |
| Owner acceptance | **PASS — 2026-10-27** |
| Rollback | `ln -sfn /var/www/fashionrise/releases/af1ddbb5 /var/www/fashionrise/current && nginx -t && systemctl reload nginx` · or `done-race-fe-deploy-…/ROLLBACK.sh` |

## V3.1 — what shipped (2026-10-27)

| Item | Detail |
|---|---|
| Measurement reset root cause | `MeasurementsSheet` effect depended on `groups` (rebuilt whenever `pieces` identity changed on each keystroke) and reset `groupIndex` to Body |
| Measurement fix | Track active group by stable id; init only on open / draftKey / initialGroupId; clamp if piece removed |
| Mobile tests | Vitest keystroke harness: Finished Dress + Preferences + two-piece outfit; focus retained |
| Generation UX | Single **Generate AI PDF** — no Basic pack / cost-estimate / confirm checkbox in the active workflow |
| Server intent | One-tap mints confirm token server-side; allowlist, ceilings, concurrent, idempotency preserved |
| Progress | Named phases on `TechpackAIRun.request.progress`; overlay + `GET …/ai/latest-run` resume (no duplicate paid start) |
| PDF | Larger detail flats; material REVIEW (silk≠cotton); sleeveless sleeve/construction/inventory flags; `PROPOSED BACK — UNVERIFIED`; footer **Create Real Design V3.1** |
| Offline PDF / mock AI | BE `test_techpack_v31_one_tap.py` **6 passed**; V3 professional + provenance **13** with disposable `fashionrise_test` |
| Production smoke | Health/ready OK; OpenAPI exposes generate-professional + latest-run; Alembic `010`; version.json `9ba396a3` |

### Next recommended action (owner — Samsung)

1. Hard-refresh FashionRise (or clear site data once) → confirm App / Create Real Design build **`9ba396a3`**.
2. Open saved Magic look → Step 3 → Finished Garment → type several values → **must stay on Finished** (no jump to Body).
3. Step 4 → one tap **Generate AI PDF** → see Magic-style progress → PDF ready → Preview / Download (no second payment).
4. Review PDF for detail size, material REVIEW, sleeveless construction, proposed back label.
5. Report results; do not ask Cursor to re-run paid generate unless a real failure appears.

### Rollback (V3.1)

- FE: `ln -sfn /var/www/fashionrise/releases/cf2a31ac /var/www/fashionrise/current && nginx -t && systemctl reload nginx`
- BE: restore files from `/var/backups/fashionrise/v31-deploy-20261026T233003Z/` into `/opt/fashionrise/src/backend/…` and `systemctl restart fashionrise-api`
- DB dump retained at that backup path (prefer app rollback; no migration to reverse)

## CRITICAL fix — root causes (2026-10-26)

| Bug | Root cause | Fix |
|---|---|---|
| `OPENAI_REASONING_EFFORT is empty` on paid generate | `OpenAIProfessionalProvider.analyze_garment()` called `chat_completion_kwargs` without `reasoning_effort` | Pass `reasoning_effort=settings.openai_reasoning_effort` |
| Mobile measurements unusable on Samsung Internet | Nginx still served **`129e57dd`** (no Edit Measurements). Symlink `current`→`5f519734` was **not** the active root. Emulator shots of `5f519734` were mistaken for phone evidence. | Deploy `33230fa0` + set Nginx root + `current` to same release; auto-open sheet; value-first inputs |
| Step 4 AI hard to reach / errors buried | Form pane scroll not targeted; errors below outfit card | `scrollStageIntoView` on form pane; sticky AI error panel near controls |
| Caching / version identity | Stale Nginx root + no visible FE build id | Root aligned; `Build {sha}` in Create Real Design header; index no-cache |

### Failed AI run audit (read-only)

| Check | Result |
|---|---|
| Matching failed run | **1** with `OPENAI_REASONING_EFFORT is empty` |
| Status | `failed` |
| Cost recorded | **0¢** |
| Provider called | **false** / null (request construction failure — no vision request) |
| Artifacts | **0** |
| Draft preserved | **yes** (run did not mutate pack content) |
| Marked successful? | **No** — left failed |

### Verification matrix (do not conflate)

| Layer | Result |
|---|---|
| Unit / SDK-boundary tests (mocked OpenAI) | BE **42 passed** (SDK boundary + V3 + model migration); FE TechpackScreen+MeasurementsSheet **20 passed** |
| Emulator / headless Chrome 360/390/430 | Measurement sheet + Stage 4 pack UI screenshots under `/opt/cursor/artifacts/techpack-crit-fix/` — **simulated viewports only** |
| Production browser smoke (origin) | Health OK; Nginx root `33230fa0`; reasoning kwargs resolve to `none`; AI gates unchanged; Alembic `010` |
| Real Samsung Internet device | **Not exercised by Cursor** — left to owner |
| Owner acceptance | **Pending** |


## Mobile step modals (2026-10-26 night) LIVE

Owner Samsung recording showed step chips with forms buried under the look preview. FE PR [#101](https://github.com/perielad2-netizen/FashionRise/pull/101) `fd9718f3` deployed: tap step → full-screen modal (StageSheet 1/2/4, MeasurementsSheet 3). Nginx root + `current` = `fd9718f3`. BE still `186cac84` (reasoning_effort fix). **Owner Samsung re-check pending** — emulator screenshots are not phone acceptance.

### Next recommended action (owner)

1. Open FashionRise on Samsung Internet (normal or fresh tab).
2. Confirm Create Real Design header shows **Build 33230fa0** (Settings/About-equivalent on this screen).
3. Open an existing Magic look → Create Real Design → Step 3 → enter Waist/Height → Save & Done → reopen → confirm value persists.
4. Step 4 → select **AI Professional** → Get cost estimate → confirm checkbox → **Generate Professional Pack** (first paid test by owner).
5. Report illustrations / PDF back to ChatGPT.

### Rollback

`/var/backups/fashionrise/techpack-crit-fix-deploy-20261026T213807Z/ROLLBACK.sh` restores prior Nginx root `129e57dd` and prior BE service files. Prefer app-only rollback; DB dump retained but not preferred.

---

**Operator / Cursor VPS workflow:** Cursor already has authorized SSH (`FASHIONRISE_VPS_*`) and Git credentials for this host. Future PM assignments should authorize Cursor to run FashionRise-scoped VPS commands directly rather than asking the human to relay shell steps. Independent PM approval is still required for deploy, migrations, Nginx, Cloudflare, and secret handling. (Standing handoff also tracked in draft PR [#14](https://github.com/perielad2-netizen/FashionRise/pull/14).)

**WEB-V2.2 acceptance on production:**

| Check | Result |
|---|---|
| Desktop acceptance | **5 / 5 PASS** |
| Cross-device cloud recovery | **PASS** |
| Two-tab conflict resolution | **PASS** |
| Tablet portrait | Usable |
| Tablet landscape in a normal browser | **Limited.** Tabs and the address bar leave too little height, so the paper and side panels were cut off. WEB-V2.3 corrects this. |

**WEB-V2.3:** merged as PR [#12](https://github.com/perielad2-netizen/FashionRise/pull/12) at `f8a5b222`. Real-tablet acceptance 6/6 PASS. Report: `docs/WEB-V2.3-TABLET-LANDSCAPE-QA.md`

**WEB-V3A:** merged PR [#13](https://github.com/perielad2-netizen/FashionRise/pull/13) at `85b6561b` and deployed 2026-10-20T12:45Z. Report: `docs/WEB-V3A-DESIGN-LIBRARY-QA.md`. Deploy record: draft PR [#15](https://github.com/perielad2-netizen/FashionRise/pull/15).

**WEB-V3A operator-reported production acceptance** (recorded via PR #15; not independently reproduced by Cursor):

| Check | Result |
|---|---|
| Desktop draw → Save → My Designs → Open → Export PNG | **5 / 5 PASS** |
| Tablet / cross-device library, reopen, rotation, export | **4 / 4 PASS** |
| Offline Save → honest error → online Try again (one card) | **PASS** |
| Two-device draft conflict **detection** | **PASS** (detection only; both resolution choices not fully accepted) |
| Login/Studio recovery after temporary SW mitigation (“I'm in”) | **PASS** |

**Stage B operator browser acceptance:** **6 / 6 PASS** (valid Access: sign-in, Studio, drafts, My Designs, reopen, PNG Export — operator-confirmed). Cursor infrastructure probes (Access 302, AOP, SW hash, registration UI off) remain separately recorded in `docs/deploy/PWA-FRONTEND-ROLLOUT-STAGE-B.md`.

**Still outstanding for WEB-V3A / Access:** **expired** Cloudflare Access session check with the permanent SW; second-account privacy (needs registration activation); untested conflict-resolution branches (Keep device / Use cloud).

**WEB-V3B / registration:** **MERGED** PRs [#19](https://github.com/perielad2-netizen/FashionRise/pull/19)/[#20](https://github.com/perielad2-netizen/FashionRise/pull/20)/[#26](https://github.com/perielad2-netizen/FashionRise/pull/26). **Production activation PASS** (2026-10-21): backend `46747e85`, migration `004`, Nginx POST register allowlist, `REGISTRATION_ENABLED=true`, frontend Create Account on. **Real second-user browser acceptance PASS** (operator-confirmed 2026-10-21). Access/AOP unchanged. JWT/Option B hardening remains a **separate** optional track.

**WEB-V4A (Magic → React):** **MERGED** PR [#27](https://github.com/perielad2-netizen/FashionRise/pull/27) at `dc9e31aa` and **deployed**. React Studio uses Unity polish + poll/recovery; authenticated job image; `image_base64` redacted from job API; See last result after refresh. Production Magic UI on; Nginx AI allowlist live. **No paid generation yet** (operator deferred). Docs-only draft PR [#28](https://github.com/perielad2-netizen/FashionRise/pull/28) records activation — **do not merge as a deploy artifact**.

**WEB-V4B (Fashion design toolkit):** **MERGED** PR [#29](https://github.com/perielad2-netizen/FashionRise/pull/29) and **deployed** with V4C at `d7e37b59`.

**WEB-V4C (Custom fabric upload):** **MERGED** PR [#30](https://github.com/perielad2-netizen/FashionRise/pull/30) and **deployed** at `d7e37b59` / Alembic **`005`**. Private `fabric_assets` + owner-auth image route live.

**Production defect (2026-10-22) — fill autosave / Keep-this-device:** **Hotfix MERGED + backend deployed** at `c21fee6b` (now superseded by full `2cbc1ad0` stack). Operator may still need to choose **Keep this device** once in any leftover conflict UI.

**WEB-V4D + WEB-V4E production deploy (2026-10-22):** Authorized operator rollout of `main` **`2cbc1ad04e5bfc01d1d356c92398e26e3014afe9`**. Backend + worker + frontend switched; Alembic stayed **`005`**; **0** deploy-time paid OpenAI calls; AI queue had **0** non-terminal jobs before worker restart. Deploy detail recorded in docs-only draft PR [#36](https://github.com/perielad2-netizen/FashionRise/pull/36) — do not auto-merge as a deploy artifact.

**Post-deploy Magic operator sample:** Visual acceptance **PASS** for the first tested design (professional fashion illustration; creative concept preserved). Textile / fabric-pattern fidelity was **not exact**.

**Magic pose regression (Issue [#39](https://github.com/perielad2-netizen/FashionRise/issues/39), 2026-10-23):** Second sample — original asymmetric bent/lifted-leg croquis stance was reposed by Magic into a more conventional upright stance with both boots lowered. Professional WEB-V4E polish kept; **pose fidelity NOT accepted**. **PR #41 MERGED** to `main` @ `4819b951` (`pose_lock` + priority packing + anti-repose brief) — **not deployed** to production BE/worker. Detail: `docs/WEB-V4E-MAGIC-POSE-FIDELITY.md`.

**WEB-V4F:** **MERGED** PR #37 @ `1aa5dc5a` and **frontend-only deployed**. HSV picker + Magic contain + tablet Focus/materials. Backend/worker unchanged at `2cbc1ad0`. Operator authenticated acceptance **5/5 PASS**. Docs deploy record: draft PR [#38](https://github.com/perielad2-netizen/FashionRise/pull/38).

**WEB-V4G:** **MERGED** PR [#40](https://github.com/perielad2-netizen/FashionRise/pull/40) @ `350a3b7e` and **frontend-only deployed**. Operator authenticated acceptance **5/5 PASS** (numeric brushes + wheel, 16 gradients + custom designer, interactive closed custom-gradient fill, save/reopen/export, tablet Focus/materials/undo + legacy designs). Docs checkpoint: draft PR [#44](https://github.com/perielad2-netizen/FashionRise/pull/44).

**WEB-V4H (MERGED PR #45 — Issue #43):** Immersive full-screen drawing with real zoom/pan (Konva Layer transform + inverse pointer mapping), Fit Page / Fit Width / 100%, native Fullscreen API + fixed-viewport fallback, pinch / two-finger pan, Space+drag + Hand tool, Ctrl/Cmd+wheel zoom (Alt+wheel remains V4G brush size). **MERGED + FE deployed** @ `4f332a62`. **Real-tablet operator acceptance: 7/7 PASS.** Focus was still present at merge; WEB-V4I retires it.

**WEB-V4I (MERGED PR #48 — Issue #47):** Frontend-only tablet UX polish: fit intact 3:4 paper via cqh; Models overlay gallery; Focus removed; Settings Magic Soon footer removed; Models a11y focus trap. **MERGED + FE deployed** @ `dfcaa609`.

**P1 #51 — Fullscreen Hand→Pencil (ACTIVE HOTFIX):** After Full Screen Drawing → Hand pan/pinch-zoom → Pencil, fresh strokes are ignored until page refresh. **Root cause (proven):** `DrawingCanvas` window-pointer `useEffect` depended on `pointFrom`→`viewport`; pan/zoom rerenders remounted listeners and **cleared `gestureCooldownTimer` while leaving `gestureCooldown.current === true`**, so `onPointerDown` returned forever. **Fix:** long-lived window listeners via handler refs (deps: `immersive` only); cooldown timer cleared only on component unmount; clear pan state when leaving Hand. Regression Vitest suite added (controlled viewport React state). **No merge/deploy** until Technical PM review + post-deploy operator mobile/tablet acceptance.

**PWA / Cloudflare Access:** Stage B deployed permanent SW from PR [#16](https://github.com/perielad2-netizen/FashionRise/pull/16) at `8c6a391a`. No-session Access **302** verified; AOP **400** without client cert verified. Operator valid-session acceptance **6/6 PASS**. Expired Access **PENDING**.

---

## Product decision (2026-10-18)

| Decision | Detail |
|----------|--------|
| Active frontend | **React / TypeScript PWA** under `web-ui/` |
| Backend | **FastAPI + PostgreSQL** preserved (JWT, uploads, designs, gallery, AI sketch pipeline, Magic, Design Book/PDF) |
| Unity | **LEGACY** — retained in `FashionRise/` for reference; **do not continue Unity UI work** for product delivery |
| Unity PR #8 | **Superseded** for active client development; **do not merge** as the product path; PM may close later |
| Reason for pivot | Unity Creator Studio visual fidelity was rejected; web enables faster iteration, true PWA/installable app feel, and a structured stroke model for future tools |
| WEB-1 Magic | Visual CTA only — **no OpenAI / paid AI calls** |
| Next after WEB-1 | Operator visual review → **WEB-2** (connect Magic to existing backend pipeline) |
| **Registration (2026-10-20)** | **Invite-only beta** (Cloudflare Access outer + application invitation inner). **Not** public registration. |

---

## Development integration

| Item | Status |
|------|--------|
| PR #1 Magic Look | **MERGED** — `433b1b99` |
| PR #6 GPT-6 Luna | **MERGED** — `a5b3c167` |
| PR #7 status docs | **MERGED** — `2fc4c1fa` |
| GitHub `main` | **`dfcaa609`** — WEB-V4I merged (PR #41 pose fidelity source present, BE not deployed) |
| Production frontend / backend / worker | **`4589a62d` / `6b253cb5` / `6b253cb5`** · Alembic **`005`** · Dual Magic BE **not** deployed |
| Unity Visual Reboot VR1 (draft PR #8) | **SUPERSEDED for active client** — not the product path; left open until PM closes |
| **WEB-1 / WEB-V2.1C** | **MERGED** to `main` as PR #9 (`6df327ba`) |
| **WEB-V2.2** | **MERGED** as PR #11 (`9db1fa86`) and previously deployed |
| **WEB-V2.3** | **MERGED** as PR #12 (`f8a5b222`). Tablet acceptance 6/6 PASS. |
| **WEB-V3A** | **MERGED** PR #13 (`85b6561b`) and **DEPLOYED**. Operator-reported desktop 5/5, tablet/cross-device 4/4, offline retry, conflict detection PASS (see above). |
| **WEB-V3B** | **MERGED** + **production registration activated** (PR #26 @ `46747e85`, Alembic `004`) |
| **WEB-V4A Magic React** | **MERGED** PR #27 @ `dc9e31aa` and **deployed** |
| **WEB-V4B Fashion toolkit** | **MERGED** PR #29 · **deployed** (now at `2cbc1ad0`) |
| **WEB-V4C Custom fabrics** | **MERGED** PR #30 · Alembic **`005`** |
| **Hotfix: fill autosave fingerprint** | **MERGED** PR #32 · included in `2cbc1ad0` |
| **WEB-V4D Studio UX + models** | **MERGED** PR #34 · **DEPLOYED** @ `2cbc1ad0` |
| **WEB-V4E Magic quality** | **MERGED** PR #35 · **DEPLOYED** backend/worker @ `2cbc1ad0` (edit `max_retries=0`; no generate fallback) |
| **WEB-V4F color picker + Magic preview** | **MERGED** PR #37 · **FE deployed** @ `1aa5dc5a` |
| **Magic pose fidelity (Issue #39)** | **MERGED** PR #41 @ `4819b951` — **not deployed**; visual pose **NOT accepted**; no paid validation |
| **WEB-V4G brushes + gradients** | **MERGED** PR #40 @ `350a3b7e` · **FE deployed** · operator **5/5 PASS** |
| **WEB-V4H immersive drawing (Issue #43)** | **MERGED** PR #45 @ `4f332a62` · **FE deployed** · real-tablet operator **7/7 PASS** |
| **WEB-V4I tablet UX polish (Issue #47)** | **MERGED** PR #48 @ `dfcaa609` · **FE deployed** |
| **P1 #51 Hand→Pencil immersive** | **Draft PR [#52](https://github.com/perielad2-netizen/FashionRise/pull/52)** — gesture cooldown stuck after viewport remount; FE-only; **STOP for PM** (priority over #42) |
| **Issue #42 / WEB-V4J Front-Back** | **DEPLOYED** drawing @ `4589a62d` + Stage B BE `6b253cb5`. Dual Magic **implementation ready** on PR [#70](https://github.com/perielad2-netizen/FashionRise/pull/70) + FE retry on [#69](https://github.com/perielad2-netizen/FashionRise/pull/69) — **not activated** (`DUAL_MAGIC=false`). |
| PWA Access fix | **MERGED** PR [#16](https://github.com/perielad2-netizen/FashionRise/pull/16). Still in live SW assertions. |
| Registration UI gate | **MERGED** PR [#20](https://github.com/perielad2-netizen/FashionRise/pull/20). Production build **on** after activation. |
| Docs handoffs | Draft PRs [#14](https://github.com/perielad2-netizen/FashionRise/pull/14) (VPS workflow), [#15](https://github.com/perielad2-netizen/FashionRise/pull/15) (deploy record), [#28](https://github.com/perielad2-netizen/FashionRise/pull/28) (Magic activation), [#36](https://github.com/perielad2-netizen/FashionRise/pull/36) (V4D+V4E deploy record — do not auto-merge). |
| INFRA-2 docs | Separate draft PR #10. |
| Paid OpenAI | Post-deploy V4E sample visually accepted (textile imperfect). **Issue #39 pose sample NOT accepted.** PR #41 + V4G Cursor paid calls: **0** |
| Safety flags (prod) | Registration **on** (invite-gated). Magic AI allowlisted (polish + job/image only). Uploads / public docs / Gallery remain Nginx-denied. AOP on. Cloudflare Access unchanged. |

---

## Session pause — where we stopped

**Active work:** WEB-1 tablet-first Creator Studio in `web-ui/`.

**Shipped in WEB-1:**

- Vite + React + TypeScript + React Router + Konva/perfect-freehand + PWA
- Routes: `/login` → `/studio` (session restore skips login when valid)
- Real FastAPI auth (`/auth/login`, `/auth/me`, refresh)
- Studio: Female/Male/Custom/Blank references, Draw/Erase/Undo/Redo/Clear, brush sizes, ink swatches, Dim reference
- Structured stroke history (clear undoable)
- Export utility foundation (PNG blob; not customer-facing yet)
- Magic button shows “coming in the next milestone” (no AI call)
- Docs reset: Unity marked legacy; web is active client

**Pre-operator hardening (PM review of PR #9):**

- Real `validateLogin` + LoginPage field errors; invalid submit does **not** call API/`login()`
- `exportCompositePng` uses base (bg+reference) + ink layer; eraser is ink-only
- DrawingCanvas uses **Pointer Events only** (no mouse/touch duplicate paths)
- Custom reference validates MIME (`image/jpeg|png|webp`) before object URL
- No backend / Unity / AI / paid-call changes

**Operator Windows review + drawing/asset amendment:**

- Login and Studio load succeeded in the real browser
- Visual direction approved as significantly better than the Unity Studio
- Critical bug: a click could leave drawing armed so later mouse moves continued the stroke
- Fix: pointer lifecycle requires the primary button (or an active pointer) and ends on pointerup, pointercancel, window release, and mouse `buttons` without bit 1
- Pencil sizes/freehand retuned for a finer sketch line; pen pressure is stored when the device reports it
- Selector cards use FashionRise model artwork; canvas uses female croquis + cleaned male display croquis (original male source preserved)

**Final visual & asset integration:**

- Central registry `web-ui/src/assets/uiAssets.ts` + manifest `web-ui/docs/ASSET_MANIFEST.md`
- Male canvas croquis display asset; Unsaved session label; pointer lifecycle preserved

**WEB-V1 — design-lab mockup reconstruction:**

- DEV-only `/_design/studio`; visual direction **approved** by PM/operator
- Report: `docs/WEB-V1-VISUAL-QA.md`

**WEB-V2 — functional Studio integration:**

- Approved shell on `/studio`; visual composition **approved**
- Report: `docs/WEB-V2-VISUAL-QA.md`

**WEB-V2.1 — private-beta draft persistence:**

- Debounced autosave to private `/api/v1/designs` working draft (`fashionrise.studio.draft.v1`)
- IndexedDB recovery + explicit conflict dialog
- Model switch confirmation; Brush panel overlay; Magic notice-only
- Docs: `docs/WEB-V2.1-PRIVATE-BETA.md`

**WEB-V2.1A — data-loss prevention:**

- Authoritative snapshot saves; IndexedDB-on-edit + honest status; 409 concurrency; create reconcile; custom uploads disabled

**WEB-V2.1C — conflict resolution final gate (this amendment):**

- Keep this device rebases onto a revision above the current server snapshot and saves with optimistic concurrency
- Another concurrent server update reopens the choice; no silent overwrite
- Use cloud draft replaces IndexedDB even when the cloud revision is lower; Saved only after that write succeeds
- Automatic cloud writes suspended while a conflict is open, including saves already queued behind the request that opened it
- Create/reconcile cannot report Saved when acknowledged content differs from the local document
- Next: PM review, then protected family-beta tablet testing on fashionrise.app
- Deploy still **not** performed in this PR

**WEB-V2.1B — final persistence hardening:**

- Monotonic IndexedDB writes (delayed cloud A cannot overwrite local B)
- Atomic Studio create via per-owner advisory lock; equal-rev different-content → 409; identical retries idempotent
- Studio updates require `expected_revision`; reject stale/non-advancing transitions; non-Studio stays compatible
- Fingerprint no-op returns last server-acked revision (not unsent local rev)
- Non-409 preferred PUT failures do not blind-reconcile/overwrite
- Live FastAPI + isolated Postgres concurrency/create regressions
- Remaining: private-beta access gating; **operator live tablet acceptance**
- Deploy target: **fashionrise.app** via Cloudflare + isolated VPS — **not enabled in this PR**

**WEB-V2.2 — premium UI, brand assets, beta honesty (merged as PR #11, deployed frontend `9db1fa86`):**

- Login uses the approved emblem and wordmark on a cream plate. Header uses the approved monogram plus a readable cream/pink wordmark.
- Library cards are derived from the existing artwork. Female edge matte removed. Originals kept.
- Beta tools that already worked stay wired. Unfinished controls are labeled Soon or Unavailable.
- Shortcuts B, E, and undo/redo now match the Settings list.
- Beta limitation notices render once under the workspace title, including at 1024px and below, and dismiss without opening Settings.
- Persistence, Magic API, uploads, registration, and infra were not changed.
- Report: `docs/WEB-V2.2-VISUAL-QA.md`

**WEB-V2.3 — tablet landscape fit and final UI refinements (merged as PR #12, `f8a5b222`):**

Changes (frontend only):

- **Short landscape:** `#root` uses `100dvh` and the shell pads by safe-area insets. Grid rows are `minmax(0, 1fr)`, so panels scroll inside their own column. The 3:4 paper is sized from available width and height (`min(100cqw, max width, 75cqh)`). Compact header, dock, notice, rail, and panel spacing apply only at `(min-width: 821px) and (max-height: 760px)`. The tool rail scrolls when it is taller than the paper column. Model cards no longer overlap in a short library.
- **Sidebar:** the cropped “Fashion is your superpower” promo card is removed. Navigation controls are unchanged.
- **Generate with AI:** one line with the Soon label, in a sticky footer inside the Settings panel. Still notice-only.
- **Desktop brush window:** removed, and the paper takes the reclaimed room. Brush size and opacity stay in Settings. At 1024px and below, the Brush dock opens a dismissible sheet (`BrushControls`, formerly `FloatingBrushPanel`).
- Portrait keeps the WEB-V2.2 layout. With the Models dock open on a phone, the paper now shrinks instead of running off-screen.
- No change to persistence, backend, database, Nginx, Cloudflare, AI, uploads, registration, or brand assets.

Correction measured in local Chrome at 100% zoom (offline notice showing):

| Viewport | WEB-V2.2 paper | WEB-V2.3 paper |
|---|---|---|
| 1024 × 550 | 346 × 461, bottom 208px below the viewport | 227 × 302, fully visible (260 × 346 with no notice) |
| 1024 × 700 | 346 × 461, bottom 58px below the viewport | 339 × 452, fully visible |
| 1180 × 600 | Fits, but the brush window and Generate with AI were below the viewport | 291 × 388; brush controls and Generate visible in Settings |
| 1440 × 900 | 345 × 460 plus floating brush window | 468 × 624, no floating window |

WEB-V2.3 was merged as PR #12 (`f8a5b222`) and passed real-tablet acceptance 6/6.

**WEB-V3A — Export, Save & My Designs (draft PR #13, not deployed):**

What changed:

- **Export PNG** (More menu):
  - 768×1024 PNG rendered on the device from the authoritative document.
  - Cream paper, croquis reference (dimmed when Dim reference is on), and ink in original colours. The eraser never erases the reference. No UI chrome.
  - Safe filename `fashionrise-<title>-YYYY-MM-DD-HHMM.png`. Honest failures. The object URL is always revoked. No AI and no upload.
- **Save as design** (header button and More menu):
  - Dialog with a validated title (1–80 characters).
  - Stores an owner-private snapshot as a separate design record.
  - Success is shown only after the server acknowledges a matching snapshot. Retries cannot create duplicates; see the QA doc for the one small documented race. Offline never reports success.
  - The Studio working draft is untouched.
- **My Designs** (`/studio/designs`, sidebar item):
  - The working draft and saved designs are shown separately, with title, date, model, and a bounded on-device preview.
  - Loading, empty, error, damaged, and refresh states.
  - Titles are rendered as text. Owner-private. No Gallery or social features.
- **Open a saved design:**
  - Fresh fetch plus strict validation.
  - Never silently replaces unsaved edits: they must sync first (Retry save). A synced sketch needs an explicit "Replace and open".
  - Known draft id: writes the single working draft forward with the normal `expected_revision` check.
  - No known draft id: `createOnly` end-to-end (create, recover identical content, or conflict). No blocking list preflight before persistence.
  - Uncertain network/5xx errors say the server outcome could not be confirmed (they never claim the draft was unchanged). Retry stays safe and can acknowledge the draft created by the first attempt.
  - Undo history starts fresh, and refresh restores the opened sketch.
- Fix found in browser QA: the More menu now stays above workspace notices.
- **Safety amendments (after PM review):** empty-Studio reopen race closed (`createOnly` + backend create/reconcile 409 on different content); uncertain reopen messaging corrected; redundant clean-empty list preflight removed so lost create-only responses recover on retry.

**Working draft vs saved designs:**

| | Studio working draft | Saved design |
|---|---|---|
| Count per user | Exactly one (unchanged) | Any number |
| `design_data.schema` | `fashionrise.studio.draft.v1` | `fashionrise.saved_design.v1` (snapshot nested inside) |
| `metadata` marker | `draftKind: "studio_working_draft"` | `designKind: "saved_design"`, no `draftKind` |
| Writes | Autosave, `expected_revision` OCC, create reconcile | One plain create per save. Never updated or overwritten by the UI. |
| Visibility | Private | Private |

The backend's singleton logic only matches the working-draft marker or a top-level Studio schema, so saved designs never enter create-reconcile or revision checks. This is proven against live FastAPI and PostgreSQL in `backend/tests/test_saved_design_isolation.py`.

**Database / API / migration impact:** **no migration, no new endpoint, no schema change.**

- Reuses the authenticated `POST /api/v1/designs`, `GET /api/v1/designs/my`, `GET /api/v1/designs/{id}`, and the existing working-draft `PUT`.
- **Narrow backend change:** Studio create/reconcile now returns **409** when an existing working draft has **different content** (including at a higher incoming revision). Same-content retries stay idempotent; lower-revision retries still return the newer existing draft. No new public route. Alembic head stays `003`. No data backfill.
- `/api/v1/gallery` is not used.
- **Deploy note:** after merge, restart FastAPI so the create/reconcile change is live. No PostgreSQL migration.

**Safety flags and disabled features (unchanged):**

- No paid AI or OpenAI calls. Magic and Generate with AI stay notice-only.
- Persistent custom uploads stay disabled. Saved designs never store custom-reference images.
- Public registration stays off. Public Gallery and unrestricted API routing stay off.
- No Cloudflare, Nginx, VPS, or production-data changes. No automatic deploy.
- Home, Design Book, Discover, and future rail tools stay disabled. **My Looks is enabled.**

**Known limitations:**

- A duplicate **Save as design** card is possible only if the original request is still being processed on the server when a retry's lookup runs. Accepted as a non-blocking beta limitation for this PR; server-side dedupe is deferred.
- If a reopen response is lost and the user refreshes instead of retrying, the normal conflict dialog may appear. The user chooses; nothing is lost. In-dialog errors now say the outcome is unconfirmed.
- Custom references are not saved.
- Saved designs cannot be renamed or deleted yet.
- `/designs/my` returns full rows. This is fine at beta scale.
- Tested only in local headless Chrome against an isolated database. Physical-device acceptance is still to do.

**Do not:**

- Continue Unity UI / merge PR #8 as product
- Merge or deploy WEB-V3A before PM approval
- Activate Magic / public registration / persistent uploads / public Gallery
- Mix INFRA-2 PR #10 into WEB-V3A

---

## Suggested next steps

0. **Exact next action (consolidated iOS IPA):** Codemagic build **6b0b2f08…** running on `main` @ `2af5d36c`. When finished: confirm CFBundleVersion >205, TestFlight processing only. No AAB. No App Store submit.

1. **Exact next action (human TF):** Install new IPA; confirm live comments poll + push tap dest still OK on device. Android VC **303** unchanged.

2. **Exact next action (FashionRise Social):** Monitor LIVE Social; keep weekly/streak rewards **OFF** until further PM OK. No purchasing/credit enablement.

3. **Exact next action (owner / Android techpack, parallel track):** On Android: My Looks → FR-7182 → Create Real Design → Step 3 **Edit Measurements** (full-screen sheet; empty OK) → Continue → Stage 4 select **AI Professional Technical Pack** (not Preview Basic) → Get cost estimate → confirm → **Generate Professional Pack** → review illustrations → **Export Professional PDF**. Send screenshots + PDF for quality review. Do **not** start monetization.
4. After owner visual review: tune prompts/limits only if FR-7182 flats fail source fidelity (deep V, long sleeves, fitted mini, diagonal pink/white stripes).
5. Repository reconciliation: keep production lineage PRs as cherry-pick sources; never force-merge unrelated old stacks into stale `main`.
6. **Do not auto-merge** docs draft PRs [#28](https://github.com/perielad2-netizen/FashionRise/pull/28)/[#36](https://github.com/perielad2-netizen/FashionRise/pull/36)/[#38](https://github.com/perielad2-netizen/FashionRise/pull/38)/[#44](https://github.com/perielad2-netizen/FashionRise/pull/44)/[#46](https://github.com/perielad2-netizen/FashionRise/pull/46).
7. **Operator residual:** expired Access session test (still PENDING).

---

## Repository map

```text
FashionRise/
├── backend/                 # ACTIVE — FastAPI + PostgreSQL
├── web-ui/                  # ACTIVE — React/TS PWA Creator Studio
├── FashionRise/             # LEGACY — Unity client (reference only)
├── deploy/
├── docs/
└── README.md
```

---

## Configuration quick reference

| Concern | Dev |
|--------|-----|
| Backend env | `backend/.env` from `.env.example` |
| Web API base | `web-ui/.env` → `VITE_API_BASE_URL=http://127.0.0.1:8001/api/v1` |
| Web scripts | `cd web-ui && npm install && npm run dev` |
| Tests / build | `npm test`, `npm run build`, `npm run lint` |

---

## When you open Cursor next

1. Read **this file**.
2. Assume **`web-ui/`** is the active client unless the operator says otherwise.
3. Do **not** resume Unity Creator Studio UI work.
4. Backend: venv + `alembic upgrade head` + uvicorn on the port matching `VITE_API_BASE_URL`.
5. Frontend: `cd web-ui && npm run dev`.
6. Pick work from **Suggested next steps**. WEB-V3A is deployed; WEB-V3B is on `main` but must not be activated in production yet; permanent PWA fix (PR #16) gates the next frontend deploy.

---

## WEB-V3A verification (draft PR #13)

| Gate | Result |
|------|--------|
| `npm test` | **Pass: 170 tests, 29 files.** Adds PNG export, save idempotency, format isolation, private filtering, previews, reopen without loss, `createOnly` race/refusal/recovery (including lost create-only response retry), uncertain reopen messaging, offline, switching with queued saves, cross-device conflict, and layout contracts. |
| `npm run lint` | Pass, with the same three pre-existing oxlint warnings |
| `npm run build` (`tsc -b` + Vite + PWA) | Pass |
| Backend focused suites | Studio concurrency + saved-design isolation: **15 / 15**. Full suite: 103 pass, 1 pre-existing unrelated failure (`test_cli_default_is_dry_run`). |
| Singleton rules | **Intact.** Saved designs never reconcile with the working draft. Different-content Studio create now 409s instead of overwriting. OCC update path unchanged. |
| Local browser full flow (**simulated**) | **33 / 33** original PASS. Safety amendment re-check **16 / 16 PASS** (create 409, fresh open, empty-open race, uncertain messaging + retry). Isolated `fashionrise_v3a_qa` DB only. |
| Production database | **Not used** |
| OpenAI / paid AI | **None** |
| Backend | Narrow create/reconcile change only. No migration. No infra. |
| Physical device | **Not yet** |

## WEB-V2.3 verification (PR #12, merged)

| Gate | Result |
|------|--------|
| `npm test` | **Pass: 87 tests, 24 files.** Adds landscape notices, brush access, Generate notice, orientation changes, sidebar, and a CSS layout contract. |
| `npm run lint` | Pass, with the same three pre-existing oxlint warnings |
| `npm run build` | Pass. Production CSS keeps `100dvh`, the container-unit paper sizing, and its fallback. |
| Browser matrix | **Pass** at 1024×550, 1180×600, 1024×700, 768×1024, 390×844, 1440×900, 1920×1080, on both the dev server and `vite preview` |
| Orientation / browser-chrome resize | **Pass.** Same canvas node, ink kept, Undo enabled. |
| Mouse, pen, and touch stroke placement | **Pass** (CDP-simulated pen and touch) |
| Desktop pixel diff vs WEB-V2.2 | Only the three approved changes: promo, Generate footer, paper area |
| OpenAI / paid AI | **None** |
| Backend / persistence / infra | **Unchanged** |
| Physical tablet | **Not yet.** Local headless Chrome only. |

---

## WEB-V3B verification (draft PR #19, final safety corrections)

| Gate | Result |
|------|--------|
| Test DB safety | Fail-closed: missing `DATABASE_URL_TEST` → exit **2**; `fashionrise_beta` rejected; suites on `fashionrise_test` / `fashionrise_mig_v3b` only |
| Bound migration smoke | `run_migration_smoke.py` refuses missing/beta without connecting; `0→head` + `003↔004` on `fashionrise_mig_v3b` with ambient `DATABASE_URL` pointing at beta name — Alembic still bound to mig DB |
| Invite code-file | New-file only (`O_EXCL`/`O_NOFOLLOW`); existing/symlink refused; write failure revokes invite; secret never in stdout/stderr |
| Invite + concurrency pytest | **19 / 19 pass** |
| Full backend pytest | **145 pass**, 1 pre-existing unrelated fail (`test_cli_default_is_dry_run`) |
| `npm test` | **195 / 195 pass** (35 files) |
| `npm run lint` / `tsc` / `npm run build` | Pass (same 3 pre-existing oxlint warnings) |
| Rate-limit activation note | `TRUST_PROXY_HEADERS=true` only after Nginx overwrites `X-Real-IP` on **all** proxied API locations (login/refresh included); otherwise all users share `127.0.0.1` |
| Production DB / Nginx / CF / registration gate | **Untouched** |

## PWA Access fix verification (draft PR #16)

| Gate | Result |
|------|--------|
| Branch base | Rebased onto `main` `28449c41` (preserves WEB-V3B) |
| `navigateFallback` | Explicit `null` (no Workbox `NavigationRoute`) |
| HTML precache | Removed from `globPatterns`; `**/*.html` ignored |
| Standard `npm run build` | Runs `tsc` → `vite build` → **embedded** `assert-sw-access-safe` (fails closed). Standalone `npm run check:sw` kept for audits |
| Unsafe SW fixture red-path | `scripts/fixtures/unsafe-sw-with-html-navigation.js` → `check:sw` exit **1** |
| Frontend tests | **200 / 200** (includes SW safety + unsafe-fixture red-path) |
| Lint / tsc / build | Pass |
| Route smoke (Playwright + active SW) | `/login`, `/register`, `/studio`, `/studio/designs` — document navigations **not** served from SW (`fromServiceWorker=0`) |
| `REGISTRATION_ENABLED` default | **false** |
| Production deploy | **Not done** (draft only) |

## WEB-V4B verification (merged PR #29)

| Gate | Result |
|------|--------|
| Merge | **MERGED** @ `5a9440c0` (2026-10-22) |
| Production deploy | **Not done** — live still `dc9e31aa` |

## WEB-V4C verification (draft PR #30 — custom fabric upload)

| Gate | Result |
|------|--------|
| Head | Draft PR #30 on `cursor/web-v4c-custom-fabric-77c6` (amendment after PM review of `cd7681b7`) |
| Base | `5a9440c0` (required) |
| Private storage | Bytes under `local_storage_root/private_fabrics/` — **outside** `/static/uploads` mount; owner-auth `GET …/image` only; static path **404** |
| Account caches | `bindFabricCacheToUser` on login/logout/register/restore; generation guard drops in-flight; uploaded tile cache cleared |
| Pattern scale | Base tile **128px** × scale, clamp 24–512 → 0.25×=32, 1×=128, 4×=512 (no 512-saturation on 2048 uploads) |
| Image validation | `probe_image_dimensions` (PNG/JPEG/WebP headers) before `Image.open`/`load`; JPG/PNG/WebP + 8 MB / 2048 px preserved |
| Backend tests | Full suite **226 passed**; 1 unrelated fail (`test_cli_default_is_dry_run` branch-guard expects `cursor/openai-gpt6-luna-77c6`). Fabric suite **6/6** |
| Frontend tests | **266 / 266** (53 files); lint warnings only (pre-existing patterns); build + `check:sw` **ok=true** |
| Browser / demo | Real 2048 fabric on curved dress at 0.25×/1×/4×; save/reopen; PNG export; mock Magic capture (no paid call); A→B privacy (list empty, image 404, cache clear, static 404) |
| OpenAI / paid Magic | **None** |
| Nginx | Live `nginx -T`: **no** `/api/v1/fabrics` location (auth/designs/AI only). Proposal: `docs/deploy/PROPOSED-NGINX-FABRICS-ALLOWLIST.md` — **not applied** |
| Cloudflare / workers / Unity | **Unchanged** |
| Production | **Not deployed** — still Alembic `004` / FE `dc9e31aa` |
| Blocked operations | Merge, production deploy, Alembic `005` on prod, Nginx reload, paid Magic |
| Next action | **Technical PM final review of draft PR #30** → approve merge; separate auth later for migrate `005` + fabrics Nginx allowlist + FE deploy |

## Hotfix verification — fill fingerprint (draft PR [#32](https://github.com/perielad2-netizen/FashionRise/pull/32))

| Gate | Result |
|------|--------|
| Base | Production-approved `main` `d7e37b59` (Alembic **`005`**) |
| Root cause | `_studio_content_fingerprint` omitted `fills` → fill-only updates idempotent no-op → FE conflict / Keep-device Save failed |
| Correction | Normalized `fills` in fingerprint; missing ≡ `[]`; OCC / row locks / 409 / owner isolation preserved |
| Frontend | Inspected `draftPersistence` / `draftContentFingerprint` — already includes `fills`; **no FE change** |
| Focused BE | `tests/test_studio_draft_concurrency.py` **21/21** (fill-only solid/gradient/restyle/uploaded-fabric, idempotent, missing↔empty, 409, Keep-device rebase, create reconcile, cross-account) |
| Full BE | **236 passed**; 1 unrelated fail (`test_cli_default_is_dry_run` branch-guard expects `cursor/openai-gpt6-luna-77c6`) |
| Ruff | Changed test file clean; pre-existing `design_service` style debt untouched |
| FE checks | `draftDocument` + `draftPersistence` **21/21** |
| OpenAI / paid Magic | **None** |
| Production data | **Untouched** — no IndexedDB clear, no draft delete, no destructive migration |
| Blocked | Merge, production deploy of hotfix, Magic click |
| Next | **Technical PM review** → merge → backend-only deploy → operator Keep-this-device recovery |

## WEB-V4D+V4E production deploy verification (`2cbc1ad0`)

| Gate | Result |
|------|--------|
| Authorized SHA | `2cbc1ad04e5bfc01d1d356c92398e26e3014afe9` |
| Backup | `/var/backups/fashionrise/v4de-deploy-20261022T204254Z` · dump **1,520,125** bytes · `gzip -t` OK |
| AI queue before worker restart | **0** non-terminal jobs (`completed=9`) |
| Backend / worker | Checked out + restarted at `2cbc1ad0`; health/ready OK; imported code has `with_options(max_retries=0)` |
| Models / flags | `gpt-6-luna` / `gpt-image-1` / `AI_WORKER_ENABLED=false` / `REGISTRATION_ENABLED=true` preserved |
| Alembic | **`005` (head)** — no upgrade run |
| Frontend build | `npm test` **278/278** · lint 0 errors · `tsc -b`+vite build · `check:sw` **ok=true** |
| Frontend release | `/var/www/fashionrise/releases/2cbc1ad0` · 10 library PNGs + legacy female/male croquis |
| Nginx | FashionRise `root` switched only; `nginx -t` OK; reload OK; neighbors untouched |
| Deploy paid OpenAI | **0** (worker started; no completions/edits after restart) |
| Infra API smoke | `/health` ok · `/ready` ok · auth/designs/fabrics **401** unauth · register empty **422** · polish empty **401** |
| Signed-in Studio browser acceptance | **PARTIAL** — Magic sample visually accepted; broader Studio UX acceptance still outstanding |
| Paid Magic visual retest | **PASS** for tested design (textile-pattern fidelity not exact) |
| Rollback | App-only: checkout `c21fee6b` + nginx root `d7e37b59` (see backup in draft PR #36); DB restore not preferred |

Detail: docs-only draft PR [#36](https://github.com/perielad2-netizen/FashionRise/pull/36).

## Magic pose fidelity verification (Issue #39 — PR #41 MERGED, not deployed)

| Gate | Result |
|------|--------|
| GitHub | **MERGED** @ `4819b951` |
| Production BE/worker | Still **`2cbc1ad0`** — pose-fidelity code **not live** |
| Visual acceptance | **NOT accepted** — no paid validation authorized |
| Scope note | Backend Magic only; WEB-V4G must not modify `sketch_openai.py` |

## WEB-V4G verification (PR #40 — MERGED + FE deployed @ `350a3b7e`)

| Gate | Result |
|------|--------|
| GitHub / production FE | **MERGED** + **deployed** @ `350a3b7e` (`/var/www/fashionrise/releases/350a3b7e`) |
| Backend / worker / Alembic | Unchanged `2cbc1ad0` / `005` |
| Operator authenticated acceptance | **5/5 PASS** |
| Docs checkpoint | Draft PR [#44](https://github.com/perielad2-netizen/FashionRise/pull/44) — do not auto-merge |

## WEB-V4H verification (Issue #43 — MERGED PR #45 @ `4f332a62`)

| Gate | Result |
|------|--------|
| Scope | Frontend-only immersive drawing; merged + FE deployed |
| Base / production FE | `main` / production @ **`4f332a62`** |
| Operator real-tablet acceptance | **7/7 PASS** |
| Viewport architecture | Shared `viewportTransform` (absolute CSS-px/design-px scale + pan); Konva Stage fills host; content Layer applies scale/pan; `screenToDesign` inverse for all pointers |
| 100% | Absolute 1 design px = 1 CSS px |
| Fit modes | Fit Page · Fit Width (top-aligned when taller) · Center/Reset · Zoom ± · clamp limits keep Fit Width/100% attainable |
| Fullscreen | Native Fullscreen API from user gesture when available; fixed immersive CSS fallback otherwise; `fullscreenchange` tracked |
| Gestures (hardened) | Combined `pinchPan` (prev-mid design → next mid); second touch cancels draft + releases capture; window `pointerup/cancel/lostpointercapture` clears outside-stage pointers; cooldown never clears while residual pointers remain; touch Fill/Eyedropper commit on confirmed single-pointer up; Space+drag + Hand; Ctrl/Cmd+wheel zoom; **Alt+wheel reserved for V4G brush size** |
| Escape precedence (at merge) | Modal → dock/sheet → immersive exit → Focus exit |
| Toolbar (hardened) | Full-bleed safe-area two-row bar; Exit pinned; measured inside viewport on tablet/mobile/desktop |
| Export / Magic capture | Viewport-only — design space remains **768×1024** |
| Operator acceptance | **7/7 PASS** on real tablet |
| Paid OpenAI | **0** during V4H engineering |
| Production | FE **`4f332a62`** · BE+worker **`2cbc1ad0`** · Alembic **`005`** |
| Magic pose PR #41 | Merged on `main`, **not deployed**; visual pose **NOT accepted** |
| Docs PRs #44 / #46 | Remain draft — **do not auto-merge** |
| Follow-on | Focus retired in WEB-V4I (product decision) |

## P1 #51 Hand→Pencil hotfix verification

| Gate | Result |
|------|--------|
| Issue | [#51](https://github.com/perielad2-netizen/FashionRise/issues/51) — Fullscreen Hand→Pencil stops drawing until reload |
| Severity | **P1** — primary immersive drawing broken after pan/zoom tool switch |
| Baseline | GitHub / production FE **`dfcaa609`** · BE+worker **`2cbc1ad0`** · Alembic **`005`** |
| Reproduction | Studio draw → Full Screen → Hand → pan + pinch zoom → Pencil → strokes ignored until refresh |
| Root cause | Window pointer `useEffect` deps included `pointFrom` (viewport-sensitive). Pan/pinch `setViewport` remounted the effect; cleanup **`clearTimeout(gestureCooldownTimer)`** without clearing **`gestureCooldown.current`**, permanently blocking `onPointerDown`. |
| Before evidence | New controlled-viewport Vitest cases **5 failed / 0 strokes** on `dfcaa609` after pinch→Pencil (cooldown stuck). |
| After evidence | Same cases **14/14 pass** after fix; Pencil commits strokes after Hand pan, pinch, cancel/lostcapture, outside release, tool hops (Erase/Fill/Eyedropper), repeated Hand/Pencil. |
| Fix | Stable window listeners (`immersive` only) via handler refs; cooldown timer cleared **only on unmount**; clear `panning` when leaving Hand. No arbitrary substitute timeouts; residual pinch fingers still cannot stroke. |
| Scope | Frontend-only; no BE/worker/Nginx/Cloudflare/migrations/schema/artwork/paid AI; no WEB-V4J Front/Back |
| Frontend gates | Vitest **362** · oxlint warnings-only · `tsc -b` · production build · `check:sw` ok (no HTML precache / NavigationRoute) |
| Browser QA | Playwright on DEV `/_design/studio-layout`: **Android 390×844 PASS** (Path 1→2 after Hand/pinch/zoom→Pencil; 2→3 after Eraser/Fill/Eyedropper hop); **iPad 1024×768 PASS** (same). Shots: `/opt/cursor/artifacts/screenshots/p1-51-{android,ipad}-*.png`. No real multitouch hardware / no production Access session. |
| Production | **Unchanged** — still FE **`dfcaa609`** until authorized FE-only rollout |
| Next action | Technical PM review → merge → authorize FE-only deploy → **operator real mobile/tablet acceptance** of Hand→Pencil recovery → then resume WEB-V4J |
| Merge / deploy | **Blocked** — STOP for Technical PM review |

## WEB-V4I verification (Issue #47 — MERGED PR #48 @ `dfcaa609`)

| Gate | Result |
|------|--------|
| Scope | Frontend-only; merged + FE deployed @ `dfcaa609` |
| Base | Was `main` @ **`4f332a62`** (WEB-V4H); now production FE **`dfcaa609`** |
| Task A — croquis fit | Normal Studio paper sized with `min(100cqw, …, calc(100cqh * 768 / 1024))` + matching `max-height`; 3:4 preserved. Emulated bounds: Mini portrait paper **600×800** in stage **750×842**; Mini landscape **477×636** in **934×648**; Pro portrait **640×853**; mobile **364×485**; short desktop **402×536**; desktop **560×747**. `paperFits=true`, `aspect≈0.75` on all seven viewports. |
| Task B — Models gallery | Root cause: inline `max-height: 220px` strip stole canvas height. Now overlay dialog (`data-dock-overlay`) with large cards; portrait bottom sheet (~72vh); landscape side drawer (`min(480px,56vw)`, 2-col cards ~**220×294**). Stage size unchanged when Models opens. Escape/Done/scrim dismiss. Desktop sidebar browsing preserved (>1024). |
| Task C — Focus removed | No Focus / Exit Focus controls; Full Screen Drawing enter/exit + immersive toolbar remain. Escape: modal → dock → immersive exit. |
| Task D — Settings Soon footer | `SettingsInspector` footer / `generateSoon` removed. Header Magic (env-gated Soon) intact. |
| A11y amendment | Models gallery: focus moves to **Done** on open; Tab/Shift+Tab trapped inside dialog; focus restored to Models trigger on Done / Escape / scrim. Model-switch `ConfirmDialog` keeps focus + Escape precedence (`modalOpen()` excludes dock overlays). Regression tests in `CreatorWorkspace.layout.test.tsx`. |
| Visual PM approval | Tasks A–D approved at **`aef499b6`**; a11y-only follow-up on same PR #48 |
| Frontend tests / lint / build / SW | Vitest suite · oxlint warnings-only · `tsc -b` · production build · `check:sw` ok=true (no HTML precache / NavigationRoute) — see latest PR head |
| Browser QA | DEV `/_design/studio-layout` headless Chrome measurements + screenshots under `/opt/cursor/artifacts/screenshots/v4i-*` (visual SHA). A11y covered by Vitest focus/trap/restore cases. |
| Limitations | Emulated viewports only — physical tablet confirmation after deploy. Konva croquis is canvas-drawn (no separate img rect); paper frame used as visible page bounds. iPad Pro landscape (1366×1024) uses desktop sidebar Models (by design). Drawing stroke/export regression covered by existing Vitest, not re-paid-AI. |
| Issue #42 | **Not** implemented |
| Paid OpenAI | **0** |
| Production | FE **`dfcaa609`** · BE+worker **`2cbc1ad0`** · Alembic **`005`** |
| Follow-on | P1 #51 Hand→Pencil hotfix (active) |

## WEB-V4F verification (PR #37 — color picker + Magic preview + tablet layout; FE deployed)

| Gate | Result |
|------|--------|
| Scope | Frontend-only; no backend / worker / Nginx / AI / Magic prompts; **no WEB-V4G** brush/gradient features |
| Base | `main` @ `2cbc1ad0` (production baseline) |
| Color picker | Built-in HSV professional picker (SV square, hue, HEX/RGB sync, Apply/Cancel, portal modal) |
| Magic modal | Full-image `object-fit: contain`; notes collapsible; actions remain accessible |
| Tablet Focus bug (768×1024) | **Fixed** — `.focusMode .center` no longer overrides narrow one-column/two-row grid; paper keeps nonzero 3:4 box; single Exit Focus via dock |
| Tablet materials sheet | **Fixed** — fixed `min(48vh,420px)` sheet for Colors/Fabrics/Gradients; Done + opaque scrim; tab heights stable (420/420/420) |
| Compact thumbs | Gradients **64px** high (56–72 clamp), **4/row** on Mini sheet (≈744px panel); **2/row** in narrow panels/phones; fabrics capped **≤100px**; container-query density |
| Tall-tablet paper | Raised mid-width `--paper-max-w` (was 380px); iPad Pro 13 portrait paper ~524×699 (3:4) |
| CreatorWorkspace browser QA | DEV `/_design/studio-layout`: Focus + materials + measured thumb rects (Mini 4×64px gradients; mobile/desktop 2×64px; fabrics maxH 100) |
| Frontend tests | see latest PR head |
| Paid OpenAI during implementation | **0** |
| Operator authenticated acceptance | **5/5 PASS** |
| Merge / deploy | FE **deployed** @ `1aa5dc5a` (backend/worker unchanged) |
| Outstanding | Production FE `dfcaa609`; **P1 #51 hotfix draft**; Issue #42 / V4J suspended; Magic pose Issue #39 / PR #41 not deployed |

## WEB-V4J Front/Back production release verification (2026-10-25)

| Check | Result |
|---|---|
| Preflight BE baseline | **PASS** — live `12f7acdf` (Stage A maint) before cutover; FE `a740a9b7`; Alembic `005`; api/worker/nginx/postgres active |
| Stage B BE deploy | **PASS** — `6b253cb52beb9524f976ba805049bf3de2506985`; no polish-dual in tree; `/health`+`/ready` ok; Alembic still `005` |
| FE deploy (PR #69 + Dual Magic gate) | **PASS** — `/var/www/fashionrise/releases/4589a62d`; `FRONT_BACK=true`, `DUAL_MAGIC=false`, `MAGIC_UI=true` |
| Dual Magic BE PR #70 | **NOT DEPLOYED** (held) |
| Front/Back smoke | **PASS** — female-straight Front draw → Flip → Back draw |
| Save / reopen | **PASS** — draft.v2 + saved design both sides ink preserved after refresh |
| Nine Back models | **PASS** — 9/9 `*-back.png` `image/png`; `female-atelier` Front-only (no real back PNG) |
| Existing Front Magic | **PASS** — Front-only still attempts `/ai/sketch/polish` (smoke-blocked; **0** paid jobs) |
| Dual Magic safely disabled | **PASS** — Back ink → “Front/Back Magic coming soon”; polish-dual requests **0**; API polish-dual **404** |
| Backup | `/var/backups/fashionrise/v4j-frontback-deploy-20261025T174543Z` |
| Unresolved | None for this scoped release. Dual Magic remains gated pending PR #70 authorize. |

## Undo→autosave conflict fix (2026-10-26)

| Check | Result |
|---|---|
| Root cause | Back undo emptied ink without `clearBackIntent` → BE OCC 409; stale in-flight draw save vs authoritative undo opened false Draft recovery |
| Fix | FE-only: stamp `clearBackIntent` on Back undo/redo empty; same-content + authoritative-match 409 ACK in `flushCloudSave` / `persistStudioDraft`; multi-tab foreign content still conflicts |
| Vitest | **29/29 PASS** (undoAutosave + frontBack + queue + draftPersistence) |
| Playwright persistence | Undo→Save Front **PASS** · Undo→Save Back **PASS** · multi-tab conflict **PASS** · `clearBackIntent` seen |
| Deployed FE | **`c99c2c86`** (`c99c2c86739f6a76d40231079bf1b861e83cbfca`) · PR [#79](https://github.com/perielad2-netizen/FashionRise/pull/79) |
| BE / worker / Alembic / flags | **Unchanged** (`c103ee8d` / `005` / Dual Magic ON) |
| Backup / rollback | `/var/backups/fashionrise/v4j-undo-autosave-fe-deploy-20261026T120935Z` → `db11bf66` |
| Paid AI | **0** |

## Magic polish + color-authority fix (2026-10-26)

| Check | Result |
|---|---|
| Regression | Alphabetical `shared_garment_spec` JSON truncated to 320 chars dropped `main_colors` after lengthy FE `details` |
| Fix | BE ordered whitelist serialization (`main_colors`/`materials` first; optional notes/details last; complete JSON only) + FE garment-spec color/cleanup locks |
| Prompt tests | Gray `#9CA3AF` authoritative in final `_build_image_prompt` Front/Back; largest patterned side payload ≤ 4500; Magic quality/coverage suites **PASS** |
| Deployed FE | **`ec0ad13a`** (`ec0ad13ae00d854d44a1bf3d6d8ee23364d56841`) · PR [#80](https://github.com/perielad2-netizen/FashionRise/pull/80) |
| Deployed BE/worker | **`18344e6a`** (`18344e6a444dae7aa06f36325bece139997cd44d`) · PR [#81](https://github.com/perielad2-netizen/FashionRise/pull/81) |
| Flags / Alembic | Front/Back **ON**, Dual Magic **ON**, pattern fidelity path live · Alembic **`005`** |
| Backup / rollback | `/var/backups/fashionrise/v4j-magic-polish-deploy-20261026T123621Z` → FE `c99c2c86` / BE `c103ee8d` |
| Paid Dual sample | **1** operation · Front job `378ed560…` + Back job `eda3327a…` · `image_inputs=1` each · **no retries** |
| Visual — invented colors | **PASS** (solid gray only; no pink/blue accents / decorative panels) |
| Visual — uneven strap cleanup | **PASS** (Front asymmetric drape normalized professionally; Back straps cleaned into intentional V/cord back) |
| Visual — render quality | **PASS** (polished non-photoreal fashion illustration retained) |
| Fabric patterns | **N/A** this sample (solid fill; no swatch). Prior pattern-fidelity path unchanged. |


## Create Real Design / techpack PDF (2026-10-26) DEPLOYED — Issue #83

| Field | Value |
|---|---|
| Scope | My Looks → Create Real Design editable tech-pack form → preview → authenticated PDF. Owner-scoped drafts independent of look delete. Every export **DRAFT / UNVERIFIED**. FR-5608 fixes: Page N of M, Height once, cutting reuses Magic looks. AI draft assist disabled. **0 paid AI**. No monetization. |
| BE | PR [#91](https://github.com/perielad2-netizen/FashionRise/pull/91) `b4a0976c` · Alembic `008` |
| FE | PR [#92](https://github.com/perielad2-netizen/FashionRise/pull/92) `3ef29bc4` · release `/var/www/fashionrise/releases/3ef29bc4` |
| Smoke | Authenticated create→export→PDF **PASS** (5 pages, ~3.3MB, DRAFT/UNVERIFIED, Height count=1) |
| Backup | `/var/backups/fashionrise/techpack-deploy-20261026T163802Z` |

## My Looks Delete (2026-10-26) DEPLOYED

| Check | Result |
|---|---|
| Scope | Permanent Delete Look (tombstone). Archive/restore unchanged. No PDF/#83, **0 paid AI**, no erasure of AI job image files. |
| BE | `DELETE /api/v1/looks/{id}` → `magic_look_meta.is_deleted`; excluded from list/get/patch; idempotent; cross-account 404 |
| FE | Card + detail Delete; ConfirmDialog cancel/busy/retry; reconcile 404/uncertain before success |
| Nginx | Looks `{uuid}` `limit_except GET PATCH DELETE` |
| Tests | BE pytest delete + nginx **PASS**; FE Vitest cancel/confirm/retry + looksApi **PASS**; tsc/build/SW **PASS** |
| Prod API smoke | **PASS** — single + dual delete, no resurrection, keep sibling, image retained, designs/my OK, cross-account 404 |
| Deployed FE | **`6be1cf2d`** · PR [#90](https://github.com/perielad2-netizen/FashionRise/pull/90) |
| Deployed BE | **`26a374d5`** · PR [#89](https://github.com/perielad2-netizen/FashionRise/pull/89) |
| Alembic | **`007`** |
| Backup / rollback | `/var/backups/fashionrise/my-looks-delete-deploy-20261026T160605Z` → FE `811ffc52` / BE `ba013fdf` |
| Limitation | Access UI not automatable from this agent; owner should click Cancel + Delete once in browser |

## My Looks — persistent Magic gallery (2026-10-26) DEPLOYED

| Check | Result |
|---|---|
| Scope | Owner-scoped gallery of completed Magic (`sketch_polish`) looks; Front/Back grouping; rename/favorite/archive; Magic **View in My Looks**. No PDF/#83, no Magic prompt/generation changes, **0 paid AI**. |
| Look identity | Dual: `magic_operation_id`; single: job id. Metadata in `magic_look_meta` (Alembic **006**). Images remain `ai_jobs` + storage files via auth `/ai/jobs/{id}/image`. |
| BE | `GET/PATCH /api/v1/looks` — pagination, search, All/Favorites/Archived; prefer successful image over failed retry; skip looks with missing files |
| FE | `/studio/looks` portfolio gallery + detail dialog; lazy auth thumbnails; Studio drafts untouched |
| Nginx | Exact `GET /api/v1/looks` + `GET\|PATCH /api/v1/looks/{uuid}` only |
| Tests | BE pytest looks + nginx allowlist **PASS**; FE Vitest looksApi/MyLooksScreen/MagicLookPanel/StudioPage **PASS**; tsc + build + SW safety **PASS** |
| Prod API smoke | **PASS** — historical+new synthetic looks, dual grouping, rename/favorite/archive/restore, cross-account 404, image owner-scope, designs/my healthy |
| Deployed FE | **`811ffc52`** · PR [#88](https://github.com/perielad2-netizen/FashionRise/pull/88) |
| Deployed BE | **`ba013fdf`** · PR [#87](https://github.com/perielad2-netizen/FashionRise/pull/87) |
| Flags / Alembic | Front/Back **ON**, Dual Magic **ON**, Magic UI **ON**, Registration UI **ON** · Alembic **`006`** |
| Backup / rollback | `/var/backups/fashionrise/my-looks-deploy-20261026T151741Z` → FE `129e57dd` / BE `108db149` (+ nginx restore; optional `alembic downgrade 005`) |
| Limitations | Cloudflare Access blocks unattended public browser automation from this agent; owner should confirm UI in Access session. Smoke-loopback FE root not switched (prod `fashionrise.app` was). |
| Paid AI | **0** |

## Issue #17 — Delete saved design (2026-10-26) DEPLOYED

| Check | Result |
|---|---|
| Scope | My Designs Delete + saved-only BE route + narrow Nginx DELETE allowlist. No PDF/#83, no Magic changes, no migration. |
| BE | `DELETE /api/v1/designs/saved/{id}` — private `fashionrise.saved_design.v1`/`v2` only; owner 404 cross-user; 422 working draft/unknown/damaged; generic `DELETE /designs/{id}` unchanged |
| FE | Accessible Delete on each valid card; permanent-delete confirm; Cancel no-op; offline/ambiguous reconcile; preview `release`; Studio draft untouched |
| Nginx | Exact saved DELETE proxied; generic designs DELETE denied at edge (`limit_except GET POST PUT`) |
| BE tests | `test_delete_saved_design.py` + nginx allowlist script **PASS** (owner V1/V2, cross-user, draft protect, nonexistent, unknown/damaged, siblings) |
| FE tests | `savedDesignsApi` + `StudioPage.designs` delete suite **PASS** |
| Prod API smoke | **PASS** — delete V2, keep V1, draft 422, cross-user 404, idempotent 404 |
| Browser smoke | **PASS** — save two → cancel → delete one → reload; remaining + working draft preserved |
| Owner production acceptance | **PASS** — 4 saved → 3 after delete; Studio working draft intact |
| Deployed FE | **`4095e0ac`** · PR [#86](https://github.com/perielad2-netizen/FashionRise/pull/86) |
| Deployed BE | **`108db149`** · PR [#85](https://github.com/perielad2-netizen/FashionRise/pull/85) |
| Flags / Alembic | Front/Back **ON**, Dual Magic **ON** · Alembic **`005`** |
| Backup / rollback | `/var/backups/fashionrise/issue17-delete-saved-20261026T134249Z` → FE `c052e075` / BE `18344e6a` |
| Paid AI | **0** |

## Issue #17 — post-release delete 404 hardening (2026-10-26) PREPARED — not deployed

| Check | Result |
|---|---|
| Production (unchanged) | FE **`4095e0ac`** · BE **`108db149`** · Alembic **`005`** · Dual Magic **ON** · Nginx saved-DELETE allowlist live |
| Owner acceptance of live Delete | **PASS** (4→3, draft intact) — feature not reimplemented |
| Exact fix | `deleteSavedDesign`: DELETE HTTP **404** no longer auto-success; reconcile via fresh `listMyDesigns` / `getDesign` using **raw** `row.id` + `user_id` (not `parseSavedDesign` success). Success only when deleted (204) or confirmed **absent**; if still present or verification unavailable → keep card + accurate error |
| Scope | FE-only (`savedDesignsApi.ts` + tests + status). No Magic / drafts / Front/Back / fabric / Nginx / BE |
| Tests | Vitest focused cases: 404+present (incl. unparseable raw id), 404+absent, 404+unavailable verification; delete suite still green (**47** in designs/api files) |
| Gates | oxlint warnings-only (pre-existing) · `tsc -b` PASS · production build + `check:sw` ok |
| PR status | [#86](https://github.com/perielad2-netizen/FashionRise/pull/86) OPEN / MERGEABLE vs `main` (lineage tip). [#85](https://github.com/perielad2-netizen/FashionRise/pull/85) OPEN / **CONFLICTING** vs stale `main` (BE already live at `108db149`) |
| Blockers | **STOP for review** — authorize FE-only hardening deploy before changing prod FE root |
| Next action | After approval: build PR #86 tip with current Vite flags → new `/var/www/fashionrise/releases/<sha>` → point FashionRise nginx `root` only → reload nginx → smoke one delete 404-reconcile path. Leave BE/Nginx allowlist/worker untouched |
| Paid AI | **0** |

## Changelog (handoff doc only)

| Date | Summary |
|------|---------|
| 2026-11-25 | **Web-only Stars purchase restriction MERGED (not deployed):** PR #500 · browser/PWA **Get more Stars** panel · unrecognized native fail-closed · App Store `id6832116469` · Google Play Coming soon · baseline compare 0 new deterministic fails · STOP for FE tip deploy authorization. |
| 2026-11-01 | **#135 Create My Croquis V5 photo-faithful proportions DEPLOYED:** tip `faa7d91d` / `faa7d91d47be433e6cfa771d5c8f9a1b744545b4` · croquis-lineart-v5 · image1 geometry / image2 style-only · no elongated silhouette · BE 42 mocked · **0** paid calls · next: Try On Person. |
| 2026-11-01 | **#135 Create My Croquis house-style mannequin v4 DEPLOYED:** tip  /  · prompt croquis-lineart-v4 · style ref female-straight · no garment rendering · BE 42 mocked · **0** paid calls. |
| 2026-11-01 | **#135 Create My Croquis P0 TypeError hotfix DEPLOYED:** tip  /  · SDK unexpected keyword  caused false recon at 17:02Z · fix  + lease≥timeout+120 + prompt v3 + FE poll · held reservation released $0 · mocked BE 42 / FE 7 · **0** paid calls. |
| 2026-11-01 | **#135 Create My Croquis DEPLOYED — READY FOR OWNER TEST:** tip `623ef821` · FE+BE+worker · Alembic **014** · MY_CROQUIS UI/upload/AI/LIVE_HTTP ON · budget $5/$1/$5/100¢ + 5 gens/day · nginx personal-croquis allowlist · backup `croquis-prod-deploy-20261101T123132Z` · no-bill smoke re-verified PASS (upload+erase) · owner Generate only · drafts #141/#142 unmerged. |
| 2026-10-29 | **Issue #128 / PR #130 Magic source provenance:** generation-boundary look/front/back IDs on paid artifacts (bind + skip paths); mid-run Magic swap keeps original provenance / newer draft source / unbound artwork / cost / one provider call; HEAD `c16acf41` / impl `0561bb56` / blob `e04fdbcf`; Ruff 9 / mypy 51; production FE `bfbdd03f-decimal` / BE `311e259a` **unchanged**; **0 paid AI**; **STOP for Technical PM final acceptance — do not deploy**. |
| 2026-10-29 | **Issue #128 / PR #130 structural & visual identity:** authorized-snapshot artifact retention on piece-list drift; `color_treatment`/`visible_details` identity fingerprint; tip `991244fa727bf01a6aed15bf7471dae776239d62` / commit `4cb7d8f05a18ba47eea5c3c35b6f839f1d3cad35` / blob `2b684a28f257c3824a05405e3f75f54c0877edb9`; 12 focused / 114 broader pass / 1 baseline async_worker fail; Ruff 9 / mypy 51; production FE `bfbdd03f-decimal` / BE `311e259a` **unchanged**; **0 paid AI**; **STOP for Technical PM re-review — do not deploy**. |
| 2026-10-29 | **Issue #128 / PR #130 data-integrity closure:** garment-identity fingerprint fail-closed skip; PDF-assembly revision/meas/identity/dirty CAS; independent SQLAlchemy session concurrency tests; tip `44afea60f87cec2da59a8710c583c2e84314a5ae` / code `0e341c10e28998c84235c307414f7e0bb4a1c641`; verification 111 pass / 1 pre-existing async_worker fail on baseline `311e259a`; Ruff 9 / mypy 51 parity; production FE `bfbdd03f-decimal` / BE `311e259a` / Alembic `011` **unchanged**; **0 paid AI**; **#125 / #129 independent**; **STOP for Technical PM re-review — do not deploy**. |
| 2026-10-29 | **Issue #128 concurrent-write closure (PARTIAL PASS follow-up):** generation-boundary capture + post-provider `FOR UPDATE` re-read; live-spec enrich on mid-run measurement edits; skip draft.spec when pack ownership moved (PDF-only); retain artifacts/cost; never re-call paid AI; mocked DB persist/GET tests; enrich tip `6ac13dc3` retained; production FE `bfbdd03f-decimal` / BE `311e259a` / Alembic `011` **unchanged**; **0 paid AI**; **STOP for Technical PM re-review — do not deploy**. |
| 2026-10-28 | **PR #123 review-guard closure:** fail-closed non-Professional stage + current `last_run_id` + outfit-referenced artifact checks; legacy blank stage only with Professional draft evidence; **69** backend regressions PASS; production FE `13b26c3a-apifix` / BE `005034d5` / Alembic `011` **unchanged**; **0 paid AI**; **STOP for Technical PM — do not deploy**. Issue #124 (FE decimals + FR-B9F9 fidelity) tracked separately. |
| 2026-10-28 | **PR #123 clean replacement for #122 (CHANGES REQUIRED closure)** @ `80e86f90`/`43c8d376`: review→PDF invalidation + fingerprint review tokens; auth-derived reviewer; sanitized fixtures; private FR-3958 evidence kept off git; production unchanged; superseded tip by review-guard closure above. |
| 2026-10-28 | **PR #118 readiness-gate closure:** reject empty/malformed/duplicate/unconfirmed outfit identities; separate `source=designer` provenance from explicit review confirmation; narrow measurement exceptions (code/pom/value/revision + rationale; no blanket); mypy clean on manufacturing module; regressions added; prior 14-page private visual QA retained; production unchanged; **0 paid AI**; **STOP for PM acceptance — no deploy**. |
| 2026-10-28 | **PR #118 PM amendment (CHANGES REQUIRED):** fail-closed SAMPLE-READY gates; conservative unverified detail art (no pixel trust); `_SizedImage` immutable wrap + BOM color-list normalization + dedicated detail pages; negative trousers/hoodie + positive complete + unmarked wrong-garment tests; private FR-3958 Magic+6-artifact visual QA (14 pages); production FE `69b83c01` / BE+worker `7af9c809` / Alembic `011` unchanged; **0 paid AI**; Technical PM CONDITIONAL PASS + HOLD for readiness-gate closure. |
| 2026-10-28 | **Manufacturing-ready Sample-Development Tech Pack foundation** draft PR #118 @ `bfaf4651`: readiness levels, POM contradiction flags, artifact exclusion, offline FR-3958 preview; production unchanged; **0 paid AI**; Technical PM returned **CHANGES REQUIRED** (see amendment row above). |
| 2026-10-27 | **Professional AI Technical Pack quality audit (docs only):** inspected real PDFs FR-7182 / FR-D47D / FR-CF5A vs Magic Looks; FR-3958 NOT EVALUABLE; offline pytest **20 passed**; decision **NEEDS IMPROVEMENT** (P0 multi-piece collapse + `approved_template` overclaim); deliverable `docs/TECHPACK-PROFESSIONAL-QUALITY-AUDIT.md`; FE/BE/worker/Alembic **unchanged**; **0 paid AI**; **STOP for PM** — no fix/deploy. |
| 2026-10-27 | **OWNER ACCEPTANCE PASS — Measurements & Details** on FE `69b83c01` (PR #114): idle editor, Done save, reopen persistence, Generate-not-stale-Download after edit with existing Professional PDF. Production lineage preserved (`732bda9f` / worker / Alembic `011`). |
| 2026-10-27 | **PR #114 Done/save race FE LIVE** @ `69b83c01` (quiet autosave + PDF validity retained); BE `732bda9f` unchanged; **0 paid AI**. |
| 2026-10-26 | **Create Real Design mobile UX + provenance DEPLOYED** FE `5f519734` (PR [#98](https://github.com/perielad2-netizen/FashionRise/pull/98)) + BE `08b66ca2` (PR [#97](https://github.com/perielad2-netizen/FashionRise/pull/97)); Alembic `010` unchanged; Android Edit Measurements sheet; Stage 4 Basic vs Professional clarity; PDF Basic/No-AI labeling; smoke PASS (heuristic provenance, **0 paid**); backup `techpack-mobile-ux-deploy-20261026T201157Z`. Owner first paid AI test still pending. |
| 2026-10-26 | **Create Real Design V3 DEPLOYED** FE `75a8e8ca` (PR [#96](https://github.com/perielad2-netizen/FashionRise/pull/96)) + BE `5fd4b843` (PR [#95](https://github.com/perielad2-netizen/FashionRise/pull/95)); Alembic `010` `techpack_ai_artifacts`; Nginx artifacts image route; owner-allowlist AI gates ON (ceiling `$15`, max `$8`/run, `$20`/day); non-AI smoke PASS (heuristic `$0`, professional confirm only); mocked CI + FR-7182 fixture PDF; Dual Magic ON; **0 paid generate by Cursor**; backup `techpack-v3-deploy-20261026T190439Z`. Owner to run first live AI Professional test. No monetization. |
| 2026-10-26 | **Create Real Design V2 DEPLOYED** FE `e2416ed0` (PR [#94](https://github.com/perielad2-netizen/FashionRise/pull/94)) + BE `f2433513` (PR [#93](https://github.com/perielad2-netizen/FashionRise/pull/93)); Alembic `009` `techpack_ai_runs`; Nginx AI allowlist; multi-piece PDF + flats/schematics; smoke PASS (heuristic `$0`, paid AI 403); Dual Magic ON; **0 paid AI**; backup `techpack-v2-deploy-20261026T181418Z`. No monetization. |
| 2026-10-26 | **Create Real Design DEPLOYED** FE `3ef29bc4` (PR [#92](https://github.com/perielad2-netizen/FashionRise/pull/92)) + BE `b4a0976c` (PR [#91](https://github.com/perielad2-netizen/FashionRise/pull/91)); Alembic `008` techpack tables; Nginx techpacks allowlist; API smoke PASS (5-page DRAFT/UNVERIFIED PDF); Dual Magic ON; **0 paid AI**; backup `techpack-deploy-20261026T163802Z`. Stop — no monetization. |
| 2026-10-26 | **My Looks Delete DEPLOYED** FE `6be1cf2d` (PR [#90](https://github.com/perielad2-netizen/FashionRise/pull/90)) + BE `26a374d5` (PR [#89](https://github.com/perielad2-netizen/FashionRise/pull/89)); Alembic `007` tombstone; Nginx DELETE on looks `{uuid}`; API smoke PASS; Dual Magic ON; **0 paid AI**; backup `my-looks-delete-deploy-20261026T160605Z`. Next: owner browser Delete check; do not start #83 PDF. |
| 2026-10-26 | **My Looks DEPLOYED** FE `811ffc52` (PR [#88](https://github.com/perielad2-netizen/FashionRise/pull/88)) + BE `ba013fdf` (PR [#87](https://github.com/perielad2-netizen/FashionRise/pull/87)); Alembic `006` `magic_look_meta`; Nginx looks allowlist; API smoke PASS; Dual Magic ON; **0 paid AI**; backup `my-looks-deploy-20261026T151741Z`. |
| 2026-10-26 | **Issue #17 delete 404 hardening prepared** on PR [#86](https://github.com/perielad2-netizen/FashionRise/pull/86) (FE-only): no auto-success on DELETE 404; raw owner-id reconcile; Vitest + tsc + build PASS; production still `4095e0ac`/`108db149`; **STOP before deploy**. |
| 2026-10-26 | **Issue #17 Delete saved design DEPLOYED** FE `4095e0ac` + BE `108db149` (PRs [#86](https://github.com/perielad2-netizen/FashionRise/pull/86)/[#85](https://github.com/perielad2-netizen/FashionRise/pull/85)); saved-only DELETE + Nginx narrow allowlist; browser smoke PASS; Dual Magic ON; Alembic `005`; **0 paid AI**; backup `issue17-delete-saved-20261026T134249Z`. |
| 2026-10-26 | **Magic polish DEPLOYED** FE `ec0ad13a` + BE/worker `18344e6a` (PRs [#80](https://github.com/perielad2-netizen/FashionRise/pull/80)/[#81](https://github.com/perielad2-netizen/FashionRise/pull/81)); shared garment-spec color-authority serialization fix; one paid Dual gray/uneven-strap visual **PASS**; Dual Magic ON; Alembic `005`; backup `v4j-magic-polish-deploy-20261026T123621Z`. |
| 2026-10-26 | **Undo→autosave false conflict FIXED + FE deployed** @ `c99c2c86` (PR [#79](https://github.com/perielad2-netizen/FashionRise/pull/79)); BE/worker stay `c103ee8d`; Vitest 29/29 + Playwright Undo→Save Front/Back PASS + multi-tab PASS; **0 paid AI**. |
| 2026-10-25 | **WEB-V4J Front/Back CONDITIONAL GO executed:** FE `4589a62d` (PR #69 + `VITE_STUDIO_DUAL_MAGIC_ENABLED=false`) + Stage B BE `6b253cb5`; Dual Magic BE #70 **not** deployed; Alembic `005`; prod smoke PASS (Front/Back, save/reopen, 9 Back models, Front Magic preserved, Dual Magic gated); **0 paid AI**; disposable smoke account cleaned up. |
| 2026-10-24 | **P1 #51 Hand→Pencil hotfix draft PR [#52](https://github.com/perielad2-netizen/FashionRise/pull/52):** root cause = viewport remount cleared gesture cooldown timer while flag stayed true; stable window listeners + unmount-only timer cleanup; Vitest **362** (8 new controlled-viewport regressions); Playwright Android/iPad PASS; lint/tsc/build/check:sw PASS; **0 paid AI**; production unchanged (`dfcaa609` / `2cbc1ad0` / `005`); **STOP for Technical PM review — no merge/deploy**. |
| 2026-10-24 | **WEB-V4I PR #48 MERGED + FE deployed** @ `dfcaa609`. |
| 2026-10-24 | **WEB-V4I PR #48 a11y amendment:** Models gallery focus-in (Done), Tab trap, restore Models trigger on Done/Escape/scrim; model-switch confirm precedence; Vitest a11y cases; visual Tasks A–D remain approved at `aef499b6`; **0 paid AI**; (superseded by merge/deploy above). |
| 2026-10-24 | **WEB-V4I draft PR #48 (Issue #47):** normal-Studio croquis cqh fit; Models overlay gallery (portrait sheet / landscape drawer); Focus retired; Settings Generate-with-AI Soon footer removed; Vitest **351**; browser measurements on 7 viewports; **0 paid AI**; production unchanged (FE `4f332a62` / BE+worker `2cbc1ad0`); PM visual approval at `aef499b6`. |
| 2026-10-24 | **WEB-V4H PR #45 MERGED + FE deployed** @ `4f332a62`; real-tablet operator acceptance **7/7 PASS**. |
| 2026-10-24 | **WEB-V4H PR #45 PM hardening amendment:** tablet-safe immersive toolbar (measured inside viewport); immersive CSS precedence over Focus; DrawingCanvas multitouch lifecycle + `pinchPan`; touch Fill/Eyedropper deferral; croquis/paper artwork QA; Vitest **347**; **0 paid AI**; (superseded by merge/deploy above). |
| 2026-10-24 | **WEB-V4H draft (Issue #43):** immersive fullscreen drawing with shared viewport transform, Fit Page/Width/100%, pinch/pan, Fullscreen API + fallback; Focus preserved; Vitest 338; **0 paid AI**; production unchanged; **STOP for Technical PM review**. |
| 2026-10-23 | **WEB-V4G operator acceptance 5/5 PASS** + FE production @ `350a3b7e` (docs draft PR #44). |
| 2026-10-23 | **WEB-V4G PR #40 amendment (final):** reconcile onto `main` `4819b951` (PR #41 merged/not deployed); closed custom-gradient flood-fill proven (pressure-triple fixture fix; algorithm unchanged); CustomGradientDesigner keyboard/focus a11y + tests; brush persistence compat preserved; status preserves V4F **5/5 PASS** + pose **NOT accepted**; **0 paid AI**. |
| 2026-10-23 | **Magic pose fidelity PR #41 MERGED** @ `4819b951` (not deployed). |
| 2026-10-23 | **Magic pose fidelity PR #41 amendment:** priority pose-lock packing inside 3800-char budget (no mid-fact truncation); verbose vision regression tests; status doc corrects WEB-V4F **5/5 PASS** vs pose sample **NOT accepted**; full BE pytest/ruff/mypy reported; **0 paid AI**; **STOP for Technical PM final review**. |
| 2026-10-23 | **Magic pose fidelity (Issue #39, draft):** structured `pose_lock` + edit-brief anti-repose rules; offline pose tests + human rubric; WEB-V4E polish retained; models/edit policy unchanged; **0 paid AI**; **STOP for Technical PM review** (no deploy/worker restart). |
| 2026-10-23 | **WEB-V4F FE deploy recorded** @ `1aa5dc5a` (docs PR #38); backend/worker remain `2cbc1ad0`. |
| 2026-10-23 | **WEB-V4F PR #37 amendment:** compact gradient/fabric thumbnails via materials container queries (4-up on tablet sheet, 2-up narrow); measured CreatorWorkspace QA; **STOP for Technical PM review**. |
| 2026-10-23 | **WEB-V4F PR #37 amendment:** tablet Focus paper collapse + materials sheet height/scrim/Done + tall-tablet paper sizing; CreatorWorkspace layout QA; picker/Magic contain preserved; **STOP for Technical PM review**. |
| 2026-10-22 | **WEB-V4F draft:** professional color picker + Magic “Your Look” uncropped preview; status records V4D+V4E deploy @ `2cbc1ad0` and operator Magic visual PASS (textile fidelity imperfect); **STOP for Technical PM review** (no merge/deploy). |
| 2026-10-22 | **WEB-V4D+V4E production deploy SUCCESS** at `2cbc1ad0` (FE+BE+worker); Alembic `005`; backup `v4de-deploy-20261022T204254Z`; 0 deploy paid AI. Deploy record in draft PR #36. |
| 2026-10-22 | **WEB-V4E MERGED** PR #35 @ `2cbc1ad0` (includes SDK `max_retries=0` image-edit). |
| 2026-10-22 | **WEB-V4E SDK retry correction (draft PR #35):** image-edit uses `with_options(max_retries=0)`; chat/vision retries unchanged; offline tests assert one edit attempt. |
| 2026-10-22 | **WEB-V4E reconciled onto main after V4D merge:** PR #34 @ `3376827c` merged not deployed; PR #35 single-edit + sanitized logs; status doc conflicts resolved; **STOP for Technical PM final review.** |
| 2026-10-22 | **WEB-V4E PM corrections (draft PR #35):** single configured `images.edit` only (no mini fanout); sanitized provider log tokens; one-shot sketch decode; leak tests cover logs; first paid Magic technically OK / visually rejected. |
| 2026-10-22 | **WEB-V4D MERGED** PR #34 @ `3376827c` (not deployed). |
| 2026-10-22 | **WEB-V4D amendment:** legacy `female`/`male` restore original croquis geometry; new defaults `*-straight`; FE 278 tests; first paid Magic quality FAILED (tracked as WEB-V4E). |
| 2026-10-22 | **WEB-V4D Studio UX + model library (draft):** approved croquis replace built-ins; tabbed materials; focus canvas mode; unavailable placeholders removed; FE 272 tests; build/SW PASS; **no backend**. |
| 2026-10-22 | **Fill-autosave hotfix MERGED + backend deployed** PR #32 @ `c21fee6b` (FE still `d7e37b59`). |
| 2026-10-22 | **URGENT fill-autosave hotfix (draft):** production `d7e37b59`/Alembic `005` acceptance BLOCKED; fingerprint now includes fills; Keep-device path covered by API tests; no FE change; no paid Magic; **STOP for Technical PM review** (do not merge/deploy). |
| 2026-10-22 | **WEB-V4B+V4C production deploy** at `d7e37b59` / Alembic `005` (operator-authorized). Subsequent browser acceptance found fill-autosave defect. |
| 2026-10-22 | **WEB-V4C PM corrections (draft PR #30):** private `private_fabrics/` storage; account-scoped caches; fashion base-tile scale; header dim reject; Nginx fabrics allowlist doc (verified missing live; not applied); FE 266 / BE fabric 6/6; multi-scale + privacy demo. **STOP for final Technical PM review.** |
| 2026-10-22 | **WEB-V4C custom fabric upload (draft):** private `fabric_assets` + owner-auth image route; uploaded-fabric fills with scale; My Fabrics UI; Magic/export fail-closed; FE 262 tests; BE fabric suite 4/4. **STOP for Technical PM review.** No deploy / no Nginx / no paid Magic. |
| 2026-10-22 | **WEB-V4B MERGED** PR #29 @ `5a9440c0` (not deployed). |
| 2026-10-22 | **WEB-V4B final amendment (draft PR #29):** eyedropper `compositeFillAndInkLayers` (erase-over-fill samples fill); `checkPersistableFill` before editor state; focused + full FE tests/lint/build/SW. **STOP for Technical PM merge decision.** No Magic spend / no deploy. |
| 2026-10-22 | **WEB-V4B PM corrections (draft PR #29):** visible-ink fill barriers + erase/seam tests; composite eyedropper; fill/contour save limits without silent truncate; olive swatch fix; curved-dress acceptance PASS (255 tests). **STOP for Technical PM merge review.** No Magic spend / no deploy. |
| 2026-10-21 | **WEB-V4B fashion toolkit (draft):** functional fill/fabric/gradient/eyedropper; optional `fills[]` on draft/saved V1 schemas; shared Konva/PNG/Magic paint path; no paid Magic / no deploy. |
| 2026-10-21 | **WEB-V4A Magic production activation:** release `dc9e31aa`, worker + Nginx AI allowlist + Magic UI on; **0 paid generations**; operator deferred first browser Magic test until toolkit. Docs PR #28. |
| 2026-10-21 | **WEB-V4A Magic integration corrections (PR #27):** Nginx AI allowlist precedence; redact `image_base64` from job responses; See last result after refresh; fail closed on missing reference capture; overlapping Magic guarded. |
| 2026-10-21 | **WEB-V4A Magic → React:** reuse Unity polish + poll/recovery; `GET /ai/jobs/{id}/image` owner-auth; MagicLookPanel; merged + deployed at `dc9e31aa`. |
| 2026-10-21 | **Registration second-user browser acceptance PASS** (operator-confirmed). |
| 2026-10-21 | **Registration production activation PASS:** deploy `46747e85`, Alembic `004`, Nginx POST register, `REGISTRATION_ENABLED=true`, FE Create Account on. Access/AOP/neighbors OK. |
| 2026-10-20 | **Registration product polish:** distinct invite error copy; email-only `?email=` prefill (no invite token in URL); username charset aligned FE/BE; journey test (register→save→relogin→isolation); activation procedure `docs/deploy/REGISTRATION-ACTIVATION.md`. No production changes. |
| 2026-10-20 | **GitHub code merges:** PR #23 strict SlowAPI and PR #24 Access JWT merged to main; no VPS deploy, flags unchanged. PR #22 docs merge approved separately; Stage C and Stage D remain blocked. |
| 2026-10-20 | **PR #22 rebased** onto `main` `ef4c42c2` after PR #21 merge; Stage B 6/6 + expired PENDING preserved; Stage C still **BLOCKED**. |
| 2026-10-20 | **Stage C trust-boundary prep:** AOP dashboard confirm PENDING; N3 fail-closed chosen; invite parent 750/no symlink verified; JWT design doc added; Uvicorn proxy-headers peer rewrite documented; PR #23 SlowAPI tests expanded. Still **BLOCKED**. |
| 2026-10-20 | **Stage C security amendment:** custom AOP CA verified; Option B real_ip preferred; Access JWT gap documented; invite path → `/var/lib/fashionrise/invites/`; verdict **BLOCKED_PENDING_TRUST_BOUNDARY_VERIFICATION**. No prod changes. |
| 2026-10-20 | **Stage C WEB-V3B readiness (initial):** preflight PASS; migration smoke PASS; later amended after PM review (Option A rejected as primary). |
| 2026-10-20 | **Stage B operator acceptance 6/6 PASS** (valid Access). Expired Access session still pending. |
| 2026-10-20 | **Stage B PWA frontend deploy SUCCESS:** live root `/var/www/fashionrise/releases/8c6a391a`; permanent SW `a51964e6…`; backend/Alembic unchanged; registration still off. |
| 2026-10-20 | **Stage A PWA rollout preflight:** production verified at `85b6561b` + SW hotfix; `main=ceb10a4e`; staging build of gated SHA `c017fa68`; **BLOCKED** on draft PR #20 before Stage B. No production switch. |
| 2026-10-20 | **PWA Access final amendment (draft PR #16):** standard `npm run build` embeds SW Access check; WEB-V3A operator acceptance table corrected (desktop 5/5, tablet 4/4, offline, conflict detection). Later merged as `ceb10a4e`. |
| 2026-10-20 | **PWA Access permanent fix (draft PR #16):** rebased onto `main` `28449c41`; no HTML precache; `navigateFallback: null`; `check:sw` fail-closed; route smoke with SW controller. Stop for PM review. Not merged / not deployed. |
| 2026-10-20 | **WEB-V3B merged** to `main` as PR #19 (`28449c41`). Not deployed; registration remains off. |
| 2026-10-20 | **WEB-V3B final safety corrections (draft PR #19):** bound `run_migration_smoke.py` (Alembic cannot silently use `.env` prod); invite `--code-file` O_EXCL/no-symlink + revoke on delivery failure; rate-limit activation note for per-client login buckets. Later merged. |
| 2026-10-20 | **WEB-V3B security amendment (draft PR #19):** test-DB fail-closed; concurrent register IntegrityError→409; FOR UPDATE revoke; trusted rate-limit IP; Nginx POST-only proposal; secure `--code-file` invites; FE isolation/uncertain recovery. Stop for PM re-review. Not merged / not deployed. |
| 2026-10-20 | **WEB-V3A final recovery fix (draft PR #13):** removed clean-empty list preflight that blocked same-content createOnly retry after a lost create response. 170 frontend tests. Still draft / not deployed. |
| 2026-10-20 | **WEB-V3A safety amendment (draft PR #13):** empty-Studio reopen uses `createOnly`; Studio create/reconcile 409s on different content (no silent overwrite); uncertain reopen messaging corrected. Focused backend 15/15; amendment browser 16/16. Still draft / not deployed. |
| 2026-10-20 | **WEB-V3A (draft PR #13, not deployed):** Export PNG; Save as design (private `fashionrise.saved_design.v1` records, idempotent retries); My Designs library with previews; safe reopen into the single working draft through OCC. Later amended for empty-open race + uncertain messaging. |
| 2026-10-20 | **WEB-V2.3 merged** as PR #12 (`f8a5b222`). Operator real-tablet acceptance 6/6. Deploy log not supplied, so verify the live frontend revision at the next deploy. |
| 2026-10-20 | **WEB-V2.3 (draft PR #12, not deployed):** short-landscape fit (`100dvh`, safe areas, height-aware 3:4 paper, constrained grid rows, compact chrome); sidebar promo removed; Generate with AI pinned in Settings; desktop floating brush window removed (dock sheet kept on tablets). 87 tests pass. Production stays frontend `9db1fa86` / backend `6df327ba`. |
| 2026-10-19 | **WEB-V2.2 deployed:** PR #11 merged at `9db1fa86`, then a web-only deploy. Desktop 5/5, cross-device recovery, and two-tab conflict PASS. Tablet portrait usable; landscape limited by browser chrome. |
| 2026-10-19 | **WEB-V2.2 notice visibility (`e547ab3c`):** Magic, Back, and header Settings messages render once under the workspace title at every width, including when Settings is hidden. Draft PR #11. Not deployed. |
| 2026-10-19 | **WEB-V2.2 UI polish (draft, not deployed):** brand crops, library-card cleanup, honest Soon states, wired shortcuts, responsive spacing. Production stays `6df327ba` on fashionrise.app. |
| 2026-10-19 | **Protected production:** operator confirmed login, sketching, and Saved on fashionrise.app at `6df327ba`. |
| 2026-10-19 | **WEB-V2.1C queued-autosave guard (PR #9, merged):** conflict check runs inside the queued save, before any API call. |
| 2026-10-19 | **WEB-V2.1C conflict resolution (PR #9):** Keep-device rebase + OCC; Use-cloud durable IDB replace; autosave paused during conflict; mismatched reconcile is not Saved. Still draft. Next = PM review → protected tablet beta. |
| 2026-10-19 | **WEB-V2.1A data-loss prevention (PR #9):** authoritative snapshot saves; IndexedDB-on-edit + honest status; `expected_revision`/409 concurrency; create reconcile; custom uploads disabled (not private). Live Postgres tests. Still draft. Next = PM review. |
| 2026-10-19 | **WEB-V2.1 private-beta persistence (PR #9):** designs API draft autosave + IndexedDB recovery/conflicts; custom upload; model-switch confirm; brush overlay; Magic still off. Still draft. Next = PM review + live tablet acceptance. |
| 2026-10-19 | **WEB-V2 functional Studio integration (PR #9):** approved shell promoted to `/studio` with real drawing/tools/models; design-lab retained DEV-only; Magic disabled. Visual composition later approved for WEB-V2.1. |
| 2026-10-19 | **WEB-V1 design-lab reconstruction (PR #9):** DEV-only `/_design/studio` full mockup visual prototype; production `/studio` preserved. Features in lab are not production. Visual direction later approved for WEB-V2. |
| 2026-10-19 | **WEB-1 final visual/asset integration (PR #9):** `uiAssets` registry + manifest; glyph/model cleanup; male croquis display asset; Unsaved session label; fashionrise.app noted (no deploy). Pointer preserved. Still draft. Next = PM/operator visual review. |
| 2026-10-18 | **WEB-1 drawing + asset pass (PR #9):** operator confirmed login/Studio and preferred the web look over Unity; pointer-up bug fixed; pencil retuned; FashionRise card/tool glyphs added. Still draft. Next = operator drawing retest. |
| 2026-10-18 | **WEB-1 pre-operator hardening (PR #9):** real login validation; export eraser ink-only; Pointer Events-only canvas; custom MIME validation. Draft/not merged. No backend/Unity/AI/paid calls. Next = operator Windows browser/PWA review. |
| 2026-10-18 | **WEB-1 web/PWA pivot:** Active client = `web-ui/` (Login → Studio). Unity marked LEGACY; PR #8 superseded for product path. Backend preserved. No paid AI. |
| 2026-10-18 | Prior Unity VR1 visual/asset notes remain historical under draft PR #8; not the active delivery path. |
| 2026-10-17 | Unity VR1 TMP / LayoutGroup / visual-fidelity amendments (historical). |
| 2026-05-12 … | Earlier Unity/backend milestones — see git history / prior rows in superseded handoffs. |
