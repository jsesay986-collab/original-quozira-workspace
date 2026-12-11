export type WorkspaceGuide = {
  id: string;
  number?: number;
  title: string;
  description: string;
  status: "Owner action" | "Planning" | "Implemented locally" | "Pending review";
};

export const workspaceGuides: WorkspaceGuide[] = [
  { id: "secret-key-backups", number: 1, title: "Secret key and backups", description: "Owner-only key and backup-plan check before real records are entered.", status: "Owner action" },
  { id: "backups-exports", number: 2, title: "Backups and data export", description: "Audit-logged CSV exports and the backup routine.", status: "Implemented locally" },
  { id: "production-project", number: 3, title: "Separate production project", description: "Migration order and manual Supabase, Vercel, DNS and email settings.", status: "Planning" },
  { id: "staff-mfa", number: 4, title: "Staff-wide MFA", description: "AAL2 rollout for manager, employee and accountant accounts.", status: "Planning" },
  { id: "admin-recovery", number: 5, title: "Admin recovery", description: "Audited recovery and a second active Super Administrator.", status: "Pending review" },
  { id: "offboarding-onboarding", number: 6, title: "Offboarding and onboarding", description: "Staff reassignment, mailbox exit checklist and client setup checklist.", status: "Planning" },
  { id: "privacy-deletion", number: 7, title: "Privacy and deletion", description: "Data inventory, anonymisation design and professional review questions.", status: "Pending review" },
  { id: "monitoring", number: 8, title: "Monitoring", description: "Health checks, safe logs, failed-login review and audit review.", status: "Planning" },
  { id: "email-notifications", number: 9, title: "Email and notifications", description: "Zoho limits, rate limits, sending logs and real-test requirements.", status: "Owner action" },
  { id: "language", number: 10, title: "Language support", description: "Decision and future internationalisation structure.", status: "Owner action" },
  { id: "mobile", number: 11, title: "Mobile design", description: "Phone-width testing checklist for every main screen.", status: "Planning" },
  { id: "handbook", number: 12, title: "Handbook and training", description: "Plain-language guides for admins, accountants, agents and clients.", status: "Implemented locally" },
  { id: "contracts-policies", number: 13, title: "Contracts and policies", description: "Lawyer-review outlines for service, privacy and data-processing terms.", status: "Pending review" },
  { id: "costs", number: 14, title: "Costs", description: "Provider categories with blank price fields.", status: "Planning" },
  { id: "security-review", number: 15, title: "Independent security review", description: "Tables, grants, rollback tests, threat model and open issues.", status: "Pending review" },
  { id: "pilot", number: 16, title: "Pilot", description: "Two or three clients, success measures and stop conditions.", status: "Planning" },
  { id: "github-security", number: 17, title: "Private GitHub and secrets", description: "Private repository, ignored environment files and history scan checks.", status: "Owner action" },
];
