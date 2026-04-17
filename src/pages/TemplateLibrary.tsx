import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useTeamRole } from "@/hooks/useTeamRole";
import { STARTER_PACKS, StarterPack, PLATFORM_EMOJI, PLATFORM_LABEL, applyTokens } from "@/lib/starterPacks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import {
  BookOpen, Sparkles, ChevronRight, ChevronLeft, Rocket, Check, Trash2,
  Users, Hash, Gauge, Eye, Wand2, Star,
} from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";

type Brand = Tables<"brands">;

interface CustomTemplate {
  id: number;
  workspace_id: string | null;
  name: string;
  description: string | null;
  target_platform: string;
  icp_definition: string | null;
  suggested_hashtags: string | null;
  day1_template: string | null;
  day3_template: string | null;
  day7_template: string | null;
  daily_limit_suggestion: number;
  is_builtin: boolean;
  created_by: string | null;
  created_at: string;
  times_used: number;
}

function packFromCustom(t: CustomTemplate): StarterPack {
  return {
    id: `custom-${t.id}`,
    name: t.name,
    description: t.description || "",
    platform: t.target_platform as StarterPack["platform"],
    icp: t.icp_definition || "",
    hashtags: t.suggested_hashtags || "",
    day1_template: t.day1_template || "",
    day3_template: t.day3_template || "",
    day7_template: t.day7_template || "",
    daily_limit_suggestion: t.daily_limit_suggestion,
  };
}

// ── Wizard ──────────────────────────────────────────────────────────────────

type Tokens = { brand_name: string; offer: string; url: string; sender_name: string };

interface WizardProps {
  pack: StarterPack;
  templateDbId?: number;
  onClose: () => void;
}

const STEPS = ["Preview", "Customise", "Live Preview", "Create Campaign", "Done"] as const;

function UseTemplateWizard({ pack, templateDbId, onClose }: WizardProps) {
  const { user } = useAuth();
  const { workspaceId } = useTeamRole();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [tokens, setTokens] = useState<Tokens>({ brand_name: "", offer: "", url: "", sender_name: "" });
  const [brands, setBrands] = useState<Brand[]>([]);
  const [selectedBrand, setSelectedBrand] = useState<string>("");
  const [campaignName, setCampaignName] = useState<string>("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    supabase.from("brands").select("*").order("name").then(({ data }) => {
      if (data) {
        setBrands(data);
        if (data.length === 1) setSelectedBrand(data[0].id);
      }
    });
  }, []);

  const filled = applyTokens;

  function preview(t: string) {
    return filled(t, tokens);
  }

  const canCustomise = tokens.brand_name.trim() && tokens.offer.trim() && tokens.sender_name.trim();

  async function handleCreate() {
    if (!selectedBrand) { toast({ title: "Select a brand", variant: "destructive" }); return; }
    if (!campaignName.trim()) { toast({ title: "Enter a campaign name", variant: "destructive" }); return; }
    setCreating(true);
    try {
      const { data: camp, error: campErr } = await supabase.from("campaigns").insert({
        brand_id: selectedBrand,
        name: campaignName.trim(),
        platform: pack.platform,
        icp_definition: pack.icp || null,
        daily_limit: pack.daily_limit_suggestion,
        created_by: user?.id,
      }).select().single();

      if (campErr || !camp) throw new Error(campErr?.message || "Campaign creation failed");

      const templatesPayload = [
        { campaign_id: camp.id, template_type: "day1" as const, body: preview(pack.day1_template), active: true },
        { campaign_id: camp.id, template_type: "day3" as const, body: preview(pack.day3_template), active: true },
        { campaign_id: camp.id, template_type: "day7" as const, body: preview(pack.day7_template), active: true },
      ];
      await supabase.from("templates").insert(templatesPayload);

      if (templateDbId) {
        await fetch(`/api/campaign-templates/${templateDbId}/use`, { method: "PATCH" });
      }

      setStep(4);
    } catch (err: unknown) {
      toast({ title: "Error", description: err instanceof Error ? err.message : "Unknown error", variant: "destructive" });
    } finally {
      setCreating(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o && step < 4) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-cyan-500" />
            {pack.name}
          </DialogTitle>
        </DialogHeader>

        {/* Step indicator */}
        <div className="flex items-center gap-1 mb-2">
          {STEPS.map((s, i) => (
            <div key={s} className="flex items-center gap-1">
              <div className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${i < step ? "bg-cyan-500 text-white" : i === step ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                {i < step ? <Check className="w-2.5 h-2.5" /> : i + 1}
              </div>
              <span className={`text-xs hidden sm:inline ${i === step ? "text-foreground font-medium" : "text-muted-foreground"}`}>{s}</span>
              {i < STEPS.length - 1 && <ChevronRight className="w-3 h-3 text-muted-foreground" />}
            </div>
          ))}
        </div>

        {/* ── Step 0: Preview ─────────────────────────────────────── */}
        {step === 0 && (
          <div className="space-y-4">
            <div className="rounded-xl border bg-muted/30 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">{PLATFORM_EMOJI[pack.platform]}</span>
                <Badge variant="outline">{PLATFORM_LABEL[pack.platform]}</Badge>
                <Badge variant="secondary" className="text-xs">
                  <Gauge className="w-2.5 h-2.5 mr-1" />{pack.daily_limit_suggestion} DMs/day
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">{pack.description}</p>
              {pack.icp && (
                <div>
                  <p className="text-xs font-semibold text-foreground mb-1 flex items-center gap-1"><Users className="w-3 h-3" /> Who to target</p>
                  <p className="text-xs text-muted-foreground">{pack.icp}</p>
                </div>
              )}
              {pack.hashtags && (
                <div>
                  <p className="text-xs font-semibold text-foreground mb-1 flex items-center gap-1"><Hash className="w-3 h-3" /> Discovery signals</p>
                  <p className="text-xs text-muted-foreground font-mono">{pack.hashtags}</p>
                </div>
              )}
            </div>

            {[
              { label: "Day 1 — First outreach", body: pack.day1_template, color: "border-cyan-200 dark:border-cyan-800/40" },
              { label: "Day 3 — Follow-up", body: pack.day3_template, color: "border-amber-200 dark:border-amber-800/40" },
              { label: "Day 7 — Final follow-up", body: pack.day7_template, color: "border-muted" },
            ].map(({ label, body, color }) => (
              <div key={label} className={`rounded-xl border ${color} p-4`}>
                <p className="text-xs font-semibold mb-2 text-foreground">{label}</p>
                <pre className="text-xs text-muted-foreground whitespace-pre-wrap font-sans leading-relaxed">{body}</pre>
              </div>
            ))}

            <div className="flex justify-end pt-2">
              <Button onClick={() => setStep(1)} style={{ background: "#3ab4d4" }}>
                Use This Template <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* ── Step 1: Customise ────────────────────────────────────── */}
        {step === 1 && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Fill in the four details below. We'll replace the tokens in every message automatically.</p>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>Brand name</Label>
                <Input placeholder="e.g. Storvo" value={tokens.brand_name} onChange={(e) => setTokens((t) => ({ ...t, brand_name: e.target.value }))} data-testid="input-token-brand" />
              </div>
              <div className="space-y-1.5">
                <Label>Your offer in one sentence</Label>
                <Textarea placeholder="e.g. We help Instagram sellers manage orders and payments from one simple dashboard" rows={2} value={tokens.offer} onChange={(e) => setTokens((t) => ({ ...t, offer: e.target.value }))} className="resize-none" data-testid="input-token-offer" />
              </div>
              <div className="space-y-1.5">
                <Label>Signup / landing page URL</Label>
                <Input placeholder="https://yourbrand.com" value={tokens.url} onChange={(e) => setTokens((t) => ({ ...t, url: e.target.value }))} data-testid="input-token-url" />
              </div>
              <div className="space-y-1.5">
                <Label>Sender name</Label>
                <Input placeholder="e.g. Temi" value={tokens.sender_name} onChange={(e) => setTokens((t) => ({ ...t, sender_name: e.target.value }))} data-testid="input-token-sender" />
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={() => setStep(0)} className="flex-1">
                <ChevronLeft className="w-4 h-4 mr-1" /> Back
              </Button>
              <Button onClick={() => setStep(2)} disabled={!canCustomise} className="flex-1" style={{ background: "#3ab4d4" }} data-testid="button-wizard-preview">
                Preview Messages <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* ── Step 2: Live Preview ─────────────────────────────────── */}
        {step === 2 && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Here's exactly how your messages will read after personalisation.</p>
            {[
              { label: "Day 1 — First outreach", body: pack.day1_template, color: "border-cyan-200 dark:border-cyan-800/40" },
              { label: "Day 3 — Follow-up", body: pack.day3_template, color: "border-amber-200 dark:border-amber-800/40" },
              { label: "Day 7 — Final follow-up", body: pack.day7_template, color: "border-muted" },
            ].map(({ label, body, color }) => (
              <div key={label} className={`rounded-xl border ${color} p-4`}>
                <p className="text-xs font-semibold mb-2 text-foreground">{label}</p>
                <pre className="text-xs text-foreground whitespace-pre-wrap font-sans leading-relaxed">{preview(body)}</pre>
              </div>
            ))}
            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={() => setStep(1)} className="flex-1">
                <ChevronLeft className="w-4 h-4 mr-1" /> Edit
              </Button>
              <Button onClick={() => setStep(3)} className="flex-1" style={{ background: "#3ab4d4" }} data-testid="button-wizard-create">
                Create Campaign <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* ── Step 3: Create Campaign ──────────────────────────────── */}
        {step === 3 && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Almost there. Choose your brand and give this campaign a name. Everything else is pre-filled from the template.</p>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>Brand</Label>
                <Select value={selectedBrand} onValueChange={setSelectedBrand}>
                  <SelectTrigger data-testid="select-wizard-brand">
                    <SelectValue placeholder="Select brand" />
                  </SelectTrigger>
                  <SelectContent>
                    {brands.map((b) => (
                      <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Campaign name</Label>
                <Input
                  placeholder={`e.g. @${tokens.brand_name.toLowerCase().replace(/\s/g, "") || "mybrand"}_ig1`}
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  data-testid="input-wizard-campaign-name"
                />
                <p className="text-xs text-muted-foreground">Use the social handle so you know which account this is.</p>
              </div>
            </div>

            <div className="rounded-xl border bg-muted/30 p-4 space-y-1.5 text-sm">
              <p className="text-xs font-semibold text-foreground mb-2">What will be created</p>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Platform</span>
                <span>{PLATFORM_EMOJI[pack.platform]} {PLATFORM_LABEL[pack.platform]}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Daily limit</span>
                <span>{pack.daily_limit_suggestion} messages/day</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Templates</span>
                <span>Day 1, Day 3, Day 7 — all pre-approved</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">ICP</span>
                <span>Pre-filled</span>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={() => setStep(2)} className="flex-1">
                <ChevronLeft className="w-4 h-4 mr-1" /> Back
              </Button>
              <Button
                onClick={handleCreate}
                disabled={creating || !selectedBrand || !campaignName.trim()}
                className="flex-1"
                style={{ background: "#3ab4d4" }}
                data-testid="button-wizard-launch"
              >
                {creating ? "Creating..." : <><Rocket className="w-4 h-4 mr-2" /> Launch Campaign</>}
              </Button>
            </div>
          </div>
        )}

        {/* ── Step 4: Done ─────────────────────────────────────────── */}
        {step === 4 && (
          <div className="flex flex-col items-center text-center py-6 space-y-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-cyan-100 dark:bg-cyan-900/30">
              <Rocket className="w-8 h-8 text-cyan-500" />
            </div>
            <div>
              <h3 className="text-xl font-bold mb-1">Your campaign is ready</h3>
              <p className="text-sm text-muted-foreground">
                All three message templates are in place and pre-approved. Add your first leads to start outreach.
              </p>
            </div>
            <div className="rounded-xl border border-cyan-200 dark:border-cyan-800/40 bg-cyan-50/50 dark:bg-cyan-900/10 p-4 w-full text-left space-y-1.5">
              <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">Next steps</p>
              <p className="text-xs text-muted-foreground">1. Go to Campaigns and activate your new campaign</p>
              <p className="text-xs text-muted-foreground">2. Import leads via CSV or add them manually</p>
              <p className="text-xs text-muted-foreground">3. Start outreach from the Daily Briefing</p>
            </div>
            <Button
              className="w-full"
              style={{ background: "#3ab4d4" }}
              onClick={() => { onClose(); navigate("/campaigns"); }}
              data-testid="button-wizard-go-campaigns"
            >
              Go to Campaigns
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Pack Card ────────────────────────────────────────────────────────────────

interface PackCardProps {
  pack: StarterPack;
  templateDbId?: number;
  timesUsed?: number;
  isCustom?: boolean;
  onUse: () => void;
  onDelete?: () => void;
  canDelete?: boolean;
}

function PackCard({ pack, timesUsed, isCustom, onUse, onDelete, canDelete }: PackCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className="border-border/50 hover:shadow-md transition-shadow flex flex-col" data-testid={`card-template-${pack.id}`}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-2xl shrink-0">{PLATFORM_EMOJI[pack.platform]}</span>
            <div className="min-w-0">
              <CardTitle className="text-sm leading-snug">{pack.name}</CardTitle>
              <div className="flex items-center gap-1.5 mt-1">
                <Badge variant="outline" className="text-[10px] h-4">{PLATFORM_LABEL[pack.platform]}</Badge>
                {isCustom && <Badge variant="secondary" className="text-[10px] h-4"><Star className="w-2 h-2 mr-0.5" />Custom</Badge>}
              </div>
            </div>
          </div>
          {timesUsed !== undefined && timesUsed > 0 && (
            <span className="text-xs text-muted-foreground shrink-0">{timesUsed}x used</span>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col gap-3">
        <CardDescription className="text-xs leading-relaxed line-clamp-2">{pack.description}</CardDescription>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg bg-muted/40 p-2">
            <p className="text-muted-foreground mb-0.5">Daily limit</p>
            <p className="font-semibold">{pack.daily_limit_suggestion}/day</p>
          </div>
          <div className="rounded-lg bg-muted/40 p-2">
            <p className="text-muted-foreground mb-0.5">Templates</p>
            <p className="font-semibold">Day 1, 3 and 7</p>
          </div>
        </div>

        {pack.hashtags && (
          <div>
            <button
              onClick={() => setExpanded((e) => !e)}
              className="text-[10px] text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
            >
              <Hash className="w-2.5 h-2.5" />
              {expanded ? "Hide" : "Show"} discovery signals
            </button>
            {expanded && (
              <p className="text-[10px] text-muted-foreground font-mono mt-1 leading-relaxed">{pack.hashtags}</p>
            )}
          </div>
        )}

        <div className="flex gap-2 mt-auto pt-1">
          <Button
            size="sm"
            variant="outline"
            className="flex-1 h-8 text-xs"
            onClick={onUse}
            data-testid={`button-preview-${pack.id}`}
          >
            <Eye className="w-3 h-3 mr-1" /> Preview
          </Button>
          <Button
            size="sm"
            className="flex-1 h-8 text-xs"
            style={{ background: "#3ab4d4" }}
            onClick={onUse}
            data-testid={`button-use-${pack.id}`}
          >
            <Sparkles className="w-3 h-3 mr-1" /> Use Template
          </Button>
          {canDelete && onDelete && (
            <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-destructive hover:text-destructive" onClick={onDelete} data-testid={`button-delete-template-${pack.id}`}>
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ── Main Page ────────────────────────────────────────────────────────────────

export default function TemplateLibrary() {
  const { user } = useAuth();
  const { workspaceId, isAdmin } = useTeamRole();
  const [activeTab, setActiveTab] = useState<"builtin" | "custom">("builtin");
  const [customTemplates, setCustomTemplates] = useState<CustomTemplate[]>([]);
  const [loadingCustom, setLoadingCustom] = useState(false);
  const [activePack, setActivePack] = useState<{ pack: StarterPack; dbId?: number } | null>(null);

  useEffect(() => {
    if (activeTab !== "custom") return;
    setLoadingCustom(true);
    fetch(`/api/campaign-templates?workspace_id=${encodeURIComponent(workspaceId)}`)
      .then((r) => r.json())
      .then((data) => setCustomTemplates(Array.isArray(data) ? data.filter((t: CustomTemplate) => !t.is_builtin) : []))
      .catch(() => {})
      .finally(() => setLoadingCustom(false));
  }, [activeTab, workspaceId]);

  async function handleDelete(id: number) {
    await fetch(`/api/campaign-templates/${id}`, { method: "DELETE" });
    setCustomTemplates((prev) => prev.filter((t) => t.id !== id));
    toast({ title: "Template deleted" });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <BookOpen className="w-5 h-5 text-cyan-500" />
            <h1 className="text-3xl font-bold tracking-tight">Template Library</h1>
          </div>
          <p className="text-muted-foreground">Launch a full campaign in under 10 minutes. Pick a starter pack, fill in four details, and go.</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex rounded-xl border border-border overflow-hidden w-fit">
        <button
          onClick={() => setActiveTab("builtin")}
          className={`flex items-center gap-2 px-5 py-2.5 text-sm font-medium transition-colors ${activeTab === "builtin" ? "bg-primary text-primary-foreground" : "bg-muted/40 text-muted-foreground hover:bg-muted"}`}
          data-testid="tab-builtin"
        >
          <Sparkles className="w-4 h-4" /> Starter Packs
        </button>
        <button
          onClick={() => setActiveTab("custom")}
          className={`flex items-center gap-2 px-5 py-2.5 text-sm font-medium transition-colors ${activeTab === "custom" ? "bg-primary text-primary-foreground" : "bg-muted/40 text-muted-foreground hover:bg-muted"}`}
          data-testid="tab-custom"
        >
          <Star className="w-4 h-4" /> My Templates
        </button>
      </div>

      {/* Built-in packs */}
      {activeTab === "builtin" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STARTER_PACKS.map((pack) => (
            <PackCard
              key={pack.id}
              pack={pack}
              onUse={() => setActivePack({ pack })}
            />
          ))}
        </div>
      )}

      {/* Custom templates */}
      {activeTab === "custom" && (
        <>
          {loadingCustom ? (
            <div className="text-sm text-muted-foreground">Loading...</div>
          ) : customTemplates.length === 0 ? (
            <Card className="border-dashed border-2 border-border">
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <Star className="h-12 w-12 text-muted-foreground/40 mb-4" />
                <h3 className="text-lg font-semibold mb-1">No custom templates yet</h3>
                <p className="text-sm text-muted-foreground max-w-sm">
                  Once a campaign is working well, save it as a template from the Campaigns page. Then you can launch similar campaigns instantly.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {customTemplates.map((t) => (
                <PackCard
                  key={t.id}
                  pack={packFromCustom(t)}
                  templateDbId={t.id}
                  timesUsed={t.times_used}
                  isCustom
                  canDelete={isAdmin}
                  onUse={() => setActivePack({ pack: packFromCustom(t), dbId: t.id })}
                  onDelete={() => handleDelete(t.id)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Wizard modal */}
      {activePack && (
        <UseTemplateWizard
          pack={activePack.pack}
          templateDbId={activePack.dbId}
          onClose={() => setActivePack(null)}
        />
      )}
    </div>
  );
}
