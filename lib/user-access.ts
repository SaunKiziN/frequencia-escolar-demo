import type { AppRole } from "@/lib/auth/types";

export interface UserAccess {
  id: string;
  full_name: string;
  email: string | null;
  role: AppRole;
  active: boolean;
  updated_at: string;
}
export type UserAccessFilter = "active" | "inactive" | "all";

export function filterUsersByAccess<T extends { active: boolean }>(users: T[], filter: UserAccessFilter): T[] {
  return users.filter((user) => filter === "all" || user.active === (filter === "active"));
}

export type AccessActionResult = { status: "success" | "error"; message: string };
export type InviteAccessInput = { fullName: string; email: string; role: AppRole };
export type UpdateAccessInput = {
  userId: string;
  role: AppRole;
  active: boolean;
  updatedAt: string;
};

export function isAppRole(value: unknown): value is AppRole {
  return value === "admin" || value === "gestao";
}
