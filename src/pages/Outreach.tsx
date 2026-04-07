import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Send, Copy, CheckCheck, SkipForward, AlertTriangle, Info } from "lucide-react";
import { Tables } from "@/integrations/supabase/types";

type Lead = Tables<"leads">;
type Template = Tables<"templates">;
type Campaign = Tables<"campaigns">;
type Brand = Tables<"brands">;

function resolveTokens(text: string, lead: Lead, campaign: Campaign, brand: Brand): string {
  const firstName = lead.full_name
    ? lead.full_name.split(" ")[0]
    : lead.handle
    ? "@" + lead.handle
    : "there";
  const signupLink = `https://app.${brand.name.toLowerCase().replace(/\s+/g, "")}.com/signup?ref=${campaign.id.slice(0, 8)}`;
  return text
    .replace(/\{\{first_name\}\}/gi, firstName)
    .replace(/\{\{platform\}\}/gi, campaign.platform)
    .replace(/\{\{product_signal\}\}/gi, "[your recent work]")
    .replace(/\{\{brand_name\}\}/gi, brand.name)
    .replace(/\{\{signup_link\}\}/gi, signupLink)
    .replace(/\{\{sender_name\}\}/gi, "The Team");
}

const PLATFORM_INSTRUCTIONS: Record<string, string> = {
  instagram: "Copy the message and send it as a DM on Instagram. Mark as sent when done.",
  tiktok: "Copy the message and send it as a DM on TikTok. Mark as sent when done.",
  linkedin: "Send as a connection request note or InMail. Mark as sent when done.",
  whatsapp: "Send via WhatsApp using the lead's handle as their phone/username.",
  email: "Emails are sent automatically via Resend. Ensure RESEND_API_KEY is configured.",
};

export default function Outreach() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [brands, setBrands] = useState<Record<string, Brand>>({});
  const [selectedCampaign, setSelectedCampaign] = useState<string>("");
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [sentToday, setSentToday] = useState(0);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    fetchCampaigns();
  }, []);

  useEffect(() => {
    if (selectedCampaign) {
      fetchTemplates(selectedCampaign);
      fetchLeads(selectedCampaign);
      fetchSentToday(selectedCampaign);
    }
  }, [selectedCampaign]);

  async function fetchCampaigns() {
    const { data: camps } = await supabase.from("campaigns").select("*").eq("status", "active").order("name");
    const { data: brnds } = await supabase.from("brands").select("*");
    if (camps) setCampaigns(camps);
    if (brnds) {
      const map: Record<string, Brand> = {};
      brnds.forEach((b) => { map[b.id] = b; });
      setBrands(map);
    }
    if (camps && camps.length > 0) setSelectedCampaign(camps[0].id);
    setLoading(false);
  }

  async function fetchTemplates(campaignId: string) {
    const { data } = await supabase
      .from("templates")
      .select("*")
      .eq("campaign_id", campaignId)
      .eq("template_type", "day1")
      .not("approved_at", "is", null)
      .order("variant");
    if (data) {
      setTemplates(data);
      const active = data.find((t) => t.active) || data[0] || null;
      setSelectedTemplate(active);
    }
  }

  async function fetchLeads(campaignId: string) {
    const { data } = await supabase
      .from("leads")
      .select("*")
      .eq("campaign_id", campaignId)
      .eq("status", "QUAL")
      .order("score", { ascending: false });
    if (data) setLeads(data);
  }

  async function fetchSentToday(campaignId: string) {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const { count } = await supabase
      .from("messages_log")
      .select("id", { count: "exact", head: true })
      .gte("sent_at", todayStart.toISOString());
    setSentToday(count || 0);
  }

  async function handleSendEmail(lead: Lead) {
    if (!selectedTemplate) return;
    const campaign = campaigns.find((c) => c.id === selectedCampaign)!;
    const brand = brands[campaign.brand_id]!;
    const body = resolveTokens(selectedTemplate.body, lead, campaign, brand);
    const subject = selectedTemplate.subject
      ? resolveTokens(selectedTemplate.subject, lead, campaign, brand)
      : `Quick question, ${lead.full_name?.split(" ")[0] || lead.handle}`;

    setActionLoading((prev) => ({ ...prev, [lead.id]: true }));
    try {
      const res = await fetch("/api/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: lead.handle, subject, body }),
      });
      const result = await res.json();
      if (!res.ok) {
        toast({
          title: "Email failed",
          description: result.error || "Unknown error",
          variant: "destructive",
        });
        return;
      }
      await markLeadSent(lead);
      toast({ title: "Email sent", description: `Sent to ${lead.handle}` });
    } catch (err: any) {
      toast({ title: "Network error", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading((prev) => ({ ...prev, [lead.id]: false }));
    }
  }

  async function handleMarkSent(lead: Lead) {
    setActionLoading((prev) => ({ ...prev, [lead.id]: true }));
    await markLeadSent(lead);
    toast({ title: "Marked as sent", description: `${lead.handle} moved to Outreach Done` });
    setActionLoading((prev) => ({ ...prev, [lead.id]: false }));
  }

  async function markLeadSent(lead: Lead) {
    const now = new Date().toISOString();
    await supabase.from("messages_log").insert({
      lead_id: lead.id,
      template_id: selectedTemplate?.id || null,
      sent_at: now,
      sent_by: user?.id || null,
      status: "sent",
    });
    await supabase.from("leads").update({
      status: "OUTD",
      last_contact_date: now,
      messages_sent_count: (lead.messages_sent_count || 0) + 1,
    }).eq("id", lead.id);

    const day3Date = new Date();
    day3Date.setDate(day3Date.getDate() + 3);
    await supabase.from("follow_up_schedules").insert({
      lead_id: lead.id,
      scheduled_type: "day3" as const,
      scheduled_for: day3Date.toISOString().split("T")[0],
      status: "pending",
    });

    setLeads((prev) => prev.filter((l) => l.id !== lead.id));
    setSentToday((n) => n + 1);
  }

  function handleCopy(text: string, leadId: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(leadId);
    setTimeout(() => setCopiedId(null), 2000);
  }

  const campaign = campaigns.find((c) => c.id === selectedCampaign);
  const brand = campaign ? brands[campaign.brand_id] : null;
  const dailyLimit = campaign?.daily_limit || 50;
  const pct = Math.min(100, Math.round((sentToday / dailyLimit) * 100));
  const atLimit = sentToday >= dailyLimit;
  const isEmail = campaign?.platform === "email";
  const instructions = campaign ? PLATFORM_INSTRUCTIONS[campaign.platform] || "" : "";

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Outreach Queue</h1>
        <p className="text-muted-foreground text-sm mt-0.5">
          Send personalised Day 1 messages to qualified leads
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <Label className="shrink-0 text-sm">Campaign</Label>
          <Select value={selectedCampaign} onValueChange={setSelectedCampaign} data-testid="select-campaign">
            <SelectTrigger className="w-64">
              <SelectValue placeholder="Select campaign" />
            </SelectTrigger>
            <SelectContent>
              {campaigns.map((c) => {
                const b = brands[c.brand_id];
                return (
                  <SelectItem key={c.id} value={c.id}>
                    {b?.name} — {c.name} ({c.platform})
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>

        {templates.length > 1 && (
          <div className="flex items-center gap-2">
            <Label className="shrink-0 text-sm">Template</Label>
            <Select
              value={selectedTemplate?.id || ""}
              onValueChange={(v) => setSelectedTemplate(templates.find((t) => t.id === v) || null)}
              data-testid="select-template"
            >
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    Variant {t.variant}{t.active ? " ★ Active" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {campaign && (
        <div className="bg-card border rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">Daily send progress</span>
            <span className={atLimit ? "text-red-600 font-semibold" : "text-muted-foreground"}>
              {sentToday} / {dailyLimit} sent today
            </span>
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                atLimit ? "bg-red-500" : pct >= 80 ? "bg-yellow-500" : "bg-primary"
              }`}
              style={{ width: `${pct}%` }}
              data-testid="status-daily-limit"
            />
          </div>
          {atLimit && (
            <p className="text-xs text-red-600 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" /> Daily limit reached. Resume tomorrow.
            </p>
          )}
        </div>
      )}

      {campaign && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-start gap-2 text-sm text-blue-800">
          <Info className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{instructions}</span>
        </div>
      )}

      {templates.length === 0 && !loading && selectedCampaign && (
        <div className="border border-dashed rounded-xl p-8 text-center text-muted-foreground">
          <p className="font-medium">No approved Day 1 template</p>
          <p className="text-sm mt-1">
            Go to <a href="/templates" className="text-primary underline">Templates</a> and approve a Day 1 template for this campaign first.
          </p>
        </div>
      )}

      {!selectedTemplate && templates.length > 0 && (
        <p className="text-sm text-muted-foreground">Select a template above to preview messages.</p>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-36 rounded-xl" />)}
        </div>
      ) : leads.length === 0 && selectedTemplate ? (
        <div className="border border-dashed rounded-xl p-8 text-center text-muted-foreground">
          <CheckCheck className="w-8 h-8 mx-auto mb-2 text-green-500" />
          <p className="font-medium">All caught up!</p>
          <p className="text-sm mt-1">No qualified leads waiting for outreach in this campaign.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {leads.map((lead) => {
            if (!campaign || !brand || !selectedTemplate) return null;
            const message = resolveTokens(selectedTemplate.body, lead, campaign, brand);
            const subject = selectedTemplate.subject
              ? resolveTokens(selectedTemplate.subject, lead, campaign, brand)
              : null;
            const isBusy = actionLoading[lead.id];
            const isCopied = copiedId === lead.id;

            return (
              <Card key={lead.id} className="border hover:shadow-md transition-shadow" data-testid={`card-lead-${lead.id}`}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm">{lead.full_name || lead.handle}</span>
                        {lead.full_name && (
                          <span className="text-xs text-muted-foreground font-mono">@{lead.handle}</span>
                        )}
                        <Badge variant="outline" className="text-xs">Score: {lead.score}</Badge>
                      </div>
                      {lead.company && (
                        <p className="text-xs text-muted-foreground mt-0.5">{lead.company}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!isEmail && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={() => handleCopy(message, lead.id)}
                          data-testid={`button-copy-${lead.id}`}
                        >
                          {isCopied ? (
                            <><CheckCheck className="w-3.5 h-3.5 mr-1 text-green-600" /> Copied</>
                          ) : (
                            <><Copy className="w-3.5 h-3.5 mr-1" /> Copy</>
                          )}
                        </Button>
                      )}
                      {isEmail ? (
                        <Button
                          size="sm"
                          className="h-8 text-xs"
                          onClick={() => handleSendEmail(lead)}
                          disabled={isBusy || atLimit}
                          data-testid={`button-send-${lead.id}`}
                        >
                          <Send className="w-3.5 h-3.5 mr-1.5" />
                          {isBusy ? "Sending…" : "Send Email"}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          className="h-8 text-xs bg-green-600 hover:bg-green-700"
                          onClick={() => handleMarkSent(lead)}
                          disabled={isBusy || atLimit}
                          data-testid={`button-mark-sent-${lead.id}`}
                        >
                          <CheckCheck className="w-3.5 h-3.5 mr-1.5" />
                          {isBusy ? "Saving…" : "Mark Sent"}
                        </Button>
                      )}
                    </div>
                  </div>

                  {subject && (
                    <div className="text-xs text-muted-foreground font-medium">
                      Subject: <span className="text-foreground">{subject}</span>
                    </div>
                  )}

                  <div className="bg-muted/40 rounded-lg p-3 text-sm whitespace-pre-wrap font-mono leading-relaxed max-h-40 overflow-y-auto" data-testid={`text-message-${lead.id}`}>
                    {message}
                  </div>

                  {selectedTemplate.cta && (
                    <p className="text-xs text-primary font-medium">
                      CTA: {resolveTokens(selectedTemplate.cta, lead, campaign, brand)}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
