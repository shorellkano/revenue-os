import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { ClipboardCheck, CheckCircle, XCircle, User } from "lucide-react";
import type { Tables, Enums } from "@/integrations/supabase/types";

type Lead = Tables<"leads">;
type Campaign = Tables<"campaigns"> & { brands?: { name: string } | null };

export default function ReviewQueue() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<string>("all");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLeads = async () => {
    setLoading(true);
    let query = supabase
      .from("leads")
      .select("*")
      .eq("status", "HREV")
      .order("score", { ascending: false });

    if (selectedCampaign !== "all") {
      query = query.eq("campaign_id", selectedCampaign);
    }

    const { data } = await query;
    if (data) setLeads(data);
    setLoading(false);
  };

  useEffect(() => {
    supabase.from("campaigns").select("*, brands(name)").then(({ data }) => {
      if (data) setCampaigns(data);
    });
  }, []);

  useEffect(() => {
    fetchLeads();
  }, [selectedCampaign]);

  const handleAction = async (leadId: string, action: "approve" | "skip") => {
    const newStatus: Enums<"lead_status"> = action === "approve" ? "QUAL" : "ARCH";
    const { error } = await supabase
      .from("leads")
      .update({
        status: newStatus,
        ...(action === "skip" ? { archived_reason: "Skipped during human review" } : {}),
      })
      .eq("id", leadId);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: action === "approve" ? "Lead qualified" : "Lead archived" });
      setLeads((prev) => prev.filter((l) => l.id !== leadId));
    }
  };

  const handleBulkApprove = async () => {
    const ids = leads.map((l) => l.id);
    if (ids.length === 0) return;

    const { error } = await supabase
      .from("leads")
      .update({ status: "QUAL" as Enums<"lead_status"> })
      .in("id", ids);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: `${ids.length} leads qualified` });
      setLeads([]);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Human Review Queue</h1>
          <p className="text-muted-foreground mt-1">
            Leads scored 3–4 need your approval before entering the outreach queue.
          </p>
        </div>
        <div className="flex items-center gap-3">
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
          {leads.length > 0 && (
            <Button onClick={handleBulkApprove} variant="default" size="sm">
              Approve All ({leads.length})
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <p className="text-muted-foreground text-sm">Loading...</p>
      ) : leads.length === 0 ? (
        <Card className="border-dashed border-2 border-border">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <ClipboardCheck className="h-12 w-12 text-muted-foreground/40 mb-4" />
            <h3 className="text-lg font-semibold mb-1">Review queue is empty</h3>
            <p className="text-sm text-muted-foreground">
              All leads have been reviewed. Import more leads to populate this queue.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {leads.map((lead) => (
            <Card key={lead.id} className="border-border/50">
              <CardContent className="p-4">
                <div className="flex items-start gap-3 mb-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-warning/10 text-warning shrink-0">
                    <User className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">
                      {lead.full_name || lead.handle || "Unknown"}
                    </p>
                    {lead.handle && (
                      <p className="text-xs text-muted-foreground truncate">@{lead.handle}</p>
                    )}
                    {lead.company_name && (
                      <p className="text-xs text-muted-foreground truncate">{lead.company_name}</p>
                    )}
                  </div>
                  <Badge variant="secondary" className="text-xs shrink-0">
                    Score: {lead.score}/10
                  </Badge>
                </div>

                {lead.notes && (
                  <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{lead.notes}</p>
                )}

                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs">{lead.platform}</Badge>
                  <div className="flex-1" />
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => handleAction(lead.id, "skip")}
                  >
                    <XCircle className="h-4 w-4 mr-1" /> Skip
                  </Button>
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => handleAction(lead.id, "approve")}
                  >
                    <CheckCircle className="h-4 w-4 mr-1" /> Approve
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
