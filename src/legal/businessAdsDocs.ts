import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  TERMS_VERSION,
  type LegalDocumentContent,
} from './legalTypes';

export const BUSINESS_ADS_DOCS: Record<
  'business' | 'advertising',
  LegalDocumentContent
> = {
  business: {
    id: 'business',
    category: 'commercial',
    path: '/legal/business',
    title: 'Looma Business Accounts & Marketplace Policy',
    shortTitle: 'Business Policy',
    summary:
      'Separate governance for Looma Business Profiles, team roles, verification, commercial content, Marketplace storefronts, and business account suspension.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    jurisdictionNote:
      'Applies strictly to Looma’s implemented Business Profile and Marketplace features. Social-side paid Business Profile subscriptions are not currently implemented inside Looma; Marketplace storefront plan quotas are governed by Looma Commerce merchant terms.',
    sections: [
      {
        id: 'business-eligibility',
        number: '01',
        title: 'Business Profile Eligibility & Team Access',
        paragraphs: [
          'To create and manage a Looma Business Profile, the account Owner must be at least 18 years old, hold a verified personal Looma account in good standing, and be authorized to represent the business, brand, studio, or organization.',
          'Business Profiles support role-based team access (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`) with strict profile isolation. The Business Owner remains legally responsible for all posts, customer messages, product listings, and actions taken by invited team members.',
        ],
      },
      {
        id: 'business-verification-profiles',
        number: '02',
        title: 'Business Identity, Messaging & Verification',
        paragraphs: [
          'Business Profiles must display accurate business names, handles, categories, locations, and contact information, and must not impersonate another company or government body. Business Messaging features (welcome messages, away messages, quick replies, and customer threads) must not be used for unsolicited bulk spam or deceptive solicitation.',
          'Businesses may apply for Business Verification by submitting official links and registration/identity documentation (`verificationRequests`). Submitting falsified business documents results in immediate rejection and account suspension.',
        ],
      },
      {
        id: 'marketplace-commerce-tiers',
        number: '03',
        title: 'Marketplace Storefronts, Merchant Tiers & Payments',
        paragraphs: [
          'Authorized Business Owners may provision a connected Marketplace storefront synced with the Looma Commerce backend (`looma-commerce-api`) and manage inventory via the Seller Portal SSO.',
          'Subscription / Tier Scope Notice: Looma does not currently charge paid subscriptions inside the social app for creating or operating a standard Business Profile. Connected Marketplace storefronts in `looma-commerce-api` operate under merchant store plan tiers (`starter`, `growth`, `enterprise`) that govern product and staff quotas; any commercial storefront plan pricing, upgrades, or refunds are disclosed transparently before billing inside the Seller Portal.',
        ],
        bullets: [
          'Sellers are solely responsible for accurate product descriptions, pricing, currency disclosures, taxes, inventory fulfillment, shipping, and honoring stated refund/return policies.',
          'Online Marketplace payments are processed directly via merchant-configured payment gateways (Stripe, Paystack, Flutterwave, or Looma Pay) or Cash on Delivery. Sellers must never ask buyers to pay outside authorized checkout flows to evade buyer protections.',
          'Prohibited Marketplace items include illegal drugs, weapons, stolen or counterfeit goods, adult/explicit items, hazardous materials, and regulated medical/financial products sold without lawful licensing.',
        ],
      },
      {
        id: 'commercial-promotions',
        number: '04',
        title: 'Commercial Content, Giveaways & Promotions',
        paragraphs: [
          'Businesses posting organic commercial content, giveaways, contests, or product promotions must state all material terms, eligibility rules, and deadlines clearly, comply with local consumer and lottery/promotion laws, and never imply that Looma sponsors or administers the promotion.',
          'Paid advertising and influencer/sponsored disclosures are separately governed by the Looma Advertising & Sponsored Content Policy.',
        ],
      },
      {
        id: 'business-suspension',
        number: '05',
        title: 'Business Account & Storefront Suspension',
        paragraphs: [
          `Looma may restrict, unpublish, suspend, or permanently terminate a Business Profile or Marketplace storefront for counterfeit sales, fraud, excessive unresolved buyer disputes, trademark infringement, or Community Standards violations. Suspended businesses may appeal via Profile Settings or ${LEGAL_CONTACT_EMAIL} under our Appeals Policy.`,
        ],
      },
    ],
  },

  advertising: {
    id: 'advertising',
    category: 'commercial',
    path: '/legal/advertising',
    title: 'Looma Advertising & Sponsored Content Policy',
    shortTitle: 'Advertising Policy',
    summary:
      'Dedicated rules—separate from ordinary Community Standards—governing Sponsored Ads displayed on Looma, prohibited ad categories, mandatory disclosures, anti-deception rules, and advertiser accountability.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    jurisdictionNote:
      'Aligned with FTC Endorsement Guides (16 CFR Part 255), UK ASA CAP Code, EU Unfair Commercial Practices Directive (2005/29/EC), EU Digital Services Act Art. 26 & 28, and Ghana consumer advertising principles.',
    sections: [
      {
        id: 'scope-architecture',
        number: '01',
        title: 'Scope & Separation from Community Standards',
        paragraphs: [
          'Commercial advertising carries stricter legal, consumer-protection, and transparency obligations than ordinary user posts. This Policy governs all Sponsored Ads served in Looma Feeds, Stories, and Reels via Looma’s publisher integration with the external Looma Ads platform (`looma-ads`), as well as all paid influencer endorsements and sponsored creator posts published on Looma.',
          'Billing & Self-Serve Scope Notice: Looma’s main social application displays Sponsored Ads and provides user controls (Hide Ad, Report Ad, "Why am I seeing this ad?", and Cookie/Ad Measurement Preferences). Self-serve advertiser campaign creation, payment collection, invoicing, and refund processing are managed separately under the external Looma Ads advertiser portal and its advertiser agreement (not inside the main Looma consumer app).',
        ],
      },
      {
        id: 'advertiser-responsibilities',
        number: '02',
        title: 'Advertiser Eligibility & Responsibilities',
        paragraphs: [
          'Every advertiser promoting goods or services on Looma must be a legitimate, identifiable natural or legal person who complies with all laws in every jurisdiction targeted by the campaign:',
        ],
        bullets: [
          'Provide accurate advertiser identity, valid HTTPS destination URLs, and truthful product/service claims.',
          'Hold all required regulatory licenses for restricted sectors (such as financial services, healthcare, or regulated commerce) before running ads.',
          'Ensure destination landing pages function properly, match the ad creative, and do not deploy malware, forced downloads, or deceptive subscription traps.',
          'Respect user privacy: never attempt to re-identify Looma users, target minors with behavioral ads, or profile users using sensitive data (health, religion, ethnicity, political beliefs, or sexual orientation — prohibited under EU DSA Art. 26 & 28).',
        ],
      },
      {
        id: 'prohibited-ads',
        number: '03',
        title: 'Prohibited Advertisements',
        paragraphs: [
          'The following advertisements are strictly prohibited on Looma under all circumstances:',
        ],
        bullets: [
          'Illegal products or services, illicit drugs, weapons, ammunition, explosives, or counterfeit/replica goods.',
          'Scams, get-rich-quick schemes, fraudulent crypto/forex investment promises, payday/predatory lending traps, or phishing sites.',
          'Adult/pornographic services, non-consensual imagery, escort/sexual solicitation, or exploitative content.',
          'Tobacco, vaping, or unlicensed pharmaceuticals and unverified miracle medical cures.',
          'Discriminatory ads (housing, employment, credit) or ads promoting hate speech, violence, or election disinformation.',
          'Spyware, stalkerware, credential-stealing tools, or deceptive "fake system alert" creatives.',
        ],
      },
      {
        id: 'content-misleading-standards',
        number: '04',
        title: 'Advertising Content Standards & Anti-Misleading Rules',
        paragraphs: [
          'All advertisements and landing pages must be truthful, substantiated, and non-misleading. Ads must not fabricate fake "Sponsored" user testimonials, display deceptive fake close/play buttons, hide mandatory fees or recurring charges, make unsubstantiated health or income claims, or misuse another brand’s trademark or a celebrity’s likeness without written authorization.',
        ],
      },
      {
        id: 'sponsored-disclosure',
        number: '05',
        title: 'Mandatory Sponsored Content & Influencer Disclosures',
        paragraphs: [
          'Paid placements served through Looma Ads are automatically marked with a clear, real-time "Sponsored" label, advertiser name, destination domain, and an interactive "Why am I seeing this ad?" transparency notice.',
          'Creators and Business Profiles publishing organic posts, Stories, or Live Audio rooms in exchange for payment, free products, commissions, or any material connection MUST clearly and conspicuously disclose the commercial relationship at the beginning of the caption or broadcast (for example: "Paid partnership", "Sponsored", or "#Ad") in compliance with FTC 16 CFR Part 255, UK ASA CAP Code, EU UCPD, and local consumer laws.',
        ],
      },
      {
        id: 'ad-enforcement-billing',
        number: '06',
        title: 'Ad Reporting, Enforcement & Billing/Refund Terms',
        paragraphs: [
          'Users can immediately hide or report any Sponsored Ad (as misleading/scam, inappropriate, repetitive, spam, or other) directly from the ad card menu. Confirmed policy-violating ads are immediately removed and reported to the Looma Ads operator for campaign termination and advertiser account suspension.',
          `Questions regarding ad compliance, takedowns, or external Looma Ads advertiser billing/refund disputes may be directed to ${LEGAL_CONTACT_EMAIL}. No refunds are owed for ad delivery already served unless caused by verified platform billing error or as specified in the applicable Looma Ads Advertiser Agreement.`,
        ],
      },
    ],
  },
};
