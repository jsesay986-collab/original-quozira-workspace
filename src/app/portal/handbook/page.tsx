import { requireClientProfile } from "@/lib/auth/guards";
import { Card, PageHeader } from "@/components/ui";

export const metadata = {
  title: "Client portal guide | Quozira Workspace",
};

export default async function ClientHandbookPage() {
  await requireClientProfile();

  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <PageHeader
        eyebrow="Client guide"
        title="Using the Client Portal"
        description="A short guide to work requests, projects, tasks and support."
      />

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Sign in safely</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">
          <li>Use the invited email and password for this account.</li>
          <li>Complete MFA if your account has it enabled.</li>
          <li>Keep passwords and MFA codes private.</li>
          <li>Contact Quozira if access is suspended or unexpected.</li>
        </ol>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Submit a work request</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">
          <li>Open Work requests.</li>
          <li>Choose the relevant service and give the request a clear title.</li>
          <li>Explain the desired work and result.</li>
          <li>Submit once and track the status.</li>
        </ol>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Use support tickets</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">
          <li>Open Support tickets.</li>
          <li>Describe the issue clearly and avoid duplicate tickets.</li>
          <li>Attach only permitted PDF, JPEG or PNG files.</li>
          <li>Reply in the ticket so the team can keep the full history.</li>
        </ol>
      </Card>

      <Card className="space-y-3 border-amber-200 bg-amber-50">
        <h2 className="text-lg font-semibold text-amber-950">Keep secrets out</h2>
        <p className="text-sm leading-6 text-amber-900">
          Never place passwords, MFA codes or mailbox credentials in work requests,
          tickets or messages. You can see only your company&apos;s permitted information.
        </p>
      </Card>
    </div>
  );
}
