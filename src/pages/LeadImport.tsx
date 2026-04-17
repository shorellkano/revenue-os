import { useEffect, useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { Upload, FileSpreadsheet, CheckCircle2, UserPlus, Zap } from "lucide-react";
import type { Tables, Enums } from "@/integrations/supabase/types";

type Campaign = Tables<"campaigns"> & { brands?: { name: string; id: string } | null };

const REQUIRED_FIELDS = ["handle"] as const;
const OPTIONAL_FIELDS = ["full_name", "company_name", "notes"] as const;
const ALL_FIELDS = [...REQUIRED_FIELDS, ...OPTIONAL_FIELDS];

/**
 * Qualification scoring based on PRD Section 3.3 ICP signals.
 * Score 0-10 based on available profile data.
 */
function scoreLead(lead: {
  handle: string;
  full_name: string | null;
  company_name: string | null;
  notes: string | null;
  platform: Enums<"platform_type">;
}): number {
  let score = 0;

  // Has a handle → baseline signal
  if (lead.handle) score += 1;

  // Has full name → richer profile
  if (lead.full_name && lead.full_name.trim().length > 0) score += 1;

  // Has company name → B2B signal (especially for LinkedIn/email)
  if (lead.company_name && lead.company_name.trim().length > 0) score += 2;

  // Notes contain ICP signals from PRD
  if (lead.notes) {
    const n = lead.notes.toLowerCase();
    const signals = [
      "link in bio", "dm to order", "shop", "seller", "business",
      "founder", "ceo", "manager", "director", "hr", "operations",
      "buy", "store", "brand", "entrepreneur", "creator", "influencer",
    ];
    const matchCount = signals.filter((s) => n.includes(s)).length;
    score += Math.min(matchCount, 4); // Cap at 4 from signal matches
  }

  // Platform-specific bonus
  if (["linkedin", "email"].includes(lead.platform) && lead.company_name) {
    score += 1; // B2B platforms with company = higher intent
  }
  if (["instagram", "tiktok"].includes(lead.platform) && lead.notes?.toLowerCase().includes("seller")) {
    score += 1;
  }

  return Math.min(score, 10);
}

/**
 * Determine initial status based on score (PRD: 5+ = QUAL, 3-4 = HREV, <3 = DISC)
 */
function statusFromScore(score: number): Enums<"lead_status"> {
  if (score >= 5) return "QUAL";
  if (score >= 3) return "HREV";
  return "DISC";
}

const PLATFORM_PROFILE_URL: Record<string, (h: string) => string> = {
  instagram: (h) => `https://www.instagram.com/${h.replace(/^@/, "")}/`,
  tiktok: (h) => `https://www.tiktok.com/@${h.replace(/^@/, "")}`,
  linkedin: (h) => `https://www.linkedin.com/in/${h.replace(/^@/, "")}`,
  twitter: (h) => `https://twitter.com/${h.replace(/^@/, "")}`,
};

/**
 * Extract a plain username from a profile URL or @handle input.
 * Supports Instagram, TikTok, LinkedIn, Twitter, and bare handles.
 */
function extractHandle(input: string): string {
  const raw = input.trim();
  if (!raw) return "";
  try {
    if (raw.startsWith("http") || raw.includes(".com/")) {
      const url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
      const parts = url.pathname.split("/").filter(Boolean);
      // Remove @ prefix from path segments (TikTok uses /@username)
      const segment = parts[parts.length - 1]?.replace(/^@/, "") || "";
      if (segment) return segment;
    }
  } catch {}
  return raw.replace(/^@/, "");
}

export default function LeadImport() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<string>("");
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState(false);

  // Quick Add state
  const [qaHandle, setQaHandle] = useState("");
  const [qaName, setQaName] = useState("");
  const [qaNotes, setQaNotes] = useState("");
  const [qaCampaign, setQaCampaign] = useState("");
  const [qaAdding, setQaAdding] = useState(false);
  const [qaLastAdded, setQaLastAdded] = useState<{ handle: string; score: number; status: string } | null>(null);
  const [qaDuplicate, setQaDuplicate] = useState<string | null>(null);
  const dupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    supabase.from("campaigns").select("*, brands(name, id)").then(({ data }) => {
      if (data) {
        setCampaigns(data);
        if (data.length === 1) { setQaCampaign(data[0].id); setSelectedCampaign(data[0].id); }
      }
    });
  }, []);

  // Live duplicate check: fires 500ms after the user stops typing handle or changes campaign
  useEffect(() => {
    const cleanHandle = extractHandle(qaHandle);
    if (!cleanHandle || !qaCampaign) { setQaDuplicate(null); return; }
    if (dupTimerRef.current) clearTimeout(dupTimerRef.current);
    dupTimerRef.current = setTimeout(async () => {
      const { data } = await supabase
        .from("leads")
        .select("id, full_name, status")
        .eq("handle", cleanHandle)
        .eq("campaign_id", qaCampaign)
        .maybeSingle();
      if (data) {
        const label = data.full_name ? `${data.full_name} (@${cleanHandle})` : `@${cleanHandle}`;
        setQaDuplicate(`${label} is already in this campaign.`);
      } else {
        setQaDuplicate(null);
      }
    }, 500);
    return () => { if (dupTimerRef.current) clearTimeout(dupTimerRef.current); };
  }, [qaHandle, qaCampaign]);

  const handleQuickAdd = async () => {
    if (!qaCampaign || !qaHandle.trim()) {
      toast({ title: "Handle and campaign required", variant: "destructive" });
      return;
    }
    setQaAdding(true);
    const campaign = campaigns.find((c) => c.id === qaCampaign)!;
    const cleanHandle = extractHandle(qaHandle);
    const leadData = {
      handle: cleanHandle,
      full_name: qaName.trim() || null,
      company_name: null,
      notes: qaNotes.trim() || null,
      platform: campaign.platform,
    };
    const score = scoreLead(leadData);
    const status = statusFromScore(score);

    // Duplicate check
    const { data: exists } = await supabase
      .from("leads").select("id").eq("handle", cleanHandle).eq("campaign_id", qaCampaign).maybeSingle();
    if (exists) {
      toast({ title: "Already in this campaign", description: `@${cleanHandle} exists.`, variant: "destructive" });
      setQaAdding(false);
      return;
    }

    const { error } = await supabase.from("leads").insert({
      campaign_id: qaCampaign,
      brand_id: campaign.brand_id,
      platform: campaign.platform,
      handle: cleanHandle,
      full_name: leadData.full_name,
      notes: leadData.notes,
      score,
      status,
    });

    if (error) {
      toast({ title: "Failed to add lead", description: error.message, variant: "destructive" });
    } else {
      setQaLastAdded({ handle: cleanHandle, score, status });
      setQaHandle("");
      setQaName("");
      setQaNotes("");
      setQaDuplicate(null);
      toast({ title: `@${cleanHandle} added`, description: `Score: ${score} → ${status === "QUAL" ? "Auto-Qualified ✓" : status === "HREV" ? "Needs Review" : "Discovered"}` });
    }
    setQaAdding(false);
  };

  const handleFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImported(false);

    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        toast({ title: "Invalid CSV", description: "File must have a header row and at least one data row.", variant: "destructive" });
        return;
      }
      const headers = lines[0].split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
      const rows = lines.slice(1).map((l) => l.split(",").map((c) => c.trim().replace(/^"|"$/g, "")));
      setCsvHeaders(headers);
      setCsvRows(rows);

      const autoMap: Record<string, string> = {};
      ALL_FIELDS.forEach((field) => {
        const match = headers.findIndex((h) => h.toLowerCase().replace(/[_\s]/g, "") === field.toLowerCase().replace(/_/g, ""));
        if (match >= 0) autoMap[field] = headers[match];
      });
      setMapping(autoMap);
    };
    reader.readAsText(file);
  }, []);

  const handleImport = async () => {
    if (!selectedCampaign || !mapping.handle) {
      toast({ title: "Missing info", description: "Select a campaign and map the handle column.", variant: "destructive" });
      return;
    }

    setImporting(true);
    const campaign = campaigns.find((c) => c.id === selectedCampaign);
    if (!campaign) return;

    const parsedLeads = csvRows.map((row) => {
      const getVal = (field: string) => {
        const csvCol = mapping[field];
        if (!csvCol) return null;
        const idx = csvHeaders.indexOf(csvCol);
        return idx >= 0 ? row[idx] || null : null;
      };

      const leadData = {
        handle: getVal("handle") ?? "",
        full_name: getVal("full_name"),
        company_name: getVal("company_name"),
        notes: getVal("notes"),
        platform: campaign.platform,
      };

      const score = scoreLead(leadData);
      const status = statusFromScore(score);

      return {
        campaign_id: campaign.id,
        brand_id: campaign.brand_id,
        platform: campaign.platform,
        handle: leadData.handle,
        full_name: leadData.full_name,
        company_name: leadData.company_name,
        notes: leadData.notes,
        score,
        status,
      };
    }).filter((l) => l.handle);

    if (parsedLeads.length === 0) {
      toast({ title: "No valid leads", description: "All rows had empty handles.", variant: "destructive" });
      setImporting(false);
      return;
    }

    // Duplicate detection - fetch existing handles in this campaign AND across all campaigns
    const [inCampaignRes, crossCampaignRes] = await Promise.all([
      supabase.from("leads").select("handle").eq("campaign_id", selectedCampaign),
      supabase.from("leads").select("handle").neq("campaign_id", selectedCampaign).in("handle", parsedLeads.map((l) => l.handle)),
    ]);

    const existingInCampaign = new Set(
      (inCampaignRes.data ?? []).map((l) => l.handle?.toLowerCase())
    );
    const existingCrossCampaign = new Set(
      (crossCampaignRes.data ?? []).map((l) => l.handle?.toLowerCase())
    );

    const uniqueLeads = parsedLeads.filter((l) => !existingInCampaign.has(l.handle.toLowerCase()));
    const withinDupes = parsedLeads.length - uniqueLeads.length;
    const crossDupes = uniqueLeads.filter((l) => existingCrossCampaign.has(l.handle.toLowerCase())).length;

    if (uniqueLeads.length === 0) {
      toast({
        title: "All leads are duplicates",
        description: `${withinDupes} leads already exist in this campaign. Nothing imported.`,
        variant: "destructive",
      });
      setImporting(false);
      return;
    }

    const chunkSize = 500;
    let totalInserted = 0;
    let qualCount = 0;
    let hrevCount = 0;

    for (let i = 0; i < uniqueLeads.length; i += chunkSize) {
      const chunk = uniqueLeads.slice(i, i + chunkSize);
      const { error, data } = await supabase.from("leads").insert(chunk).select("id, status");
      if (error) {
        toast({ title: "Import error", description: error.message, variant: "destructive" });
        setImporting(false);
        return;
      }
      totalInserted += data?.length ?? 0;
      qualCount += data?.filter((d) => d.status === "QUAL").length ?? 0;
      hrevCount += data?.filter((d) => d.status === "HREV").length ?? 0;
    }

    const parts = [
      `${qualCount} auto-qualified`,
      `${hrevCount} need human review`,
      totalInserted - qualCount - hrevCount > 0 ? `${totalInserted - qualCount - hrevCount} in Discovered` : null,
      withinDupes > 0 ? `${withinDupes} duplicate${withinDupes !== 1 ? "s" : ""} skipped` : null,
      crossDupes > 0 ? `${crossDupes} also exist in other campaigns` : null,
    ].filter(Boolean);

    toast({
      title: `${totalInserted} leads imported`,
      description: parts.join(" · "),
    });
    setImporting(false);
    setImported(true);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Add Leads</h1>
        <p className="text-muted-foreground mt-1">Add one lead instantly, or bulk-import a CSV. Leads are auto-scored and routed to the pipeline.</p>
      </div>

      {/* ── Quick Add ────────────────────────────────────────────────────── */}
      <Card className="border-primary/30 bg-primary/5">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">Quick Add: One Lead</CardTitle>
          </div>
          <CardDescription>
            Found someone on Instagram or TikTok? Paste their handle and bio here. OpsHelm scores them instantly. No spreadsheet needed.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Campaign <span className="text-destructive">*</span></Label>
              <Select value={qaCampaign} onValueChange={setQaCampaign}>
                <SelectTrigger><SelectValue placeholder="Select campaign" /></SelectTrigger>
                <SelectContent>
                  {campaigns.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.brands?.name}: {c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              {(() => {
                const qaCamp = campaigns.find((c) => c.id === qaCampaign);
                const isWA = qaCamp?.platform === "whatsapp";
                const waNumValid = isWA && qaHandle ? /^\+?\d{7,15}$/.test(qaHandle.trim()) : true;
                return (
                  <>
                    <Label>
                      {isWA ? <>WhatsApp Number <span className="text-destructive">*</span></> : <>Handle <span className="text-destructive">*</span></>}
                    </Label>
                    <Input
                      placeholder={isWA ? "+2348012345678 (international format)" : "@username, or paste a profile URL"}
                      value={qaHandle}
                      onChange={(e) => setQaHandle(e.target.value)}
                      onBlur={(e) => {
                        if (!isWA) {
                          const cleaned = extractHandle(e.target.value);
                          if (cleaned !== e.target.value.replace(/^@/, "")) setQaHandle(cleaned);
                        }
                      }}
                      onKeyDown={(e) => e.key === "Enter" && handleQuickAdd()}
                      data-testid="input-qa-handle"
                      className={qaDuplicate ? "border-amber-400 focus-visible:ring-amber-400" : !waNumValid && qaHandle ? "border-red-400 focus-visible:ring-red-400" : ""}
                    />
                    {isWA && qaHandle && !waNumValid && (
                      <p className="text-xs text-red-500">Enter a valid international number, e.g. +2348012345678</p>
                    )}
                    {!isWA && qaHandle && extractHandle(qaHandle) !== qaHandle.trim().replace(/^@/, "") && (
                      <p className="text-xs text-muted-foreground">Will be saved as: <span className="font-medium text-foreground">@{extractHandle(qaHandle)}</span></p>
                    )}
                  </>
                );
              })()}
              {qaDuplicate && (
                <p className="text-xs text-amber-600 font-medium flex items-center gap-1">
                  Already in pipeline: {qaDuplicate}
                </p>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <Label>Name <span className="text-muted-foreground text-xs">(optional)</span></Label>
            <Input
              placeholder="e.g. Sarah Johnson"
              value={qaName}
              onChange={(e) => setQaName(e.target.value)}
              data-testid="input-qa-name"
            />
          </div>
          <div className="space-y-2">
            <Label>What caught your eye? <span className="text-muted-foreground text-xs">(becomes <code className="text-xs bg-muted px-1 rounded">&#123;&#123;product_signal&#125;&#125;</code> in your DMs. Paste their bio or a note about their content)</span></Label>
            <Textarea
              placeholder={`e.g. "love your handmade candle reels" or "saw your food content, perfect for our creator tools"`}
              value={qaNotes}
              onChange={(e) => setQaNotes(e.target.value)}
              rows={3}
              data-testid="input-qa-notes"
            />
          </div>
          <div className="flex items-center gap-3">
            <Button onClick={handleQuickAdd} disabled={qaAdding || !qaHandle.trim() || !qaCampaign} data-testid="button-quick-add">
              <Zap className="h-4 w-4 mr-2" />
              {qaAdding ? "Adding…" : "Add & Score Lead"}
            </Button>
            {qaLastAdded && (
              <div className="flex items-center gap-2 text-sm">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="font-medium">@{qaLastAdded.handle}</span>
                <Badge variant="outline" className={qaLastAdded.status === "QUAL" ? "border-emerald-500 text-emerald-700" : qaLastAdded.status === "HREV" ? "border-amber-500 text-amber-700" : ""}>
                  Score {qaLastAdded.score} → {qaLastAdded.status === "QUAL" ? "Qualified ✓" : qaLastAdded.status === "HREV" ? "Needs Review" : "Discovered"}
                </Badge>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* ── Bulk CSV Import ───────────────────────────────────────────────── */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-border" />
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Or bulk import via CSV</span>
        <div className="flex-1 h-px bg-border" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-border/50">
          <CardHeader>
            <CardTitle className="text-lg">1. Select Campaign & Upload CSV</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Campaign</Label>
              <Select value={selectedCampaign} onValueChange={setSelectedCampaign}>
                <SelectTrigger><SelectValue placeholder="Select campaign" /></SelectTrigger>
                <SelectContent>
                  {campaigns.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({c.brands?.name})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>CSV File</Label>
              <div className="flex items-center gap-4">
                <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border py-8 text-sm text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors">
                  <Upload className="h-5 w-5" />
                  <span>{csvHeaders.length ? `${csvRows.length} rows loaded` : "Click to upload CSV"}</span>
                  <input type="file" accept=".csv" className="hidden" onChange={handleFile} />
                </label>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/50">
          <CardHeader>
            <CardTitle className="text-lg">2. Map Columns</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {csvHeaders.length === 0 ? (
              <div className="flex flex-col items-center py-8 text-center text-muted-foreground">
                <FileSpreadsheet className="h-10 w-10 mb-2 opacity-40" />
                <p className="text-sm">Upload a CSV to see columns.</p>
              </div>
            ) : (
              <>
                {ALL_FIELDS.map((field) => (
                  <div key={field} className="flex items-center gap-4">
                    <Label className="w-32 text-sm">
                      {field.replace(/_/g, " ")}
                      {REQUIRED_FIELDS.includes(field as any) && <span className="text-destructive ml-1">*</span>}
                    </Label>
                    <Select value={mapping[field] || ""} onValueChange={(v) => setMapping((m) => ({ ...m, [field]: v }))}>
                      <SelectTrigger className="flex-1"><SelectValue placeholder="skip" /></SelectTrigger>
                      <SelectContent>
                        {csvHeaders.map((h) => (
                          <SelectItem key={h} value={h}>{h}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
                <p className="text-xs text-muted-foreground mt-2">
                  💡 Scoring: Leads scored 5+ → auto-qualified. 3–4 → human review. Under 3 → discovered.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {csvHeaders.length > 0 && (
        <Card className="border-border/50">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg">Preview (first 5 rows)</CardTitle>
            {imported ? (
              <div className="flex items-center gap-2 text-sm font-medium text-primary">
                <CheckCircle2 className="h-4 w-4" /> Imported & Scored
              </div>
            ) : (
              <Button onClick={handleImport} disabled={importing || !selectedCampaign || !mapping.handle}>
                {importing ? "Importing..." : `Import ${csvRows.length} Leads`}
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <div className="overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {csvHeaders.map((h) => (
                      <TableHead key={h}>{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {csvRows.slice(0, 5).map((row, i) => (
                    <TableRow key={i}>
                      {row.map((cell, j) => (
                        <TableCell key={j}>{cell}</TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
