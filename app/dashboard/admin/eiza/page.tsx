import { WorkspaceFrame } from "@/components/admin/workspace/workspace-frame";
import { EizaSupplyWorkspace } from "@/components/admin/eiza/eiza-supply-workspace";

export const metadata = { title: "EIZA coins" };

export default function AdminEizaPage() {
  return (
    <WorkspaceFrame>
      <EizaSupplyWorkspace />
    </WorkspaceFrame>
  );
}
