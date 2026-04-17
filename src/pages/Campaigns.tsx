import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useTeamRole } from "@/hooks/useTeamRole";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Plus, Megaphone, Zap, BookOpen, Save } from "lucide-react";
import type { Tables, Enums } from "@/integrations/supabase/types";

type Campaign = Tables<"campaigns"> & { brands?: { name: string } | null };

const platformLabels: Record<Enums<"platform_type">, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  email: "Email",
  whatsapp: "WhatsApp",
};

const platformEmoji: Record<string, string> = {
  instagram: "📸",
  tiktok: "🎵",
  linkedin: "💼",
  email: "✉️",
  whatsapp: "💬",
};

const statusColors: Record<Enums<"campaign_status">, string> = {
  draft: "bg-muted text-muted-foreground",
  active: "bg-accent/15 text-accent",
  paused: "bg-warning/15 text-warning",
  completed: "bg-success/15 text-success",
};

export default function Campaigns() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const { workspaceId, isAdmin, isGrowthManager } = useTeamRole();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [activating, setActivating] = useState<string | null>(null);

  const [savingCampaign, setSavingCampaign] = useState<Campaign | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [templateDesc, setTemplateDesc] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);

  const canSaveTemplate = isAdmin || isGrowthManager;

  function fetchCampaigns() {
    supabase
      .from("campaigns")
      .select("*, brands(name)")
      .order("created_at", { ascending: false })
      .then(({ data }) => { if (data) setCampaigns(data); });
  }

  useEffect(() => { fetchCampaigns(); }, []);

  function openSaveModal(c: Campaign) {
    setSavingCampaign(c);
    setTemplateName(c.name);
    setTemplateDesc("");
  }

  async function handleSaveAsTemplate() {
    if (!savingCampaign || !templateName.trim()) return;
    setSavingTemplate(true);
    try {
      const { data: tpls } = await supabase
        .from("templates")
        .select("template_type, body")
        .eq("campaign_id", savingCampaign.id)
        .eq("active", true);

      const day1 = tpls?.find((t) => t.template_type === "day1")?.body || "";
      const day3 = tpls?.find((t) => t.template_type === "day3")?.body || "";
      const day7 = tpls?.find((t) => t.template_type === "day7")?.body || "";

      await fetch("/api/campaign-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace_id: workspaceId,
          name: templateName.trim(),
          description: templateDesc.trim() || null,
          target_platform: savingCampaign.platform,
          icp_definition: savingCampaign.icp_definition || null,
          day1_template: day1,
          day3_template: day3,
          day7_template: day7,
          daily_limit_suggestion: savingCampaign.daily_limit,
          created_by: user?.id,
        }),
      });

      toast({ title: "Template saved", description: "Find it in Template Library under My Templates." });
      setSavingCampaign(null);
    } catch (err: unknown) {
      toast({ title: "Error saving template", description: err instanceof Error ? err.message : "Unknown", variant: "destructive" });
    } finally {
      setSavingTemplate(false);
    }
  }

  async function handleActivate(id: string) {
    setActivating(id);
    const { error } = await supabase.from("campaigns").update({ status: "active" }).eq("id", id);
    if (error) toast({ title: "Could not activate campaign", description: error.message, variant: "destructive" });
    else { toast({ title: "Campaign activated" }); fetchCampaigns(); }
    setActivating(null);
  }

  const activeCampaigns = campaigns.filter((c) => c.status === "active" || c.status === "draft");
  const platformSummary = Object.entries(
    activeCampaigns.reduce<Record<string, { count: number; total: number }>>((acc, c) => {
      if (!acc[c.platform]) acc[c.platform] = { count: 0, total: 0 };
      acc[c.platform].count++;
      acc[c.platform].total += c.daily_limit || 0;
      return acc;
    }, {})
  ).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Campaigns</h1>
          <p className="text-muted-foreground mt-1">
            Each campaign = one social media account. Create 3 Instagram campaigns = 3 accounts = 150 DMs/day.
          </p>
        </div>
        <Button onClick={() => navigate("/campaigns/new")}>
          <Plus className="h-4 w-4 mr-2" /> New Account Campaign
        </Button>
      </div>

      {/* Platform Capacity Summary */}
      {platformSummary.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {platformSummary.map(([plat, { count, total }]) => (
            <Card key={plat} className="border-border/40 bg-muted/30">
              <CardContent className="py-4 px-5">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-lg">{platformEmoji[plat]}</span>
                  <span className="font-semibold text-sm capitalize">{plat}</span>
                </div>
                <div className="text-2xl font-bold text-primary">{total.toLocaleString()}</div>
                <div className="text-xs text-muted-foreground mt-0.5">DMs/day · {count} account{count !== 1 ? "s" : ""}</div>
              </CardContent>
            </Card>
          ))}
          <Card className="border-dashed border-border/40">
            <CardContent className="py-4 px-5 flex items-center justify-center h-full">
              <button
                onClick={() => navigate("/campaigns/new")}
                className="text-sm text-primary hover:underline flex items-center gap-1"
              >
                <Plus className="h-4 w-4" /> Add account
              </button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Target reach callout for IG + TikTok */}
      {platformSummary.length > 0 && (() => {
        const ig = platformSummary.find(([p]) => p === "instagram")?.[1];
        const tt = platformSummary.find(([p]) => p === "tiktok")?.[1];
        if (!ig && !tt) return null;
        return (
          <div className="rounded-xl border border-primary/20 bg-primary/5 px-5 py-3 text-sm flex flex-wrap gap-6">
            {ig && (
              <span>📸 <strong>{ig.count} Instagram account{ig.count !== 1 ? "s" : ""}</strong> → <strong className="text-primary">{ig.total} DMs/day</strong> · {ig.total * 30} potential users/month</span>
            )}
            {tt && (
              <span>🎵 <strong>{tt.count} TikTok account{tt.count !== 1 ? "s" : ""}</strong> → <strong className="text-primary">{tt.total} DMs/day</strong> · {tt.total * 30} potential users/month</span>
            )}
          </div>
        );
      })()}

      {/* Campaign cards */}
      {campaigns.length === 0 ? (
        <Card className="border-dashed border-2 border-border">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Megaphone className="h-12 w-12 text-muted-foreground/40 mb-4" />
            <h3 className="text-lg font-semibold mb-1">No campaigns yet</h3>
            <p className="text-sm text-muted-foreground mb-2">
              Create a brand first, then set up one campaign per social media account.
            </p>
            <p className="text-xs text-muted-foreground mb-4 max-w-sm">
              Example: 3 Instagram accounts = 3 campaigns, each limited to 50 DMs/day = 150 total.
            </p>
            <Button onClick={() => navigate("/campaigns/new")}>
              <Plus className="h-4 w-4 mr-2" /> Create First Campaign
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {campaigns.map((c) => (
            <Card key={c.id} className="border-border/50 hover:shadow-md transition-shadow">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-base">{platformEmoji[c.platform]}</span>
                    <CardTitle className="text-sm font-semibold">{c.name}</CardTitle>
                  </div>
                  <Badge className={statusColors[c.status]} variant="secondary">
                    {c.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {c.brands?.name} · {platformLabels[c.platform]}
                </p>
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Daily limit</span>
                  <span className="font-semibold text-primary">{c.daily_limit} DMs/day</span>
                </div>
                {c.signup_target ? (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Target</span>
                    <span className="font-medium">{c.signup_target} signups</span>
                  </div>
                ) : null}
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Monthly reach</span>
                  <span className="font-medium">{((c.daily_limit || 0) * 30).toLocaleString()} users</span>
                </div>
                {c.icp_definition && (
                  <div className="mt-2 pt-2 border-t border-border/40">
                    <p className="text-xs text-muted-foreground line-clamp-2">{c.icp_definition}</p>
                  </div>
                )}
                {c.status === "draft" && (
                  <div className="pt-2">
                    <Button
                      size="sm"
                      className="w-full h-8 text-xs bg-accent hover:bg-accent/90 text-accent-foreground"
                      onClick={() => handleActivate(c.id)}
                      disabled={activating === c.id}
                      data-testid={`button-activate-campaign-${c.id}`}
                    >
                      <Zap className="w-3 h-3 mr-1" />
                      {activating === c.id ? "Activating..." : "Activate Campaign"}
                    </Button>
                  </div>
                )}
                {canSaveTemplate && (
                  <div className={c.status !== "draft" ? "pt-2 border-t border-border/40 mt-1" : ""}>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="w-full h-7 text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => openSaveModal(c)}
                      data-testid={`button-save-template-${c.id}`}
                    >
                      <BookOpen className="w-3 h-3 mr-1" /> Save as Template
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!savingCampaign} onOpenChange={(o) => { if (!o) setSavingCampaign(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-cyan-500" />
              Save as Template
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">
              This saves your campaign's ICP, daily limit, and all three message templates as a reusable starter pack.
            </p>
            <div className="space-y-1.5">
              <Label>Template name</Label>
              <Input value={templateName} onChange={(e) => setTemplateName(e.target.value)} placeholder="e.g. Storvo IG Seller Outreach v2" data-testid="input-template-name" />
            </div>
            <div className="space-y-1.5">
              <Label>Description (optional)</Label>
              <Textarea value={templateDesc} onChange={(e) => setTemplateDesc(e.target.value)} placeholder="What worked well? Who is it best for?" rows={3} className="resize-none" data-testid="input-template-desc" />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setSavingCampaign(null)}>Cancel</Button>
            <Button onClick={handleSaveAsTemplate} disabled={savingTemplate || !templateName.trim()} style={{ background: "#3ab4d4" }} data-testid="button-confirm-save-template">
              <Save className="w-4 h-4 mr-2" />
              {savingTemplate ? "Saving..." : "Save Template"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
