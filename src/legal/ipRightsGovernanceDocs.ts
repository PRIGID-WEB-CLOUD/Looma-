import {
  LEGAL_ADDRESS_PLACEHOLDER,
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_OPERATOR_PLACEHOLDER,
  TERMS_VERSION,
  type LegalDocumentContent,
} from './legalTypes';

export const IP_RIGHTS_GOVERNANCE_DOCS: Record<
  | 'intellectual-property'
  | 'copyright'
  | 'trademark'
  | 'data-retention'
  | 'data-rights'
  | 'law-enforcement'
  | 'security-disclosure'
  | 'transparency',
  LegalDocumentContent
> = {
  'intellectual-property': {
    id: 'intellectual-property',
    category: 'ip-governance',
    path: '/legal/intellectual-property',
    title: 'Intellectual Property Policy',
    shortTitle: 'IP Policy',
    summary:
      'Protection of Looma’s platform IP, creators’ original rights, and third-party copyright and trademark ownership.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    sections: [
      {
        id: 'looma-ip',
        number: '01',
        title: 'Looma Platform Intellectual Property',
        paragraphs: [
          `The Looma name, logo mark, visual interface, software architecture, and original documentation are owned by or licensed to ${LEGAL_OPERATOR_PLACEHOLDER} and are protected by applicable copyright, trademark, and trade secret laws. Open-source components included in Looma remain subject to their respective licenses (see repository LICENSE and NOTICE files).`,
        ],
      },
      {
        id: 'respecting-rights',
        number: '02',
        title: 'Respecting Third-Party IP Rights',
        paragraphs: [
          'Looma respects the intellectual property rights of creators, artists, publishers, and businesses worldwide and expects all users to do the same. Uploading, streaming, or selling unauthorized copyrighted works or counterfeit trademarked goods violates our Terms of Service.',
          'Specific takedown and counter-notice rules are set out in our Copyright & Takedown Policy and Trademark Policy.',
        ],
      },
      {
        id: 'repeat-infringer',
        number: '03',
        title: 'Repeat Infringer Policy',
        paragraphs: [
          'In appropriate circumstances and in accordance with applicable law, Looma tracks substantiated copyright and trademark strikes and will suspend or permanently terminate accounts, Business Profiles, or Marketplace storefronts of repeat infringers.',
        ],
      },
    ],
  },

  copyright: {
    id: 'copyright',
    category: 'ip-governance',
    path: '/legal/copyright',
    title: 'Copyright & Multi-Jurisdiction Takedown Policy',
    shortTitle: 'Copyright',
    summary:
      'Notice-and-takedown, counter-notification, and repeat-infringer procedures adapted for Ghana Copyright Act (Act 690), US DMCA-style notices, EU DSM Directive principles, and international law.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    jurisdictionNote:
      'Operational notice-and-takedown procedure across jurisdictions. Note: U.S. DMCA 17 U.S.C. § 512(c)(2) safe harbor requires active registration of a Designated Agent with the U.S. Copyright Office—Looma does not claim completed U.S. Copyright Office registration until independently filed by the operator.',
    sections: [
      {
        id: 'submitting-notice',
        number: '01',
        title: 'How to Submit a Copyright Takedown Notice',
        paragraphs: [
          `If you are a copyright owner (or authorized agent) and believe content hosted on Looma infringes your copyright under Ghana’s Copyright Act, 2005 (Act 690), the U.S. DMCA (17 U.S.C. § 512), EU Directive 2019/790, UK Copyright, Designs and Patents Act 1988, or other applicable law, submit a written notice via the in-app Report tool (category: "Copyright") or email ${LEGAL_CONTACT_EMAIL} with subject "Copyright Takedown Notice" (Physical mail: ${LEGAL_ADDRESS_PLACEHOLDER}).`,
          'To be actionable, your notice must include:',
        ],
        bullets: [
          'Your full legal name, organization (if any), email address, and physical address/phone number.',
          'Clear identification of the copyrighted work claimed to be infringed (with registration number or proof of authorship/ownership where available).',
          'Exact identification and URL/ID of the allegedly infringing post, Story, audio/video file, comment, or Marketplace listing on Looma.',
          'A statement that you have a good-faith belief that the disputed use is not authorized by the copyright owner, its agent, or the law (considering fair use, fair dealing, quotation, criticism, review, or parody).',
          'A statement that the information in your notice is accurate and, under penalty of perjury (where applicable), that you are the copyright owner or authorized to act on the owner’s behalf, plus your electronic or physical signature.',
        ],
      },
      {
        id: 'takedown-action',
        number: '02',
        title: 'Review, Removal & User Notification',
        paragraphs: [
          'Upon receiving a complete, substantiated notice, Looma will expeditiously review and remove or disable access to the identified material and notify the uploader with the complainant’s claim details (redacting sensitive personal details where required by privacy law) and counter-notice instructions.',
          'Incomplete notices or notices targeting clearly lawful criticism, review, parody, or quotation may be rejected or returned for clarification.',
        ],
      },
      {
        id: 'counter-notice',
        number: '03',
        title: 'Counter-Notification Procedure',
        paragraphs: [
          `If your content was removed due to mistake or misidentification, you may submit a written counter-notice to ${LEGAL_CONTACT_EMAIL} (or via Appeals) containing your contact details, identification of the removed material, a good-faith statement explaining why removal was mistaken or authorized, and your signature. Where legally applicable, we forward valid counter-notices to the original claimant and may restore the content after 10–14 business days unless the claimant notifies us of court action.`,
        ],
      },
      {
        id: 'misrepresentation',
        number: '04',
        title: 'Abuse & Material Misrepresentation',
        paragraphs: [
          'Submitting knowingly false or bad-faith copyright takedown notices—including weaponizing takedowns to silence legitimate criticism or competitors—is prohibited and may result in liability for damages under applicable law and termination of your Looma account.',
        ],
      },
    ],
  },

  trademark: {
    id: 'trademark',
    category: 'ip-governance',
    path: '/legal/trademark',
    title: 'Trademark Policy',
    shortTitle: 'Trademark',
    summary:
      'Rules against trademark infringement, handle squatting, deceptive brand impersonation, and counterfeit listings on Looma and Marketplace.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    sections: [
      {
        id: 'prohibited-tm-use',
        number: '01',
        title: 'Prohibited Trademark Infringement & Counterfeiting',
        paragraphs: [
          'Using a third party’s registered trademark, service mark, trade name, or brand logo on a personal profile, Business Profile, handle, post, Sponsored Ad, or Marketplace listing in a manner likely to confuse users about source, affiliation, sponsorship, or endorsement is prohibited. Selling counterfeit or replica goods bearing unauthorized marks is strictly banned.',
        ],
      },
      {
        id: 'permitted-nominative-use',
        number: '02',
        title: 'Permitted Referential, Commentary & Parody Use',
        paragraphs: [
          'Referencing a trademark truthfully to review a product, discuss news, offer genuine resale/repair services, or run a clearly labeled fan/parody account does not violate this Policy provided it does not mislead users into believing the account or listing is officially endorsed by the brand.',
        ],
      },
      {
        id: 'reporting-tm',
        number: '03',
        title: 'Filing a Trademark Complaint',
        paragraphs: [
          `Trademark owners or authorized representatives may report infringement via the in-app Report tool (category: "Trademark") or by emailing ${LEGAL_CONTACT_EMAIL} with: (1) the exact mark, registration number, and jurisdiction; (2) the specific profile, handle, post, or Marketplace listing URL/ID; and (3) a clear explanation of the consumer confusion or counterfeit nature. Substantiated complaints result in content/listing removal, handle release, or Business Profile suspension.`,
        ],
      },
    ],
  },

  'data-retention': {
    id: 'data-retention',
    category: 'privacy-rights',
    path: '/legal/data-retention',
    title: 'Data Retention & Deletion Policy',
    shortTitle: 'Retention & Deletion',
    summary:
      'Concrete data retention schedules for every data category on Looma, plus step-by-step in-app and web instructions for permanent account and data deletion.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    jurisdictionNote:
      'Serves as Looma’s public web Account & Data Deletion resource for Google Play, Apple App Store Guideline 5.1.1(v), GDPR Art. 17, and Ghana Act 843.',
    sections: [
      {
        id: 'retention-schedule',
        number: '01',
        title: 'Data Retention Schedule by Category',
        paragraphs: [
          'Looma retains personal data only for as long as needed for its stated purpose or as required by applicable law:',
        ],
        bullets: [
          'Active Account & Public Profile Data: Retained while your account remains active; removed immediately upon account deletion.',
          'Expiring Stories (`stories`): Automatically expire after 24 hours; expired media and metadata are eligible for purge unless preserved for an active safety report.',
          'Posts, Comments, Bookmarks & Uploaded R2 Media (`uploads/{uid}/`): Retained until deleted by you or upon full account deletion (subject to cloud backup propagation windows up to 30 days).',
          'Direct Messages & Group Chats: Retained while threads remain active. When you delete your account, your profile record is removed; messages previously delivered to other participants’ threads may remain visible to those recipients with anonymized/deleted sender references unless deleted from the thread.',
          'Live Audio & WebRTC Calls: Ephemeral audio/video streams are NOT recorded or stored by Looma. Room metadata (`podcastRooms`, `calls`) is retained briefly for operational integrity and abuse investigation.',
          'Identity & Business Verification Documents (`verificationRequests.documentUrls`): Retained only during verification review and purged within 90 days after final decision (approved or rejected), except where retained for fraud prevention or legal obligation.',
          'Policy Acceptance History & Consent Logs: Retained for the duration of your account and up to 3 years after closure to demonstrate legal compliance.',
          'Marketplace Order & Transaction Records (`looma-commerce-api`): Retained for up to 6–7 years where required by statutory tax, accounting, anti-fraud, and consumer-dispute laws.',
          'CSAM / Severe Safety Preservation Logs: Preserved securely for at least 1 year (or longer if directed by law enforcement/REPORT Act/Ghana CSA) strictly for lawful investigation.',
        ],
      },
      {
        id: 'how-to-delete',
        number: '02',
        title: 'How to Permanently Delete Your Account & Data (In-App & Web)',
        paragraphs: [
          'You can permanently delete your Looma account at any time from the web app, Android app, or iOS app:',
        ],
        bullets: [
          'In-App Path (Web, Android, iOS): Sign in to Looma > Open Profile > Settings > Account > Delete Account > Confirm your password (for email accounts) or type DELETE > Select "Permanently Delete Account".',
          'Web Deletion Request (If You Uninstalled the App or Cannot Sign In): Visit this page (`/legal/data-retention` or `/legal/account-deletion`), sign in at `/auth` to use the self-service Delete Account tool, OR email ' +
            LEGAL_CONTACT_EMAIL +
            ' from your registered email address with subject "Account Deletion Request" and your handle. We will verify ownership and complete deletion within 30 days.',
        ],
      },
      {
        id: 'what-deletion-removes',
        number: '03',
        title: 'What Is Deleted Immediately vs. Retained by Law',
        paragraphs: [
          'When you trigger Delete Account inside Looma, our deletion cascade removes your Firebase Authentication credentials, public profile (`users/{uid}`), private settings & legal preferences (`users/{uid}/private/*`), online presence, push notification tokens, personal notifications, bookmarks, authored posts and Stories, and owned media objects in Cloudflare R2 (`uploads/{uid}/*`).',
          'Certain limited records cannot be erased immediately where necessary to comply with legal obligations, prevent ban evasion/fraud, honor Marketplace tax/accounting duties, or protect other users’ rights (such as messages already received in multi-user chat threads or completed Marketplace order invoices).',
        ],
      },
    ],
  },

  'data-rights': {
    id: 'data-rights',
    category: 'privacy-rights',
    path: '/legal/data-rights',
    title: 'Data Subject Rights Policy',
    shortTitle: 'Data Rights',
    summary:
      'Your statutory privacy rights under Ghana’s Data Protection Act (Act 843), EU/UK GDPR, US state laws, Nigeria NDPA, South Africa POPIA, and Kenya DPA—and how Looma fulfills them.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    sections: [
      {
        id: 'your-rights',
        number: '01',
        title: 'Summary of Your Data Protection Rights',
        paragraphs: [
          'Regardless of where you live, Looma makes core privacy controls accessible to all users, and honors all mandatory statutory rights in your jurisdiction:',
        ],
        bullets: [
          'Right to Be Informed: Clear, plain-language notice of what data we collect, why, and with whom we share it (Ghana Act 843; GDPR Arts. 13–14).',
          'Right of Access & Data Portability: Obtain confirmation of processing and download a machine-readable JSON copy of your account data directly inside Profile Settings > Privacy & Data Rights.',
          'Right to Rectification (Correction): Edit your profile, bio, handle, and preferences anytime, or submit a formal correction request for inaccurate records.',
          'Right to Erasure (Deletion): Permanently delete your account and associated data in-app or via formal DSAR request.',
          'Right to Object & Stop Direct Marketing: Opt out of Sponsored Ad measurement and promotional communications anytime via Cookie Preferences or DSAR.',
          'Right to Withdraw Consent & Restrict Processing: Withdraw optional consents (push notifications, location, non-essential cookies/ad measurement) without affecting the lawfulness of prior processing.',
          'Right Not to Be Subject to Purely Automated Adverse Decisions: Looma enforces account bans via human moderator review with human appeals.',
          'Right to Non-Discrimination & Regulatory Complaint: We will never penalize you for exercising your privacy rights. You may escalate unresolved issues to Ghana’s DPC, an EU DPA, the UK ICO, NDPC (Nigeria), Information Regulator (South Africa), or ODPC (Kenya).',
        ],
      },
      {
        id: 'how-to-submit-dsar',
        number: '02',
        title: 'How to Submit & Verify a Privacy Request (DSAR)',
        paragraphs: [
          `Signed-in users can submit and track requests directly under Profile Settings > Privacy & Data Rights, or download an instant JSON export of their data. Users who cannot sign in may email ${LEGAL_CONTACT_EMAIL} with subject "Data Subject Request".`,
          'To protect your account against unauthorized disclosure, we verify your identity via your authenticated session or registered email address before fulfilling access, correction, or deletion requests.',
        ],
      },
      {
        id: 'response-timelines',
        number: '03',
        title: 'Response Timelines',
        paragraphs: [
          'We acknowledge receipt promptly and respond without undue delay—and within 30 calendar days (extendable by up to 60 additional days only for complex or high-volume requests where permitted by law, with advance notice explaining the reason). Standard requests are fulfilled free of charge.',
        ],
      },
    ],
  },

  'law-enforcement': {
    id: 'law-enforcement',
    category: 'ip-governance',
    path: '/legal/law-enforcement',
    title: 'Law Enforcement & Government Requests Policy',
    shortTitle: 'Law Enforcement',
    summary:
      'Standards governing valid legal process, emergency life-safety disclosures, user notification, and data scope for government and law enforcement inquiries.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    sections: [
      {
        id: 'valid-legal-process',
        number: '01',
        title: 'Requirement for Valid Legal Process',
        paragraphs: [
          `Looma cooperates with lawful requests from competent law enforcement and regulatory authorities while protecting user privacy and human rights. All non-emergency requests for user account data or content must be submitted in writing from an official government email domain to ${LEGAL_CONTACT_EMAIL} (Subject: "Law Enforcement Legal Request") and supported by valid legal process (such as a court order, warrant, or statutory subpoena) under applicable law.`,
          'We reject overly broad, vague, or legally defective requests and require authorities to specify the exact user handle/UID, date range, and legal authority.',
        ],
      },
      {
        id: 'emergency-requests',
        number: '02',
        title: 'Emergency Disclosure Requests',
        paragraphs: [
          `In cases involving an imminent threat of death, serious bodily injury, suicide, kidnapping, or ongoing child sexual exploitation, authorized law enforcement officers may submit an emergency request to ${LEGAL_CONTACT_EMAIL} with subject "EMERGENCY DISCLOSURE REQUEST" explaining the imminent danger and specific records needed. Looma may disclose strictly necessary information in good faith to prevent imminent harm where permitted by law.`,
        ],
      },
      {
        id: 'data-availability-notice',
        number: '03',
        title: 'Data Availability, Preservation & User Notice',
        paragraphs: [
          'Looma can only produce data that actually exists in our systems. Notably, Live Audio rooms and WebRTC calls are NOT recorded by Looma, and expired Stories are not permanently archived unless previously preserved.',
          'Upon receiving a valid preservation request, Looma will preserve a temporary snapshot of specified account records for 90 days pending formal legal process. Unless prohibited by a lawful non-disclosure/gag order or where notice would create risk of harm (including CSAM or imminent violence), Looma’s policy is to notify affected users before disclosing their data.',
        ],
      },
    ],
  },

  'security-disclosure': {
    id: 'security-disclosure',
    category: 'ip-governance',
    path: '/legal/security-disclosure',
    title: 'Security & Responsible Disclosure Policy',
    shortTitle: 'Security',
    summary:
      'How security researchers can safely report vulnerabilities in Looma, scope boundaries, safe harbor commitments, and response timelines.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    sections: [
      {
        id: 'reporting-channel',
        number: '01',
        title: 'How to Report a Security Vulnerability',
        paragraphs: [
          `If you discover a security vulnerability in Looma (web, mobile apps, Workers APIs, Firestore security rules, R2 storage, Live Audio/WebRTC endpoints, or Commerce integrations), please report it privately to ${LEGAL_CONTACT_EMAIL} with subject "Security Vulnerability Report" (or via GitHub Private Security Advisories on our repository).`,
          'Please include clear reproduction steps, affected endpoints or components, potential security impact, and any proof-of-concept details—without accessing or exfiltrating other users’ private data.',
        ],
      },
      {
        id: 'responsible-rules',
        number: '02',
        title: 'Good-Faith Research Boundaries & Safe Harbor',
        paragraphs: [
          'Looma will not pursue legal action or account sanctions against researchers who act in good faith and follow these rules:',
        ],
        bullets: [
          'Test only against your own test accounts—never read, modify, or delete another real user’s personal data, messages, or media.',
          'Do not run denial-of-service (DoS/DDoS), automated spam, social engineering/phishing against staff or users, or physical intrusion tests.',
          'Allow Looma a reasonable remediation window (typically 90 days, or faster for critical issues) before any public disclosure.',
        ],
      },
      {
        id: 'response-sla',
        number: '03',
        title: 'Our Response Commitments',
        paragraphs: [
          'We aim to acknowledge vulnerability reports within 72 hours, provide an initial triage assessment within 7 business days, keep you informed as a fix is engineered and deployed, and credit researchers publicly upon request after remediation.',
        ],
      },
    ],
  },

  transparency: {
    id: 'transparency',
    category: 'ip-governance',
    path: '/legal/transparency',
    title: 'Platform Transparency Policy',
    shortTitle: 'Transparency',
    summary:
      'Looma’s commitments to open reporting on content moderation, feed/recommendation behavior, advertising disclosures, policy change logs, and government requests.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    sections: [
      {
        id: 'feed-discovery-transparency',
        number: '01',
        title: 'How Feeds, Discovery & Recommendations Work',
        paragraphs: [
          'Looma prioritizes user control and chronological/interest transparency. Your home feed displays posts from accounts you follow and community categories/topics you select, sorted primarily by recency and engagement signals. Looma does not deploy hidden psychological-profiling algorithms or sell boosted visibility inside organic posts without a clear "Sponsored" label.',
          'Live Audio rooms shown at the top of the feed appear only when public rooms are currently live (or when you host/join a private room).',
        ],
      },
      {
        id: 'policy-version-transparency',
        number: '02',
        title: 'Policy Versioning & Change Notification',
        paragraphs: [
          'Every legal and governance document on Looma displays its active version identifier and effective date. Your account records a timestamped history of each policy version you accepted (viewable in Profile Settings > Privacy & Data Rights). Material changes trigger an in-app notice and re-acceptance prompt.',
        ],
      },
      {
        id: 'transparency-reporting',
        number: '03',
        title: 'Periodic Transparency Reporting',
        paragraphs: [
          'As Looma scales into full production operations, we commit to publishing periodic Transparency Summaries covering aggregate counts of: (a) user safety reports received and actioned by category, (b) appeals submitted and overturned, (c) copyright/trademark takedowns processed, and (d) government/law-enforcement requests received and complied with—without fabricating metrics prior to verified operational periods.',
        ],
      },
    ],
  },
};
