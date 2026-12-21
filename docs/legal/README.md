# Looma — Legal, Policy & Platform Governance Documentation Suite

**Bundle Version:** `2026-12-18`  
**Effective Date:** December 18, 2026  
**Primary Contact:** `prigidholdings@gmail.com`  
**Scope:** Looma Social Platform (Web, Progressive Web App, Capacitor Android App, Landing Page, Admin Console)

> **Important Legal Notice:** This documentation suite is authored directly from an audit of Looma's actual implemented codebase and authoritative multi-jurisdictional legal research. It does **not** claim that Looma is certified, licensed, registered with any supervisory authority, or independently audited for compliance. Bracketed placeholders marked `[TO BE COMPLETED BY OWNER]` identify corporate, statutory-agent, and regulatory-registration facts that must be filled in and reviewed by qualified legal counsel before operating commercially in regulated jurisdictions.

---

## 1. Master Index of All 22 Public Legal & Policy Documents

All 22 documents are implemented in TypeScript under `src/legal/` and published live in the in-app **Looma Legal & Trust Center** (`/legal`, `/legal/:slug`, `/terms`, `/privacy`, `/cookies`, `/guidelines`).

### Core Legal Agreements (`core`)
| # | Document Title | Slug / Route | Source File |
|---|---|---|---|
| 1 | Terms of Service | `/terms` · `/legal/terms` | `src/legal/coreLegalDocs.ts` |
| 2 | Privacy Policy | `/privacy` · `/legal/privacy` | `src/legal/coreLegalDocs.ts` |
| 3 | Cookie & Local Storage Policy | `/cookies` · `/legal/cookies` | `src/legal/coreLegalDocs.ts` |
| 4 | Acceptable Use Policy | `/legal/acceptable-use` | `src/legal/coreLegalDocs.ts` |
| 5 | User-Generated Content Policy | `/legal/ugc` | `src/legal/coreLegalDocs.ts` |
| 6 | Account Registration & Eligibility Policy | `/legal/eligibility` | `src/legal/coreLegalDocs.ts` |

### Community & Safety (`safety`)
| # | Document Title | Slug / Route | Source File |
|---|---|---|---|
| 7 | Community Standards (16 Rule Categories) | `/guidelines` · `/legal/guidelines` | `src/legal/safetyModerationDocs.ts` |
| 8 | Online Safety & Social Features Policy (incl. Live Audio) | `/legal/online-safety` | `src/legal/safetyModerationDocs.ts` |
| 9 | Child Safety & Minor Protection Policy | `/legal/child-safety` | `src/legal/safetyModerationDocs.ts` |
| 10 | Content Moderation Policy | `/legal/moderation` | `src/legal/safetyModerationDocs.ts` |
| 11 | Account Suspension & Termination Policy | `/legal/suspension` | `src/legal/safetyModerationDocs.ts` |
| 12 | Appeals & Dispute Resolution Policy | `/legal/appeals` | `src/legal/safetyModerationDocs.ts` |

### Intellectual Property (`ip`)
| # | Document Title | Slug / Route | Source File |
|---|---|---|---|
| 13 | Intellectual Property Policy | `/legal/intellectual-property` | `src/legal/ipRightsGovernanceDocs.ts` |
| 14 | Copyright & Takedown Policy (Ghana Act 690 / Multi-Jurisdiction DMCA-Style) | `/legal/copyright` | `src/legal/ipRightsGovernanceDocs.ts` |
| 15 | Trademark Policy | `/legal/trademark` | `src/legal/ipRightsGovernanceDocs.ts` |

### Privacy, Data & Governance (`privacy-governance`)
| # | Document Title | Slug / Route | Source File |
|---|---|---|---|
| 16 | Data Retention & Deletion Policy (incl. Web Deletion Resource) | `/legal/data-retention` · `/legal/account-deletion` | `src/legal/ipRightsGovernanceDocs.ts` |
| 17 | Data Subject Rights Policy | `/legal/data-rights` | `src/legal/ipRightsGovernanceDocs.ts` |
| 18 | Law Enforcement & Government Requests Policy | `/legal/law-enforcement` | `src/legal/ipRightsGovernanceDocs.ts` |
| 19 | Security & Responsible Disclosure Policy | `/legal/security-disclosure` | `src/legal/ipRightsGovernanceDocs.ts` |
| 20 | Platform Transparency Policy | `/legal/transparency` | `src/legal/ipRightsGovernanceDocs.ts` |

### Business & Advertising (`commercial`)
| # | Document Title | Slug / Route | Source File |
|---|---|---|---|
| 21 | Business Accounts & Marketplace Policy | `/legal/business` | `src/legal/businessAdsDocs.ts` |
| 22 | Advertising & Sponsored Content Policy | `/legal/advertising` | `src/legal/businessAdsDocs.ts` |

---

## 2. Companion Governance & Compliance Deliverables

| Document | Path | Purpose |
|---|---|---|
| Legal Audit, Jurisdictional Research & Gap Assessment | `docs/legal/LEGAL_AUDIT_AND_GAP_ASSESSMENT.md` | Full repository audit, feature-to-policy map, multi-jurisdictional legal research matrix (Ghana, EU, UK, US, Nigeria, South Africa, Kenya, App Stores), compliance gap list, and technical implementation report |
| Privacy & Data Protection Framework | `docs/legal/PRIVACY_AND_DATA_PROTECTION_FRAMEWORK.md` | Complete personal data inventory, lawful bases, verified subprocessor register, cross-border transfer framework, retention schedule, consent architecture, and Data Breach Response Runbook |
| Internal Moderation Handbook | `docs/legal/INTERNAL_MODERATION_HANDBOOK.md` | 8-level Enforcement Ladder, violation-to-action matrix across all 16 Community Standards categories, Critical Safety Incident Escalation Runbook (CSAM, suicide/self-harm, NCII/doxxing, data breach), and DSA Art. 17 Statement of Reasons templates |

---

## 3. Owner Action Register — Required Placeholders Before Commercial Launch

To avoid fabricating legal facts, every unverified corporate or statutory detail is explicitly marked `[TO BE COMPLETED BY OWNER]` across `src/legal/*.ts`. Complete the following before commercial launch:

1. **Operating Legal Entity Name & Registration Number** — Full registered company name, company registration number, and jurisdiction of incorporation (e.g., Ghana Registrar General's Department entity details).
2. **Registered Physical Business Address** — Postal address for legal notices, statutory service of process, and Data Protection Act 2012 (Act 843) disclosures.
3. **Ghana Data Protection Commission (DPC) Registration** — Register as a Data Controller under Section 46 of Ghana's Data Protection Act, 2012 (Act 843) and record the verified registration certificate number only after registration is granted.
4. **Data Protection Officer / Privacy Lead** — Appoint and publish the designated contact name and dedicated email (e.g., `privacy@<domain>`).
5. **Dedicated Legal / Safety / Security / IP Email Aliases** — Replace or supplement `prigidholdings@gmail.com` with role-based addresses (`legal@`, `privacy@`, `copyright@`, `safety@`, `security@`, `lawenforcement@`) and verify MX/monitoring SLAs.
6. **US Copyright Office DMCA Designated Agent (if claiming 17 U.S.C. § 512(c) safe harbor)** — Register an official agent on `dmca.copyright.gov` before claiming US DMCA safe-harbor status; update `src/legal/ipRightsGovernanceDocs.ts` with the registered agent details.
7. **EU / UK Legal Representatives (when targeting EU/UK users at scale)** — Designate an EU Art. 27 GDPR / Art. 13 DSA representative and a UK GDPR representative if required by user volume and targeting criteria.
8. **NCMEC CyberTipline / Ghana CSA Reporting Registration** — Register an ESP account with NCMEC (for US/international CSAM reporting under 18 U.S.C. § 2258A) and establish direct escalation with Ghana's Cyber Security Authority (CSA) Child Online Protection team.
9. **Governing Law & Dispute Venue** — Confirm primary governing law (default drafted to the Laws of the Republic of Ghana, subject to mandatory non-waivable consumer protection laws in the user's home jurisdiction) and competent court venue with counsel.
10. **Independent Legal Counsel Review** — Have qualified counsel in Ghana and any target international market review all 22 documents and executed Data Processing Agreements (DPAs) with Firebase/Google, Cloudflare, Stripe, Paystack, Flutterwave, and GIPHY.

---

## 4. Production-Readiness Compliance Checklist

- [x] Full repository feature, data, subprocessor, and security audit completed
- [x] 22 legal, safety, IP, privacy, business, and advertising documents authored with zero fabricated claims
- [x] Public Legal & Trust Center implemented with search, categorization, version tracking, and print/share links
- [x] Age gate (13+ global minimum, regional parental notice for 13–15) integrated in signup
- [x] Unbundled Terms/Community Standards + Privacy/Cookie acceptance checkboxes with Firestore acceptance history (`users/{uid}/private/legal`)
- [x] Policy re-acceptance modal triggered automatically when `TERMS_VERSION` advances
- [x] Cookie & Ad Measurement consent banner and preference modal controlling `/api/feed/ad` consent flag, session storage, and IP forwarding
- [x] Sponsored Ad disclosure ("Why am I seeing this ad?") added to `SponsoredFeedCard`
- [x] Self-service Privacy & Data Rights screen (JSON data export, DSAR submission & tracking, Policy History, Account Standing & Appeals, Cookie settings)
- [x] Complete cascading account deletion (Firestore collections + Cloudflare R2 `uploads/{uid}/*` purge + Firebase Auth)
- [x] Expanded reporting categories (16 categories incl. CSAM auto-prioritized as `critical`) and target types (incl. `podcastRoom`, `businessProfile`, `ad`)
- [x] Admin Console Moderation Handbook, DSAR Review Queue, and expanded legal editor (40,000-char policy limit)
- [ ] Complete all 10 Owner Action Register items above with qualified legal counsel
- [ ] Execute signed Data Processing Agreements (DPAs) with all subprocessors and verify transfer mechanisms (SCCs / IDTA)
- [ ] Publish Google Play Data Safety & Child Safety Standards declarations referencing `/legal/child-safety` and `/legal/data-retention`
