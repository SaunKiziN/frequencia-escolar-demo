export type AppRole = "admin" | "gestao";

export interface AuthProfile {
  id: string;
  fullName: string;
  role: AppRole;
  active: boolean;
}

export interface AppShellUser {
  displayName: string;
  role: AppRole;
  roleLabel: string;
}

const roleLabels: Record<AppRole, string> = {
  admin: "Administrador",
  gestao: "Gestão",
};

export function getRoleLabel(role: AppRole) {
  return roleLabels[role];
}

export function getProfileDisplayName(profile: Pick<AuthProfile, "fullName">) {
  const trimmedName = profile.fullName.trim();

  return trimmedName || "Usuário";
}

export function toAppShellUser(profile: AuthProfile): AppShellUser {
  return {
    displayName: getProfileDisplayName(profile),
    role: profile.role,
    roleLabel: getRoleLabel(profile.role),
  };
}
