import type { FaqGroup, FaqItem } from './types';

export const FAQ_GROUPS: FaqGroup[] = [
  'General',
  'Projects',
  'Useful Tools',
  'Accounts & Credits',
  'Privacy & Processing',
  'Support',
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-item-1',
    group: 'General',
    question: '1. What is NYRVEN?',
    answer:
      'NYRVEN is a personal software studio and digital workspace for showcasing software projects, mini projects, creative experiments, and useful browser-based tools.',
  },
  {
    id: 'faq-item-2',
    group: 'General',
    question: '2. What can I find on NYRVEN?',
    answer:
      'Visitors can explore software projects, mini projects, useful utilities, technical documentation, creative work, and ways to support independent development.',
  },
  {
    id: 'faq-item-3',
    group: 'Projects',
    question: '3. Are the projects available to use?',
    answer:
      "Availability depends on each project's status and configured destination. Visitors can open a project's detail page to understand its purpose, features, requirements, and available destination.",
  },
  {
    id: 'faq-item-4',
    group: 'Projects',
    question: '4. What do ACTIVE and ENDED mean?',
    answer:
      'ACTIVE means the project is still maintained or monitored by the developer. ENDED means active monitoring or maintenance has stopped. It does not automatically mean the application is offline.',
  },
  {
    id: 'faq-item-5',
    group: 'Projects',
    question: '5. Why does each project have its own detail page?',
    answer:
      'Each project has an internal NYRVEN detail page containing its overview, features, technical information, previews, and destination link so visitors can understand the software before leaving NYRVEN.',
  },
  {
    id: 'faq-item-6',
    group: 'Useful Tools',
    question: '6. Are Useful Tools free to use?',
    answer:
      'Availability and potential credit requirements may differ by tool. Each tool workspace displays whether an operation is free or requires credits before you run it.',
    policyNote: 'Editable policy · Final per-tool credit rules are configured per workspace',
  },
  {
    id: 'faq-item-7',
    group: 'Useful Tools',
    question: '7. Why do different tools have different interfaces?',
    answer:
      'Each tool has a workspace designed around its actual task. Image tools, document tools, video/audio utilities, and developer utilities require different controls and workflows.',
  },
  {
    id: 'faq-item-8',
    group: 'Useful Tools',
    question: '8. Can I suggest a new tool?',
    answer:
      'Yes. Visitors can use the configured contact or bug-report channel to submit tool ideas and suggestions. Suggestions are reviewed based on scope and feasibility, though not every request can be guaranteed for implementation.',
  },
  {
    id: 'faq-item-9',
    group: 'Accounts & Credits',
    question: '9. Do I need an account to use NYRVEN?',
    answer:
      'No account is required to browse projects or try eligible tools. Guests receive a one-time 500-credit starter allowance, while registered accounts use their configured tier allowance.',
  },
  {
    id: 'faq-item-10',
    group: 'Accounts & Credits',
    question: '10. What are credits used for?',
    answer:
      'Credits are used by supported tools according to their displayed processing cost. The exact credit cost is shown inside the tool workspace before you start an operation.',
  },
  {
    id: 'faq-item-11',
    group: 'Accounts & Credits',
    question: '11. What is the difference between Daily Credits and Purchased Credits?',
    answer:
      "Daily Credits are subject to the account's tier allowance and scheduled refill-to-cap behavior. Purchased Credits are stored separately and remain available permanently, subject to the platform's actual transaction and adjustment rules.",
  },
  {
    id: 'faq-item-12',
    group: 'Accounts & Credits',
    question: '12. When do Daily Credits refill?',
    answer:
      "Daily Credits refill only up to the account's tier cap on the scheduled reset using WIB (Western Indonesian Time), rather than stacking or adding the full cap on top of unused credits.",
  },
  {
    id: 'faq-item-13',
    group: 'Privacy & Processing',
    question: '13. Are uploaded files processed locally or on a server?',
    answer:
      'Processing depends on the selected tool. Some utilities run directly in your browser, while others require server-side processing. Each tool workspace discloses the actual processing method used.',
  },
  {
    id: 'faq-item-14',
    group: 'Privacy & Processing',
    question: '14. Are my files stored after processing?',
    answer:
      'Retention behavior depends on the implemented backend and tool workflow. Specific retention rules will be documented per workspace once server-side processing policies are finalized.',
    policyNote: 'Editable policy · Placeholder until retention behavior is confirmed',
  },
  {
    id: 'faq-item-15',
    group: 'Support',
    question: '15. How can I report a bug?',
    answer:
      'Visitors can use the Report Bug page and provide the affected page or tool, issue type, description, and reproduction steps where possible.',
  },
  {
    id: 'faq-item-16',
    group: 'Support',
    question: '16. How can I support NYRVEN?',
    answer:
      'Visitors can use the configured support methods displayed on the website, such as QRIS, Sociabuzz, and PayPal, using the verified payment details shown in the Developer Support section.',
  },
];
