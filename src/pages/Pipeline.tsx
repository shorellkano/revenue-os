import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Kanban, User } from "lucide-react";
import type { Tables, Enums } from "@/integrations/supabase/types";
import { Constants } from "@/integrations/supabase/types";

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

export default function Pipeline() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<string>("all");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.from("campaigns").select("*, brands(name)").then(({ data }) => {
      if (data) setCampaigns(data);
    });
  }, []);

  useEffect(() => {
    setLoading(true);
    const query = supabase.from("leads").select("*").order("created_at", { ascending: false });
    if (selectedCampaign !== "all") {
      query.eq("campaign_id", selectedCampaign);
    }
    query.then(({ data }) => {
      if (data) setLeads(data);
      setLoading(false);
    });
  }, [selectedCampaign]);

  // Set up realtime subscription
  useEffect(() => {
    const channel = supabase
      .channel("leads-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "leads" }, () => {
        // Refetch on any change
        const query = supabase.from("leads").select("*").order("created_at", { ascending: false });
        if (selectedCampaign !== "all") {
          query.eq("campaign_id", selectedCampaign);
        }
        query.then(({ data }) => {
          if (data) setLeads(data);
        });
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [selectedCampaign]);

  const stages = Constants.public.Enums.lead_status;

  const handleStatusChange = async (leadId: string, newStatus: Enums<"lead_status">) => {
    await supabase.from("leads").update({ status: newStatus }).eq("id", leadId);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Pipeline</h1>
          <p className="text-muted-foreground mt-1">Track leads through every stage.</p>
        </div>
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
      </div>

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
                    <div className="space-y-2 max-h-[60vh] overflow-y-auto">
                      {stageLeads.map((lead) => (
                        <Card key={lead.id} className="border-border/50 shadow-sm">
                          <CardContent className="p-3">
                            <div className="flex items-start gap-2">
                              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary shrink-0">
                                <User className="h-3.5 w-3.5" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium truncate">
                                  {lead.full_name || lead.handle || "Unknown"}
                                </p>
                                {lead.handle && lead.full_name && (
                                  <p className="text-xs text-muted-foreground truncate">@{lead.handle}</p>
                                )}
                                {lead.score > 0 && (
                                  <p className="text-xs text-muted-foreground mt-1">
                                    Score: {lead.score}/10
                                  </p>
                                )}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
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
    </div>
  );
}
