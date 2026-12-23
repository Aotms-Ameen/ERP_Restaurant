/**
 * Terms & Conditions shown on the sign-in screen and rendered in full on
 * /legal/terms. Kept as data so the modal and the full page cannot drift apart.
 *
 * Each block is either a paragraph (string) or a bullet list (string[]).
 */
export const TERMS_LAST_UPDATED = "12 December 2026";

export const TERMS_COMPANY = {
  legalName: "AOTMS Global Private Limited",
  shortName: "AOTMS",
  address:
    "2nd Floor, Sri Pothuri Towers, MG Road, near DV Manor, Vijayawada – 520010, Andhra Pradesh, India",
  email: "ameen@aotms.com",
  platformUrl: "https://whatsapp.aotms.com",
} as const;

export type TermsBlock = string | string[];

export type TermsSection = {
  id: string;
  title: string;
  blocks: TermsBlock[];
};

export const TERMS_SECTIONS: TermsSection[] = [
  {
    id: "about-these-terms",
    title: "About these terms",
    blocks: [
      "These Terms & Conditions (“Terms”) are a binding agreement between you and AOTMS Global Private Limited, a private limited company incorporated in India with its office at 2nd Floor, Sri Pothuri Towers, MG Road, near DV Manor, Vijayawada – 520010, Andhra Pradesh, India (“AOTMS”, “we”, “us”, “our”).",
      "They govern your access to and use of the AOTMS WhatsApp automation platform at whatsapp.aotms.com, its mobile interfaces, and any related services we provide (together, the “Platform”).",
      "By signing in, creating an account, or using the Platform you confirm that you have read, understood, and agreed to these Terms. If you use the Platform on behalf of a business, you accept these Terms for that business as well.",
    ],
  },
  {
    id: "who-may-use-the-platform",
    title: "Who may use the Platform",
    blocks: [
      "You must be at least 18 years old and legally able to enter into a binding contract to use the Platform.",
      "The Platform is intended for businesses and their authorised users, such as employees, agents, and contractors who are permitted to manage the business's WhatsApp communications.",
      "Accounts are provisioned for a business. Owners and administrators can invite team members and control their access and roles.",
      "You are responsible for ensuring that every authorised user of your account complies with these Terms.",
    ],
  },
  {
    id: "your-account-and-security",
    title: "Your account and security",
    blocks: [
      "You must provide accurate information when registering or updating your account and keep it current.",
      "You are responsible for keeping your login credentials confidential and for all activity that happens under your account. Do not share accounts between people; invite each user separately.",
      "Notify us immediately at ameen@aotms.com if you suspect unauthorised access to your account or workspace.",
      "We may require strong passwords, email verification, or additional authentication measures to protect the Platform.",
    ],
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    blocks: [
      "You must use the Platform in compliance with applicable laws, the Meta WhatsApp Business Platform terms and policies, and any applicable telecom, marketing, and anti-spam rules.",
      "You may not use the Platform to send unlawful, misleading, harassing, infringing, or malicious content, or to contact people who have not given the consent required by law and Meta policy.",
      "You must honour opt-outs, block requests, and do-not-disturb preferences promptly.",
      [
        "Reverse engineer, copy, resell, or white-label the Platform without our written permission.",
        "Attempt to gain unauthorised access to the Platform or interfere with its operation, security, or availability.",
        "Scrape, overload, or automate access to the Platform in a way that degrades service for others.",
      ],
    ],
  },
  {
    id: "personal-data-and-privacy",
    title: "Personal data and privacy",
    blocks: [
      "Our Privacy Policy at whatsapp.aotms.com/legal/privacy explains what personal data we collect, how we use it, and the choices available to you.",
      "For account, billing, and usage data, AOTMS acts as a data controller. For the messages, contacts, and customer data your business handles through the Platform, your business is the controller and AOTMS processes that data on your instructions as a processor.",
      "Your business is responsible for obtaining required consents from its customers and for responding to requests from those individuals.",
      "We apply reasonable technical and organisational safeguards, and we may process data in India and in other locations where our service providers operate.",
    ],
  },
  {
    id: "automation-ai-and-replies",
    title: "Automation, AI assistants and replies",
    blocks: [
      "The Platform can generate automated replies, suggested answers, summaries, and other content using AI and rule-based automation. Such output may be inaccurate or incomplete.",
      "Your business remains responsible for configuring, reviewing, and supervising automations, and for deciding whether to send any AI-drafted content to its customers.",
      "You must not use AI features to make decisions about individuals in ways that require human review under applicable law, or to process data categories that you are not permitted to process.",
      "We may log prompts, outputs, and automation runs for a limited period to operate, secure, and improve the Platform, as described in the Privacy Policy.",
    ],
  },
  {
    id: "whatsapp-messaging",
    title: "WhatsApp messaging",
    blocks: [
      "Messaging on the Platform runs through Meta's official WhatsApp Business Platform and Cloud API. Your use of messaging is also subject to Meta's terms and policies.",
      "We do not control Meta's availability, template approvals, phone number verification, quality ratings, messaging limits, or policy enforcement decisions, and we are not responsible for them.",
      "Your business is responsible for the content of its templates, campaigns, and conversations, for maintaining opt-in records, and for honouring opt-outs.",
      "Charges imposed by Meta for messages or conversations are separate from AOTMS subscription fees unless your order says otherwise.",
    ],
  },
  {
    id: "confidentiality",
    title: "Confidentiality",
    blocks: [
      "Each party will protect the other party's confidential information with reasonable care and use it only to provide or receive the Platform.",
      "This does not apply to information that is publicly available, independently developed, or required to be disclosed by law, provided the disclosing party is notified where lawful.",
      "We may name your business as a customer or use your logo only with your prior written permission.",
    ],
  },
  {
    id: "logs-and-monitoring",
    title: "Logs and monitoring",
    blocks: [
      "We record technical and usage logs — such as sign-in events, API requests, message delivery events, and configuration changes — to operate, secure, and support the Platform.",
      "We may monitor usage to detect misuse, fraud, or security incidents, and for capacity planning and troubleshooting.",
      "Logs are retained as described in the Privacy Policy and may be disclosed where required by law or to enforce these Terms.",
    ],
  },
  {
    id: "intellectual-property",
    title: "Intellectual property",
    blocks: [
      "AOTMS and its licensors own the Platform, including its software, design, documentation, and trademarks. These Terms do not transfer any ownership rights in the Platform to you.",
      "Subject to these Terms and an active subscription, we grant your business a non-exclusive, non-transferable, revocable right for its authorised users to use the Platform for internal business purposes.",
      "You retain ownership of your business data, message templates, and content. You grant us a limited licence to host, process, and transmit that content solely to provide the Platform to you.",
    ],
  },
  {
    id: "subscription-fees",
    title: "Subscription fees (Clients)",
    blocks: [
      "Access to the Platform is provided under a paid plan or order form. Fees, billing cycle, and included usage are set out in your plan or order.",
      "Fees are exclusive of applicable taxes, including GST, unless stated otherwise, and are payable in advance.",
      "Fees are non-refundable except as described in our Refund Policy or required by law. We may change fees with prior notice, effective from your next renewal.",
      "Unpaid or overdue invoices may lead to suspension of access. Meta messaging charges are billed separately unless your order says otherwise.",
    ],
  },
  {
    id: "availability-and-changes",
    title: "Availability and changes",
    blocks: [
      "We work to keep the Platform available, but we do not guarantee uninterrupted or error-free operation. Maintenance, updates, and outages of third-party services may interrupt access.",
      "We may modify, add, or discontinue features with reasonable notice where practicable. If we materially reduce a paid feature during your paid term, you may be entitled to a pro-rata credit.",
      "We are not responsible for changes Meta makes to the WhatsApp Business Platform or its APIs that affect messaging features.",
    ],
  },
  {
    id: "liability",
    title: "Liability",
    blocks: [
      "To the maximum extent permitted by law, the Platform is provided “as is”, and we disclaim implied warranties of merchantability, fitness for a particular purpose, and non-infringement.",
      "We are not liable for indirect, incidental, special, or consequential losses, or for loss of profits, goodwill, business, or data.",
      "Our total aggregate liability for claims relating to the Platform is limited to the fees paid to AOTMS for the three months preceding the event giving rise to the claim.",
      "Nothing in these Terms limits liability that cannot be limited by law, including fraud, wilful misconduct, or death or personal injury.",
    ],
  },
  {
    id: "suspension-and-termination",
    title: "Suspension and termination",
    blocks: [
      "You may stop using the Platform and cancel at the end of your billing cycle in line with your plan or order.",
      "We may suspend or terminate access if you materially breach these Terms, fail to pay amounts due, or where required by law or by Meta. Where practicable, we will give notice and an opportunity to remedy the issue.",
      "On termination, your right to use the Platform ends. We may make data available for export and then delete it as described in the Privacy Policy.",
      "The sections on confidentiality, intellectual property, liability, and governing law survive termination.",
    ],
  },
  {
    id: "grievances-and-contact",
    title: "Grievances and contact",
    blocks: [
      "Questions about these Terms or complaints about the Platform may be sent to our Grievance Officer:",
      [
        "AOTMS Global Private Limited, 2nd Floor, Sri Pothuri Towers, MG Road, near DV Manor, Vijayawada – 520010, Andhra Pradesh, India.",
        "Email: ameen@aotms.com",
      ],
      "We aim to acknowledge grievances within 48 hours and resolve them within 30 days, or within the timeline required by applicable law.",
    ],
  },
  {
    id: "governing-law-and-disputes",
    title: "Governing law and disputes",
    blocks: [
      "These Terms are governed by the laws of India.",
      "Subject to any mandatory provisions of law, the courts at Vijayawada, Andhra Pradesh have exclusive jurisdiction over disputes arising out of or in connection with these Terms or the Platform.",
      "Before starting formal proceedings, the parties will attempt in good faith to resolve any dispute through discussion for at least 30 days.",
    ],
  },
  {
    id: "changes-to-these-terms",
    title: "Changes to these Terms",
    blocks: [
      "We may update these Terms to reflect changes to the Platform, applicable law, or Meta's requirements.",
      "Updated Terms will be published on this page and in the sign-in terms with a revised “Last updated” date. Where changes are material, we will give notice by email or in the Platform at least 14 days before they take effect where required by law.",
      "Continued use of the Platform after the effective date means you accept the updated Terms. If you do not agree, you should stop using the Platform and cancel your subscription.",
    ],
  },
];
