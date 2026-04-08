import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { ArrowLeft, Globe, PenLine, Sparkles, Loader2, AlertCircle, CheckCircle2, Info } from "lucide-react";
import { generateICP, generateICPFromWebsite, icpToIcpDefinitionText } from "@/lib/icpEngine";
import type { Tables, Enums } from "@/integrations/supabase/types";

type Brand = Tables<"brands">;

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

const defaultLimits: Record<string, number> = {
  instagram: 50,
  tiktok: 30,
  linkedin: 30,
  email: 500,
  whatsapp: 250,
};

const platformNotes: Record<string, string> = {
  instagram: "Safe limit: 50 DMs/account/day. Use one campaign per Instagram account.",
  tiktok: "Safe limit: 30 DMs/account/day. TikTok is strict — keep it warm and human.",
  linkedin: "Safe limit: 30 connection messages/account/day.",
  email: "Resend handles sending. No manual action needed.",
  whatsapp: "Via WhatsApp Business — templated messages only.",
};

export default function CampaignNew() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [brands, setBrands] = useState<Brand[]>([]);
  const [platform, setPlatform] = useState<string>("");
  const [loading, setLoading] = useState(false);

  // ICP scanner state
  const [scanMode, setScanMode] = useState<"url" | "manual">("url");
  const [scanUrl, setScanUrl] = useState("");
  const [scanDesc, setScanDesc] = useState("");
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanDone, setScanDone] = useState(false);
  const [icpValue, setIcpValue] = useState("");

  useEffect(() => {
    supabase.from("brands").select("*").order("name").then(({ data }) => {
      setBrands(data || []);
    });
  }, []);

  async function scanWebsite() {
    if (!scanUrl.trim()) { toast({ title: "Enter a website URL first", variant: "destructive" }); return; }
    setScanLoading(true);
    setScanError(null);
    setScanDone(false);
    try {
      const res = await fetch("/api/scrape-website", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: scanUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not read website");
      const icp = generateICPFromWebsite(data);
      setIcpValue(icpToIcpDefinitionText(icp));
      setScanDone(true);
    } catch (err: unknown) {
      setScanError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setScanLoading(false);
    }
  }

  function applyManualICP() {
    if (!scanDesc.trim()) { toast({ title: "Describe your product first", variant: "destructive" }); return; }
    const icp = generateICP(scanDesc);
    setIcpValue(icpToIcpDefinitionText(icp));
    setScanDone(true);
  }

  async function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const platformVal = form.get("platform") as Enums<"platform_type">;

    const { error } = await supabase.from("campaigns").insert({
      brand_id: form.get("brand_id") as string,
      name: form.get("name") as string,
      platform: platformVal,
      icp_definition: icpValue || (form.get("icp_definition") as string) || null,
      daily_limit: parseInt(form.get("daily_limit") as string) || defaultLimits[platformVal] || 50,
      start_date: (form.get("start_date") as string) || null,
      end_date: (form.get("end_date") as string) || null,
      signup_target: parseInt(form.get("signup_target") as string) || 0,
      created_by: user?.id,
    });

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Campaign created!" });
      navigate("/campaigns");
    }
    setLoading(false);
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <button
          onClick={() => navigate("/campaigns")}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Campaigns
        </button>
        <h1 className="text-2xl font-bold tracking-tight">New Campaign</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          One campaign = one social media account. Start by letting us figure out who you should be targeting.
        </p>
      </div>

      {/* ── Step 1: ICP Scanner ─────────────────────────────────────────── */}
      <Card className="border-primary/30">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold shrink-0">1</span>
            <CardTitle className="text-base">Who are you targeting? (ICP)</CardTitle>
          </div>
          <CardDescription className="ml-8">
            Paste your brand's website URL and we'll read the page to suggest your ideal customer profile — or describe the product yourself.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Mode tabs */}
          <div className="flex rounded-lg border border-border overflow-hidden">
            <button
              type="button"
              onClick={() => { setScanMode("url"); setScanError(null); setScanDone(false); }}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium transition-colors ${scanMode === "url" ? "bg-primary text-primary-foreground" : "bg-muted/40 text-muted-foreground hover:bg-muted"}`}
            >
              <Globe className="h-4 w-4" /> Scan a Website
            </button>
            <button
              type="button"
              onClick={() => { setScanMode("manual"); setScanError(null); setScanDone(false); }}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium transition-colors ${scanMode === "manual" ? "bg-primary text-primary-foreground" : "bg-muted/40 text-muted-foreground hover:bg-muted"}`}
            >
              <PenLine className="h-4 w-4" /> Describe the Product
            </button>
          </div>

          {scanMode === "url" ? (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                We'll silently read your headline, USP, and copy to build a precise ICP — no guessing.
              </p>
              <div className="flex gap-2">
                <Input
                  placeholder="https://yourbrand.com"
                  value={scanUrl}
                  onChange={(e) => setScanUrl(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), scanWebsite())}
                  className="flex-1"
                />
                <Button type="button" onClick={scanWebsite} disabled={scanLoading} className="shrink-0">
                  {scanLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Globe className="h-4 w-4 mr-2" />}
                  {scanLoading ? "Scanning…" : "Scan Website"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Describe your product in one or two sentences and we'll suggest who to target.
              </p>
              <div className="flex gap-2">
                <Textarea
                  placeholder={`e.g. "We turn Instagram pages into shoppable stores in 3 minutes. No website needed."`}
                  value={scanDesc}
                  onChange={(e) => setScanDesc(e.target.value)}
                  rows={2}
                  className="flex-1 resize-none"
                />
                <Button type="button" onClick={applyManualICP} className="shrink-0 self-start">
                  <Sparkles className="h-4 w-4 mr-2" /> Suggest
                </Button>
              </div>
            </div>
          )}

          {scanError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{scanError} — switch to "Describe the Product" to continue.</span>
            </div>
          )}

          {scanDone && (
            <div className="flex items-center gap-2 text-sm text-green-700 font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              ICP suggested — review and edit the text below before saving.
            </div>
          )}

          {/* Editable ICP result */}
          <div className="space-y-1">
            <Label htmlFor="icp-text" className="text-xs text-muted-foreground">
              {scanDone ? "Suggested ICP (edit as needed)" : "Or type your ICP directly"}
            </Label>
            <Textarea
              id="icp-text"
              placeholder="e.g. Nigerian small business owners selling on Instagram, 1k–50k followers, active sellers posting product photos daily..."
              value={icpValue}
              onChange={(e) => setIcpValue(e.target.value)}
              rows={4}
            />
          </div>
        </CardContent>
      </Card>

      {/* ── Step 2: Campaign Details ────────────────────────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold shrink-0">2</span>
            <CardTitle className="text-base">Campaign Details</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="rounded-lg bg-primary/5 border border-primary/20 p-3 text-sm text-primary">
              <strong>💡 One campaign = one account.</strong> Name it after the social handle, e.g. <em>"@storvo_shop1"</em> so you know which account sends from which campaign.
            </div>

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
                  {(Object.entries(platformLabels) as [Enums<"platform_type">, string][]).map(([val, label]) => (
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

            {/* Hidden ICP field — value comes from the scanner above */}
            <input type="hidden" name="icp_definition" value={icpValue} />

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="daily-limit">Daily DM Limit</Label>
                <Input
                  id="daily-limit"
                  name="daily_limit"
                  type="number"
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

            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => navigate("/campaigns")} className="flex-1">
                Cancel
              </Button>
              <Button type="submit" className="flex-1" disabled={loading}>
                {loading ? "Creating…" : "Create Campaign"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
