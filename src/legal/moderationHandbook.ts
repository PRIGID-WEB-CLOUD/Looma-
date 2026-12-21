export interface EnforcementLadderStep {
  level: number;
  action:
    | 'Warning'
    | 'Content Removal'
    | 'Content Restriction'
    | 'Temporary Account Restriction'
    | 'Temporary Suspension'
    | 'Permanent Suspension'
    | 'Account Termination'
    | 'Appeal & Review';
  description: string;
  typicalTriggers: string[];
  userNoticeRequired: boolean;
  appealEligible: boolean;
}

export interface EscalationProtocol {
  id: string;
  incidentType: string;
  severity: 'critical' | 'high';
  slaTarget: string;
  immediateActions: string[];
  preservationRule: string;
  externalReporting: string;
}

export interface StatementOfReasonsTemplate {
  id: string;
  label: string;
  policyRef: string;
  templateText: string;
}

export const ENFORCEMENT_LADDER: EnforcementLadderStep[] = [
  {
    level: 1,
    action: 'Warning',
    description:
      'Direct written notice issued via admin warning notification citing the specific policy violated, without locking account access.',
    typicalTriggers: [
      'First-time minor spam or off-topic promotional flooding',
      'First-time unattributed/unlabeled mild commercial promotion',
      'Minor uncivil comment that does not rise to targeted harassment or hate speech',
    ],
    userNoticeRequired: true,
    appealEligible: true,
  },
  {
    level: 2,
    action: 'Content Removal',
    description:
      'Permanent deletion or hiding of a specific post, Story, comment, message, or Marketplace listing.',
    typicalTriggers: [
      'Harassment, hate speech, non-exempt nudity, dangerous stunts, or deceptive manipulated media',
      'Substantiated copyright or trademark infringement notice',
      'Misleading or prohibited Sponsored Ad or Marketplace listing',
    ],
    userNoticeRequired: true,
    appealEligible: true,
  },
  {
    level: 3,
    action: 'Content Restriction',
    description:
      'Limiting visibility, unpublishing a Marketplace store/listing, or ending an active Live Audio room pending compliance.',
    typicalTriggers: [
      'Unverified or disputed Business Profile/Marketplace listing requiring documentation',
      'Disruptive Live Audio room requiring immediate live shutdown',
      'Borderline misinformation requiring contextual review',
    ],
    userNoticeRequired: true,
    appealEligible: true,
  },
  {
    level: 4,
    action: 'Temporary Account Restriction',
    description:
      'Sets userModeration.status = "restricted". Pauses publishing, commenting, or hosting while keeping read access, privacy tools, and appeals open.',
    typicalTriggers: [
      'Repeated warnings within 90 days',
      'Targeted harassment, spam bursts, or Live Audio host negligence',
      'First-time non-severe impersonation pending profile sanitization',
    ],
    userNoticeRequired: true,
    appealEligible: true,
  },
  {
    level: 5,
    action: 'Temporary Suspension',
    description:
      'Time-bound full account lockout (`status = "suspended"`) for 7–30 days with Suspension Notice screen and appeal form.',
    typicalTriggers: [
      'Continued violations after an active restriction',
      'Severe hate speech, doxxing without physical threat, or unsolicited explicit DMs',
      'Repeated copyright/trademark strikes (pre-termination warning tier)',
    ],
    userNoticeRequired: true,
    appealEligible: true,
  },
  {
    level: 6,
    action: 'Permanent Suspension',
    description:
      'Indefinite account lockout (`status = "suspended"`) revoking social, Live Audio, and Business Profile access.',
    typicalTriggers: [
      'Persistent severe policy violations after temporary suspension',
      'Repeat copyright/trademark infringer threshold reached',
      'Confirmed fraud, phishing, or counterfeit Business/Marketplace operations',
    ],
    userNoticeRequired: true,
    appealEligible: true,
  },
  {
    level: 7,
    action: 'Account Termination',
    description:
      'Zero-tolerance immediate permanent removal of account access, content, Business Profiles, and ban-evasion prevention.',
    typicalTriggers: [
      'Any CSAM, CSAE, child grooming, or child endangerment',
      'Credible threats of violence, terrorism, or violent extremism',
      'Non-consensual intimate imagery (NCII), sextortion, or human trafficking',
      'Severe infrastructure attacks or coordinated financial crime',
    ],
    userNoticeRequired: false,
    appealEligible: false,
  },
  {
    level: 8,
    action: 'Appeal & Review',
    description:
      'Free internal human review of enforcement decisions via `appeals` collection, logged to `adminAuditLogs`.',
    typicalTriggers: [
      'User submits appeal from Suspension Gate, Settings > Account Standing, or email',
    ],
    userNoticeRequired: true,
    appealEligible: false,
  },
];

export const CRITICAL_ESCALATION_PROTOCOLS: EscalationProtocol[] = [
  {
    id: 'csam-csae',
    incidentType: 'CSAM / CSAE / Child Grooming',
    severity: 'critical',
    slaTarget: 'Immediate (< 1 hour triage; target < 15 min on alert)',
    immediateActions: [
      'Do NOT download, share, or screenshot suspected CSAM onto personal devices.',
      'Immediately hide/remove public visibility and suspend/terminate offending account(s).',
      'Escalate immediately to Trust & Safety Lead / Platform Owner.',
      'Do NOT tip off the perpetrator regarding law enforcement reporting.',
    ],
    preservationRule:
      'Preserve account metadata, UIDs, timestamps, IP logs (where available), and isolated evidence securely for a minimum of 1 year (aligned with REPORT Act / Ghana CSA cooperation).',
    externalReporting:
      'Mandatory report to Ghana Cyber Security Authority (CSA), NCMEC CyberTipline (where US-nexus/registered), and competent national law enforcement.',
  },
  {
    id: 'imminent-suicide-violence',
    incidentType: 'Imminent Suicide / Self-Harm or Credible Threat of Violence',
    severity: 'critical',
    slaTarget: 'Immediate (< 1 hour)',
    immediateActions: [
      'Remove content encouraging suicide/self-harm or inciting violence.',
      'Assess specificity, imminence, and identifiable target or victim.',
      'Escalate to Senior Admin/Owner for emergency law enforcement notification if imminent threat to life exists.',
    ],
    preservationRule:
      'Preserve relevant post/message/room records for 90 days (or longer upon official preservation notice).',
    externalReporting:
      'Emergency disclosure to local police/emergency services where good-faith imminent threat to life is identified.',
  },
  {
    id: 'ncii-sextortion-doxxing',
    incidentType: 'Non-Consensual Intimate Imagery (NCII), Sextortion, or High-Risk Doxxing',
    severity: 'critical',
    slaTarget: '< 4 hours',
    immediateActions: [
      'Immediately remove offending media/posts and purge R2 object via Admin Storage tools.',
      'Permanently suspend/terminate perpetrator account(s) for NCII/sextortion.',
      'Document action in `adminAuditLogs` and notify reporter of removal.',
    ],
    preservationRule:
      'Preserve violation metadata and report trail for at least 180 days for potential legal process.',
    externalReporting:
      'Cooperate with valid law enforcement inquiries; escalate immediately if victim is a minor (treat under CSAM protocol).',
  },
  {
    id: 'fraud-security-breach',
    incidentType: 'Active Phishing/Scam Wave or Suspected Personal Data Breach',
    severity: 'high',
    slaTarget: '< 4 hours (Breach containment immediate; regulatory clock starts on confirmation)',
    immediateActions: [
      'Suspend fraudulent accounts/storefronts and disable malicious links.',
      'For suspected data breaches: contain affected endpoints, rotate compromised secrets, and assess exposed data categories.',
      'Notify Legal/Owner immediately to evaluate statutory breach notification deadlines.',
    ],
    preservationRule:
      'Maintain immutable incident timeline, affected user count, and containment logs.',
    externalReporting:
      'Ghana DPC ("as soon as reasonably practicable" under Act 843) and EU/UK Supervisory Authorities (within 72 hours where GDPR/UK GDPR applies) + affected users.',
  },
];

export const STATEMENT_OF_REASONS_TEMPLATES: StatementOfReasonsTemplate[] = [
  {
    id: 'harassment',
    label: 'Harassment / Bullying Removal',
    policyRef: 'Community Standards §01 (Harassment and Bullying)',
    templateText:
      'We removed this content / restricted your account because it violated Community Standards §01 (Harassment and Bullying) by directing targeted abuse or intimidation at another member. If you believe this decision was made in error, you may submit a free appeal in Settings > Privacy & Data Rights > Account Standing & Appeals.',
  },
  {
    id: 'hate-speech',
    label: 'Hate Speech / Discrimination',
    policyRef: 'Community Standards §02 (Hate Speech and Discrimination)',
    templateText:
      'We removed this content / suspended your account because it violated Community Standards §02 (Hate Speech and Discrimination) by attacking or dehumanizing individuals based on protected characteristics. You may submit a free appeal if you believe this action was mistaken.',
  },
  {
    id: 'scam-fraud',
    label: 'Scam, Fraud or Phishing',
    policyRef: 'Community Standards §08 (Scams, Fraud and Phishing)',
    templateText:
      'Your content or account was suspended under Community Standards §08 (Scams, Fraud and Phishing) due to deceptive financial solicitation, phishing links, or fraudulent Marketplace activity. You may appeal with supporting documentation.',
  },
  {
    id: 'copyright',
    label: 'Copyright Takedown',
    policyRef: 'Copyright & Multi-Jurisdiction Takedown Policy §01–§02',
    templateText:
      'We disabled access to this material in response to a substantiated copyright infringement notice under our Copyright & Takedown Policy. If you believe the removal was due to mistake, license, or lawful exception, you may submit a counter-notification under our Copyright Policy.',
  },
  {
    id: 'live-audio',
    label: 'Live Audio Room Violation',
    policyRef: 'Online Safety Policy §04 (Looma Live Audio Podcast Rooms)',
    templateText:
      'This Live Audio room was ended or your hosting privileges were restricted under Online Safety Policy §04 due to unmanaged abusive conduct, prohibited broadcasts, or unauthorized recording violations. You may appeal this action via Account Standing & Appeals.',
  },
];
