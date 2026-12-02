import { Eyebrow } from "@/components/ui/eyebrow";
import { EmailAdminTabs } from "@/components/admin/email/EmailAdminTabs";
import { WorkspaceFrame } from "@/components/admin/workspace/workspace-frame";
import { Heading, P } from "@/components/marketing/Typography";

export const metadata = { title: "Email | RefreeG Admin" };

export default function AdminNotificationsPage() {
  return (
    <WorkspaceFrame className="space-y-6">
      <div className="space-y-1">
        <Eyebrow>Notifications</Eyebrow>
        <Heading as="h1" size="subsection">
          Email
        </Heading>
        <P className="text-ink/60">
          Send announcements and choose which events send an email.
        </P>
      </div>
      <EmailAdminTabs />
    </WorkspaceFrame>
  );
}
