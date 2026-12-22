// Terms & Conditions shown to customers on the Create Account screen.
// Each section body is a list of blocks: `{ text, bullets? }`; `bullets` renders
// as an unordered list under the paragraph.
export const TERMS_TITLE = 'Terms & Conditions';
export const TERMS_COMPANY = 'AOTMS Global Pvt. Ltd.';
export const TERMS_UPDATED = 'Last updated 12 December 2026';

export const TERMS_SECTIONS = [
  {
    number: 1,
    heading: 'About these terms',
    blocks: [
      {
        text: 'These Terms & Conditions ("Terms") are a binding agreement between you and AOTMS Global Pvt. Ltd., a private limited company incorporated in India with its office at 2nd Floor, Sri Pothuri Towers, MG Road, near DV Manor, Vijayawada, Andhra Pradesh – 520010, India ("AOTMS", "we", "us").',
      },
      {
        text: 'They govern your access to and use of the AOTMS CRM platform at crm.aotms.com, its mobile app, and the WhatsApp messaging, AI calling, call recording, attendance and related services we provide through it (together, the "Platform").',
      },
      {
        text: 'By ticking "I agree" and signing in, you confirm that you have read, understood and accepted these Terms. If you do not agree, do not sign in or use the Platform.',
      },
    ],
  },
  {
    number: 2,
    heading: 'Who may use the Platform',
    blocks: [
      {
        text: 'The Platform is a business tool. It may only be used by:',
        bullets: [
          'employees, interns and authorised staff of AOTMS ("Staff Users"); and',
          'businesses that have purchased a subscription from AOTMS ("Clients"), and the employees or agents each Client authorises ("Client Users").',
        ],
      },
      {
        text: 'You must be at least 18 years old and legally able to enter into a contract under the Indian Contract Act, 1872. Accounts are created by an administrator; public sign-up is not available.',
      },
      {
        text: 'If you sign in on behalf of a Client, you confirm that you are authorised to accept these Terms for that Client, and the Client is bound by them.',
      },
    ],
  },
  {
    number: 3,
    heading: 'Your account and security',
    blocks: [
      {
        text: 'Your login is personal. Do not share your password, one-time codes or passkey, and do not let anyone else use your account.',
      },
      {
        text: 'You are responsible for all activity carried out under your account until you report a compromise to us.',
      },
      {
        text: 'Tell us immediately at ameen@aotms.com if you suspect unauthorised access, a lost device, or any security incident.',
      },
      {
        text: '"Keep me signed in" should only be used on a device that you alone control.',
      },
      {
        text: 'We may suspend or disable an account to protect the Platform, its users or the people whose data it holds, and we will tell the account holder or their Client administrator where the law allows.',
      },
    ],
  },
  {
    number: 4,
    heading: 'Acceptable use',
    blocks: [
      {
        text: 'You agree to use the Platform only for lawful business purposes and in line with these Terms. You must not:',
        bullets: [
          'upload, message or call anyone using personal data that was not collected lawfully, or use the Platform to send spam or unsolicited commercial communications;',
          'call or message numbers registered on the National Customer Preference Register (DND) for promotional purposes, unless the person has given valid, recorded consent;',
          'impersonate any person or organisation, mislead people about who is contacting them, or hide that a call is made by an automated or AI voice system;',
          'send content that is unlawful, defamatory, obscene, threatening, discriminatory, or that infringes anyone’s intellectual property or privacy;',
          'make promises the business cannot keep — for example, a guaranteed job, admission or financial return — in calls, messages or templates;',
          'try to access data, modules or accounts you are not authorised for, probe or test the Platform’s security, or bypass any access control;',
          'copy, scrape, reverse engineer, resell or sub-license the Platform, or export data in bulk except through the features provided for it;',
          'introduce malware, overload the Platform, or interfere with other users.',
        ],
      },
    ],
  },
  {
    number: 5,
    heading: 'Personal data and privacy',
    blocks: [
      {
        text: 'The Platform processes personal data of leads, students, customers and employees. Everyone who uses it must follow the Digital Personal Data Protection Act, 2023 and the Digital Personal Data Protection Rules, 2025 (as they come into force), and the Information Technology Act, 2000 and its rules.',
      },
      {
        text: 'Roles. For the data a Client puts into the Platform, the Client is the Data Fiduciary and AOTMS acts as its Data Processor, processing that data only on the Client’s instructions and for providing the Platform. For AOTMS’s own institute and staff data, AOTMS is the Data Fiduciary.',
      },
      {
        text: 'Client responsibilities. Each Client must have a lawful basis — normally clear, specific and informed consent — for every lead and contact it uploads, calls or messages; must give those people the notices the law requires; and must honour requests to withdraw consent, correct or erase data.',
      },
      {
        text: 'What we do. We maintain reasonable security safeguards for the Platform, including password and passkey sign-in, encrypted (HTTPS) connections and role-based permissions; we limit access to people who need it; we do not sell personal data; and we will notify affected Clients and, where required, the Data Protection Board of India of a personal data breach without undue delay.',
      },
      {
        text: 'Staff Users. If you are an AOTMS employee or intern, AOTMS processes your work details, attendance, location check-ins made through the app, call activity and performance records to manage employment, payroll and compliance. You may ask us what we hold about you and request correction.',
      },
      {
        text: 'Retention. Data is kept for as long as the Client’s subscription or your employment lasts and as required by law (for example, tax and accounting records), and is then deleted or anonymised. A Client can request an export of its data before its subscription ends.',
      },
      {
        text: 'Data may be stored and processed by our hosting and service providers (for example, cloud hosting, database, WhatsApp Business Platform and telephony partners), who are bound by confidentiality and security obligations. Some providers may process data outside India, where permitted by law.',
      },
    ],
  },
  {
    number: 6,
    heading: 'Calling, call recording and AI calling',
    blocks: [
      {
        text: 'Telecom rules. All calling made through the Platform must comply with the Telecom Commercial Communications Customer Preference Regulations, 2018 (TCCCPR) issued by TRAI, as amended, including registration on the Distributed Ledger Technology (DLT) platform, use of the designated number series for promotional and service calls, respect for DND preferences and permitted calling hours, and declaration of automated (Application-to-Person) calling where required.',
      },
      {
        text: 'Recording. Calls may be recorded and transcribed for quality, training, dispute resolution and record keeping. Users must tell the other party at the start of a call that it may be recorded, and AI-voice calls must disclose that the caller is an automated assistant.',
      },
      {
        text: 'AI calling. AI agents speak only from the information the Client provides. The Client is responsible for the accuracy of its scripts, fees and course or product details, and for having a human available when a call is transferred. AI output can be wrong; important decisions must be confirmed by a person.',
      },
      {
        text: 'Opt-outs. Anyone who asks not to be called or messaged again must be marked as such, and must not be contacted for promotional purposes after that.',
      },
    ],
  },
  {
    number: 7,
    heading: 'WhatsApp messaging',
    blocks: [
      {
        text: 'WhatsApp features use the WhatsApp Business Platform provided by Meta. By using them you also agree to follow Meta’s WhatsApp Business terms and the WhatsApp Business Messaging and Commerce Policies, including:',
        bullets: [
          'messaging only people who have opted in to receive messages from the business on WhatsApp;',
          'using only approved message templates to start conversations outside the customer service window;',
          'stopping messages to anyone who asks to opt out.',
        ],
      },
      {
        text: 'Meta may limit, suspend or ban a phone number for policy breaches or poor quality ratings. AOTMS is not responsible for actions Meta takes, or for conversation charges Meta sets.',
      },
    ],
  },
  {
    number: 8,
    heading: 'Confidentiality',
    blocks: [
      {
        text: 'Lead lists, student and customer records, pricing, scripts, reports and internal documents in the Platform are confidential. You must use them only for your authorised work, must not copy them to personal devices, personal email or messaging accounts, and must not share them with anyone outside your organisation.',
      },
      {
        text: 'For Staff Users, this duty continues after your employment or internship ends, in addition to any confidentiality terms in your offer letter or employment agreement.',
      },
    ],
  },
  {
    number: 9,
    heading: 'Logs and monitoring',
    blocks: [
      {
        text: 'To keep the Platform secure and to meet legal obligations, we may record sign-ins, IP addresses, device information and key actions (such as exports, deletions and permission changes). Administrators of your organisation can see activity on their own workspace. These logs may be used to investigate misuse and may be shared with authorities where the law requires.',
      },
    ],
  },
  {
    number: 10,
    heading: 'Intellectual property',
    blocks: [
      {
        text: 'The Platform, its software, design, logos and content are owned by or licensed to AOTMS Global Pvt. Ltd. You receive a limited, non-exclusive, non-transferable right to use the Platform during your subscription or employment, for the purposes in these Terms.',
      },
      {
        text: 'Clients keep ownership of the data they upload. Clients grant AOTMS the permissions needed to host, process and display that data to provide the Platform.',
      },
    ],
  },
  {
    number: 11,
    heading: 'Subscription fees (Clients)',
    blocks: [
      {
        text: 'Plans, prices, setup fees and usage charges (such as WhatsApp conversations beyond a plan’s allowance and AI calling minutes) are as stated in the Client’s quotation or invoice, plus applicable GST. Fees are payable in advance for the chosen billing period.',
      },
      {
        text: 'Setup fees are non-refundable once setup work has begun. Subscription fees already paid are non-refundable except where the law requires otherwise or AOTMS agrees in writing.',
      },
      {
        text: 'If payment is overdue, AOTMS may suspend access after giving notice. Data is not deleted because of a suspension; see Termination below.',
      },
    ],
  },
  {
    number: 12,
    heading: 'Availability and changes',
    blocks: [
      {
        text: 'We work to keep the Platform available and secure, but it is provided "as is" and "as available". Planned maintenance, third-party outages (for example, telecom networks, Meta, or cloud providers) and events outside our control may cause interruptions.',
      },
      {
        text: 'We may improve, change or withdraw features. If a change materially reduces a paid feature, we will give Clients reasonable notice.',
      },
    ],
  },
  {
    number: 13,
    heading: 'Liability',
    blocks: [
      {
        text: 'Nothing in these Terms limits liability that cannot be limited under Indian law, including liability for fraud.',
      },
      {
        text: 'Subject to that, AOTMS is not liable for indirect or consequential losses, or for loss of profit, revenue, business or goodwill. AOTMS’s total liability to a Client for any claim relating to the Platform is limited to the fees that Client paid AOTMS in the 12 months before the claim arose.',
      },
      {
        text: 'Each Client is responsible for, and will compensate AOTMS against, claims, penalties and losses arising from the Client’s or its users’ breach of these Terms, of telecom, data protection or WhatsApp rules, or from data the Client uploaded without a lawful basis.',
      },
    ],
  },
  {
    number: 14,
    heading: 'Suspension and termination',
    blocks: [
      {
        text: 'You or your administrator may close your account at any time. AOTMS may suspend or end access for a breach of these Terms, non-payment, a legal requirement, or to protect people or the Platform.',
      },
      {
        text: 'When a Client subscription ends, the Client may request an export of its data within 30 days. After that period, its data is deleted from active systems, except where we must keep it by law; backups are overwritten in the normal cycle.',
      },
      {
        text: 'When a Staff User leaves AOTMS, their access is removed and any company data on their devices must be deleted or returned.',
      },
    ],
  },
  {
    number: 15,
    heading: 'Grievances and contact',
    blocks: [
      {
        text: 'If you have a complaint about the Platform or about how personal data is handled, contact our Grievance Officer:',
      },
      {
        text: 'AOTMS Global Pvt. Ltd., 2nd Floor, Sri Pothuri Towers, MG Road, near DV Manor, Vijayawada, Andhra Pradesh – 520010, India',
      },
      {
        text: 'Email: ameen@aotms.com',
      },
      {
        text: 'Phone: +91 8019952233',
      },
      {
        text: 'We will acknowledge a grievance promptly and aim to resolve it within the time limits set by the IT Act rules and the DPDP Rules. If you are not satisfied, you may approach the Data Protection Board of India once it is accepting complaints in your matter.',
      },
    ],
  },
  {
    number: 16,
    heading: 'Governing law and disputes',
    blocks: [
      {
        text: 'These Terms are governed by the laws of India. The parties will first try to resolve any dispute in good faith. If it is not resolved within 30 days, the courts at Vijayawada, Andhra Pradesh, will have exclusive jurisdiction.',
      },
    ],
  },
  {
    number: 17,
    heading: 'Changes to these Terms',
    blocks: [
      {
        text: 'We may update these Terms to reflect changes in the law or the Platform. The date at the top shows when they last changed. If a change is material, you will be asked to accept the new Terms the next time you sign in.',
      },
      {
        text: 'If any part of these Terms is found unenforceable, the rest remains in force. A Client’s signed agreement with AOTMS, if any, prevails over these Terms where the two conflict.',
      },
    ],
  },
];
