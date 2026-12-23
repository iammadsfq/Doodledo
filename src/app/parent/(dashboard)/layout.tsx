import { ParentWorkspaceProvider } from "@/components/parent/ParentWorkspaceContext";
import { ParentShell } from "@/components/parent/ParentShell";

export default function ParentDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ParentWorkspaceProvider>
      <ParentShell>{children}</ParentShell>
    </ParentWorkspaceProvider>
  );
}
