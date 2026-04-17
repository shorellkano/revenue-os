import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useTeamRole, TeamMember, ROLE_LABELS, TeamRole } from "@/hooks/useTeamRole";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import {
  UserPlus,
  Users,
  Trash2,
  ChevronRight,
  ChevronLeft,
  Clock,
  Mail,
  Shield,
  Activity,
  MessageSquare,
  Loader2,
} from "lucide-react";

const ROLE_BADGE_COLORS: Record<TeamRole, string> = {
  admin: "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
  growth_manager: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  operator: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300",
  va: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  observer: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
};

interface ActivityNote {
  id: number;
  lead_id: string;
  content: string;
  created_by: string;
  created_at: string;
  is_system_generated: boolean;
  note_type?: string;
}

export default function Team() {
  const { user } = useAuth();
  const { workspaceId, isAdmin, loading: roleLoading } = useTeamRole();
  const { toast } = useToast();

  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<TeamRole>("operator");
  const [inviting, setInviting] = useState(false);
  const [inviteLink, setInviteLink] = useState("");
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);
  const [activity, setActivity] = useState<ActivityNote[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [removingId, setRemovingId] = useState<number | null>(null);

  useEffect(() => {
    if (!roleLoading) fetchMembers();
  }, [workspaceId, roleLoading]);

  async function fetchMembers() {
    if (!workspaceId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/team-members?workspace_id=${encodeURIComponent(workspaceId)}`);
      const data = await res.json();
      setMembers(Array.isArray(data) ? data.filter((m: TeamMember) => m.is_active) : []);
    } catch {}
    setLoading(false);
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    try {
      const res = await fetch("/api/team-members/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace_id: workspaceId,
          email: inviteEmail.trim(),
          role: inviteRole,
          invited_by: user?.id,
          invited_by_name: user?.user_metadata?.full_name || user?.email,
          app_url: window.location.origin,
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        toast({ title: "Invite failed", description: result.error, variant: "destructive" });
      } else {
        setInviteLink(result.joinUrl);
        toast({ title: "Invite sent", description: `Invitation email sent to ${inviteEmail}` });
        setInviteEmail("");
        await fetchMembers();
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setInviting(false);
  }

  async function handleRemove(member: TeamMember) {
    if (!confirm(`Remove ${member.display_name || member.email} from the workspace? Their assigned leads will be unassigned.`)) return;
    setRemovingId(member.id);
    await fetch(`/api/team-members/${member.id}`, { method: "DELETE" });
    toast({ title: "Member removed", description: `${member.email} has been removed from the workspace.` });
    setRemovingId(null);
    if (selectedMember?.id === member.id) setSelectedMember(null);
    await fetchMembers();
  }

  async function handleUpdateRole(member: TeamMember, role: TeamRole) {
    await fetch(`/api/team-members/${member.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    toast({ title: "Role updated" });
    await fetchMembers();
  }

  async function openActivity(member: TeamMember) {
    setSelectedMember(member);
    setActivityLoading(true);
    try {
      const { data } = await supabase
        .from("lead_notes" as any)
        .select("*")
        .eq("created_by", member.user_id || member.email)
        .order("created_at", { ascending: false })
        .limit(50);
      setActivity((data as any) || []);
    } catch { setActivity([]); }
    setActivityLoading(false);
  }

  function formatRelativeTime(ts: string | null): string {
    if (!ts) return "Never";
    const d = new Date(ts);
    const diffMs = Date.now() - d.getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  }

  const ownerUserId = workspaceId;
  const isWorkspaceOwner = user?.id === ownerUserId;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Team</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {members.length} active {members.length === 1 ? "member" : "members"} in this workspace
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className={`space-y-4 ${selectedMember ? "lg:col-span-2" : "lg:col-span-3"}`}>
          {(isAdmin || isWorkspaceOwner) && (
            <Card>
              <CardHeader className="py-4 px-5 border-b">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <UserPlus className="w-4 h-4" style={{ color: "#3ab4d4" }} />
                  Invite Team Member
                </CardTitle>
              </CardHeader>
              <CardContent className="py-4 px-5">
                <form onSubmit={handleInvite} className="space-y-3">
                  <div className="flex gap-2 flex-col sm:flex-row">
                    <div className="flex-1 space-y-1">
                      <Label className="text-xs">Email address</Label>
                      <Input
                        type="email"
                        placeholder="teammate@company.com"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        required
                        data-testid="input-invite-email"
                      />
                    </div>
                    <div className="w-full sm:w-48 space-y-1">
                      <Label className="text-xs">Role</Label>
                      <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as TeamRole)}>
                        <SelectTrigger data-testid="select-invite-role">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="growth_manager">Growth Manager</SelectItem>
                          <SelectItem value="operator">Outreach Operator</SelectItem>
                          <SelectItem value="va">Virtual Assistant</SelectItem>
                          <SelectItem value="observer">Observer</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <Button type="submit" size="sm" className="gap-1.5" style={{ background: "#3ab4d4" }} disabled={inviting} data-testid="button-send-invite">
                    {inviting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                    Send Invite
                  </Button>
                </form>
                {inviteLink && (
                  <div className="mt-3 p-3 bg-muted rounded-lg text-xs space-y-1">
                    <p className="font-medium">Invite link (copy and share manually if email not received):</p>
                    <div className="flex gap-2 items-center">
                      <code className="flex-1 break-all text-cyan-600 dark:text-cyan-400">{inviteLink}</code>
                      <Button size="sm" variant="outline" className="shrink-0 h-7 text-xs" onClick={() => { navigator.clipboard.writeText(inviteLink); toast({ title: "Copied" }); }}>
                        Copy
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="py-4 px-5 border-b">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Users className="w-4 h-4" style={{ color: "#3ab4d4" }} />
                Members
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {loading ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                  Loading members...
                </div>
              ) : members.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  <Users className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  <p>No team members yet.</p>
                  <p className="text-xs mt-1">Invite your first team member above.</p>
                </div>
              ) : (
                <div className="divide-y">
                  {members.map((member) => (
                    <div key={member.id} className="flex items-center gap-3 px-5 py-3" data-testid={`row-member-${member.id}`}>
                      <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-semibold shrink-0" style={{ background: "#3ab4d4" }}>
                        {(member.display_name || member.email).charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-sm truncate">{member.display_name || member.email}</span>
                          {member.user_id === ownerUserId && (
                            <Shield className="w-3.5 h-3.5 text-violet-500 shrink-0" title="Workspace Owner" />
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground truncate">{member.email}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isAdmin && member.user_id !== user?.id ? (
                          <Select value={member.role} onValueChange={(v) => handleUpdateRole(member, v as TeamRole)}>
                            <SelectTrigger className={`h-7 text-xs w-36 border-0 ${ROLE_BADGE_COLORS[member.role]}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="admin">Admin</SelectItem>
                              <SelectItem value="growth_manager">Growth Manager</SelectItem>
                              <SelectItem value="operator">Operator</SelectItem>
                              <SelectItem value="va">VA</SelectItem>
                              <SelectItem value="observer">Observer</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${ROLE_BADGE_COLORS[member.role]}`}>
                            {ROLE_LABELS[member.role]}
                          </span>
                        )}
                        <span className="text-xs text-muted-foreground flex items-center gap-1 hidden sm:flex">
                          <Clock className="w-3 h-3" />
                          {formatRelativeTime(member.last_active_at)}
                        </span>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground" onClick={() => openActivity(member)} data-testid={`button-activity-${member.id}`}>
                          <ChevronRight className="w-4 h-4" />
                        </Button>
                        {isAdmin && member.user_id !== user?.id && (
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-destructive hover:bg-red-50 dark:hover:bg-red-900/20" onClick={() => handleRemove(member)} disabled={removingId === member.id} data-testid={`button-remove-${member.id}`}>
                            {removingId === member.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-dashed">
            <CardContent className="py-4 px-5">
              <div className="space-y-3 text-sm">
                <p className="font-semibold text-xs text-muted-foreground uppercase tracking-wide">Role permissions</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-muted-foreground">
                  <div className="space-y-1">
                    <p><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${ROLE_BADGE_COLORS.admin}`}>Admin</span> - Full access, invite and remove members</p>
                    <p><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${ROLE_BADGE_COLORS.growth_manager}`}>Growth Manager</span> - Manage campaigns and leads for assigned brands</p>
                    <p><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${ROLE_BADGE_COLORS.operator}`}>Operator</span> - View assigned lead queues, copy and mark sent</p>
                  </div>
                  <div className="space-y-1">
                    <p><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${ROLE_BADGE_COLORS.va}`}>VA</span> - Same as Operator, no analytics or revenue numbers</p>
                    <p><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${ROLE_BADGE_COLORS.observer}`}>Observer</span> - Read only. Can see pipeline and analytics</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {selectedMember && (
          <div className="space-y-4">
            <Card>
              <CardHeader className="py-4 px-5 border-b">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Activity className="w-4 h-4" style={{ color: "#3ab4d4" }} />
                    {selectedMember.display_name || selectedMember.email.split("@")[0]}
                  </CardTitle>
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setSelectedMember(null)}>
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="py-4 px-5 space-y-3">
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">Email</p>
                  <p className="text-sm">{selectedMember.email}</p>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">Role</p>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${ROLE_BADGE_COLORS[selectedMember.role]}`}>
                    {ROLE_LABELS[selectedMember.role]}
                  </span>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">Joined</p>
                  <p className="text-sm">{selectedMember.joined_at ? new Date(selectedMember.joined_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "Invite pending"}</p>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">Last active</p>
                  <p className="text-sm flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    {formatRelativeTime(selectedMember.last_active_at)}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-3 px-5 border-b">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <MessageSquare className="w-4 h-4" style={{ color: "#3ab4d4" }} />
                  Recent Activity
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 max-h-96 overflow-y-auto">
                {activityLoading ? (
                  <div className="py-6 text-center"><Loader2 className="w-4 h-4 animate-spin mx-auto text-muted-foreground" /></div>
                ) : activity.length === 0 ? (
                  <div className="py-6 text-center text-xs text-muted-foreground">No activity recorded yet.</div>
                ) : (
                  <div className="divide-y">
                    {activity.map((note) => (
                      <div key={note.id} className="px-5 py-2.5 space-y-0.5">
                        <p className="text-xs text-muted-foreground">{new Date(note.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                        <p className="text-sm line-clamp-2">{note.content}</p>
                        {note.note_type === "handoff" && (
                          <Badge className="text-xs mt-0.5 bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 border-0">Handoff</Badge>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
