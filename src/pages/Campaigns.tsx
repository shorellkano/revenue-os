import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { Plus, Megaphone, Info, Sparkles, Hash, UserCheck, Copy, ChevronDown, ChevronUp, Globe, PenLine, Loader2, AlertCircle } from "lucide-react";
import { generateICP, generateICPFromWebsite, icpToIcpDefinitionText } from "@/lib/icpEngine";
import type { Tables, Enums } from "@/integrations/supabase/types";
import type { ICPSuggestion } from "@/lib/icpEngine";

type Brand = Tables<"brands">;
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

// Platform defaults — match what ToS and safe practice allows
const defaultLimits: Record<string, number> = {
  instagram: 50,
  tiktok: 30,
  linkedin: 30,
  email: 500,
  whatsapp: 250,
};

const platformNotes: Record<string, string> = {
  instagram: "Safe limit: 50 DMs/account/day. Use one campaign per Instagram account.",
  tiktok: "Safe limit: 30 DMs/account/day. Use one campaign per TikTok account.",
  linkedin: "Safe limit: 30 connection requests/day. Use one campaign per LinkedIn account.",
  email: "Resend handles sending. No manual action needed.",
  whatsapp: "Via WhatsApp Business — templated messages only.",
};

export default function Campaigns() {
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [platform, setPlatform] = useState<string>("");

  // ICP Assistant state
  const [icpOpen, setIcpOpen] = useState(true);
  const [icpMode, setIcpMode] = useState<"url" | "manual">("url");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [productDesc, setProductDesc] = useState("");
  const [icpResult, setIcpResult] = useState<ICPSuggestion | null>(null);
  const [icpLoading, setIcpLoading] = useState(false);
  const [icpError, setIcpError] = useState<string | null>(null);
  const [copiedSection, setCopiedSection] = useState<string | null>(null);

  const fetchData = async () => {
    const [c, b] = await Promise.all([
      supabase.from("campaigns").select("*, brands(name)").order("created_at", { ascending: false }),
      supabase.from("brands").select("*"),
    ]);
    if (c.data) setCampaigns(c.data);
    if (b.data) setBrands(b.data);
  };

  useEffect(() => { fetchData(); }, []);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const platformVal = form.get("platform") as Enums<"platform_type">;

    const { error } = await supabase.from("campaigns").insert({
      brand_id: form.get("brand_id") as string,
      name: form.get("name") as string,
      platform: platformVal,
      icp_definition: (form.get("icp_definition") as string) || null,
      daily_limit: parseInt(form.get("daily_limit") as string) || defaultLimits[platformVal] || 50,
      start_date: (form.get("start_date") as string) || null,
      end_date: (form.get("end_date") as string) || null,
      signup_target: parseInt(form.get("signup_target") as string) || 0,
      created_by: user?.id,
    });

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Campaign created" });
      setOpen(false);
      fetchData();
    }
    setLoading(false);
  };

  // Compute platform capacity summary
  const activeCampaigns = campaigns.filter((c) => c.status === "active" || c.status === "draft");
  const platformSummary = Object.entries(
    activeCampaigns.reduce<Record<string, { count: number; total: number }>>((acc, c) => {
      if (!acc[c.platform]) acc[c.platform] = { count: 0, total: 0 };
      acc[c.platform].count++;
      acc[c.platform].total += c.daily_limit || 0;
      return acc;
    }, {})
  ).sort(([a], [b]) => a.localeCompare(b));

  function copyText(text: string, key: string) {
    navigator.clipboard.writeText(text);
    setCopiedSection(key);
    setTimeout(() => setCopiedSection(null), 2000);
  }

  async function scanWebsite() {
    if (!websiteUrl.trim()) { toast({ title: "Enter a website URL first", variant: "destructive" }); return; }
    setIcpLoading(true);
    setIcpError(null);
    setIcpResult(null);
    try {
      const res = await fetch("/api/scrape-website", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: websiteUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not read website");
      setIcpResult(generateICPFromWebsite(data));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      setIcpError(msg);
    } finally {
      setIcpLoading(false);
    }
  }

  function runManualICP() {
    if (!productDesc.trim()) { toast({ title: "Describe your product first", variant: "destructive" }); return; }
    setIcpError(null);
    setIcpResult(generateICP(productDesc));
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Campaigns</h1>
          <p className="text-muted-foreground mt-1">
            Each campaign = one social media account. Create 3 Instagram campaigns = 3 accounts = 150 DMs/day.
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" />New Account Campaign</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Create Account Campaign</DialogTitle>
            </DialogHeader>
            <div className="rounded-lg bg-primary/5 border border-primary/20 p-3 text-sm text-primary mb-2">
              <strong>💡 One campaign = one account.</strong> Name it after the social handle, e.g. <em>"@storvo_shop1"</em> so you know which account sends from which campaign.
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-2">
                <Label>Brand</Label>
                <Select name="brand_id" required>
                  <SelectTrigger><SelectValue placeholder="Select brand" /></SelectTrigger>
                  <SelectContent>
                    {brands.map((b) => (
                      <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="camp-name">Account Handle / Campaign Name</Label>
                <Input
                  id="camp-name"
                  name="name"
                  required
                  placeholder="e.g. @storvo_official1 or Storvo IG Account 1"
                />
                <p className="text-xs text-muted-foreground">Use the actual Instagram or TikTok handle so you can track which account this is.</p>
              </div>
              <div className="space-y-2">
                <Label>Platform</Label>
                <Select name="platform" required onValueChange={setPlatform}>
                  <SelectTrigger><SelectValue placeholder="Select platform" /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(platformLabels).map(([val, label]) => (
                      <SelectItem key={val} value={val}>{platformEmoji[val]} {label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {platform && (
                  <p className="text-xs text-muted-foreground flex items-start gap-1">
                    <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                    {platformNotes[platform]}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="icp">Who are you targeting? (ICP)</Label>
                <Textarea
                  id="icp"
                  name="icp_definition"
                  placeholder="e.g. Nigerian small business owners selling on Instagram, 1k–50k followers, active sellers..."
                  rows={3}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="daily-limit">Daily DM Limit</Label>
                  <Input
                    id="daily-limit"
                    name="daily_limit"
                    type="number"
                    value={platform ? defaultLimits[platform] : 50}
                    onChange={() => {}}
                    key={platform}
                    defaultValue={platform ? defaultLimits[platform] : 50}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-target">Signup Target</Label>
                  <Input id="signup-target" name="signup_target" type="number" placeholder="500" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="start-date">Start Date</Label>
                  <Input id="start-date" name="start_date" type="date" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="end-date">End Date</Label>
                  <Input id="end-date" name="end_date" type="date" />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Creating..." : "Create Campaign"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* ── ICP Assistant ──────────────────────────────────────────────── */}
      <Card className="border-primary/30">
        <CardHeader
          className="cursor-pointer select-none"
          onClick={() => setIcpOpen((v) => !v)}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              <CardTitle className="text-base">ICP Assistant — Who should you be targeting?</CardTitle>
            </div>
            {icpOpen ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
          </div>
          <CardDescription>
            Paste your brand website URL to scan it automatically, or describe your product manually. Get your exact ICP — who to find, what bio phrases to look for, and which hashtags to search.
          </CardDescription>
        </CardHeader>

        {icpOpen && (
          <CardContent className="space-y-4 pt-0">
            {/* Mode toggle tabs */}
            <div className="flex rounded-lg border border-border overflow-hidden text-sm">
              <button
                onClick={() => { setIcpMode("url"); setIcpResult(null); setIcpError(null); }}
                className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 transition-colors font-medium ${icpMode === "url" ? "bg-primary text-primary-foreground" : "bg-muted/40 text-muted-foreground hover:bg-muted"}`}
              >
                <Globe className="h-3.5 w-3.5" /> Scan a Website
              </button>
              <button
                onClick={() => { setIcpMode("manual"); setIcpResult(null); setIcpError(null); }}
                className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 transition-colors font-medium ${icpMode === "manual" ? "bg-primary text-primary-foreground" : "bg-muted/40 text-muted-foreground hover:bg-muted"}`}
              >
                <PenLine className="h-3.5 w-3.5" /> Describe the Product
              </button>
            </div>

            {icpMode === "url" ? (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  Paste your brand's website URL. We'll read the page silently — extracting your headline, USP, and language — to build a far more targeted ICP than guessing.
                </p>
                <div className="flex gap-2">
                  <Input
                    placeholder="https://yourbrand.com"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && scanWebsite()}
                    className="flex-1"
                  />
                  <Button onClick={scanWebsite} disabled={icpLoading} className="shrink-0">
                    {icpLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Globe className="h-4 w-4 mr-2" />}
                    {icpLoading ? "Scanning…" : "Scan Website"}
                  </Button>
                </div>
                {icpError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                    <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>{icpError}. Try the "Describe the Product" tab instead.</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex gap-3">
                <Textarea
                  placeholder={`e.g. "We turn Instagram pages into shoppable stores in 3 minutes. No website needed — customers just tap and buy directly from the feed."`}
                  value={productDesc}
                  onChange={(e) => setProductDesc(e.target.value)}
                  rows={3}
                  className="flex-1"
                />
                <Button onClick={runManualICP} className="shrink-0 self-start">
                  <Sparkles className="h-4 w-4 mr-2" />
                  Suggest ICP
                </Button>
              </div>
            )}

            {icpResult && (
              <div className="space-y-4 pt-2">
                {/* Audience */}
                <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-1">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <UserCheck className="h-4 w-4 text-primary" /> Target Audience
                    </div>
                    <button onClick={() => copyText(icpResult.audience, "audience")} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                      <Copy className="h-3 w-3" />{copiedSection === "audience" ? "Copied!" : "Copy"}
                    </button>
                  </div>
                  <p className="text-sm text-foreground leading-relaxed">{icpResult.audience}</p>
                  <p className="text-xs text-muted-foreground">{icpResult.audienceSize}</p>
                </div>

                {/* Bio signals + hashtags */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold">📝 Bio Phrases to Look For</p>
                      <button onClick={() => copyText(icpResult.bioSignals.join("\n"), "bio")} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                        <Copy className="h-3 w-3" />{copiedSection === "bio" ? "Copied!" : "Copy all"}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {icpResult.bioSignals.map((s) => (
                        <span key={s} className="inline-block rounded-full bg-primary/10 text-primary text-xs px-2.5 py-1 font-medium">{s}</span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold flex items-center gap-1"><Hash className="h-3.5 w-3.5" /> Hashtags to Search</p>
                      <button onClick={() => copyText(icpResult.hashtags.join(" "), "hashtags")} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                        <Copy className="h-3 w-3" />{copiedSection === "hashtags" ? "Copied!" : "Copy all"}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {icpResult.hashtags.map((h) => (
                        <span key={h} className="inline-block rounded-full bg-blue-500/10 text-blue-700 text-xs px-2.5 py-1 font-medium">{h}</span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Daily search tip */}
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm font-semibold text-amber-900 mb-1">⚡ Daily Search Action</p>
                  <p className="text-sm text-amber-800 leading-relaxed">{icpResult.dailySearchTip}</p>
                </div>

                {/* Qualifying + Avoid */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-green-200 bg-green-50 p-4 space-y-1.5">
                    <p className="text-sm font-semibold text-green-900">✅ Good Lead Signals</p>
                    {icpResult.qualifyingQuestions.map((q) => (
                      <p key={q} className="text-xs text-green-800">• {q}</p>
                    ))}
                  </div>
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-1.5">
                    <p className="text-sm font-semibold text-red-900">🚫 Skip These</p>
                    {icpResult.avoid.map((a) => (
                      <p key={a} className="text-xs text-red-800">• {a}</p>
                    ))}
                  </div>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => copyText(icpToIcpDefinitionText(icpResult), "full")}
                  className="w-full"
                >
                  <Copy className="h-4 w-4 mr-2" />
                  {copiedSection === "full" ? "Copied! Paste into campaign ICP field" : "Copy full ICP — paste into campaign creation"}
                </Button>
              </div>
            )}
          </CardContent>
        )}
      </Card>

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
                onClick={() => setOpen(true)}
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
              <span>📸 <strong>{ig.count} Instagram account{ig.count !== 1 ? "s"  : ""}</strong> → <strong className="text-primary">{ig.total} DMs/day</strong> · {ig.total * 30} potential users/month</span>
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
            <Button onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />Create First Campaign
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
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
