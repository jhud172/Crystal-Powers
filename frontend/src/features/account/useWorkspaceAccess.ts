import { useCallback, useEffect, useState } from "react";
import { api, clearCsrf } from "../portfolio/projectApi";

type TeamRole = "OWNER" | "ADMIN" | "MODERATOR" | "SUPPORT" | "MEMBER";
type TeamSession = { authenticated: boolean; member?: { displayName: string; role: TeamRole; id?: string }; permissions?: string[] };
type ClientSession = { authenticated: boolean; client?: { displayName: string; id?: string } };
export type WorkspaceAccess =
  | { kind: "team"; displayName: string; role: TeamRole; permissions: readonly string[]; preferenceKey?: string }
  | { kind: "client"; displayName: string; preferenceKey?: string };

export function workspaceRole(access: WorkspaceAccess) {
  if (access.kind === "client") return "Client";
  const labels: Record<TeamRole, string> = {
    OWNER: "Owner", ADMIN: "Administrator", MODERATOR: "Moderator", SUPPORT: "Support staff", MEMBER: "Staff"
  };
  return labels[access.role] ?? "Staff";
}

export function useWorkspaceAccess() {
  const [state, setState] = useState<{ access: WorkspaceAccess | null; unavailable: boolean } | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    const options = { signal: controller.signal };
    void Promise.allSettled([
      api<TeamSession>("/api/team/auth/session", options),
      api<ClientSession>("/api/client/auth/session", options)
    ]).then(([teamResult, clientResult]) => {
      if (!current) return;
      const team = teamResult.status === "fulfilled" ? teamResult.value : null;
      const client = clientResult.status === "fulfilled" ? clientResult.value : null;
      let access: WorkspaceAccess | null = null;
      if (team?.authenticated === true && team.member && typeof team.member.displayName === "string") {
        access = { kind: "team", displayName: team.member.displayName, role: team.member.role,
          preferenceKey: team.member.role === "OWNER" ? "owner" : team.member.id && "staff-" + team.member.id,
          permissions: Array.isArray(team.permissions) ? team.permissions : [] };
      } else if (client?.authenticated === true && client.client && typeof client.client.displayName === "string") {
        access = { kind: "client", displayName: client.client.displayName, preferenceKey: client.client.id && "client-" + client.client.id };
      }
      setState({ access, unavailable: [teamResult, clientResult].some(result =>
        result.status === "rejected" && result.reason?.status !== 401) });
    }).finally(() => window.clearTimeout(timeout));
    return () => { current = false; window.clearTimeout(timeout); controller.abort(); };
  }, [revision]);

  useEffect(() => {
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  return { access: state?.access ?? null, checking: state === null, unavailable: state?.unavailable ?? false, refresh };
}

export async function signOutWorkspace(access: WorkspaceAccess) {
  const area = access.kind === "client" ? "client" : access.role === "OWNER" ? "admin" : "team";
  await api("/api/" + area + "/auth/logout", { method: "POST" });
  clearCsrf();
}
