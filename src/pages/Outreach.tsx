import { useEffect, useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import {
  Send, Copy, CheckCheck, SkipForward, AlertTriangle, Info,
  Shield, Zap, Clock, CalendarClock, CheckSquare, Square, ExternalLink,
} from "lucide-react";
import { Tables } from "@/integrations/supabase/types";

type Lead = Tables<"leads">;
type Template = Tables<"templates">;
type Campaign = Tables<"campaigns">;
type Brand = Tables<"brands">;

function getDeletedTemplateIds(): Set<string> {
  try {
    const raw = localStorage.getItem("opshelm_deleted_templates");
    return new Set(raw ? JSON.parse(raw) : []);
  } catch { return new Set(); }
}

function getStoredSignupLink(brandId: string): string {
  try {
    const raw = localStorage.getItem("opshelm_signup_links");
    if (!raw) return "";
    const map = JSON.parse(raw) as Record<string, string>;
    return map[brandId]?.trim() || "";
  } catch { return ""; }
}

function resolveTokens(text: string, lead: Lead, campaign: Campaign, brand: Brand, senderName?: string): string {
  const firstName = lead.full_name
    ? lead.full_name.split(" ")[0]
    : lead.handle ? lead.handle.replace(/^@/, "") : "there";
  const storedLink = getStoredSignupLink(brand.id);
  const signupLink = storedLink || `[Set your signup link in Settings]`;
  const productSignal = lead.notes?.trim() || "[your recent work]";
  const resolvedSender = senderName || "The Team";
  const platformLabel = campaign.platform.charAt(0).toUpperCase() + campaign.platform.slice(1);
  return text
    .replace(/\{\{first_name\}\}/gi, firstName)
    .replace(/\{\{platform\}\}/gi, platformLabel)
    .replace(/\{\{product_signal\}\}/gi, productSignal)
    .replace(/\{\{brand_name\}\}/gi, brand.name)
    .replace(/\{\{signup_link\}\}/gi, signupLink)
    .replace(/\{\{sender_name\}\}/gi, resolvedSender);
}

function platformProfileUrl(platform: string, handle: string): string | null {
  const h = handle.replace(/^@/, "");
  const waNum = h.replace(/\D/g, "");
  const map: Record<string, string> = {
    instagram: `https://www.instagram.com/${h}/`,
    tiktok: `https://www.tiktok.com/@${h}`,
    linkedin: `https://www.linkedin.com/in/${h}`,
    twitter: `https://twitter.com/${h}`,
    whatsapp: `https://wa.me/${waNum}`,
  };
  return map[platform] ?? null;
}

// ── Platform compliance config ─────────────────────────────────────────────
const PLATFORM_COMPLIANCE: Record<string, {
  mode: "auto" | "assisted" | "v2-ready";
  badge: string;
  color: string;
  icon: "zap" | "shield" | "clock";
  note: string;
}> = {
  email: {
    mode: "auto",
    badge: "Auto-Send Mode",
    color: "emerald",
    icon: "zap",
    note: "Emails are dispatched automatically via Resend. Bulk send and scheduling available.",
  },
  linkedin: {
    mode: "assisted",
    badge: "Assisted Mode",
    color: "amber",
    icon: "shield",
    note: "LinkedIn's API restricts cold outreach automation. Copy the message, send as a connection note or InMail from the app, then mark as sent.",
  },
  instagram: {
    mode: "assisted",
    badge: "Assisted Mode – ToS Compliant",
    color: "amber",
    icon: "shield",
    note: "Instagram's Terms of Service prohibit automated DMs sent via third-party bots. The system drafts your messages; you send each one manually from the Instagram app. (V2: Instagram Creator/Business API supports message replies only, not cold outreach.)",
  },
  tiktok: {
    mode: "assisted",
    badge: "Assisted Mode – ToS Compliant",
    color: "amber",
    icon: "shield",
    note: "TikTok's Terms of Service prohibit automated DMs via third-party bots. Copy each message and send from the TikTok app. This is a compliance decision that protects your accounts.",
  },
  whatsapp: {
    mode: "v2-ready",
    badge: "Assisted Mode (V2: WhatsApp Business API)",
    color: "sky",
    icon: "clock",
    note: "WhatsApp Business API permits templated messages to opted-in contacts. V2 of OpsHelm OS will enable compliant automated outreach via the official Business API. For now, copy and send from WhatsApp.",
  },
};

// ── Schedule time slots ─────────────────────────────────────────────────────
function buildScheduleSlots() {
  const now = new Date();
  const slots: { label: string; iso: string }[] = [];
  const add = (label: string, date: Date) => {
    if (date > now) slots.push({ label, iso: date.toISOString() });
  };
  const today9 = new Date(now); today9.setHours(9, 0, 0, 0);
  const today13 = new Date(now); today13.setHours(13, 0, 0, 0);
  const today18 = new Date(now); today18.setHours(18, 0, 0, 0);
  const tom9 = new Date(now); tom9.setDate(tom9.getDate() + 1); tom9.setHours(9, 0, 0, 0);
  const tom13 = new Date(now); tom13.setDate(tom13.getDate() + 1); tom13.setHours(13, 0, 0, 0);
  add("Today 9:00 AM", today9);
  add("Today 1:00 PM", today13);
  add("Today 6:00 PM", today18);
  add("Tomorrow 9:00 AM", tom9);
  add("Tomorrow 1:00 PM", tom13);
  return slots;
}

export default function Outreach() {
  const { user } = useAuth();
  const { toast } = useToast();
  const senderName = (user?.user_metadata?.full_name as string) || user?.email?.split("@")[0] || "The Team";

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

  // Bulk select state
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkSending, setBulkSending] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ sent: number; total: number } | null>(null);

  // Schedule state
  const [scheduleSlot, setScheduleSlot] = useState<string>("");
  const [schedulePending, setSchedulePending] = useState(0);
  const scheduleSlots = buildScheduleSlots();

  // Sync signup links + deleted template IDs from Supabase user_metadata to localStorage
  useEffect(() => {
    const links = user?.user_metadata?.signup_links as Record<string, string> | undefined;
    if (links && Object.keys(links).length) {
      try {
        const existing = JSON.parse(localStorage.getItem("opshelm_signup_links") || "{}");
        localStorage.setItem("opshelm_signup_links", JSON.stringify({ ...existing, ...links }));
      } catch {}
    }
    const deletedFromMeta = user?.user_metadata?.deleted_template_ids as string[] | undefined;
    if (deletedFromMeta && deletedFromMeta.length) {
      try {
        const existing = JSON.parse(localStorage.getItem("opshelm_deleted_templates") || "[]") as string[];
        const merged = [...new Set([...existing, ...deletedFromMeta])];
        localStorage.setItem("opshelm_deleted_templates", JSON.stringify(merged));
        // Re-fetch templates now that deleted list is updated
        if (selectedCampaign) fetchTemplates(selectedCampaign);
      } catch {}
    }
  }, [user]);

  useEffect(() => { fetchCampaigns(); }, []);
  useEffect(() => { fetchSchedulerPending(); }, []);
  useEffect(() => {
    if (selectedCampaign) {
      fetchTemplates(selectedCampaign);
      fetchLeads(selectedCampaign);
      fetchSentToday(selectedCampaign);
      setSelected(new Set());
    }
  }, [selectedCampaign]);

  async function fetchCampaigns() {
    const { data: camps } = await supabase.from("campaigns").select("*").in("status", ["active", "draft"]).order("name");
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
      .from("templates").select("*")
      .eq("campaign_id", campaignId).eq("template_type", "day1")
      .not("approved_at", "is", null).order("variant");
    if (data) {
      const deleted = getDeletedTemplateIds();
      const filtered = data.filter((t) => !deleted.has(t.id));
      setTemplates(filtered);
      setSelectedTemplate(filtered.find((t) => t.active) || filtered[0] || null);
    }
  }

  async function fetchLeads(campaignId: string) {
    const { data } = await supabase.from("leads").select("*")
      .eq("campaign_id", campaignId).eq("status", "QUAL")
      .order("score", { ascending: false });
    if (data) setLeads(data);
  }

  async function fetchSentToday(campaignId: string) {
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    // Get lead IDs for this campaign so we only count messages for this campaign's leads
    const { data: campLeads } = await supabase.from("leads").select("id").eq("campaign_id", campaignId);
    const leadIds = (campLeads || []).map((l) => l.id);
    if (leadIds.length === 0) { setSentToday(0); return; }
    const { count } = await supabase.from("messages_log")
      .select("id", { count: "exact", head: true })
      .in("lead_id", leadIds)
      .gte("sent_at", todayStart.toISOString());
    setSentToday(count || 0);
  }

  async function fetchSchedulerPending() {
    try {
      const res = await fetch("/api/scheduler/pending");
      const data = await res.json();
      setSchedulePending(data.pending || 0);
    } catch { /* offline */ }
  }

  // ── Mark a single lead as sent (social / manual) ──────────────────────────
  async function markLeadSent(lead: Lead) {
    const now = new Date().toISOString();
    await supabase.from("messages_log").insert({
      lead_id: lead.id, template_id: selectedTemplate?.id || null,
      sent_at: now, sent_by: user?.id || null, status: "sent",
    });
    await supabase.from("leads").update({
      status: "OUTD", last_contact_date: now,
      messages_sent_count: (lead.messages_sent_count || 0) + 1,
    }).eq("id", lead.id);
    const day3 = new Date(); day3.setDate(day3.getDate() + 3);
    await fetch("/api/follow-up-schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lead_id: lead.id, scheduled_type: "day3",
        scheduled_for: day3.toISOString().split("T")[0], status: "pending",
      }),
    });
    setLeads((prev) => prev.filter((l) => l.id !== lead.id));
    setSelected((prev) => { const s = new Set(prev); s.delete(lead.id); return s; });
    setSentToday((n) => n + 1);
  }

  async function handleSingleEmail(lead: Lead) {
    if (!selectedTemplate) return;
    const campaign = campaigns.find((c) => c.id === selectedCampaign)!;
    const brand = brands[campaign.brand_id]!;
    const body = resolveTokens(selectedTemplate.body, lead, campaign, brand, senderName);
    const subject = selectedTemplate.subject
      ? resolveTokens(selectedTemplate.subject, lead, campaign, brand, senderName)
      : `Quick question, ${lead.full_name?.split(" ")[0] || lead.handle}`;
    setActionLoading((prev) => ({ ...prev, [lead.id]: true }));
    try {
      const res = await fetch("/api/send-email", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: lead.handle, subject, body }),
      });
      const result = await res.json();
      if (!res.ok) { toast({ title: "Email failed", description: result.error, variant: "destructive" }); return; }
      await markLeadSent(lead);
      toast({ title: "Email sent", description: `Sent to ${lead.handle}` });
    } catch (err: any) {
      toast({ title: "Network error", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading((prev) => ({ ...prev, [lead.id]: false }));
    }
  }

  // ── Build email payload for a lead ────────────────────────────────────────
  function buildEmailPayload(lead: Lead) {
    const campaign = campaigns.find((c) => c.id === selectedCampaign)!;
    const brand = brands[campaign.brand_id]!;
    const body = resolveTokens(selectedTemplate!.body, lead, campaign, brand, senderName);
    const subject = selectedTemplate!.subject
      ? resolveTokens(selectedTemplate!.subject, lead, campaign, brand, senderName)
      : `Quick question, ${lead.full_name?.split(" ")[0] || lead.handle}`;
    return { to: lead.handle!, subject, body, leadId: lead.id, templateId: selectedTemplate!.id, campaignId: selectedCampaign, userId: user?.id };
  }

  // ── Bulk send now ─────────────────────────────────────────────────────────
  async function handleBulkSendNow() {
    if (!selectedTemplate || selected.size === 0) return;
    const emailLeads = leads.filter((l) => selected.has(l.id));
    if (emailLeads.length === 0) return;
    setBulkSending(true);
    setBulkProgress({ sent: 0, total: emailLeads.length });
    try {
      const emails = emailLeads.map(buildEmailPayload);
      const res = await fetch("/api/send-batch", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emails }),
      });
      const result = await res.json();
      setBulkProgress({ sent: result.sent, total: emailLeads.length });
      // Remove sent leads from local list
      const sentIds = emailLeads.slice(0, result.sent).map((l) => l.id);
      setLeads((prev) => prev.filter((l) => !sentIds.includes(l.id)));
      setSelected(new Set());
      setSentToday((n) => n + result.sent);
      toast({
        title: `Batch complete: ${result.sent}/${emailLeads.length} sent`,
        description: result.failed?.length ? `${result.failed.length} failed. Check your Resend dashboard.` : "All emails delivered successfully.",
        variant: result.failed?.length ? "destructive" : "default",
      });
    } catch (err: any) {
      toast({ title: "Batch failed", description: err.message, variant: "destructive" });
    } finally {
      setBulkSending(false);
      setTimeout(() => setBulkProgress(null), 4000);
    }
  }

  // ── Schedule batch for later ──────────────────────────────────────────────
  async function handleScheduleBatch() {
    if (!selectedTemplate || selected.size === 0 || !scheduleSlot) return;
    const emailLeads = leads.filter((l) => selected.has(l.id));
    try {
      const emails = emailLeads.map(buildEmailPayload);
      const res = await fetch("/api/schedule-batch", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emails, scheduledFor: scheduleSlot }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      const slot = scheduleSlots.find((s) => s.iso === scheduleSlot);
      toast({
        title: `${result.scheduled} email(s) scheduled`,
        description: `Will auto-send at ${slot?.label || scheduleSlot}. No action needed. The system handles it.`,
      });
      // Remove leads from queue (they're now scheduled)
      const scheduledIds = emailLeads.map((l) => l.id);
      setLeads((prev) => prev.filter((l) => !scheduledIds.includes(l.id)));
      setSelected(new Set());
      setSchedulePending((n) => n + result.scheduled);
    } catch (err: any) {
      toast({ title: "Schedule failed", description: err.message, variant: "destructive" });
    }
  }

  function handleCopy(text: string, leadId: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(leadId);
    setTimeout(() => setCopiedId(null), 2000);
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });
  }

  function toggleSelectAll() {
    if (selected.size === leads.length) setSelected(new Set());
    else setSelected(new Set(leads.map((l) => l.id)));
  }

  const campaign = campaigns.find((c) => c.id === selectedCampaign);
  const brand = campaign ? brands[campaign.brand_id] : null;
  const dailyLimit = campaign?.daily_limit || 50;
  const pct = Math.min(100, Math.round((sentToday / dailyLimit) * 100));
  const atLimit = sentToday >= dailyLimit;
  const isEmail = campaign?.platform === "email";
  const compliance = campaign ? (PLATFORM_COMPLIANCE[campaign.platform] || PLATFORM_COMPLIANCE.linkedin) : null;
  const emailLeadsSelected = leads.filter((l) => selected.has(l.id));

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Outreach Queue</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Day 1 personalised messages to qualified leads
          </p>
        </div>
        {schedulePending > 0 && (
          <div className="flex items-center gap-2 text-sm bg-primary/10 text-primary border border-primary/20 rounded-lg px-3 py-2">
            <CalendarClock className="w-4 h-4" />
            <span>{schedulePending} email{schedulePending !== 1 ? "s" : ""} scheduled, auto-sending</span>
          </div>
        )}
      </div>

      {/* Campaign + Template selectors */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <Label className="shrink-0 text-sm">Campaign</Label>
          <Select value={selectedCampaign} onValueChange={setSelectedCampaign} data-testid="select-campaign">
            <SelectTrigger className="w-72">
              <SelectValue placeholder="Select campaign" />
            </SelectTrigger>
            <SelectContent>
              {campaigns.map((c) => {
                const b = brands[c.brand_id];
                return (
                  <SelectItem key={c.id} value={c.id}>
                    {b?.name}: {c.name}
                    <span className="ml-1 text-xs text-muted-foreground capitalize">({c.platform})</span>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        {templates.length > 1 && (
          <div className="flex items-center gap-2">
            <Label className="shrink-0 text-sm">Template</Label>
            <Select value={selectedTemplate?.id || ""} onValueChange={(v) => setSelectedTemplate(templates.find((t) => t.id === v) || null)} data-testid="select-template">
              <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>Variant {t.variant}{t.active ? " ★" : ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {/* ── Platform compliance banner ─────────────────────────────────────── */}
      {compliance && (
        <div className={`rounded-xl border p-4 flex gap-3 ${
          compliance.mode === "auto"
            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
            : compliance.mode === "v2-ready"
            ? "bg-sky-50 border-sky-200 text-sky-900"
            : "bg-amber-50 border-amber-200 text-amber-900"
        }`}>
          <div className={`shrink-0 mt-0.5 w-5 h-5 ${
            compliance.mode === "auto" ? "text-emerald-600" : compliance.mode === "v2-ready" ? "text-sky-600" : "text-amber-600"
          }`}>
            {compliance.mode === "auto" ? <Zap className="w-5 h-5" /> : compliance.mode === "v2-ready" ? <Clock className="w-5 h-5" /> : <Shield className="w-5 h-5" />}
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm">{compliance.badge}</span>
              <Badge variant="outline" className="text-xs capitalize border-current/30">{campaign?.platform}</Badge>
            </div>
            <p className="text-sm leading-relaxed opacity-90">{compliance.note}</p>
          </div>
        </div>
      )}

      {/* Daily send progress */}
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
              className={`h-full rounded-full transition-all ${atLimit ? "bg-red-500" : pct >= 80 ? "bg-yellow-500" : "bg-primary"}`}
              style={{ width: `${pct}%` }}
              data-testid="status-daily-limit"
            />
          </div>
          {atLimit && (
            <p className="text-xs text-red-600 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" /> Daily limit reached. Resume tomorrow or use Schedule to queue for tomorrow.
            </p>
          )}
        </div>
      )}

      {/* ── Email bulk actions bar ─────────────────────────────────────────── */}
      {isEmail && leads.length > 0 && selectedTemplate && (
        <div className="bg-card border rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <button onClick={toggleSelectAll} className="flex items-center gap-2 text-sm font-medium hover:text-primary transition-colors">
                {selected.size === leads.length && leads.length > 0
                  ? <CheckSquare className="w-4 h-4 text-primary" />
                  : <Square className="w-4 h-4" />}
                {selected.size === 0 ? "Select all" : selected.size === leads.length ? "Deselect all" : `${selected.size} selected`}
              </button>
              {selected.size > 0 && (
                <span className="text-xs text-muted-foreground">{selected.size} lead{selected.size !== 1 ? "s" : ""} ready to send</span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Schedule picker */}
              {scheduleSlots.length > 0 && (
                <Select value={scheduleSlot} onValueChange={setScheduleSlot}>
                  <SelectTrigger className="h-8 text-xs w-48">
                    <SelectValue placeholder="Pick send time…" />
                  </SelectTrigger>
                  <SelectContent>
                    {scheduleSlots.map((s) => (
                      <SelectItem key={s.iso} value={s.iso}>{s.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                disabled={selected.size === 0 || !scheduleSlot || bulkSending}
                onClick={handleScheduleBatch}
                data-testid="button-schedule-batch"
              >
                <CalendarClock className="w-3.5 h-3.5 mr-1.5" />
                Schedule {selected.size > 0 ? `(${selected.size})` : ""}
              </Button>
              <Button
                size="sm"
                className="h-8 text-xs"
                disabled={selected.size === 0 || atLimit || bulkSending}
                onClick={handleBulkSendNow}
                data-testid="button-bulk-send"
              >
                <Zap className="w-3.5 h-3.5 mr-1.5" />
                {bulkSending ? "Sending…" : `Send Now ${selected.size > 0 ? `(${selected.size})` : ""}`}
              </Button>
            </div>
          </div>

          {/* Bulk send progress */}
          {bulkProgress && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Sending batch…</span>
                <span>{bulkProgress.sent} / {bulkProgress.total}</span>
              </div>
              <Progress value={(bulkProgress.sent / bulkProgress.total) * 100} className="h-1.5" />
            </div>
          )}
        </div>
      )}

      {/* Empty states */}
      {templates.length === 0 && !loading && selectedCampaign && (
        <div className="border border-dashed rounded-xl p-8 text-center text-muted-foreground">
          <p className="font-medium">No approved Day 1 template</p>
          <p className="text-sm mt-1">Go to <a href="/templates" className="text-primary underline">Templates</a> and approve a Day 1 template first.</p>
        </div>
      )}

      {/* Lead cards */}
      {loading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-36 rounded-xl" />)}</div>
      ) : leads.length === 0 && selectedTemplate ? (
        <div className="border border-dashed rounded-xl p-8 text-center text-muted-foreground">
          <CheckCheck className="w-8 h-8 mx-auto mb-2 text-emerald-500" />
          <p className="font-medium">All caught up!</p>
          <p className="text-sm mt-1">No qualified leads waiting for outreach in this campaign.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {leads.map((lead) => {
            if (!campaign || !brand || !selectedTemplate) return null;
            const bodyText = resolveTokens(selectedTemplate.body, lead, campaign, brand, senderName);
            const ctaText = selectedTemplate.cta
              ? resolveTokens(selectedTemplate.cta, lead, campaign, brand, senderName)
              : null;
            const message = ctaText ? `${bodyText}\n\n${ctaText}` : bodyText;
            const subject = selectedTemplate.subject
              ? resolveTokens(selectedTemplate.subject, lead, campaign, brand, senderName)
              : null;
            const isBusy = actionLoading[lead.id];
            const isCopied = copiedId === lead.id;
            const isSelected = selected.has(lead.id);

            return (
              <Card
                key={lead.id}
                className={`border transition-all ${isSelected ? "border-primary/60 bg-primary/5 shadow-sm" : "hover:shadow-md"}`}
                data-testid={`card-lead-${lead.id}`}
              >
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    {/* Email checkbox */}
                    {isEmail && (
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleSelect(lead.id)}
                        className="mt-0.5"
                        data-testid={`checkbox-lead-${lead.id}`}
                      />
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm">{lead.full_name || lead.handle}</span>
                            {lead.full_name && (
                              <span className="text-xs text-muted-foreground font-mono">@{lead.handle}</span>
                            )}
                            <Badge variant="outline" className="text-xs">Score {lead.score}</Badge>
                            {lead.reply_received && (
                              <Badge className="text-xs bg-emerald-100 text-emerald-700 border-emerald-200">Replied ✓</Badge>
                            )}
                          </div>
                          {lead.company_name && (
                            <p className="text-xs text-muted-foreground mt-0.5">{lead.company_name}</p>
                          )}
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                          {!isEmail && campaign && (() => {
                            const profileUrl = platformProfileUrl(campaign.platform, lead.handle || "");
                            return profileUrl ? (
                              <a
                                href={profileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid={`button-open-profile-${lead.id}`}
                              >
                                <Button size="sm" variant="outline" className="h-8 text-xs border-primary/40 text-primary hover:bg-primary/10 hover:border-primary">
                                  <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
                                  Open {campaign.platform.charAt(0).toUpperCase() + campaign.platform.slice(1)}
                                </Button>
                              </a>
                            ) : null;
                          })()}
                          {!isEmail && (
                            <Button size="sm" variant="outline" className="h-8 text-xs"
                              onClick={() => handleCopy(message, lead.id)}
                              data-testid={`button-copy-${lead.id}`}>
                              {isCopied ? <><CheckCheck className="w-3.5 h-3.5 mr-1 text-emerald-600" />Copied</> : <><Copy className="w-3.5 h-3.5 mr-1" />Copy DM</>}
                            </Button>
                          )}
                          {isEmail ? (
                            <Button size="sm" className="h-8 text-xs"
                              onClick={() => handleSingleEmail(lead)}
                              disabled={isBusy || atLimit || bulkSending}
                              data-testid={`button-send-${lead.id}`}>
                              <Send className="w-3.5 h-3.5 mr-1.5" />
                              {isBusy ? "Sending…" : "Send"}
                            </Button>
                          ) : (
                            <Button size="sm" className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700"
                              onClick={async () => {
                                setActionLoading((p) => ({ ...p, [lead.id]: true }));
                                try {
                                  await markLeadSent(lead);
                                  toast({ title: "Sent and logged", description: `${lead.handle} moved to follow-up queue` });
                                } catch (err: any) {
                                  toast({ title: "Failed to mark sent", description: err.message, variant: "destructive" });
                                  setActionLoading((p) => ({ ...p, [lead.id]: false }));
                                }
                              }}
                              disabled={isBusy || atLimit}
                              data-testid={`button-mark-sent-${lead.id}`}>
                              <CheckCheck className="w-3.5 h-3.5 mr-1.5" />
                              {isBusy ? "Saving…" : "Mark Sent"}
                            </Button>
                          )}
                        </div>
                      </div>

                      {subject && (
                        <div className="text-xs text-muted-foreground font-medium mt-2">
                          Subject: <span className="text-foreground">{subject}</span>
                        </div>
                      )}

                      <div className="bg-muted/40 rounded-lg p-3 text-sm whitespace-pre-wrap font-mono leading-relaxed max-h-40 overflow-y-auto mt-2"
                        data-testid={`text-message-${lead.id}`}>
                        {message}
                      </div>

                      {selectedTemplate.cta && (
                        <p className="text-xs text-primary font-medium mt-1">
                          CTA: {resolveTokens(selectedTemplate.cta, lead, campaign, brand, senderName)}
                        </p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
