import { useEffect, useState, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";

export type TeamRole = "admin" | "growth_manager" | "operator" | "va" | "observer";

export interface TeamMember {
  id: number;
  workspace_id: string;
  user_id: string | null;
  email: string;
  display_name: string | null;
  role: TeamRole;
  invited_by: string | null;
  invited_at: string;
  joined_at: string | null;
  last_active_at: string | null;
  is_active: boolean;
}

export const ROLE_LABELS: Record<TeamRole, string> = {
  admin: "Admin",
  growth_manager: "Growth Manager",
  operator: "Outreach Operator",
  va: "Virtual Assistant",
  observer: "Observer",
};

export function useTeamRole() {
  const { user } = useAuth();
  const [myMember, setMyMember] = useState<TeamMember | null>(null);
  const [loading, setLoading] = useState(true);

  const workspaceId: string = (user?.user_metadata?.workspace_id as string) || user?.id || "";

  const fetchMyMember = useCallback(async () => {
    if (!user?.id) { setLoading(false); return; }
    try {
      const res = await fetch(`/api/team-members/me?user_id=${user.id}&workspace_id=${encodeURIComponent(workspaceId)}`);
      const data = await res.json();
      setMyMember(data || null);
    } catch {}
    setLoading(false);
  }, [user?.id, workspaceId]);

  useEffect(() => { fetchMyMember(); }, [fetchMyMember]);

  const role: TeamRole = myMember?.role ?? "admin";
  const isAdmin = role === "admin";
  const isGrowthManager = role === "growth_manager";
  const isOperator = role === "operator";
  const isVA = role === "va";
  const isObserver = role === "observer";

  const canSeeAnalytics = !isVA && !isOperator;
  const canSeeRevenue = !isVA;
  const canTakeAction = !isObserver;
  const canEditTemplates = isAdmin || isGrowthManager;
  const canManageTeam = isAdmin;
  const seesFullPipeline = isAdmin || isGrowthManager;
  const seesOnlyAssigned = isOperator || isVA;

  return {
    role,
    myMember,
    workspaceId,
    loading,
    isAdmin,
    isGrowthManager,
    isOperator,
    isVA,
    isObserver,
    canSeeAnalytics,
    canSeeRevenue,
    canTakeAction,
    canEditTemplates,
    canManageTeam,
    seesFullPipeline,
    seesOnlyAssigned,
    refetch: fetchMyMember,
  };
}
