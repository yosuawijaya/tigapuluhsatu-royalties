"use client";

import { createContext, useContext } from "react";
import { AppShell, type AppShellUser } from "./AppShell";

const UserContext = createContext<AppShellUser | null>(null);

export function UserProvider({
  user,
  children,
}: {
  user: AppShellUser;
  children: React.ReactNode;
}) {
  return <UserContext.Provider value={user}>{children}</UserContext.Provider>;
}

export function usePortalUser(): AppShellUser {
  const user = useContext(UserContext);
  if (!user) {
    throw new Error("usePortalUser must be used within UserProvider");
  }
  return user;
}

export function PortalPage({
  title,
  subtitle,
  hidePageHeader = false,
  children,
}: {
  title: string;
  subtitle?: string;
  hidePageHeader?: boolean;
  children: React.ReactNode;
}) {
  const user = usePortalUser();
  return (
    <AppShell
      user={user}
      title={title}
      subtitle={subtitle}
      hidePageHeader={hidePageHeader}
    >
      {children}
    </AppShell>
  );
}
