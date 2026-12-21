# Looma — Legal Audit, Jurisdictional Research & Compliance Gap Assessment

**Audit Date:** December 18, 2026  
**Repository Audited:** Looma Social Platform (`src/`, `admin/`, `landingpage/`, `commerce/`, `android/`, `firestore.rules`, `src/worker.ts`)  
**Policy Bundle Version:** `2026-12-18`

---

## 1. Executive Summary of Repository Audit

This audit inspected Looma's actual source code, Firestore security rules, Cloudflare Worker backend (`src/worker.ts`), Admin Console (`admin/`), Landing Page (`landingpage/`), Commerce module (`commerce/`), and Capacitor Android configuration (`android/`). No unbuilt feature is assumed to exist.

### 1.1 Verified Implemented Features
| Domain | Verified Functionality | Primary Code Locations |
|---|---|---|
| **Authentication & Accounts** | Email/password sign-up & login, Google OAuth, Apple OAuth via Firebase Auth; password reset; role claims (`user`, `moderator`, `admin`, `super_admin`) | `src/components/AuthView.tsx`, `src/services/firebase.ts`, `firestore.rules` |
| **Personal Profiles & Social Graph** | Display name, `@handle`, bio, avatar, cover photo, location text, website link, birthday/age eligibility, public/private account visibility, followers/following, follow requests, blocking, muting | `src/hooks/useSocialStore.ts`, `src/components/ProfileView.tsx`, `src/components/ProfileSettingsView.tsx` |
| **Posts, Comments, Reactions & Bookmarks** | Text posts, multi-image/video uploads to Cloudflare R2, YouTube privacy-enhanced embeds (`youtube-nocookie.com`), GIPHY GIF attachments, server-side link previews, location tags, likes/reactions, threaded comments & replies, bookmarks, share links | `src/components/PostCard.tsx`, `src/components/CreatePostModal.tsx`, `src/worker.ts` |
| **24-Hour Stories** | Ephemeral photo/video stories with viewer tracking and expiry metadata | `src/components/StoriesBar.tsx`, `src/hooks/useSocialStore.ts` |
| **Direct & Group Messaging** | 1:1 DMs, group conversations, image/video/file attachments, voice notes, typing indicators, read receipts, message deletion, chat muting/blocking | `src/components/ChatView.tsx`, `src/hooks/useSocialStore.ts` |
| **Voice & Video Calls (WebRTC)** | 1:1 and group real-time calls using Cloudflare Calls SFU + TURN credentials issued via authenticated Worker routes | `src/services/webrtc.ts`, `src/worker.ts` |
| **Looma Live Audio Podcast Rooms** | Public and private (invite-code) live audio rooms; Host, Speaker, Listener roles; stage requests, host invites, mute/remove speaker, emoji reactions, background Android foreground service (`RECORD_AUDIO` permission) and mini-player. **No native recording or transcript storage is implemented.** | `src/components/PodcastRoomModal.tsx`, `src/services/podcastAudio.ts`, `android/` |
| **Notifications** | In-app notifications plus Web Push and Capacitor FCM/APNs push token storage (`users/{uid}/pushTokens`) | `src/hooks/useSocialStore.ts`, `src/worker.ts` |
| **Trust, Safety & Admin Moderation** | User reporting (`reports`), user blocking/muting, account status (`active`, `restricted`, `suspended`, `banned`), user appeals (`appeals`), account verification requests (`verificationRequests` with `documentUrls`), Admin Console (`admin/`) with audit logging (`adminAuditLogs`) | `admin/AdminApp.tsx`, `admin/adminLogic.ts`, `firestore.rules` |
| **Business Profiles & Marketplace** | Business profiles (`businessProfiles`) with team RBAC (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`), business messaging, Marketplace catalog & storefront integration via `looma-commerce-api` SSO (`commerce/`) supporting Stripe, Paystack, Flutterwave, Looma Pay, and Cash on Delivery | `src/components/BusinessProfileView.tsx`, `src/components/MarketplaceView.tsx`, `commerce/`, `src/worker.ts` |
| **Sponsored Ads Delivery** | Feed sponsored cards served via `/api/feed/ad` proxying external `looma-ads` service; impression/click events via `/api/feed/ad/event`; sponsored labeling & disclosure | `src/services/ads.ts`, `src/components/SponsoredFeedCard.tsx`, `src/worker.ts` |

### 1.2 Features Confirmed NOT Implemented (Excluded from False Claims)
- **No self-serve Looma Ads Manager or advertiser billing portal** in this repository (ads inventory and billing are handled externally by `looma-ads`).
- **No paid social-side Business Profile subscriptions** in this repository (only Commerce storefront plan tiers exist in `commerce/`).
- **No native Live Audio room recording, archiving, or speech-to-text transcription.**
- **No generative AI / LLM moderation, chatbot, or automated profile scoring** (`@google/genai` is not invoked in runtime code).
- **No third-party behavioral analytics SDKs** (no Google Analytics, Meta Pixel, Mixpanel, PostHog, or Sentry installed).

---

## 2. Compliance Gaps Identified During Audit & Remediation Status

| # | Gap Identified in Pre-Audit Codebase | Legal / Regulatory Risk | Remediation Implemented |
|---|---|---|---|
| 1 | Only 3 minimal legal documents existed (`terms`, `privacy`, `guidelines`) | Fails disclosure mandates under Ghana Act 843, GDPR Arts. 13–14, UK OSA, DSA, ePrivacy, Google Play & Apple App Store guidelines | Authored complete 22-document legal suite in `src/legal/` + 4 governance manuals in `docs/legal/` and built public **Legal & Trust Center** |
| 2 | `src/worker.ts` hardcoded `consentGranted: true` and forwarded `CF-Connecting-IP` + `sessionId` to `looma-ads` without user consent | Direct breach of EU ePrivacy Directive Art. 5(3), UK PECR, GDPR Art. 6(1)(a), and Ghana Act 843 consent principles | Built `CookieConsentBanner` & `cookieConsentLogic.ts`; wired explicit `consent` flag through `src/services/ads.ts` -> `src/worker.ts`; when declined, suppresses `sessionId`, omits client IP headers, and skips ad event tracking |
| 3 | `AuthView.tsx` had no Date of Birth / age gate and bundled Terms + Privacy into a single checkbox | Violates COPPA (under-13 bar), GDPR Art. 8 / UK GDPR (digital age of consent), Ghana Children's Act / Cybersecurity Act child protection, and GDPR Art. 7 unbundled consent | Added `validateAgeEligibility()` (13+ global gate, 13–15 regional notice), unbundled Terms/Guidelines and Privacy/Cookies checkboxes, and persisted versioned acceptance history |
| 4 | No mechanism to detect policy version updates or capture re-acceptance from returning users | Contract enforceability and GDPR accountability gaps when terms materially change | Built `PolicyReacceptanceModal` + `users/{uid}/private/legal` versioned consent history |
| 5 | `deleteAccount()` in `useSocialStore.ts` left behind user `posts`, `stories`, `bookmarks`, `notifications`, `pushTokens`, and Cloudflare R2 media (`uploads/{uid}/*`) | Violates GDPR Art. 17 right to erasure, Ghana Act 843 deletion obligations, and Google Play / Apple App Store account deletion requirements | Added authenticated `DELETE /api/storage/purge-user` R2 purge route and hardened `deleteAccount()` to cascade across owned Firestore subcollections/content and R2 media |
| 6 | No in-app DSAR workflow, self-service data export, or account standing/policy history view | Fails GDPR Arts. 15–21, CCPA/CPRA, Ghana Act 843 data subject access/correction rights | Created `PrivacyDataRightsScreen.tsx` (JSON data export, DSAR submission & status tracker, Policy History, Account Standing & Appeals, Cookie preferences) + Firestore `privacyRequests` collection & Admin DSAR queue |
| 7 | `reports` schema lacked `podcastRoom`, `businessProfile`, `ad` targets and critical safety categories (CSAM, hate speech, threats, self-harm, fraud, doxxing, trademark, manipulated media); `adminConfig.rulesText` capped at 5,000 chars | Prevents statutory reporting of Live Audio abuse, ads, and CSAM; blocks storing full policies in Admin Console | Expanded `ReportTargetType`, all 16 `ReportCategory` values (with CSAM auto-flagged `critical`), Live Audio "Report room" action, DSA Art. 26 ad transparency modal, Admin Moderation Handbook, and raised `adminConfig.rulesText` limit to 40,000 chars |

---

## 3. Multi-Jurisdictional Legal & Regulatory Research Matrix

Looma distinguishes strictly between **Mandatory Legal Obligations** (when a law's territorial scope applies), **Recommended Industry Practices**, and **Voluntary Platform Standards**. One country's law does **not** automatically apply globally.

| Jurisdiction | Authoritative Statutes / Frameworks | Scope & Applicability | Classification | Key Operational Impact on Looma |
|---|---|---|---|---|
| **Republic of Ghana** | **Data Protection Act, 2012 (Act 843)** (enacted 2012); **Cybersecurity Act, 2020 (Act 1038)** (enacted Dec 2020); **Electronic Transactions Act, 2008 (Act 772)**; **Copyright Act, 2005 (Act 690)**; **Trademarks Act, 2004 (Act 664)**; **Consumer Protection principles / Electronic Communications Act, 2008 (Act 775)** | Applies to processing established in Ghana or targeting Ghanaian data subjects / operating in Ghana | **Mandatory** (where established/operating in Ghana) | Register as Data Controller with Ghana DPC (Act 843 § 46 — pending owner action); apply 8 data protection principles; provide breach notification to DPC & data subjects (§ 31); enforce strict child online safety & CSAM prohibition under Act 1038 §§ 62–67; respect copyright notice/takedown under Act 690 |
| **European Union** | **GDPR (Regulation (EU) 2016/679)** (effective May 2018); **ePrivacy Directive (2002/58/EC)**; **Digital Services Act (Regulation (EU) 2022/2065)** (full application Feb 2024); **DSM Copyright Directive (2019/790)**; **Unfair Commercial Practices Directive (2005/29/EC)** | Applies when offering services to or monitoring behavior of individuals located in the EEA | **Mandatory** (for EEA users) | Prior opt-in consent for non-essential cookies/ad session tracking (ePrivacy Art. 5(3)); lawful basis & Art. 15–22 rights; DSA Art. 16 notice-and-action, Art. 17 Statement of Reasons, Art. 20 internal complaint/appeal handling, Art. 26 real-time ad transparency; digital age of consent 13–16 per Member State (GDPR Art. 8) |
| **United Kingdom** | **UK GDPR & Data Protection Act 2018** (amended by **Data (Use and Access) Act 2025**); **PECR 2003**; **Online Safety Act 2023** (Ofcom codes phased 2024–2026); **UK CAP Code (ASA)** | Applies when offering services to UK users or maintaining a significant UK user base | **Mandatory** (for UK users) | Illegal content & children's safety risk assessments, rapid CSAM/priority illegal content removal, accessible reporting & appeals (OSA 2023); prior consent for non-essential ad/cookie storage (PECR); transparent sponsored labeling (ASA CAP Code) |
| **United States** | **COPPA (15 U.S.C. § 6501 et seq., 16 C.F.R. Part 312)** (FTC amended rule 2025); **DMCA (17 U.S.C. § 512)**; **47 U.S.C. § 230**; **REPORT Act / 18 U.S.C. § 2258A** (CSAM reporting to NCMEC); **FTC Act § 5 & Endorsement Guides (16 C.F.R. Part 255)**; **CCPA/CPRA (Cal. Civ. Code § 1798.100 et seq.)** | Federal laws apply to US operations/users; CCPA/CPRA applies only if statutory revenue/data thresholds are met | **Mandatory** (federal CSAM/COPPA/FTC for US users); **Conditional** (CCPA thresholds; DMCA safe harbor requires registered agent) | Strict under-13 bar (COPPA); mandatory CSAM reporting to NCMEC for US ESPs; truthful sponsored-content disclosures (FTC); DMCA safe harbor NOT claimed until US Copyright Office agent registration is completed |
| **Other African Markets** | **Nigeria Data Protection Act 2023 (NDPA)**; **South Africa POPIA (Act 4 of 2013)**; **Kenya Data Protection Act 2019** | Applies when targeting or processing personal data of residents in Nigeria, South Africa, or Kenya | **Mandatory** (where in territorial scope) | Lawful basis, transparent privacy notices, cross-border transfer safeguards, data subject access/correction/erasure rights, and breach notification obligations |
| **App Store Platform Rules** | **Google Play Developer Program Policies** (User Data, Account Deletion Web Resource, Child Safety Standards effective 2024–2025); **Apple App Store Review Guidelines** (§§ 1.2 UGC, 5.1.1(v) Account Deletion, 5.1.2 ATT) | Contractual requirement for Android (Capacitor) & iOS app distribution | **Mandatory** (contractual for store listing) | In-app + public web account deletion instructions (`/legal/data-retention`), published Child Safety Standards (`/legal/child-safety`), in-app UGC reporting/blocking, and accurate Data Safety declarations |
| **Voluntary & Best-Practice Standards** | **Santa Clara Principles 2.0** (moderation transparency); **ISO/IEC 29147** (vulnerability disclosure); **OWASP ASVS** | Adopted voluntarily globally | **Recommended / Voluntary** | Clear user explanations on moderation actions, structured appeals, coordinated security disclosure channel, periodic transparency reporting |

---

## 4. Feature-to-Policy Coverage Mapping

| Looma Feature | Governing Policies |
|---|---|
| Registration, Login, OAuth, Age Verification | Terms of Service, Account Registration & Eligibility Policy, Child Safety Policy, Privacy Policy |
| Personal Profiles, Followers, Verification | Terms of Service, Online Safety & Social Features Policy, Impersonation rules (Community Standards), Privacy Policy |
| Posts, Comments, Reactions, Stories, Uploads | User-Generated Content Policy, Community Standards (16 categories), Copyright & Trademark Policies, Content Moderation Policy |
| Direct Messages, Group Chats, Voice/Video Calls | Online Safety & Social Features Policy, Privacy Policy, Acceptable Use Policy, Law Enforcement Policy |
| Live Audio Podcast Rooms (Public & Private) | Online Safety & Social Features Policy (Live Audio Governance), Community Standards, Child Safety Policy, Privacy Policy |
| Reporting, Blocking, Muting, Appeals, Account Standing | Content Moderation Policy, Account Suspension & Termination Policy, Appeals & Dispute Resolution Policy, Platform Transparency Policy |
| Business Profiles, Team RBAC, Marketplace Checkout | Business Accounts & Marketplace Policy, Terms of Service, Trademark Policy, Privacy Policy |
| Sponsored Feed Ads & Cookie Storage | Advertising & Sponsored Content Policy, Cookie & Local Storage Policy, Privacy Policy |
| Data Export, DSAR Requests, Account Deletion | Privacy Policy, Data Subject Rights Policy, Data Retention & Deletion Policy |
