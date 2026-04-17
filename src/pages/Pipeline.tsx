import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Kanban, User, ChevronRight, Download, Pencil, Check, X, Trash2, Star, Users, CheckSquare } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import type { Tables, Enums } from "@/integrations/supabase/types";
import { Constants } from "@/integrations/supabase/types";
import LeadNotesPanel, { logSystemNote } from "@/components/LeadNotesPanel";
import { HandoffNoteModal } from "@/components/HandoffNoteModal";
import { useTeamRole, TeamMember } from "@/hooks/useTeamRole";

type Lead = Tables<"leads">;
type Campaign = Tables<"campaigns"> & { brands?: { name: string } | null };

const stageLabels: Record<Enums<"lead_status">, string> = {
  DISC: "Discovered",
  QUAL: "Qualified",
  HREV: "Human Review",
  OUTD: "Outreached",
  RPLD: "Replied",
  DEMO: "Demo Booked",
  CONV: "Converted",
  NORSP: "No Response",
  ARCH: "Archived",
};

const stageColors: Record<Enums<"lead_status">, string> = {
  DISC: "bg-muted",
  QUAL: "bg-info/10",
  HREV: "bg-warning/10",
  OUTD: "bg-primary/10",
  RPLD: "bg-accent/10",
  DEMO: "bg-accent/20",
  CONV: "bg-success/10",
  NORSP: "bg-destructive/10",
  ARCH: "bg-muted",
};

const nextStageMap: Partial<Record<Enums<"lead_status">, Enums<"lead_status">>> = {
  DISC: "QUAL",
  QUAL: "OUTD",
  OUTD: "RPLD",
  RPLD: "DEMO",
  DEMO: "CONV",
};

const prevStageMap: Partial<Record<Enums<"lead_status">, Enums<"lead_status">>> = {
  QUAL: "DISC",
  OUTD: "QUAL",
  RPLD: "OUTD",
  DEMO: "RPLD",
  CONV: "DEMO",
};

const CSV_HEADERS: (keyof Lead)[] = [
  "handle", "full_name", "company_name", "platform", "status",
  "score", "notes", "discovery_date", "last_contact_date",
  "next_followup_date", "messages_sent_count", "reply_received",
  "converted_date", "archived_reason",
];

function exportLeadsToCSV(leads: Lead[], campaignName: string) {
  const escapeCell = (val: unknown) => {
    if (val == null) return "";
    return `"${String(val).replace(/"/g, '""')}"`;
  };
  const rows = [
    CSV_HEADERS.join(","),
    ...leads.map((l) => CSV_HEADERS.map((h) => escapeCell(l[h])).join(",")),
  ];
  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const slug = campaignName.replace(/[^a-z0-9]/gi, "-").toLowerCase();
  a.download = `leads-${slug}-${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Pipeline() {
  const { user } = useAuth();
  const { workspaceId, isAdmin, isGrowthManager } = useTeamRole();
  const userName =
    (user?.user_metadata?.full_name as string) ||
    user?.email?.split("@")[0] ||
    "Operator";

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<string>("all");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({ full_name: "", handle: "", notes: "", score: 0 });
  const [saving, setSaving] = useState(false);
  const [bulkQualifying, setBulkQualifying] = useState(false);
  const [confirmDeleteLead, setConfirmDeleteLead] = useState(false);
  const [deletingLead, setDeletingLead] = useState(false);

  const [selectMode, setSelectMode] = useState(false);
  const [selectedLeadIds, setSelectedLeadIds] = useState<Set<string>>(new Set());
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [bulkAssignTo, setBulkAssignTo] = useState<string>("");
  const [bulkAssigning, setBulkAssigning] = useState(false);
  const [leadAssignments, setLeadAssignments] = useState<Record<string, string | null>>({});
  const [handoffData, setHandoffData] = useState<{ leadId: string; fromUser: string | null; toUser: string } | null>(null);
  const [pendingAssign, setPendingAssign] = useState<{ lead_id: string; assigned_to: string } | null>(null);

  const canManage = isAdmin || isGrowthManager;

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    const query = supabase.from("leads").select("*").order("created_at", { ascending: false });
    if (selectedCampaign !== "all") {
      query.eq("campaign_id", selectedCampaign);
    }
    const { data } = await query;
    if (data) setLeads(data);
    setLoading(false);
  }, [selectedCampaign]);

  useEffect(() => {
    supabase.from("campaigns").select("*, brands(name)").then(({ data }) => {
      if (data) setCampaigns(data);
    });
  }, []);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  useEffect(() => {
    const channel = supabase
      .channel(`leads-realtime-${selectedCampaign}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "leads" }, fetchLeads)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchLeads, selectedCampaign]);

  useEffect(() => {
    if (!workspaceId) return;
    fetch(`/api/team-members?workspace_id=${encodeURIComponent(workspaceId)}`)
      .then((r) => r.json())
      .then((data) => setTeamMembers(Array.isArray(data) ? data.filter((m: TeamMember) => m.is_active && m.user_id) : []))
      .catch(() => {});
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    fetch(`/api/lead-assignments?workspace_id=${encodeURIComponent(workspaceId)}`)
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          const map: Record<string, string | null> = {};
          data.forEach((a: any) => { map[a.lead_id] = a.assigned_to || null; });
          setLeadAssignments(map);
        }
      })
      .catch(() => {});
  }, [workspaceId]);

  async function handleAssignLead(lead_id: string, assigned_to: string | null) {
    const currentAssigned = leadAssignments[lead_id] || null;
    if (currentAssigned && assigned_to && currentAssigned !== assigned_to) {
      setPendingAssign({ lead_id, assigned_to });
      const fromMember = teamMembers.find((m) => m.user_id === currentAssigned);
      const toMember = teamMembers.find((m) => m.user_id === assigned_to);
      setHandoffData({ leadId: lead_id, fromUser: fromMember?.display_name || fromMember?.email || null, toUser: toMember?.display_name || toMember?.email || "" });
      return;
    }
    await doAssignLead(lead_id, assigned_to, null);
  }

  async function doAssignLead(lead_id: string, assigned_to: string | null, handoff_note: string | null) {
    if (!workspaceId) return;
    await fetch("/api/lead-assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lead_id, assigned_to, assigned_by: user?.id, workspace_id: workspaceId, handoff_note }),
    });
    setLeadAssignments((prev) => ({ ...prev, [lead_id]: assigned_to }));
  }

  async function handleBulkAssign() {
    if (!bulkAssignTo || selectedLeadIds.size === 0 || !workspaceId) return;
    setBulkAssigning(true);
    await fetch("/api/bulk-assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lead_ids: Array.from(selectedLeadIds),
        assigned_to: bulkAssignTo === "__unassign__" ? null : bulkAssignTo,
        assigned_by: user?.id,
        workspace_id: workspaceId,
      }),
    });
    const newMap: Record<string, string | null> = { ...leadAssignments };
    selectedLeadIds.forEach((id) => { newMap[id] = bulkAssignTo === "__unassign__" ? null : bulkAssignTo; });
    setLeadAssignments(newMap);
    toast({ title: "Assigned", description: `${selectedLeadIds.size} leads assigned.` });
    setSelectedLeadIds(new Set());
    setBulkAssignTo("");
    setBulkAssigning(false);
    setSelectMode(false);
  }

  const handleStatusChange = async (leadId: string, newStatus: Enums<"lead_status">) => {
    const updates = newStatus === "CONV"
      ? { status: newStatus, converted_date: new Date().toISOString() }
      : { status: newStatus };

    const { error } = await supabase.from("leads").update(updates).eq("id", leadId);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }
    setLeads((prev) => prev.map((l) => l.id === leadId ? { ...l, ...updates } : l));
    setSelectedLead((prev) => prev?.id === leadId ? { ...prev, ...updates } : prev);
    const dateStr = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    logSystemNote(leadId, `Status changed to ${stageLabels[newStatus]} - ${dateStr}`);
  };

  async function handleDeleteLead() {
    if (!selectedLead) return;
    setDeletingLead(true);
    try {
      await supabase.from("leads").delete().eq("id", selectedLead.id);
      setLeads((prev) => prev.filter((l) => l.id !== selectedLead.id));
      setSelectedLead(null);
      setConfirmDeleteLead(false);
      toast({ title: "Lead removed", description: "The lead has been deleted from your pipeline." });
    } catch {
      toast({ title: "Error", description: "Could not delete the lead. Try again.", variant: "destructive" });
    } finally {
      setDeletingLead(false);
    }
  }

  function openEdit(lead: Lead) {
    setEditForm({
      full_name: lead.full_name || "",
      handle: lead.handle || "",
      notes: lead.notes || "",
      score: lead.score ?? 0,
    });
    setEditing(true);
  }

  async function handleSaveEdit() {
    if (!selectedLead) return;
    setSaving(true);
    const payload = {
      full_name: editForm.full_name || null,
      handle: editForm.handle || null,
      notes: editForm.notes || null,
      score: Number(editForm.score),
    };
    const { error } = await supabase.from("leads").update(payload).eq("id", selectedLead.id);
    if (error) {
      toast({ title: "Error saving", description: error.message, variant: "destructive" });
    } else {
      const updated = { ...selectedLead, ...payload };
      setLeads((prev) => prev.map((l) => l.id === selectedLead.id ? updated : l));
      setSelectedLead(updated);
      setEditing(false);
      toast({ title: "Lead updated" });
    }
    setSaving(false);
  }

  async function handleBulkQualify() {
    const discLeads = leads.filter((l) => l.status === "DISC");
    if (discLeads.length === 0) return;
    setBulkQualifying(true);
    const { error } = await supabase
      .from("leads")
      .update({ status: "QUAL" as Enums<"lead_status"> })
      .in("id", discLeads.map((l) => l.id));
    if (error) {
      toast({ title: "Error qualifying leads", description: error.message, variant: "destructive" });
    } else {
      toast({ title: `${discLeads.length} leads moved to Qualified` });
      fetchLeads();
    }
    setBulkQualifying(false);
  }

  const handleExport = () => {
    if (leads.length === 0) {
      toast({ title: "Nothing to export", description: "No leads in current view.", variant: "destructive" });
      return;
    }
    const campaignLabel =
      selectedCampaign === "all"
        ? "all-campaigns"
        : campaigns.find((c) => c.id === selectedCampaign)?.name ?? "campaign";
    exportLeadsToCSV(leads, campaignLabel);
    toast({ title: `${leads.length} leads exported` });
  };

  const stages = Constants.public.Enums.lead_status;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Pipeline</h1>
          <p className="text-muted-foreground mt-1">Track leads through every stage.</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <Select value={selectedCampaign} onValueChange={setSelectedCampaign}>
            <SelectTrigger className="w-64">
              <SelectValue placeholder="All campaigns" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Campaigns</SelectItem>
              {campaigns.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name} ({c.brands?.name})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={handleExport} disabled={leads.length === 0}>
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
          {canManage && teamMembers.length > 0 && (
            <Button
              variant={selectMode ? "default" : "outline"}
              size="sm"
              onClick={() => { setSelectMode(!selectMode); setSelectedLeadIds(new Set()); }}
              style={selectMode ? { background: "#3ab4d4" } : undefined}
              data-testid="button-select-leads"
            >
              <CheckSquare className="h-4 w-4 mr-2" />
              {selectMode ? `${selectedLeadIds.size} selected` : "Bulk Assign"}
            </Button>
          )}
        </div>
      </div>

      {selectMode && selectedLeadIds.size > 0 && (
        <div className="flex items-center gap-3 p-3 rounded-xl border bg-cyan-50/50 dark:bg-cyan-900/10 border-cyan-200 dark:border-cyan-800/40">
          <Users className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <span className="text-sm font-medium">{selectedLeadIds.size} leads selected</span>
          <Select value={bulkAssignTo} onValueChange={setBulkAssignTo}>
            <SelectTrigger className="w-48 h-8 text-xs" data-testid="select-bulk-assign">
              <SelectValue placeholder="Assign to..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__unassign__">Unassign</SelectItem>
              {teamMembers.map((m) => (
                <SelectItem key={m.id} value={m.user_id!}>
                  {m.display_name || m.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            className="h-8 text-xs"
            style={{ background: "#3ab4d4" }}
            disabled={!bulkAssignTo || bulkAssigning}
            onClick={handleBulkAssign}
            data-testid="button-bulk-assign-confirm"
          >
            {bulkAssigning ? "Assigning..." : "Assign"}
          </Button>
          <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => { setSelectMode(false); setSelectedLeadIds(new Set()); }}>
            Cancel
          </Button>
        </div>
      )}

      {leads.length === 0 && !loading ? (
        <Card className="border-dashed border-2 border-border">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Kanban className="h-12 w-12 text-muted-foreground/40 mb-4" />
            <h3 className="text-lg font-semibold mb-1">No leads in pipeline</h3>
            <p className="text-sm text-muted-foreground">
              Import leads via CSV to see them here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ScrollArea className="w-full">
          <div className="flex gap-4 pb-4 min-w-[1200px]">
            {stages.map((stage) => {
              const stageLeads = leads.filter((l) => l.status === stage);
              return (
                <div key={stage} className="flex-shrink-0 w-[240px]">
                  <div className={`rounded-xl p-3 ${stageColors[stage]}`}>
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-semibold">{stageLabels[stage]}</h3>
                      <Badge variant="secondary" className="text-xs">
                        {stageLeads.length}
                      </Badge>
                    </div>
                    {stage === "DISC" && stageLeads.length > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full h-7 text-xs mb-2"
                        onClick={handleBulkQualify}
                        disabled={bulkQualifying}
                        data-testid="button-qualify-all-discovered"
                      >
                        {bulkQualifying ? "Moving..." : `Qualify All (${stageLeads.length})`}
                      </Button>
                    )}
                    <div className="space-y-2 max-h-[60vh] overflow-y-auto">
                      {stageLeads.map((lead) => {
                        const isChecked = selectedLeadIds.has(lead.id);
                        const assignedUserId = leadAssignments[lead.id] || null;
                        const assignedMember = assignedUserId ? teamMembers.find((m) => m.user_id === assignedUserId) : null;
                        return (
                        <Card
                          key={lead.id}
                          className={`border-border/50 shadow-sm cursor-pointer hover:shadow-md transition-shadow ${isChecked ? "ring-2 ring-cyan-400" : ""}`}
                          onClick={() => {
                            if (selectMode) {
                              setSelectedLeadIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(lead.id)) next.delete(lead.id); else next.add(lead.id);
                                return next;
                              });
                            } else { setSelectedLead(lead); }
                          }}
                          data-testid={`card-pipeline-${lead.id}`}
                        >
                          <CardContent className="p-3">
                            <div className="flex items-start gap-2">
                              {selectMode && (
                                <div className={`w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 mt-0.5 ${isChecked ? "border-cyan-500 bg-cyan-500" : "border-muted-foreground"}`}>
                                  {isChecked && <Check className="w-2.5 h-2.5 text-white" />}
                                </div>
                              )}
                              {!selectMode && (
                                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary shrink-0">
                                  <User className="h-3.5 w-3.5" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium truncate">
                                  {lead.full_name || lead.handle || "Unknown"}
                                </p>
                                {lead.handle && lead.full_name && (
                                  <p className="text-xs text-muted-foreground truncate">@{lead.handle}</p>
                                )}
                                {(lead.score ?? 0) > 0 && (
                                  <p className="text-xs text-muted-foreground mt-1">
                                    Score: {lead.score}/10
                                  </p>
                                )}
                                {assignedMember && (
                                  <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                                    <User className="w-2.5 h-2.5" />
                                    {assignedMember.display_name || assignedMember.email.split("@")[0]}
                                  </p>
                                )}
                              </div>
                            </div>
                            {stage === "RPLD" && (
                              <Button
                                size="sm"
                                className="w-full mt-2 h-7 text-xs bg-emerald-600 hover:bg-emerald-700"
                                onClick={(e) => { e.stopPropagation(); handleStatusChange(lead.id, "CONV"); }}
                                data-testid={`button-signed-up-pipeline-${lead.id}`}
                              >
                                <Star className="w-3 h-3 mr-1" /> Signed Up
                              </Button>
                            )}
                          </CardContent>
                        </Card>
                        );
                      })}
                      {stageLeads.length === 0 && (
                        <p className="text-xs text-muted-foreground text-center py-4">No leads</p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      )}

      {/* Lead Detail Dialog */}
      <Dialog open={!!selectedLead} onOpenChange={() => { setSelectedLead(null); setEditing(false); setConfirmDeleteLead(false); }}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          {selectedLead && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <User className="h-5 w-5 text-primary" />
                  {selectedLead.full_name || selectedLead.handle || "Unknown Lead"}
                </DialogTitle>
              </DialogHeader>

              {editing ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Full Name</Label>
                      <Input
                        value={editForm.full_name}
                        onChange={(e) => setEditForm((f) => ({ ...f, full_name: e.target.value }))}
                        placeholder="Full name"
                        data-testid="input-lead-full-name"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Handle</Label>
                      <Input
                        value={editForm.handle}
                        onChange={(e) => setEditForm((f) => ({ ...f, handle: e.target.value.replace(/^@/, "") }))}
                        placeholder="handle (no @)"
                        data-testid="input-lead-handle"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Score (0-10)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={10}
                      value={editForm.score}
                      onChange={(e) => setEditForm((f) => ({ ...f, score: Number(e.target.value) }))}
                      data-testid="input-lead-score"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">
                      Notes / Product Signal
                      <span className="ml-1 font-normal text-muted-foreground">(what you noticed - used as <code className="text-xs bg-muted px-0.5 rounded">{"{{product_signal}}"}</code>)</span>
                    </Label>
                    <Textarea
                      value={editForm.notes}
                      onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                      placeholder="e.g. Love your 5x5 luxury donor unit post! (write a complete compliment - this becomes {{product_signal}} in the DM)"
                      rows={3}
                      data-testid="input-lead-notes"
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <Button variant="outline" size="sm" className="flex-1" onClick={() => setEditing(false)}>
                      <X className="w-3 h-3 mr-1" /> Cancel
                    </Button>
                    <Button size="sm" className="flex-1" onClick={handleSaveEdit} disabled={saving}>
                      <Check className="w-3 h-3 mr-1" /> {saving ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-muted-foreground text-xs">Handle</p>
                      <p className="font-medium">@{selectedLead.handle || "-"}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Platform</p>
                      <p className="font-medium capitalize">{selectedLead.platform}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Score</p>
                      <p className="font-medium">{selectedLead.score ?? 0}/10</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Status</p>
                      <Badge variant="secondary" className="text-xs">{stageLabels[selectedLead.status]}</Badge>
                    </div>
                    {selectedLead.company_name && (
                      <div className="col-span-2">
                        <p className="text-muted-foreground text-xs">Company</p>
                        <p className="font-medium">{selectedLead.company_name}</p>
                      </div>
                    )}
                    {selectedLead.notes && (
                      <div className="col-span-2">
                        <p className="text-muted-foreground text-xs">Notes / Product Signal</p>
                        <p className="text-sm">{selectedLead.notes}</p>
                      </div>
                    )}
                    <div>
                      <p className="text-muted-foreground text-xs">Discovered</p>
                      <p className="text-sm">{new Date(selectedLead.discovery_date).toLocaleDateString()}</p>
                    </div>
                    {selectedLead.messages_sent_count ? (
                      <div>
                        <p className="text-muted-foreground text-xs">Messages Sent</p>
                        <p className="text-sm">{selectedLead.messages_sent_count}</p>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-border flex-wrap">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEdit(selectedLead)}
                      data-testid="button-edit-lead"
                    >
                      <Pencil className="w-3 h-3 mr-1" /> Edit
                    </Button>
                    {prevStageMap[selectedLead.status] && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleStatusChange(selectedLead.id, prevStageMap[selectedLead.status]!)}
                      >
                        ← {stageLabels[prevStageMap[selectedLead.status]!]}
                      </Button>
                    )}
                    <div className="flex-1" />
                    {nextStageMap[selectedLead.status] && (
                      <Button
                        size="sm"
                        onClick={() => handleStatusChange(selectedLead.id, nextStageMap[selectedLead.status]!)}
                      >
                        {stageLabels[nextStageMap[selectedLead.status]!]} <ChevronRight className="h-4 w-4 ml-1" />
                      </Button>
                    )}
                    {selectedLead.status !== "ARCH" && selectedLead.status !== "CONV" && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => handleStatusChange(selectedLead.id, "ARCH")}
                      >
                        Archive
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setConfirmDeleteLead(true)}
                      data-testid="button-delete-lead"
                    >
                      <Trash2 className="w-3 h-3 mr-1" /> Delete
                    </Button>
                  </div>

                  {confirmDeleteLead && (
                    <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20">
                      <p className="text-xs text-destructive flex-1 font-medium">Permanently delete this lead? This cannot be undone.</p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmDeleteLead(false)}
                        data-testid="button-cancel-delete-lead"
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={handleDeleteLead}
                        disabled={deletingLead}
                        data-testid="button-confirm-delete-lead"
                      >
                        {deletingLead ? "Deleting..." : "Yes, Delete"}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {!editing && (
                <LeadNotesPanel
                  leadId={selectedLead.id}
                  userName={userName}
                />
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {handoffData && pendingAssign && (
        <HandoffNoteModal
          open={!!handoffData}
          fromName={handoffData.fromUser ?? undefined}
          toName={handoffData.toUser}
          onConfirm={async (note) => {
            await doAssignLead(pendingAssign.lead_id, pendingAssign.assigned_to, note || null);
            setHandoffData(null);
            setPendingAssign(null);
          }}
          onSkip={async () => {
            await doAssignLead(pendingAssign.lead_id, pendingAssign.assigned_to, null);
            setHandoffData(null);
            setPendingAssign(null);
          }}
          onClose={() => { setHandoffData(null); setPendingAssign(null); }}
        />
      )}
    </div>
  );
}
