import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { UserProvider } from "@/components/ui/UserContext";

export default async function ArtistLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "artist") {
    redirect("/admin");
  }

  return <UserProvider user={user}>{children}</UserProvider>;
}
