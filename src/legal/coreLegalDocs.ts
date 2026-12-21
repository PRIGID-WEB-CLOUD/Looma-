import {
  LEGAL_ADDRESS_PLACEHOLDER,
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_OPERATOR_PLACEHOLDER,
  TERMS_VERSION,
  type LegalDocumentContent,
} from './legalTypes';

export const CORE_LEGAL_DOCS: Record<
  'terms' | 'privacy' | 'cookies' | 'acceptable-use' | 'ugc' | 'eligibility',
  LegalDocumentContent
> = {
  terms: {
    id: 'terms',
    category: 'core',
    path: '/terms',
    title: 'Terms of Service',
    shortTitle: 'Terms',
    summary:
      'The legally binding agreement governing your access to and use of Looma web, PWA, and mobile applications, including social feeds, messaging, calls, Live Audio rooms, Business Profiles, and Marketplace integrations.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    jurisdictionNote:
      'Applies globally subject to mandatory local consumer and data protection laws in your country of residence (including Ghana, the EEA, the UK, and the United States).',
    sections: [
      {
        id: 'scope-operator',
        number: '01',
        title: 'Acceptance of Terms & Eligibility',
        paragraphs: [
          `These Terms of Service ("Terms") form a legally binding contract between you ("you" or "User") and ${LEGAL_OPERATOR_PLACEHOLDER} ("Looma", "we", "us", or "our"), with registered address at ${LEGAL_ADDRESS_PLACEHOLDER} and primary legal contact ${LEGAL_CONTACT_EMAIL}.`,
          'These Terms govern your access to and use of Looma across the web application, Progressive Web App (PWA), Capacitor Android and iOS applications, public landing pages, and connected APIs (collectively, the "Platform").',
          'By creating an account, clicking to accept these Terms, or using any part of the Platform, you agree to be bound by these Terms and all incorporated policies, including our Privacy Policy, Cookie Policy, Community Standards, Acceptable Use Policy, User-Generated Content Policy, and—where you use commercial features—our Business Accounts & Marketplace Policy and Advertising Policy.',
        ],
      },
      {
        id: 'eligibility-accounts',
        number: '02',
        title: 'Eligibility, Registration & Account Security',
        paragraphs: [
          'You must be at least 13 years old to create a Looma account, or older where your local law sets a higher minimum age for digital consent without verifiable parental authorization (for example, up to age 16 in certain EU Member States). Additional rules are detailed in our Account Registration & Eligibility Policy.',
          'Email verification is required before publishing posts, commenting, sending messages, uploading media, starting or speaking in Live Audio rooms, or operating a Business Profile. You may authenticate via Email & Password, Google Sign-In, or Sign in with Apple.',
        ],
        bullets: [
          'Provide accurate, truthful registration information and keep your credentials confidential.',
          'Do not share, sell, lease, or transfer your account or handle without authorization.',
          'Do not create a new account to evade an active restriction, suspension, or permanent termination.',
          `Notify ${LEGAL_CONTACT_EMAIL} promptly if you suspect unauthorized access to your account.`,
        ],
      },
      {
        id: 'social-features',
        number: '03',
        title: 'Platform Features & Communications',
        paragraphs: [
          'Looma provides personal and business profiles, multimedia posts, 24-hour expiring Stories, comments and replies, reactions, bookmarks, follower networks, 1-on-1 direct messages, group chats, voice notes, 1-on-1 and group WebRTC audio/video calls, Live Audio podcast rooms (public and invite-code private), and Marketplace discovery.',
          'Direct messages, group conversations, and business inquiries are transmitted over encrypted transport (TLS) and stored in access-controlled Cloud Firestore collections; they are not currently end-to-end encrypted. Live calls and Live Audio rooms transmit ephemeral media streams through Cloudflare Calls SFU and TURN infrastructure and are not natively recorded by Looma.',
        ],
      },
      {
        id: 'user-content-license',
        number: '04',
        title: 'User Content Ownership & Platform License',
        paragraphs: [
          'You retain ownership of all intellectual property rights in the photos, videos, audio clips, text, stories, comments, and other content you submit or share on Looma ("User Content").',
          'To operate, secure, and deliver the Platform, you grant Looma a worldwide, non-exclusive, royalty-free, transferable, sublicensable, revocable license to host, store, cache, compress, transcode, reproduce, adapt (strictly for technical formatting and display), publish, and transmit your User Content solely in accordance with your chosen privacy settings and Platform functionality.',
          'This license ends when you delete the specific content or delete your account, subject to: (a) reasonable technical propagation and backup retention cycles, (b) content previously shared with or retained inside other users’ conversations, and (c) preservation required by law or active safety/legal investigations.',
        ],
      },
      {
        id: 'business-commerce-ads',
        number: '05',
        title: 'Business Profiles, Marketplace & Sponsored Advertising',
        paragraphs: [
          'Eligible users may create Business Profiles with role-based team access (Owner, Admin, Editor, Viewer), customer messaging tools, and connected Marketplace storefronts powered by the Looma Commerce backend. Purchases in the Marketplace are transactions directly between buyers and independent sellers; online payments are processed by merchant-configured third-party processors (Stripe, Paystack, Flutterwave, or Looma Pay) or Cash on Delivery.',
          'Looma may display clearly labeled "Sponsored" advertisements in feeds, Stories, and media reels served through the external Looma Ads service. You can hide or report any advertisement and manage non-essential ad measurement preferences through our Cookie & Privacy Preferences controls.',
        ],
      },
      {
        id: 'moderation-enforcement',
        number: '06',
        title: 'Content Moderation, Enforcement & Appeals',
        paragraphs: [
          'We enforce our Community Standards, Acceptable Use Policy, and applicable law through human moderation reviews and technical abuse controls (such as rate limiting and file signature validation). We may issue warnings, remove or restrict content, restrict account capabilities, temporarily suspend, or permanently terminate accounts that violate these Terms or create safety or legal risks.',
          'Where required by applicable law (including Regulation (EU) 2022/2065 — the Digital Services Act) or our Appeals Policy, we provide affected users with a clear explanation of the moderation action and a free internal appeal mechanism.',
        ],
      },
      {
        id: 'disclaimers-liability',
        number: '07',
        title: 'Disclaimers & Limitation of Liability',
        paragraphs: [
          'To the maximum extent permitted by applicable law, the Platform is provided on an "AS IS" and "AS AVAILABLE" basis without warranties of any kind, whether express, implied, or statutory, including implied warranties of merchantability, fitness for a particular purpose, and non-infringement.',
          'Nothing in these Terms excludes or limits liability that cannot lawfully be excluded or limited under applicable consumer protection law (including liability for death or personal injury caused by negligence, fraud, or statutory consumer rights in Ghana, the EU, the UK, or your local jurisdiction).',
          'Subject to the preceding sentence, Looma is not liable for indirect, incidental, special, consequential, or punitive damages, or for loss of profits, data, or goodwill arising from your use of the Platform or third-party Marketplace sellers or external websites.',
        ],
      },
      {
        id: 'governing-law-changes',
        number: '08',
        title: 'Updates to Terms, Governing Law & Contact',
        paragraphs: [
          'We may update these Terms to reflect new features, security improvements, or legal requirements. When we make material updates, we update the version date, notify signed-in users, and prompt re-acceptance where required before continued use.',
          'Subject to mandatory local consumer and data protection laws that apply in your country of residence, these Terms are governed by the laws of the Republic of Ghana [TO BE CONFIRMED BY OPERATOR LEGAL COUNSEL], without regard to conflict-of-laws principles.',
          `Legal notices and questions regarding these Terms may be sent to ${LEGAL_CONTACT_EMAIL}.`,
        ],
      },
    ],
  },

  privacy: {
    id: 'privacy',
    category: 'privacy-rights',
    path: '/privacy',
    title: 'Privacy Policy',
    shortTitle: 'Privacy',
    summary:
      'Transparent disclosure of what personal data Looma collects, why we process it, which third-party subprocessors handle it, how long we retain it, and how you exercise your privacy rights worldwide.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    jurisdictionNote:
      'Structured to align with Ghana Data Protection Act, 2012 (Act 843), EU GDPR, UK GDPR, Nigeria NDPA 2023, South Africa POPIA, Kenya DPA 2019, and US state privacy principles. Looma does not claim formal regulatory certification or DPC registration until independently completed and verified.',
    sections: [
      {
        id: 'controller-scope',
        number: '01',
        title: 'Data Controller & Scope',
        paragraphs: [
          `This Privacy Policy explains how ${LEGAL_OPERATOR_PLACEHOLDER} ("Looma", "we", "us") collects, uses, stores, discloses, and protects personal data when you use the Looma web app, PWA, mobile apps (Android/iOS), landing pages, and connected services. Privacy inquiries and Data Subject Requests may be directed to ${LEGAL_CONTACT_EMAIL} or submitted in-app under Profile Settings > Privacy & Data Rights.`,
          'Important notice regarding regulatory status: Looma is building toward full compliance with applicable frameworks including Ghana’s Data Protection Act, 2012 (Act 843) and international laws where applicable. We do not claim to hold third-party certifications, licenses, or completed regulatory registrations unless expressly stated and independently verified.',
        ],
      },
      {
        id: 'categories-collected',
        number: '02',
        title: 'Personal Data We Collect',
        paragraphs: [
          'We collect only personal data connected to features actually implemented on Looma:',
        ],
        bullets: [
          'Account & Authentication Information: Firebase UID, email address, email verification status, OAuth provider identifiers (Google or Apple), authentication method, age eligibility attestation (birth year / 13+ check), and versioned policy acceptance timestamps.',
          'Public Profile & Business Information: Display name, handle, bio, city/studio location, topic interests, avatar/cover imagery, Business Profile details, team roles, and verification request submissions (reason, reference links, and uploaded identity/business verification documents).',
          'User Content & Communications: Posts, captions, hashtags, 24-hour Stories, comments, likes, bookmarks, follower relationships, 1-on-1 and group chat messages, business chat messages, voice notes, uploaded photos/videos/audio files, and Live Audio room participation metadata (not natively recorded).',
          'Device, Technical & Security Logs: IP address (used for abuse/rate-limiting and, only with your consent where required, ad delivery), edge-derived country code (via Cloudflare request metadata), User-Agent, device category, push notification tokens (FCM/APNs), and online presence timestamps.',
          'Optional Location Information: Coarse or precise device geolocation ONLY when you explicitly grant browser or OS location permissions for Marketplace map and location features.',
          'Marketplace & Commerce Records: Shipping/billing contact details, order summaries, and transaction references synced with Looma Commerce and merchant payment processors (Stripe, Paystack, Flutterwave, Looma Pay). Looma does not store raw payment card numbers.',
          'Safety, Moderation & Support Records: Content reports, appeals, moderation actions, bug reports, and Studio Access Inquiries.',
        ],
      },
      {
        id: 'pii-isolation-use',
        number: '03',
        title: 'How We Use Data & Lawful Bases',
        paragraphs: [
          'Looma separates public profiles from sensitive account records: your email address, notification settings, privacy controls, and legal consent history are stored in owner-only private Firestore subcollections inaccessible to other users.',
          'Depending on your jurisdiction (including Ghana Act 843, EU/UK GDPR Art. 6, Nigeria NDPA, POPIA, and Kenya DPA), we process personal data under the following lawful bases:',
        ],
        bullets: [
          'Contract Performance: Creating and authenticating your account, hosting and delivering your posts, stories, chats, calls, Live Audio rooms, Business Profiles, and Marketplace orders.',
          'Legitimate Interests: Protecting platform security, enforcing rate limits and abuse controls, preventing fraud/spam, moderating illegal content, and maintaining service reliability (balanced against your rights).',
          'Consent: Sending push notifications, accessing device camera/microphone/location, storing non-essential cookies/local storage, and performing Sponsored Ad measurement or session-scoped ad frequency capping.',
          'Legal Obligation: Responding to valid law enforcement orders, fulfilling statutory child safety reporting obligations, retaining financial/tax commerce records where required, and honoring Data Subject Rights.',
        ],
      },
      {
        id: 'third-party-processors',
        number: '04',
        title: 'Data Sharing & Verified Third-Party Subprocessors',
        paragraphs: [
          'We do not sell your personal information for monetary consideration. We share data only with vetted infrastructure and service providers strictly needed to operate Looma:',
        ],
        bullets: [
          'Google LLC / Firebase: Authentication, Cloud Firestore database, Firebase Cloud Messaging (FCM), Google Maps Platform (when map features load), and Google Fonts.',
          'Cloudflare, Inc.: Edge application hosting (Workers), media and document object storage (R2), WebRTC Live Audio & Calling infrastructure (Cloudflare Calls SFU & TURN), and network security.',
          'Apple Inc.: Sign in with Apple authentication and Apple Push Notification service (APNs) on iOS.',
          'Neon / Looma Commerce (`looma-commerce-api`): Relational PostgreSQL storage for Marketplace stores, products, and buyer/seller orders.',
          'Payment Processors (Marketplace Checkout): Stripe, Paystack, Flutterwave, and Looma Pay (`looma-pay`), selected per merchant.',
          'Looma Ads (`looma-ads`): Serves Sponsored Feed, Story, and Reel placements. Non-essential ad session tracking and viewability/click measurement respect your Cookie & Privacy Preferences.',
          'External Media & Embeds: GIPHY (when you search or view GIFs), YouTube privacy-enhanced embeds (`youtube-nocookie.com`), and external web servers queried server-side when generating post link previews.',
          'Analytics: Looma does NOT currently embed third-party behavioral analytics trackers such as Google Analytics, Meta Pixel, Mixpanel, or PostHog.',
        ],
      },
      {
        id: 'international-transfers',
        number: '05',
        title: 'International Data Transfers',
        paragraphs: [
          'Because Looma operates globally using cloud infrastructure provided by Cloudflare, Google/Firebase, and Neon, your personal data may be processed in jurisdictions outside your country of residence, including the United States, the European Union, and global edge locations.',
          'Where personal data is transferred across borders from Ghana, the EEA, the UK, Nigeria, South Africa, or Kenya, we rely on appropriate transfer mechanisms and contractual safeguards (such as Standard Contractual Clauses offered by our cloud subprocessors, encryption in transit, and strict access minimization).',
        ],
      },
      {
        id: 'security-breach',
        number: '06',
        title: 'Data Security & Breach Response',
        paragraphs: [
          'We implement technical and organizational safeguards including TLS encryption in transit, cryptographic JWT token verification, Firestore zero-trust security rules with PII isolation, server-side file-signature sniffing for R2 uploads, HMAC-signed upload/SSO/ad tokens, and role-based admin audit logging.',
          'If we discover a personal data breach likely to affect your rights and freedoms, we will investigate immediately, contain the incident, and notify affected users and competent regulators—including Ghana’s Data Protection Commission ("as soon as reasonably practicable" under Act 843) and EU/UK supervisory authorities (within 72 hours where GDPR/UK GDPR applies)—in accordance with applicable law.',
        ],
      },
      {
        id: 'retention-rights-complaints',
        number: '07',
        title: 'Retention, Your Rights & Privacy Complaints',
        paragraphs: [
          'We retain personal data only for as long as necessary to provide Looma, resolve disputes, enforce safety, and meet legal obligations. Full schedules and account deletion mechanics are detailed in our Data Retention & Deletion Policy.',
          'You may access, export (JSON download), correct, delete your account, withdraw consent, or object to direct marketing/ad measurement at any time through Profile Settings > Privacy & Data Rights or by emailing ' +
            LEGAL_CONTACT_EMAIL +
            '. See our Data Subject Rights Policy for full regional procedures.',
          'If you have an unresolved privacy concern, you have the right to lodge a complaint with your local data protection authority, such as Ghana’s Data Protection Commission (dpc.gov.gh), your EU Supervisory Authority, or the UK Information Commissioner’s Office (ico.org.uk).',
        ],
      },
    ],
  },

  cookies: {
    id: 'cookies',
    category: 'privacy-rights',
    path: '/cookies',
    title: 'Cookie & Local Storage Policy',
    shortTitle: 'Cookies',
    summary:
      'Exact breakdown of cookies, browser storage (localStorage, sessionStorage, IndexedDB), and native device storage used by Looma, and how you control consent.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    jurisdictionNote:
      'Designed to support informed consent under the EU ePrivacy Directive (2002/58/EC), UK PECR, GDPR, and Ghana Act 843.',
    sections: [
      {
        id: 'what-we-use',
        number: '01',
        title: 'Cookies & Similar Storage Technologies',
        paragraphs: [
          'Like modern web and mobile apps, Looma uses HTTP cookies (for connected Commerce endpoints), browser localStorage, sessionStorage, IndexedDB, and native Capacitor Preferences on Android/iOS to keep you signed in, remember settings, cache data offline, and—only where you consent—measure Sponsored Ad performance.',
          'We do NOT deploy third-party cross-site advertising pixels or behavioral analytics trackers (such as Google Analytics or Meta Pixel).',
        ],
      },
      {
        id: 'strictly-necessary',
        number: '02',
        title: 'Strictly Necessary Storage (Always Active)',
        paragraphs: [
          'These items are strictly required for authentication, security, routing, and user-requested features and cannot be disabled without breaking core functionality:',
        ],
        bullets: [
          'Firebase Authentication & Firestore Cache (IndexedDB / Native Preferences `looma_cached_session_v1`, `looma_auth_token_v1`): Keeps your verified session active and supports offline resilience.',
          'Session Active Flag (`localStorage: looma_session_active_v1`) & Legal Consent Record (`TERMS_CONSENT`): Prevents ghost sessions after sign-out and records your accepted Terms version.',
          'Cookie Preference Record (`localStorage: looma_cookie_consent_v1`): Stores your privacy and consent choices so you are not repeatedly prompted.',
          'Commerce Session Cookies (HTTP Cookies proxied via `/api/commerce/*` and `/api/marketplace/*`): Maintains shopping cart, checkout state, and authenticated seller portal SSO sessions.',
          'Marketplace Bag & Checkout State (`localStorage` / `sessionStorage`): Preserves items you add to your Marketplace bag and active checkout steps.',
        ],
      },
      {
        id: 'functional-preferences',
        number: '03',
        title: 'Functional & Preference Storage (Optional)',
        paragraphs: [
          'Used to remember non-essential interface preferences and improve responsiveness:',
        ],
        bullets: [
          'Theme, media autoplay, data-saver, and marketplace currency/region preferences.',
          'Short-lived client response cache in `sessionStorage` to speed up tab navigation.',
          'Hidden ad campaign list (`sessionStorage: looma_hidden_ad_campaigns`) so ads you choose to hide do not reappear during your session.',
        ],
      },
      {
        id: 'ad-measurement',
        number: '04',
        title: 'Sponsored Ad Measurement Storage (Consent-Controlled)',
        paragraphs: [
          'When you enable "Sponsored Ad Measurement & Preferences" in Cookie Preferences:',
        ],
        bullets: [
          'Session-Scoped Ad Identifier (`sessionStorage: looma_ad_session_id`): Randomly generated per browser session to cap ad repetition and measure valid viewability/click events via `/api/feed/ad/event`. It is cleared when you close the browser session or opt out.',
          'When you choose "Essential Only" or withdraw consent: Looma sends `consentGranted: false` to `/api/feed/ad`, removes `looma_ad_session_id`, omits session identifiers from ad requests, and suppresses non-essential ad tracking events.',
        ],
      },
      {
        id: 'managing-preferences',
        number: '05',
        title: 'How to Manage or Withdraw Consent',
        paragraphs: [
          'You can accept all, choose essential only, or customize categories when the Cookie Preferences bar appears, and you can change or withdraw your choices at any time from Profile Settings > Privacy & Data Rights > Cookie & Privacy Preferences, or via the footer link on public pages.',
          'You may also clear cookies and site storage through your browser or mobile OS settings. Note that clearing strictly necessary storage will sign you out of Looma.',
        ],
      },
    ],
  },

  'acceptable-use': {
    id: 'acceptable-use',
    category: 'core',
    path: '/legal/acceptable-use',
    title: 'Acceptable Use Policy',
    shortTitle: 'Acceptable Use',
    summary:
      'Technical, operational, and lawful-use boundaries protecting Looma’s infrastructure, APIs, storage, calling networks, and community integrity.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    sections: [
      {
        id: 'lawful-respectful-use',
        number: '01',
        title: 'Lawful & Good-Faith Use',
        paragraphs: [
          'You may use Looma only for lawful personal, creative, community, or authorized business purposes in accordance with our Terms of Service and Community Standards. You must comply with all laws applicable to your conduct and content.',
        ],
      },
      {
        id: 'technical-abuse',
        number: '02',
        title: 'Prohibited Technical & Platform Abuse',
        paragraphs: [
          'To protect user security and platform availability, you must not:',
        ],
        bullets: [
          'Attempt to bypass authentication gates, email verification checks, Firestore security rules, CORS policies, HMAC signatures, or profile-isolation headers.',
          'Probe, scan, scrape, harvest user profiles/handles, or automate bulk interactions (likes, follows, comments, DMs, Live Audio joins, or ad impressions/clicks) without written authorization.',
          'Upload malware, spyware, spoofed file signatures, polyglot payloads, or oversized media designed to exhaust Cloudflare R2 storage, Firestore quotas, or Workers rate limits.',
          'Abuse the server-side link preview fetcher (`/api/link-preview`) to target internal networks, private IP ranges, or perform denial-of-service attacks (SSRF).',
          'Interfere with WebRTC calling or Live Audio rooms via audio flooding, bot joins, or unauthorized packet/stream interception.',
          'Reverse engineer, decompile, or tamper with Looma’s mobile apps or security controls except where expressly permitted by mandatory law.',
        ],
      },
      {
        id: 'commercial-spam-abuse',
        number: '03',
        title: 'Anti-Spam, Anti-Fraud & Manipulation',
        paragraphs: [
          'You may not use Looma accounts, DMs, group chats, Live Audio rooms, or Business Profiles to conduct phishing, advance-fee fraud, counterfeit marketplace sales, pyramid schemes, fake verification submissions, or coordinated inauthentic behavior.',
        ],
      },
      {
        id: 'consequences',
        number: '04',
        title: 'Enforcement & Security Research Carve-Out',
        paragraphs: [
          'Violations of this Acceptable Use Policy may result in immediate rate limiting, IP/device blocking, content removal, account suspension or termination, and referral to law enforcement.',
          'Good-faith vulnerability researchers acting strictly within our Security & Responsible Disclosure Policy are exempt from unauthorized-testing restrictions to the extent outlined in that policy.',
        ],
      },
    ],
  },

  ugc: {
    id: 'ugc',
    category: 'core',
    path: '/legal/ugc',
    title: 'User-Generated Content Policy',
    shortTitle: 'User Content',
    summary:
      'Rules governing ownership, licensing, attribution, representations, third-party media, and removal of content created or uploaded by Looma users.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    sections: [
      {
        id: 'what-counts-ugc',
        number: '01',
        title: 'Definition of User-Generated Content',
        paragraphs: [
          'User-Generated Content ("UGC") includes all text, photographs, videos, voice notes, audio clips, Stories, comments, replies, Live Audio spoken contributions, profile details, links, Business Profile descriptions, and Marketplace product listings submitted, posted, streamed, or shared by users on Looma.',
        ],
      },
      {
        id: 'your-representations',
        number: '02',
        title: 'Creator Representations & Responsibilities',
        paragraphs: [
          'You are solely responsible for the UGC you publish or transmit. By posting UGC on Looma, you represent and warrant that:',
        ],
        bullets: [
          'You own the content or hold all necessary licenses, permissions, and model/property releases to share it on Looma.',
          'Your UGC does not infringe any copyright, trademark, privacy, publicity, or moral rights of any third party.',
          'Your UGC complies with our Community Standards, Child Safety Policy, Acceptable Use Policy, and applicable law.',
          'Any paid promotion, sponsorship, or affiliate endorsement inside your UGC is clearly and conspicuously disclosed.',
        ],
      },
      {
        id: 'third-party-embeds',
        number: '03',
        title: 'External Links, GIFs & Embedded Media',
        paragraphs: [
          'Posts and chats may include links previewed via `/api/link-preview`, GIFs from GIPHY, or embedded YouTube videos (`youtube-nocookie.com`). Looma does not endorse or control third-party websites or media and may disable previews or links that point to malicious, deceptive, or unlawful destinations.',
        ],
      },
      {
        id: 'deletion-removal',
        number: '04',
        title: 'Editing, Deleting & Platform Removal of UGC',
        paragraphs: [
          'You may edit or delete your posts, comments, and Stories at any time. Edited posts are transparently marked as edited so readers have accurate context. Stories automatically expire after 24 hours.',
          'Looma reserves the right to remove, restrict visibility of, or preserve UGC that violates our policies, infringes third-party rights, or is subject to a valid legal order, with notice and appeal rights provided under our Content Moderation and Appeals Policies.',
        ],
      },
    ],
  },

  eligibility: {
    id: 'eligibility',
    category: 'core',
    path: '/legal/eligibility',
    title: 'Account Registration & Eligibility Policy',
    shortTitle: 'Eligibility',
    summary:
      'Minimum age thresholds, identity honesty, verification requirements, Business Profile qualifications, and restrictions on prohibited users.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    sections: [
      {
        id: 'age-requirements',
        number: '01',
        title: 'Minimum Age & Regional Digital Consent',
        paragraphs: [
          'You must be at least 13 years of age to register for or use Looma anywhere in the world. Children under 13 are strictly prohibited from creating accounts.',
          'In jurisdictions where local data protection or digital safety law requires a higher age to consent to online services without parental authorization (such as ages 14–16 in certain EU Member States under GDPR Art. 8), you must either meet that local minimum age or have verifiable authorization from a parent or legal guardian where permitted.',
          'Users under 18 ("Teen Users") are prohibited from creating Business Profiles, operating Marketplace storefronts, or entering into commercial advertising agreements.',
        ],
      },
      {
        id: 'verification-authenticity',
        number: '02',
        title: 'Email Verification & Authentic Identity',
        paragraphs: [
          'Every account must verify a valid email address (directly or via trusted Google/Apple OAuth) before accessing social publishing, messaging, calling, or Live Audio features.',
          'You may use a creative name or studio handle, provided you do not impersonate another person, public figure, brand, or government entity in a deceptive manner.',
        ],
      },
      {
        id: 'prohibited-registrants',
        number: '03',
        title: 'Who May Not Register',
        paragraphs: [
          'You are not eligible to hold a Looma account if:',
        ],
        bullets: [
          'You are under 13 years old (or below your local digital consent age without required parental consent).',
          'Your previous Looma account was permanently terminated for severe safety violations (including CSAM, violent extremism, or repeated harassment/fraud), unless formally reinstated on appeal.',
          'You are prohibited from receiving digital services under applicable international sanctions or lawful court orders.',
        ],
      },
      {
        id: 'account-verification-badge',
        number: '04',
        title: 'Voluntary Identity & Business Verification',
        paragraphs: [
          'Eligible personal creators may apply for a Verified badge in Settings > Help > Verification status (and Business Profiles through Business Settings) by submitting a reason, reference links, and (where requested) supporting documentation. Verification confirms authenticity and notability/business legitimacy; it does not imply Looma’s endorsement of a user’s views or products.',
          'Verification badges may be revoked without prior notice if obtained through forged documents, if the account changes identity/ownership deceptively, or following serious policy violations.',
        ],
      },
    ],
  },
};
