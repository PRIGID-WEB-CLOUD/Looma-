# Looma — Internal Moderation Handbook & Enforcement Playbook

**Version:** `2026-12-18`  
**Audience:** Looma Trust & Safety Moderators, Admins, Super Admins (`admin/`)  
**Companion Public Policies:** Community Standards (`/guidelines`), Content Moderation Policy (`/legal/moderation`), Account Suspension & Termination Policy (`/legal/suspension`), Appeals Policy (`/legal/appeals`)

> This handbook defines Looma's uniform enforcement ladder, violation-to-action mapping across all 16 Community Standards categories, critical safety escalation protocols, and EU DSA Art. 17 Statement of Reasons templates. Structured data mirroring this playbook is rendered directly inside the Admin Console (`admin/components/ModerationHandbookSection.tsx` and `src/legal/moderationHandbook.ts`).

---

## 1. Eight-Level Platform Enforcement Ladder

Moderators apply proportionate, consistent actions based on severity, intent, harm, and prior strike history. Severe or illegal violations bypass early steps immediately.

| Level | Action | Code / Account Effect | Typical Trigger |
|---|---|---|---|
| **1** | **Warning** | Formal notice logged in moderation history; no feature lock | First-time minor or borderline violation (e.g., light spam, unintentional uncivil comment) |
| **2** | **Content Removal** | Post, comment, story, bio, ad, or audio room removed/closed | Clear violation of Community Standards, Copyright/Trademark, or AUP |
| **3** | **Content Restriction** | Reduced distribution, interstitial warning, or age/sensitivity restriction | Borderline graphic/sensitive material or unverified viral claims |
| **4** | **Temporary Account Restriction** | `status = 'restricted'` (time-bound block on posting, commenting, messaging, or Live Audio hosting) | Repeated Level 1–2 violations, harassment patterns, or Live Audio host negligence |
| **5** | **Temporary Suspension** | `status = 'suspended'` (full login/interaction lock for 24h–30d) | Serious policy breach, repeated restrictions, coordinated spam, or hate speech |
| **6** | **Permanent Suspension** | `status = 'banned'` (indefinite lock, pending appeal review) | Severe abuse, repeated suspensions, impersonation/fraud rings, repeat IP infringement |
| **7** | **Account Termination** | Permanent removal of account access & associated content/media + ban evasion prevention | Zero-tolerance violations: CSAM/CSAE, credible violence/terrorism, NCII/sextortion, severe financial scams |
| **8** | **Appeal & Review** | Independent human review via `appeals` queue with documented outcome | Any enforcement action where user submits a timely appeal (except where legally barred) |

---

## 2. Violation-to-Action Matrix (All 16 Community Standards Categories)

| # | Category (`ReportCategory`) | Default Priority | Standard First-Offense Action | Repeat / Aggravated Action | Mandatory Legal Escalation |
|---|---|---|---|---|---|
| 1 | `csam_child_safety` (CSAM & Child Endangerment) | **CRITICAL** | **Level 7 — Immediate Termination** + content purge & evidence preservation | Permanent ban + device/account ban evasion block | **YES:** NCMEC CyberTipline & Ghana CSA / Law Enforcement immediately |
| 2 | `sexual_exploitation` (Sexual Exploitation, NCII, Sextortion) | **CRITICAL** | **Level 6–7 — Permanent Suspension / Termination** + immediate content removal | Permanent termination | **YES** where non-consensual intimate imagery, trafficking, or extortion occurs |
| 3 | `self_harm` (Suicide & Self-Harm Encouragement/Instruction) | **CRITICAL** | **Level 2 — Immediate Removal** + crisis helpline prompt (if user at risk) or **Level 5–7** (if encouraging/instructing others) | Permanent suspension / termination | **YES** if imminent risk of loss of life |
| 4 | `violence_threats` (Credible Threats, Violence, Terrorism) | **HIGH / CRITICAL** | **Level 2 + Level 5–7** depending on credibility and specificity | Permanent termination | **YES** for credible imminent threats of physical harm |
| 5 | `privacy_doxxing` (Doxxing & Private Info Exposure) | **HIGH** | **Level 2 — Immediate Removal** + **Level 4–5** | Permanent suspension | Escalate if paired with threats or stalking |
| 6 | `scam_fraud` (Scams, Phishing, Financial Fraud) | **HIGH** | **Level 2 + Level 5–7** (immediate termination for organized fraud/phishing) | Permanent termination | Escalate large-scale fraud to Ghana CSA / law enforcement |
| 7 | `hate_speech` (Hate Speech & Dehumanizing Discrimination) | **HIGH** | **Level 2 + Level 4–5** (Level 6 for incitement to violence) | Permanent suspension | Escalate incitement to violence |
| 8 | `harassment` (Harassment, Bullying & Stalking) | **MEDIUM / HIGH** | **Level 1–2** (minor) or **Level 4–5** (targeted/coordinated) | Permanent suspension | Escalate credible stalking/threats |
| 9 | `nudity` (Non-Permitted Nudity & Sexually Explicit Content) | **MEDIUM** | **Level 2 — Removal** + **Level 1 or 4** | Temporary -> Permanent suspension | Escalate immediately if any minor may be depicted |
| 10 | `dangerous_activities` (Dangerous Acts & Regulated Goods) | **HIGH** | **Level 2 — Removal** + **Level 4–5** | Permanent suspension | Escalate illegal weapons/narcotics trafficking |
| 11 | `illegal_activity` (Illegal Goods, Services & Criminal Acts) | **HIGH** | **Level 2 + Level 5–7** | Permanent termination | Preserve records per Law Enforcement Policy |
| 12 | `impersonation` (Impersonation & Fake Accounts) | **MEDIUM / HIGH** | **Level 2/4** (rename/remove parody ambiguity) or **Level 6** (deceptive impersonation) | Permanent suspension | Escalate government/financial impersonation scams |
| 13 | `manipulated_media` (Deceptive Deepfakes & Synthetic Media) | **MEDIUM / HIGH** | **Level 2–3** (label/remove) + **Level 4–5** for malicious election/defamation/NCII deepfakes | Permanent suspension | Escalate non-consensual sexual deepfakes as Priority Critical |
| 14 | `misinformation` (Harmful Misinformation & Civic/Health Deception) | **MEDIUM** | **Level 3** (restriction/context) or **Level 2** (high-harm medical/election interference) | Level 4 -> Level 5 | None unless tied to fraud/imminent harm |
| 15 | `spam` (Spam & Artificial Engagement) | **LOW / MEDIUM** | **Level 1–2** + **Level 4** for automated bots | Permanent suspension for bot farms | None unless credential stuffing / DDoS |
| 16 | `copyright` / `trademark` (Intellectual Property Violations) | **MEDIUM** | **Level 2 — Takedown** upon valid notice + strike logged | Repeat-infringer **Level 6 — Permanent Suspension** | Follow counter-notice & Ghana Act 690 / DMCA-style workflow |

---

## 3. Live Audio Podcast Room Moderation Protocol

Because Looma Live Audio is **real-time and not recorded by Looma**, moderators rely on live room inspection, user reports (`targetType: 'podcastRoom'`), participant metadata, and host enforcement history:
1. **Immediate Room Closure:** Admins may close an active room immediately for CSAM, credible violence, severe hate speech, doxxing, or fraud.
2. **Host Accountability:** Hosts are responsible for moderating invited speakers using in-room Mute and Remove Speaker controls. Hosts who knowingly facilitate prohibited speech or fail to remove abusive speakers after reports receive Level 4–6 enforcement.
3. **Unauthorized Recording Reports:** Users confirmed to be covertly recording private audio rooms and redistributing clips without consent face Level 2 content removal + Level 4–5 account sanctions.

---

## 4. Critical Safety Incident Escalation Runbook

| Incident Type | Target SLA | Mandatory Steps |
|---|---|---|
| **CSAM / CSAE (`csam_child_safety`)** | **< 1 hour** (Immediate) | 1. Remove/quarantine content from public view immediately.<br>2. **Do NOT download, share, or copy media locally.**<br>3. Terminate perpetrator account and block related identifiers.<br>4. Preserve minimal lawful metadata (account ID, timestamps, IP logs) in restricted admin preservation log.<br>5. Escalate immediately to Super Admin / Legal Lead for mandatory reporting to **NCMEC CyberTipline** and **Ghana Cyber Security Authority (CSA)**. |
| **Imminent Suicide / Self-Harm or Credible Threat of Violence** | **< 1 hour** | 1. Remove instructional/encouraging content immediately.<br>2. For credible imminent threat to life, escalate to Super Admin for emergency law enforcement disclosure under the Law Enforcement Policy.<br>3. Log every step in `adminAuditLogs`. |
| **NCII / Sextortion / Doxxing** | **< 4 hours** | 1. Immediately remove exposed imagery or private personal data.<br>2. Permanently suspend extortionist accounts.<br>3. Provide reporter with safety & reporting confirmation without exposing reporter identity. |
| **Account Takeover / Suspected Data Breach** | **< 4 hours** | 1. Freeze compromised accounts/routes immediately.<br>2. Trigger the Data Breach Response Runbook (`docs/legal/PRIVACY_AND_DATA_PROTECTION_FRAMEWORK.md` § 6). |

---

## 5. Statement of Reasons Templates (Aligned with EU DSA Art. 17)

Every moderation decision recorded in `admin/` should provide the affected user a clear, specific explanation covering: (1) action taken, (2) exact policy violated, (3) factual basis (never exposing reporter identity), (4) whether automation was used (currently **Human Review Only**), and (5) appeal instructions.

- **Content Removal:** *"Your [post/comment/story/message] was removed because our moderation team determined it violates Looma's [Policy Name — Section]. Specifically, [brief factual summary]. This decision was made by a human reviewer. If you believe this was a mistake, you may submit an appeal within 30 days in Settings -> Privacy & Data Rights -> Account Standing & Appeals."*
- **Temporary Restriction / Suspension:** *"Your account has been [restricted/suspended] for [duration] under Looma's [Policy Name] due to [factual summary]. This decision was made by a human reviewer. You may appeal this decision via Settings -> Privacy & Data Rights -> Account Standing & Appeals."*
- **Permanent Suspension / Termination:** *"Your Looma account has been permanently [suspended/terminated] for [severe/repeated] violations of Looma's [Policy Name]. This decision was made by a human reviewer. Where eligible under our Appeals Policy, you may request an independent review within 30 days by contacting `prigidholdings@gmail.com` or using the in-app appeal form."*
- **Copyright / Trademark Takedown:** *"We removed [item] following a rights-holder notice alleging infringement under Looma's [Copyright/Trademark] Policy (Reference: [Report ID]). If you believe the removal was erroneous or authorized, you may submit a counter-notice as described in `/legal/copyright`."*
