import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  TERMS_VERSION,
  type CommunityGuidelineCategoryRule,
  type LegalDocumentContent,
} from './legalTypes';

export const COMMUNITY_GUIDELINE_CATEGORIES: CommunityGuidelineCategoryRule[] = [
  {
    id: 'harassment-bullying',
    number: '01',
    title: 'Harassment and Bullying',
    severity: 'high',
    prohibited: [
      'Targeted insults, repeated unwanted contact after being blocked or told to stop, brigading, or coordinated dogpiling.',
      'Degrading remarks attacking an individual’s physical appearance, disability, trauma, or bereavement.',
      'Abusive behavior in Direct Messages, group chats, comments, or Live Audio rooms aimed at intimidating or silencing a participant.',
    ],
    permitted: [
      'Good-faith disagreement, constructive critique of creative work, and legitimate criticism of public figures, brands, or policies.',
      'Mutual banter between consenting friends where no intimidation or abuse is present.',
    ],
    examples: [
      'Creating alternate accounts to message someone who blocked you.',
      'Inviting a user onto a Live Audio stage solely to shout slurs or mock them.',
    ],
    enforcementActions: [
      'Content removal and formal warning for first minor incidents.',
      'Temporary account restriction (muting/posting freeze) or temporary suspension for repeated harassment.',
      'Permanent suspension/termination for severe, coordinated, or persistent stalking and abuse.',
    ],
    exceptions:
      'Newsworthy reporting or documentation of harassment shared strictly to condemn or raise awareness—without amplifying personal info or encouraging retaliation—may be permitted with context.',
  },
  {
    id: 'hate-speech',
    number: '02',
    title: 'Hate Speech and Discrimination',
    severity: 'high',
    prohibited: [
      'Direct attacks, dehumanization, slurs, or calls for violence, exclusion, or subjugation targeting people based on race, ethnicity, nationality, tribal/ethnic origin, religion, caste, sex, gender identity, sexual orientation, disability, or serious medical condition.',
      'Promoting or glorifying organized hate groups or discriminatory violence.',
    ],
    permitted: [
      'Educational, historical, journalistic, or academic discussion examining racism, discrimination, or hate groups.',
      'Reclaimed self-referential speech used by members of a group without attacking others.',
    ],
    examples: [
      'Posting slurs or claiming an ethnic or religious group is inferior or should be expelled.',
      'Hosting a Live Audio room promoting hatred against a protected community.',
    ],
    enforcementActions: [
      'Immediate content removal or Live Audio room termination.',
      'Temporary or permanent account suspension depending on severity and repeat history.',
    ],
    exceptions:
      'Counter-speech, journalism, satire clearly ridiculing bigotry itself, and educational analysis that does not endorse hatred.',
  },
  {
    id: 'threats-violence',
    number: '03',
    title: 'Threats and Violent Content',
    severity: 'critical',
    prohibited: [
      'Credible threats of death, bodily harm, kidnapping, sexual violence, or property destruction against any person or group.',
      'Incitement to violence, recruitment or praise for terrorist or violent extremist organizations, and instructions for building weapons or explosives.',
      'Gratuitous gore, torture, or sadistic depictions of violence against humans or animals.',
    ],
    permitted: [
      'Fictional depictions of action/conflict in films, art, or gaming clearly presented as creative fiction.',
      'Non-gratuitous news reporting or human-rights documentation of conflicts.',
    ],
    examples: [
      'Threatening to assault another user or posting their neighborhood alongside a weapon.',
      'Sharing propaganda recruiting for a violent extremist group.',
    ],
    enforcementActions: [
      'Immediate content removal, permanent account termination, and emergency escalation to law enforcement where credible imminent harm exists.',
    ],
    exceptions:
      'Human-rights documentation or journalism may remain with visibility restrictions/warnings where public interest outweighs harm and no incitement or glorification occurs.',
  },
  {
    id: 'sexual-exploitation',
    number: '04',
    title: 'Sexual Exploitation and Abuse',
    severity: 'critical',
    prohibited: [
      'Non-consensual intimate imagery (NCII / "revenge porn"), voyeuristic recordings, upskirting, or synthetic/deepfake non-consensual sexual depictions.',
      'Sextortion (threatening to share intimate content unless paid or complied with), sexual assault glorification, human trafficking, or sexual solicitation/escort services.',
    ],
    permitted: [
      'Survivor advocacy, educational resources, and helpline information supporting victims of abuse.',
    ],
    examples: [
      'Sharing an ex-partner’s private intimate photos in a group chat or feed post.',
      'Threatening a user via DM to leak private videos unless they send money.',
    ],
    enforcementActions: [
      'Immediate removal, permanent account termination (zero-tolerance), device/account ban, and preservation/referral to law enforcement.',
    ],
    exceptions:
      'No exceptions apply to sexual exploitation, NCII, sextortion, or trafficking.',
  },
  {
    id: 'csam-child-endangerment',
    number: '05',
    title: 'Child Sexual Abuse Material (CSAM) and Child Endangerment',
    severity: 'critical',
    prohibited: [
      'Any depiction, solicitation, sharing, linking, or discussion promoting Child Sexual Abuse Material (CSAM) or Child Sexual Exploitation and Abuse (CSAE), including real, manipulated, or AI-generated imagery.',
      'Online grooming, sexualized messaging with minors, sextortion targeting minors, or facilitating child trafficking.',
      'Content encouraging physical abuse, neglect, or dangerous exploitation of minors.',
    ],
    permitted: [
      'Strict zero tolerance. Only verified educational child-safety resources and official reporting guidance that contain zero exploitative imagery are permitted.',
    ],
    examples: [
      'Requesting sexual photos from a minor in Direct Messages or Stories.',
      'Uploading, forwarding, or linking to CSAM in any post, chat, or profile.',
    ],
    enforcementActions: [
      'Immediate permanent termination without warning, immediate removal and secure evidence preservation (minimum 1 year per statutory/REPORT Act benchmarks), and mandatory reporting to Ghana Cyber Security Authority (CSA), NCMEC CyberTipline (where applicable), and law enforcement.',
    ],
    exceptions:
      'Zero exceptions. Neither artistic, educational, nor satirical defenses apply to CSAM or CSAE.',
  },
  {
    id: 'nudity-explicit',
    number: '06',
    title: 'Nudity and Sexually Explicit Content',
    severity: 'high',
    prohibited: [
      'Pornography, explicit depictions of sexual acts, exposed genitalia, and sexually explicit audio broadcasts.',
      'Unsolicited sexual images ("cyberflashing") sent via Direct Messages or Stories.',
    ],
    permitted: [
      'Non-sexualized artistic, classical sculpture/painting, medical/educational anatomy, breastfeeding, childbirth, and post-mastectomy or health-awareness imagery.',
      'Fashion, swimwear, and fitness photography that is not sexually explicit.',
    ],
    examples: [
      'Posting pornographic videos to the public feed or Stories.',
      'Sending unsolicited explicit genital photos to strangers in Direct Messages.',
    ],
    enforcementActions: [
      'Content removal and warning or temporary restriction for first offense; temporary or permanent suspension for repeat violations or unsolicited explicit DMs.',
    ],
    exceptions:
      'Contextual medical, breastfeeding, documentary, and fine-art exceptions apply only where adults are depicted non-sexually and with consent.',
  },
  {
    id: 'impersonation-fake',
    number: '07',
    title: 'Impersonation and Fake Accounts',
    severity: 'high',
    prohibited: [
      'Pretending to be another real person, creator, business, brand, or government authority to mislead or defraud users.',
      'Submitting forged identity or business registration documents for Verification or Business Profiles.',
      'Operating mass-registered fake or bot accounts to deceive users.',
    ],
    permitted: [
      'Clearly labeled fan, parody, satire, or commentary accounts whose display name, handle, and bio unmistakably state they are not affiliated with the subject.',
      'Creative pseudonyms that do not mimic a real third party.',
    ],
    examples: [
      'Using a verified creator’s avatar and near-identical handle to message followers asking for money.',
      'Creating a fake Business Profile mimicking an established bank or mobile-money provider.',
    ],
    enforcementActions: [
      'Immediate profile sanitization, handle revocation, or account suspension; permanent termination for fraud-linked impersonation.',
    ],
    exceptions:
      'Unmistakably labeled parody and fan accounts that comply with Trademark and Harassment policies.',
  },
  {
    id: 'scams-fraud-phishing',
    number: '08',
    title: 'Scams, Fraud and Phishing',
    severity: 'critical',
    prohibited: [
      'Phishing links, credential-harvesting pages, fake login prompts, or impersonated support messages.',
      'Advance-fee scams, fraudulent investment/crypto "doubling" schemes, romance scams, fake job offers, counterfeit Marketplace goods, or payment-bypass scams.',
      'Stolen credit card, mobile-money, or identity-document trafficking.',
    ],
    permitted: [
      'Legitimate product listings in Marketplace, honest freelance/business services, and transparent fundraising clearly identifying the organizer.',
    ],
    examples: [
      'DMing users a link claiming "Your Looma account will be suspended unless you log in here."',
      'Listing high-value electronics on Marketplace with no intention to deliver.',
    ],
    enforcementActions: [
      'Immediate removal, Business Profile/storefront suspension, permanent account termination, and preservation for financial crime reporting.',
    ],
    exceptions:
      'Educational scam-awareness posts explaining how to spot fraud (with malicious links defanged/redacted).',
  },
  {
    id: 'spam-artificial-engagement',
    number: '09',
    title: 'Spam and Artificial Engagement',
    severity: 'medium',
    prohibited: [
      'Repetitive bulk posting, comment flooding, unsolicited promotional DMs, or misleading clickbait redirects.',
      'Buying, selling, or automating fake likes, followers, comments, Live Audio listeners, or ad impressions/clicks.',
    ],
    permitted: [
      'Organic sharing of your own work, Business Profile updates, and genuine community engagement.',
    ],
    examples: [
      'Pasting the same promotional link across 50 unrelated posts in minutes.',
      'Using scripts to inflate post likes or trigger fraudulent clicks on Sponsored Ads.',
    ],
    enforcementActions: [
      'Content removal, temporary rate-limit/posting restriction, and suspension or termination for persistent or automated abuse.',
    ],
    exceptions:
      'Legitimate announcements by verified or business accounts within normal posting frequency.',
  },
  {
    id: 'misinformation-deceptive',
    number: '10',
    title: 'Misinformation and Deceptive Practices',
    severity: 'high',
    prohibited: [
      'Demonstrably false claims that pose an imminent risk of serious physical harm (such as fake emergency evacuation orders or dangerous medical "cures" like ingesting toxic substances).',
      'Deceptive interference with civic or electoral participation (such as false dates, locations, or eligibility rules designed to suppress voting).',
      'Coordinated deceptive campaigns hiding foreign or commercial sponsorship.',
    ],
    permitted: [
      'Opinion, political debate, satire, personal health experiences, and good-faith discussion of evolving scientific or public events.',
    ],
    examples: [
      'Posting fabricated instructions claiming a specific polling date was moved to trick voters.',
      'Promoting bleach ingestion as a cure for a life-threatening illness.',
    ],
    enforcementActions: [
      'Content removal or reach restriction, contextual notices where feasible, and suspension for repeated high-harm disinformation.',
    ],
    exceptions:
      'Satire, humor, and news reporting that clearly contextualizes and debunks false claims.',
  },
  {
    id: 'dangerous-activities',
    number: '11',
    title: 'Dangerous Activities',
    severity: 'high',
    prohibited: [
      'Encouraging, instructing, or challenging others (especially minors) to perform dangerous stunts, choking games, reckless driving, or hazardous chemical/electrical experiments likely to cause severe injury.',
      'Instructions for unlawful hacking, malware creation, or dangerous sabotage.',
    ],
    permitted: [
      'Professionally supervised extreme sports, stunt work, motorsport, or safety-trained demonstrations that do not urge untrained viewers to imitate.',
    ],
    examples: [
      'Posting a viral challenge urging teenagers to jump onto moving vehicles.',
    ],
    enforcementActions: [
      'Content removal, warning or temporary restriction, and suspension for repeat or severe endangerment.',
    ],
    exceptions:
      'Safety training, journalistic coverage, and professional sports/stunt footage clearly framed as supervised.',
  },
  {
    id: 'self-harm',
    number: '12',
    title: 'Self-Harm and Suicide Content',
    severity: 'critical',
    prohibited: [
      'Encouraging, instructing, glorifying, or romanticizing suicide, cutting, or self-injury.',
      'Graphic depictions of self-harm or suicide pacts, and promotion of severe eating disorders ("pro-ana"/"pro-mia" coaching).',
    ],
    permitted: [
      'Personal recovery stories, mental health awareness, grief support, and crisis helpline resources that do not include methods or graphic imagery.',
    ],
    examples: [
      'Telling another user to kill themselves in comments or Live Audio.',
      'Sharing step-by-step self-harm instructions.',
    ],
    enforcementActions: [
      'Immediate removal of encouragement/instruction content, crisis resource outreach where appropriate, suspension/termination for encouraging self-harm in others, and emergency escalation if an imminent threat to life is identified.',
    ],
    exceptions:
      'Non-graphic recovery discussions and professional mental health education.',
  },
  {
    id: 'privacy-doxxing',
    number: '13',
    title: 'Privacy Violations and Doxxing',
    severity: 'critical',
    prohibited: [
      'Publishing another person’s private residential address, personal phone number, national ID/passport number, financial/bank details, private medical records, or non-public location without consent—especially to harass or intimidate ("doxxing").',
      'Secretly recording and distributing private Direct Messages, calls, or Live Audio sessions without participant consent.',
    ],
    permitted: [
      'Sharing publicly available business addresses, official corporate contact numbers, or your own personal information.',
    ],
    examples: [
      'Posting a rival creator’s home address and phone number in a comment thread.',
      'Uploading a screenshot of someone’s Ghana Card or passport without permission.',
    ],
    enforcementActions: [
      'Immediate content removal, temporary or permanent suspension, and immediate escalation if paired with threats of physical harm.',
    ],
    exceptions:
      'Limited public-interest journalism regarding public officials’ official business contacts (never private residential addresses or identity numbers).',
  },
  {
    id: 'intellectual-property',
    number: '14',
    title: 'Intellectual Property Violations',
    severity: 'medium',
    prohibited: [
      'Uploading copyrighted photos, music, videos, software, or written works without authorization or lawful exception.',
      'Using another brand’s registered trademark or logo in a way likely to confuse consumers, or selling counterfeit items via Business Profiles or Marketplace.',
    ],
    permitted: [
      'Original creations, properly licensed works, public-domain material, and lawful fair use/fair dealing, quotation, criticism, review, or parody.',
    ],
    examples: [
      'Re-uploading a paid film or commercial music track in full without a license.',
      'Listing counterfeit branded sneakers on Looma Marketplace.',
    ],
    enforcementActions: [
      'Content or listing removal upon substantiated rights-holder notice, repeat-infringer strike tracking, and account or storefront termination for repeat infringers.',
    ],
    exceptions:
      'Lawful copyright exceptions (fair use, fair dealing, parody, criticism, news reporting) and nominative trademark use.',
  },
  {
    id: 'illegal-activities',
    number: '15',
    title: 'Illegal Activities and Regulated Goods',
    severity: 'critical',
    prohibited: [
      'Buying, selling, trading, or facilitating illicit drugs, firearms, ammunition, explosives, stolen goods, forged documents, or endangered wildlife.',
      'Organizing or soliciting money laundering, bribery, cybercrime, or other criminal offenses.',
    ],
    permitted: [
      'News reporting, policy debate, or educational discussion about laws and regulated industries without facilitating transactions.',
    ],
    examples: [
      'Using Direct Messages or Marketplace listings to sell illegal narcotics or unlicensed weapons.',
    ],
    enforcementActions: [
      'Immediate content removal, permanent account termination, and referral to competent law enforcement authorities where required.',
    ],
    exceptions:
      'Lawful journalistic, documentary, or academic discussion that does not facilitate illegal acts.',
  },
  {
    id: 'manipulated-ai-media',
    number: '16',
    title: 'Manipulated Media and Deceptive AI-Generated Content',
    severity: 'high',
    prohibited: [
      'Synthetic or manipulated audio, video, or photographic media ("deepfakes") designed to defraud, impersonate, defame, fabricate non-consensual intimate imagery, or mislead the public on elections, emergencies, or public safety without clear disclosure.',
      'Voice-cloning another person in voice notes, posts, or Live Audio rooms to deceive listeners.',
    ],
    permitted: [
      'Creative AI art, stylized visual design, satirical edits, and illustrative synthetic media that are transparently labeled and do not harm, defraud, or depict non-consensual sexual content.',
    ],
    examples: [
      'Sharing an unlabeled AI-cloned audio clip fabricating a public official announcing a false emergency.',
      'Generating realistic deepfake intimate photos of a real person.',
    ],
    enforcementActions: [
      'Immediate removal for harmful/non-consensual or fraudulent deepfakes; mandatory disclosure or removal for deceptive synthetic media; permanent termination for NCII or fraud-linked synthetic media.',
    ],
    exceptions:
      'Obvious parody, creative visual art, and clearly disclosed synthetic content that complies with all other Community Standards.',
  },
];

export const SAFETY_MODERATION_DOCS: Record<
  'guidelines' | 'moderation' | 'suspension' | 'appeals' | 'child-safety' | 'online-safety',
  LegalDocumentContent
> = {
  guidelines: {
    id: 'guidelines',
    category: 'safety',
    path: '/guidelines',
    title: 'Community Standards',
    shortTitle: 'Guidelines',
    summary:
      'Comprehensive global rules governing conduct and content across Looma—defining what is prohibited, what is permitted, violation examples, enforcement actions, and narrow exceptions across 16 core safety categories.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    jurisdictionNote:
      'Applies uniformly to all Looma profiles, posts, comments, Stories, DMs, group chats, calls, Live Audio rooms, and Business Profiles. Separate additional rules govern Sponsored Ads.',
    sections: [
      {
        id: 'purpose-principles',
        number: '01',
        title: 'Our Community Purpose & Core Principles',
        paragraphs: [
          'Looma is built for authentic connection, creative expression, real-time conversation, and safe commerce across borders. These Community Standards apply to every user and every surface on Looma—including public feeds, follower-only profiles, Stories, comments, Direct Messages, group chats, WebRTC calls, Live Audio rooms, and Business Profiles.',
          'Our rules are guided by four principles: (1) Safety First—zero tolerance for exploitation, violence, and child endangerment; (2) Dignity & Authenticity—protecting people from harassment, hate, doxxing, and scams; (3) Context & Proportionality—evaluating intent, journalism, satire, and educational value where lawful; and (4) Fair Process—providing clear reasons and accessible appeals whenever we enforce.',
        ],
      },
      {
        id: 'enforcement-overview',
        number: '02',
        title: 'How Violations Are Evaluated',
        paragraphs: [
          'Moderators evaluate reports across all 16 categories detailed below using severity, context, real-world harm risk, and account history. Severe violations (such as CSAM, credible threats of violence, NCII/sextortion, or active fraud) trigger immediate permanent termination on the first offense without prior warning.',
          'Lower-severity first violations generally receive content removal and a formal warning or temporary restriction, escalating to temporary suspension and permanent termination upon repetition. Every enforcement decision follows our Content Moderation Policy and Account Suspension & Termination Policy.',
        ],
      },
    ],
    guidelineCategories: COMMUNITY_GUIDELINE_CATEGORIES,
  },

  'online-safety': {
    id: 'online-safety',
    category: 'safety',
    path: '/legal/online-safety',
    title: 'Online Safety & Social Features Policy',
    shortTitle: 'Online Safety',
    summary:
      'Feature-specific safety rules covering Personal Profiles, Posts, Comments, Reactions, Followers, Direct Messages, Group Chats, Stories, Notifications, Live Audio Podcast Rooms, Verification, Reporting, and Blocking.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    sections: [
      {
        id: 'profiles-posts-stories',
        number: '01',
        title: 'Personal Profiles, Posts, Multimedia & Stories',
        paragraphs: [
          'Personal profiles allow you to choose between Public and Followers-only visibility in Profile Settings. Regardless of visibility, all profile bios, avatars, handles, posts (text, images, videos, audio, GIFs, link previews), and 24-hour expiring Stories must comply with our Community Standards.',
          'Uploads are validated server-side for MIME type, file signature, and size limits before storage in Cloudflare R2. Stories expire automatically after 24 hours, though reported Stories may be preserved temporarily during safety investigations.',
        ],
      },
      {
        id: 'comments-reactions-followers',
        number: '02',
        title: 'Comments, Replies, Reactions & Follower Networks',
        paragraphs: [
          'Comments, threaded replies, likes, and reactions exist for constructive interaction. Post authors may delete comments on their own posts and block abusive accounts. Mass-following/unfollowing scripts, coordinated comment brigading, and harassment via repeated mentions or reactions are prohibited.',
        ],
      },
      {
        id: 'messages-groups-calls',
        number: '03',
        title: 'Direct Messages, Group Conversations, Voice Notes & Calls',
        paragraphs: [
          'You control who can initiate Direct Messages with you ("Everyone" or "People you follow") in Profile Settings, and you may mute threads or block any user at any time. Group administrators may update group titles and add or remove members; any member may leave a group freely.',
          'Private messages, voice notes, and WebRTC calls are still subject to our zero-tolerance safety rules (CSAM, threats, sextortion, fraud, harassment) when reported by a participant. Do not record, screenshot, or publicly leak private conversations or calls without participants’ consent.',
        ],
      },
      {
        id: 'live-audio-rooms',
        number: '04',
        title: 'Looma Live Audio Podcast Rooms (Public & Private)',
        paragraphs: [
          'Looma Live Audio enables real-time spoken conversations in Public rooms (discoverable in the live feed) and Private rooms (accessible only via 8-character invite codes). Live Audio streams through Cloudflare Calls SFU and supports Android background playback via a persistent foreground notification.',
          'Recording & Consent Rule: Looma does NOT natively record, archive, or offer replay downloads of Live Audio rooms. However, participants could use external device recorders without Looma’s knowledge. You are strictly prohibited from recording, transcribing, or redistributing any Live Audio session—especially Private rooms—without clear, advance notice and consent from the Host and all active Speakers.',
        ],
        bullets: [
          'Host Responsibilities: Room Hosts are responsible for setting accurate titles/topics, approving or declining speaker requests, muting disruptive speakers, removing abusive speakers from the stage, and ending the room immediately if unlawful or severely abusive conduct occurs. Hosts who knowingly facilitate hate speech, harassment, CSAM, or illegal activity face joint account enforcement.',
          'Speaker Conduct: Speakers must request microphone permission truthfully, follow the Host’s stage rules, avoid audio disruption or harassment, and step down or mute when directed.',
          'Listener Conduct & Reactions: Listeners may send reactions (❤️ 🔥 👏 😂 🙌), request to speak, share public rooms, or report a live room directly from the Room Info sheet. Sharing a Private room’s invite code without the Host’s permission is prohibited.',
          'Platform Intervention: Looma moderators may immediately end any live room, remove participants, or suspend hosts and speakers following safety reports.',
        ],
      },
      {
        id: 'notifications-reporting-blocking',
        number: '05',
        title: 'Notifications, Reporting, Blocking & Account Verification',
        paragraphs: [
          'Notifications alert you to likes, comments, follows, messages, calls, and platform announcements; you can configure granular notification toggles in Profile Settings.',
          'Blocking a user prevents them from interacting with you across posts, comments, and direct messages. Every user can report posts, Stories, comments, users, chats, messages, Live Audio rooms, Business Profiles, and Sponsored Ads without retaliation. Abuse of the reporting system (false or coordinated malicious reporting) is itself a violation of these rules.',
        ],
      },
    ],
  },

  'child-safety': {
    id: 'child-safety',
    category: 'safety',
    path: '/legal/child-safety',
    title: 'Child Safety & Minor Protection Policy',
    shortTitle: 'Child Safety',
    summary:
      'Looma’s zero-tolerance standards against Child Sexual Exploitation and Abuse (CSAE/CSAM), minimum age enforcement, minor safeguards, and mandatory reporting procedures.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    jurisdictionNote:
      'Published in alignment with Ghana Cybersecurity Act, 2020 (Act 1038, Secs. 62–67), US COPPA & 18 U.S.C. § 2258A / REPORT Act, UK Online Safety Act 2023, and Google Play Child Safety Standards.',
    sections: [
      {
        id: 'zero-tolerance',
        number: '01',
        title: 'Zero Tolerance for CSAM & CSAE',
        paragraphs: [
          'Looma enforces an absolute, zero-tolerance ban on Child Sexual Abuse Material (CSAM) and Child Sexual Exploitation and Abuse (CSAE) across every part of the Platform—including public feeds, Stories, Direct Messages, group chats, voice notes, video/audio calls, and Live Audio rooms.',
          'Prohibited conduct includes creating, uploading, storing, sharing, linking to, soliciting, or discussing CSAM (real or AI-generated), online grooming, sexual extortion (sextortion) of minors, child trafficking, and any sexualization of minors.',
        ],
      },
      {
        id: 'age-gating-teen-protections',
        number: '02',
        title: 'Age Gate & Protections for Minors',
        paragraphs: [
          'Looma is not directed to children under 13. Users must submit their date of birth during registration; anyone under 13 is blocked from creating an account. If we discover an account belongs to a child under 13 (or below the applicable local digital consent age without required parental consent), we will suspend the account and delete associated personal data promptly.',
        ],
        bullets: [
          'Users under 18 may not operate Business Profiles, Marketplace storefronts, or commercial advertising campaigns.',
          'Users can restrict their profile to Followers-only and limit Direct Messages to People they follow, and block or report any adult engaging in inappropriate contact.',
          'Looma does not knowingly serve behavioral or profile-targeted advertising to users identified as minors.',
        ],
      },
      {
        id: 'reporting-escalation',
        number: '03',
        title: 'How to Report Child Safety Concerns & Mandatory Escalation',
        paragraphs: [
          `Any suspected CSAM, grooming, or child endangerment can be reported immediately inside Looma using the in-app Report menu (select "Child Safety / CSAM", which automatically flags the report as Critical severity) or by emailing ${LEGAL_CONTACT_EMAIL} with subject "URGENT CHILD SAFETY".`,
          'Upon confirmation of apparent CSAM or child sexual exploitation, Looma’s Trust & Safety team will: (1) immediately remove and isolate the offending content, (2) permanently terminate the perpetrator’s account(s), (3) securely preserve relevant evidence and metadata (targeting a minimum 1-year preservation window aligned with international best practices and the US REPORT Act where applicable), and (4) report the incident to competent authorities, including Ghana’s Cyber Security Authority (CSA), the National Center for Missing & Exploited Children (NCMEC CyberTipline, where applicable), and local law enforcement.',
        ],
      },
    ],
  },

  moderation: {
    id: 'moderation',
    category: 'safety',
    path: '/legal/moderation',
    title: 'Content Moderation Policy',
    shortTitle: 'Moderation',
    summary:
      'How Looma detects, reviews, and acts on policy violations, how human moderators operate, and how we communicate moderation decisions.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    jurisdictionNote:
      'Designed with EU Digital Services Act (Arts. 14, 16, 17, 20) transparency principles and human-in-the-loop oversight.',
    sections: [
      {
        id: 'how-moderation-works',
        number: '01',
        title: 'Human Review & Technical Safeguards',
        paragraphs: [
          'Looma currently uses human moderator review—combined with deterministic technical safeguards (server-side media MIME/signature validation, rate limiting, and user-driven reporting/blocking)—to enforce our policies. Looma does NOT currently use automated AI or machine-learning classifiers to permanently ban accounts.',
          'Reports submitted by users enter a prioritized moderation queue ordered by status and severity (Critical > High > Medium > Low). Critical safety reports (CSAM, imminent self-harm, credible threats of violence, doxxing, and active fraud) receive top-priority review.',
        ],
      },
      {
        id: 'enforcement-ladder',
        number: '02',
        title: 'Consistent Enforcement Ladder',
        paragraphs: [
          'Moderators apply proportionate remedies from our Platform Enforcement Framework:',
        ],
        bullets: [
          '1. Warning: Direct written notice explaining the rule violated (first-time, low-severity infractions).',
          '2. Content Removal: Permanent deletion or hiding of a violating post, Story, comment, or listing.',
          '3. Content Restriction: Limiting visibility or removing misleading/unverified commercial claims.',
          '4. Temporary Account Restrictions: Restricting posting, commenting, messaging, or Live Audio hosting while preserving read-only/appeal access.',
          '5. Temporary Suspension: Time-bound full lockout of account access following repeated or high-severity violations.',
          '6. Permanent Account Suspension: Indefinite lockout for severe or persistent violations.',
          '7. Account Termination: Permanent deletion/revocation of account, Business Profile access, and associated privileges (zero-tolerance harms such as CSAM, NCII, violent extremism, or large-scale fraud).',
          '8. Appeal & Review: Free human review of enforcement decisions upon user appeal.',
        ],
      },
      {
        id: 'statement-of-reasons',
        number: '03',
        title: 'Statement of Reasons & Audit Accountability',
        paragraphs: [
          'Whenever we remove content or restrict or suspend an account, we record the specific rule violated, factual basis, and reviewer ID in our Admin Audit Log and notify the affected user with a clear Statement of Reasons (except where legally prohibited or where notice would jeopardize an active criminal/CSAM investigation).',
        ],
      },
    ],
  },

  suspension: {
    id: 'suspension',
    category: 'safety',
    path: '/legal/suspension',
    title: 'Account Suspension & Termination Policy',
    shortTitle: 'Suspension',
    summary:
      'Grounds for account restrictions, temporary suspensions, permanent bans, and voluntary or involuntary account termination.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    sections: [
      {
        id: 'graduated-actions',
        number: '01',
        title: 'Account Restrictions vs. Suspension vs. Termination',
        paragraphs: [
          'Restricted Account: Your account remains accessible to view content, manage privacy settings, export data, and submit appeals, but publishing actions (posting, commenting, or hosting Live Audio rooms) are paused pending review or cooldown.',
          'Suspended Account: Access to social features is locked behind the Suspension Notice screen, which displays the moderation reason, links to our Community Standards, and allows you to submit a formal appeal.',
          'Terminated Account: Permanent revocation of access to Looma and any associated Business Profiles or Marketplace integrations, with ban-evasion restrictions preventing re-registration.',
        ],
      },
      {
        id: 'immediate-termination',
        number: '02',
        title: 'Grounds for Immediate Permanent Suspension or Termination',
        paragraphs: [
          'Looma may immediately suspend or terminate an account without prior warning for:',
        ],
        bullets: [
          'Any involvement in CSAM, CSAE, or child grooming/endangerment.',
          'Credible threats of violence, terrorism, or incitement to physical harm.',
          'Non-consensual intimate imagery (NCII), sextortion, or human trafficking.',
          'Severe scams, phishing, stolen payment/identity trafficking, or malicious attacks on Looma infrastructure.',
          'Repeated copyright/trademark infringement under our Repeat Infringer Policy or evasion of a prior ban.',
        ],
      },
      {
        id: 'effect-on-data',
        number: '03',
        title: 'Effect on Content, Business Profiles & Data',
        paragraphs: [
          'When an account is terminated for policy violations, public posts and profiles are hidden or deleted, Business Profile access is revoked (while preserving legal/order records needed to protect buyers or fulfill law enforcement holds), and pending appeals remain available unless termination follows an exhausted appeal or mandatory legal order.',
        ],
      },
    ],
  },

  appeals: {
    id: 'appeals',
    category: 'safety',
    path: '/legal/appeals',
    title: 'Appeals & Dispute Resolution Policy',
    shortTitle: 'Appeals',
    summary:
      'How to challenge a content removal, account restriction, suspension, verification denial, or copyright takedown, and how legal disputes are resolved.',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    version: TERMS_VERSION,
    sections: [
      {
        id: 'internal-appeals',
        number: '01',
        title: 'Free Internal Appeal Process',
        paragraphs: [
          'If you believe a content removal, account restriction, suspension, or Business Profile action was made in error, you may submit a free appeal directly inside Looma via the Suspension Notice screen, Profile Settings > Privacy & Data Rights > Account Standing & Appeals, or by emailing ' +
            LEGAL_CONTACT_EMAIL +
            ' within 6 months of the decision.',
          'Explain why you believe the decision was mistaken and include any relevant context (for example, artistic/journalistic context, proof of ownership, or clarification of an account compromise).',
        ],
      },
      {
        id: 'review-standards',
        number: '02',
        title: 'Independent Human Review & Outcomes',
        paragraphs: [
          'Appeals are reviewed by a qualified Looma administrator—where operationally feasible, a reviewer different from the moderator who took the original action. We aim to respond to standard appeals within 7 business days and urgent safety/account-lockout appeals within 72 hours.',
        ],
        bullets: [
          'Approved Appeal: The restriction or suspension is lifted, restored content is reinstated where technically feasible, and the strike is cleared from your account standing.',
          'Rejected Appeal: You receive a written reviewer explanation detailing why the enforcement action stands.',
        ],
      },
      {
        id: 'external-disputes',
        number: '03',
        title: 'External Redress & Dispute Resolution',
        paragraphs: [
          'Before initiating formal legal proceedings, we encourage you to contact ' +
            LEGAL_CONTACT_EMAIL +
            ' so we can attempt to resolve the dispute amicably within 30 days.',
          'Users in the European Union retain any statutory right to seek certified out-of-court dispute settlement under Article 21 of the Digital Services Act or judicial redress in their Member State. Nothing in this Policy restricts mandatory consumer dispute rights in Ghana, the EU, the UK, or your local jurisdiction.',
        ],
      },
    ],
  },
};
