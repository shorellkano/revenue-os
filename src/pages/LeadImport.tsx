import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/hooks/use-toast";
import { Upload, FileSpreadsheet, CheckCircle2 } from "lucide-react";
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

export default function LeadImport() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<string>("");
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState(false);

  useEffect(() => {
    supabase.from("campaigns").select("*, brands(name, id)").then(({ data }) => {
      if (data) setCampaigns(data);
    });
  }, []);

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

    // Duplicate detection — fetch existing handles in this campaign AND across all campaigns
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
        <h1 className="text-3xl font-bold tracking-tight">Import Leads</h1>
        <p className="text-muted-foreground mt-1">Upload a CSV file. Leads are auto-scored and routed to the right pipeline stage.</p>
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
                      <SelectTrigger className="flex-1"><SelectValue placeholder="— skip —" /></SelectTrigger>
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
