# Looma — Privacy & Data Protection Framework

**Version:** `2026-12-18`  
**Effective Date:** December 18, 2026  
**Primary Privacy Contact:** `prigidholdings@gmail.com`  
**Data Protection Lead / DPO:** `[TO BE COMPLETED BY OWNER]`  
**Ghana DPC Registration Number:** `[TO BE COMPLETED BY OWNER — NOT YET REGISTERED]`

> **Compliance Honesty Statement:** This framework establishes Looma's operational privacy controls and aligns with Ghana's Data Protection Act, 2012 (Act 843), the EU GDPR, UK GDPR, Nigeria NDPA 2023, South Africa POPIA, Kenya DPA 2019, and CCPA/CPRA principles where applicable. Looma does **not** claim certification, licensing, or prior supervisory-authority registration until independently completed and verified.

---

## 1. Personal Data Inventory & Processing Register

| Data Category | Exact Fields / Artifacts Verified in Codebase | Storage Location | Lawful Basis (Act 843 / GDPR) |
|---|---|---|---|
| **Account & Identity** | Firebase `uid`, email address, OAuth provider ID (Google/Apple), display name, `@handle`, role claims, birth year / age-eligibility flag | Firebase Auth, Firestore `users/{uid}` | Contract performance (Art. 6(1)(b)); Legal obligation (age verification, Art. 6(1)(c)) |
| **Consent & Legal Records** | Accepted policy version, accepted document list, acceptance timestamp, method (`signup`, `oauth`, `reacceptance`), policy history, cookie preference choices | Firestore `users/{uid}/private/legal`, browser `localStorage` | Legal obligation & accountability (Art. 6(1)(c), Art. 7(1)) |
| **Profile & Settings** | Bio, avatar URL, cover URL, optional location text, website link, privacy toggles, notification toggles, blocked/muted user IDs | Firestore `users/{uid}`, `users/{uid}/private/settings` | Contract performance (Art. 6(1)(b)); Consent where optional |
| **User-Generated Content** | Posts, captions, comments, likes, bookmarks, 24h stories, uploaded photos/videos, audio voice notes, link-preview metadata | Firestore (`posts`, `stories`, subcollections), Cloudflare R2 (`uploads/{uid}/*`) | Contract performance (Art. 6(1)(b)) |
| **Messaging & Communications** | 1:1 DM & group chat messages, media attachments, voice notes, typing/presence state, read receipts | Firestore (`chats`, `messages`, `presence/{uid}`), Cloudflare R2 | Contract performance (Art. 6(1)(b)) |
| **Real-Time Audio & Calls** | Transient WebRTC signaling metadata, Live Audio room participation state (host/speaker/listener), ephemeral audio streams via Cloudflare Calls SFU/TURN (**no native recording stored**) | Firestore (`podcastRooms`, `calls`), Cloudflare Calls transient relay | Contract performance (Art. 6(1)(b)) |
| **Notifications & Device Tokens** | Web Push subscriptions, Capacitor Android FCM/APNs device tokens, in-app notification records | Firestore `users/{uid}/pushTokens`, `users/{uid}/notifications` | Consent (OS/browser notification permission, Art. 6(1)(a)) & Contract |
| **Verification & Safety Records** | Verification request details & submitted `documentUrls`, safety reports (`reports`), appeals (`appeals`), DSAR records (`privacyRequests`), admin audit logs (`adminAuditLogs`) | Firestore, Cloudflare R2 | Consent (verification), Legitimate interest / Legal obligation (safety, fraud prevention, Art. 6(1)(c)/(f)) |
| **Technical, Security & Ad Metadata** | IP address (security logs / rate limiting), User-Agent, country code (`CF-IPCountry`), session ID for sponsored ad frequency capping **only when ad-measurement consent is granted** | Cloudflare Workers transient logs, `sessionStorage` (`looma_ad_session_id` gated by consent) | Legitimate interest (security/abuse prevention); **Explicit Opt-In Consent** for ad measurement (ePrivacy / PECR) |
| **Business & Marketplace Data** | Business profile metadata, team member roles, marketplace listings, SSO handoff to `looma-commerce-api`, payment transaction references (full card/MoMo credentials stay with payment processors) | Firestore `businessProfiles`, external `looma-commerce-api`, Stripe/Paystack/Flutterwave | Contract performance (Art. 6(1)(b)); Legal obligation (accounting/anti-fraud) |

---

## 2. Verified Subprocessor & Third-Party Service Register

Only services actually invoked in the repository are listed below:

| Subprocessor | Role in Looma | Data Shared | Transfer & Governance Note |
|---|---|---|---|
| **Google Firebase (Auth, Firestore, FCM)** | Authentication, primary database, push notifications | Account identity, social graph, UGC, messages, push tokens | Governed by Google Cloud/Firebase DPA; international transfers via SCCs where applicable |
| **Cloudflare (Workers, R2, Calls SFU/TURN)** | Edge API hosting, media storage (`uploads/{uid}/*`), WebRTC SFU & TURN relay | Request routing metadata, uploaded media, transient audio/video packets | Governed by Cloudflare DPA; global edge network |
| **Looma Ads Service (`looma-ads`)** | Sponsored feed card delivery & measurement | Contextual feed category, country code; `sessionId` and IP forwarding **only if user grants Ad Measurement consent** | First-party affiliated service; consent-gated in `src/worker.ts` |
| **Looma Commerce API (`looma-commerce-api`)** | Marketplace storefront SSO, order management, seller plans | Authenticated account SSO token, storefront & order metadata | Triggered only when user accesses Marketplace / Commerce |
| **Stripe, Paystack, Flutterwave** | Marketplace payment processing | Order amount, payer email/contact, payment references (card/MoMo details handled directly by processor) | PCI-DSS regulated processors; triggered only on checkout |
| **Google Maps Platform** | Optional location search/autocomplete & map display | Search query / map tiles when user opens location features | Triggered on user action |
| **GIPHY** | Optional GIF search in posts/comments/chat | GIF search query when user opens GIF picker | Triggered on user action |
| **YouTube (`youtube-nocookie.com`)** | Embedded videos shared by users | Playback request when user views/plays an embedded video | Privacy-enhanced embed domain used |

---

## 3. Data Retention & Deletion Schedule

| Record Class | Active Retention | Post-Deletion / Post-Expiry Handling |
|---|---|---|
| Account profile, settings, bookmarks, notifications, push tokens | Duration of active account | Cascade-deleted immediately when user invokes **Delete Account** (`useSocialStore.deleteAccount()`) |
| User-authored posts, stories & Cloudflare R2 media (`uploads/{uid}/*`) | Active until deleted (Stories expire from feed at 24h) | Deleted during account deletion cascade + `DELETE /api/storage/purge-user` R2 object purge |
| Direct & group messages sent to other participants | Active until deleted by user or chat cleanup | User's account is removed; copies residing inside other users' conversation threads may remain anonymized or pending participant deletion unless erased on verified legal/DSAR grounds |
| Verification identity documents (`documentUrls`) | Only as long as needed to complete verification review | Scheduled for deletion within 30 days after final approval/rejection decision |
| Policy acceptance history (`users/{uid}/private/legal`) & DSAR records (`privacyRequests`) | Active account + up to 3 years for legal accountability where required | Retained minimally for statutory defense/audit obligations where permitted by law, otherwise purged |
| Safety reports, ban records & `adminAuditLogs` | Up to 2–5 years (or longer if subject to active legal hold / CSAM preservation) | Restricted to authorized admins; preserved strictly for repeat-abuse prevention, child safety, and legal compliance |
| Ephemeral Live Audio & WebRTC media streams | Real-time only (0 seconds storage) | Never recorded or persisted by Looma |

---

## 4. Consent Management Architecture

1. **Registration Consent:** Separate, unbundled checkboxes for (a) Terms of Service, Acceptable Use & Community Standards and (b) Privacy Policy & Cookie Policy, paired with a mandatory Date of Birth age gate (`>= 13` globally; regional parental notice for ages 13–15).
2. **Versioned Policy Re-Acceptance:** Every acceptance stores `version`, `acceptedAtMs`, `acceptedDocs`, and `method` in `users/{uid}/private/legal`. Advancing `TERMS_VERSION` triggers `PolicyReacceptanceModal` on next authenticated session.
3. **Cookie & Ad Measurement Consent:** Managed via `CookieConsentBanner` and `src/utils/cookieConsentLogic.ts`. Strictly necessary auth/security storage is always active; Functional Preferences and Sponsored Ad Measurement default to **off** until opted in. Declining Ad Measurement suppresses `looma_ad_session_id`, sends `consent=0` to `/api/feed/ad`, prevents IP forwarding to `looma-ads`, and disables ad tracking beacons.
4. **Withdrawal:** Users can change cookie/ad consent anytime from the Legal Center footer or **Settings -> Privacy & Data Rights**.

---

## 5. Data Subject Rights (DSAR) Workflow

Authenticated users can submit requests directly in **Settings -> Privacy & Data Rights** (stored in Firestore `privacyRequests`) or via email to `prigidholdings@gmail.com`:
- **Access & Portability:** Instant self-service **Download My Data (JSON)** export + formal access request ticket.
- **Correction:** Direct profile editing + formal rectification ticket for non-editable records.
- **Deletion / Erasure:** Self-service **Delete Account** cascade + public web deletion guide at `/legal/data-retention` + formal erasure ticket.
- **Objection & Restriction:** Toggle Ad Measurement off immediately + submit formal objection/restriction request.
- **Response Timelines:** Acknowledge within 7 calendar days; fulfill within **30 calendar days** (extendable only where permitted by law with written notice to the requester).

---

## 6. Data Breach Response Runbook

| Phase | Target Window | Mandatory Actions |
|---|---|---|
| **1. Detection & Containment** | 0–4 hours | Isolate compromised credentials/Worker routes/Firestore rules; revoke affected sessions & tokens; preserve forensic logs without altering evidence |
| **2. Triage & Risk Assessment** | 4–24 hours | Identify affected data categories, user count, jurisdictions (Ghana, EEA, UK, US, etc.), and likelihood/severity of harm to individuals |
| **3. Regulatory Notification** | **<= 72 hours** (GDPR/UK GDPR Art. 33; ASAP under Ghana Act 843 § 31) | Notify Ghana Data Protection Commission (and Ghana CSA if cybersecurity incident under Act 1038), EU Lead Supervisory Authority / UK ICO, and other applicable regulators when risk thresholds are met |
| **4. User Notification** | Without undue delay (when high risk or required by Act 843 § 31 / GDPR Art. 34) | Send plain-language notice explaining what happened, data involved, containment steps taken, protective steps users should take, and privacy contact details |
| **5. Post-Incident Remediation** | 7–30 days | Root-cause fix, security regression tests, update incident register (`adminAuditLogs`), and brief leadership/counsel |
