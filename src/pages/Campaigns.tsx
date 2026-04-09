import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Plus, Megaphone, Zap } from "lucide-react";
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
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [activating, setActivating] = useState<string | null>(null);

  function fetchCampaigns() {
    supabase
      .from("campaigns")
      .select("*, brands(name)")
      .order("created_at", { ascending: false })
      .then(({ data }) => { if (data) setCampaigns(data); });
  }

  useEffect(() => { fetchCampaigns(); }, []);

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
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
