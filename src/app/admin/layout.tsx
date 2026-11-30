import { redirect } from "next/navigation";
import { canPerformAdminAction, getSessionUser } from "@/lib/auth";
import { UserProvider } from "@/components/ui/UserContext";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (!canPerformAdminAction(user)) {
    redirect("/artist");
  }

  return <UserProvider user={user}>{children}</UserProvider>;
}
