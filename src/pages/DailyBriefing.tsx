import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Copy, CheckCheck, Send, MessageSquare, Star, Zap,
  AlertTriangle, ExternalLink, CalendarClock, ArrowRight, Bell, Eye, Users,
} from "lucide-react";
import { Tables } from "@/integrations/supabase/types";
import { logSystemNote } from "@/components/LeadNotesPanel";
import { EmailPreviewModal, EmailPreviewData } from "@/components/EmailPreviewModal";
import { useTeamRole, ROLE_LABELS } from "@/hooks/useTeamRole";

type Lead = Tables<"leads">;
type Campaign = Tables<"campaigns">;
type Brand = Tables<"brands">;
type Template = Tables<"templates">;

type FollowUpSchedule = {
  id: string;
  lead_id: string;
  scheduled_type: string;
  scheduled_for: string;
  status: string;
};

type LeadReminder = {
  lead_id: string;
  reminder_date: string;
  reminder_note: string | null;
};

type ReminderItem = {
  reminder: LeadReminder;
  lead: Lead;
  campaign: Campaign | null;
  brand: Brand | null;
};

type FollowUpItem = {
  schedule: FollowUpSchedule;
  lead: Lead;
  campaign: Campaign;
  brand: Brand;
  template: Template | null;
};

type ReadyItem = {
  lead: Lead;
  campaign: Campaign;
  brand: Brand;
  template: Template | null;
};

function timeGreeting(name: string) {
  const h = new Date().getHours();
  const period = h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
  return `Good ${period}, ${name}`;
}

function getStoredSignupLink(brandId: string): string {
  try {
    const raw = localStorage.getItem("opshelm_signup_links");
    if (!raw) return "";
    return (JSON.parse(raw) as Record<string, string>)[brandId]?.trim() || "";
  } catch { return ""; }
}

function getDeletedTemplateIds(): Set<string> {
  try {
    const raw = localStorage.getItem("opshelm_deleted_templates");
    return new Set(raw ? JSON.parse(raw) : []);
  } catch { return new Set(); }
}

function resolveTokens(
  text: string,
  lead: Lead,
  campaign: Campaign,
  brand: Brand,
  senderName: string,
): string {
  const firstName = lead.full_name
    ? lead.full_name.split(" ")[0]
    : lead.handle ? lead.handle.replace(/^@/, "") : "there";
  const signupLink = getStoredSignupLink(brand.id) || "[Set signup link in Settings]";
  const productSignal = lead.notes?.trim() || "[your recent work]";
  const platformLabel = campaign.platform.charAt(0).toUpperCase() + campaign.platform.slice(1);
  return text
    .replace(/\{\{first_name\}\}/gi, firstName)
    .replace(/\{\{platform\}\}/gi, platformLabel)
    .replace(/\{\{product_signal\}\}/gi, productSignal)
    .replace(/\{\{brand_name\}\}/gi, brand.name)
    .replace(/\{\{signup_link\}\}/gi, signupLink)
    .replace(/\{\{sender_name\}\}/gi, senderName);
}

function platformUrl(platform: string, handle: string): string | null {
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

function daysOverdue(scheduledFor: string): number {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const schd = new Date(scheduledFor + "T00:00:00");
  return Math.floor((today.getTime() - schd.getTime()) / (1000 * 60 * 60 * 24));
}

function parseEmailTemplateMeta(cta: string | null): { preview_text: string; plain_text: string } {
  if (!cta) return { preview_text: "", plain_text: "" };
  try {
    const p = JSON.parse(cta);
    if (p && typeof p === "object") return { preview_text: p.preview_text || "", plain_text: p.plain_text || "" };
  } catch {}
  return { preview_text: "", plain_text: "" };
}

function displayName(lead: Lead): string {
  return lead.full_name || lead.handle || "Unknown";
}

function BriefingProgressBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: "#3ab4d4" }} />
    </div>
  );
}

function SectionHeader({
  icon,
  title,
  subtitle,
  count,
  accentClass,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  count: number;
  accentClass: string;
}) {
  return (
    <div className="flex items-start gap-3 mb-4">
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${accentClass}`}>
        {icon}
      </div>
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold">{title}</h2>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
            {count}
          </span>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
      </div>
    </div>
  );
}

function EmptySection({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center rounded-xl border border-dashed border-border py-8 text-sm text-muted-foreground">
      {label}
    </div>
  );
}

function LeadHandle({ lead, campaign }: { lead: Lead; campaign: Campaign }) {
  const handle = lead.handle;
  if (!handle) return null;
  const url = platformUrl(campaign.platform, handle);
  if (!url) return <span className="text-xs text-muted-foreground">{handle}</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors"
    >
      {handle}
      <ExternalLink className="w-3 h-3" />
    </a>
  );
}

export default function DailyBriefing() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { role, seesOnlyAssigned, isObserver, canSeeRevenue } = useTeamRole();

  const senderName =
    (user?.user_metadata?.full_name as string) ||
    user?.email?.split("@")[0] ||
    "The Team";

  const firstName =
    (user?.user_metadata?.full_name as string)?.split(" ")[0] ||
    user?.email?.split("@")[0] ||
    "there";

  const [loading, setLoading] = useState(true);
  const [brandsData, setBrandsData] = useState<
    Array<{ brand: Brand; converted: number; target: number }>
  >([]);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [followUps, setFollowUps] = useState<FollowUpItem[]>([]);
  const [readyLeads, setReadyLeads] = useState<ReadyItem[]>([]);
  const [repliedLeads, setRepliedLeads] = useState<Lead[]>([]);
  const [hotLeads, setHotLeads] = useState<Lead[]>([]);
  const [cMap, setCMap] = useState<Record<string, Campaign>>({});
  const [bMap, setBMap] = useState<Record<string, Brand>>({});

  const [copiedIds, setCopiedIds] = useState<Set<string>>(new Set());
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const [assignedLeadIds, setAssignedLeadIds] = useState<Set<string> | null>(null);

  // Email send state
  type PendingEmail = { item: ReadyItem; isFollowUp: false } | { item: FollowUpItem; isFollowUp: true };
  const [pendingEmail, setPendingEmail] = useState<PendingEmail | null>(null);
  const [emailSending, setEmailSending] = useState(false);

  const emailApiKey = (user?.user_metadata?.resend_api_key as string) || "";
  const emailSenderAddr = (user?.user_metadata?.email_sender_address as string) || "";
  const emailReplyTo = (user?.user_metadata?.email_reply_to as string) || "";
  const emailMissingCreds = !emailApiKey || !emailSenderAddr;

  function buildEmailPreview(item: ReadyItem | FollowUpItem): EmailPreviewData {
    const { lead, campaign, brand, template } = item;
    const resolvedBody = template ? resolveTokens(template.body, lead, campaign, brand, senderName) : "";
    const resolvedSubject = template?.subject
      ? resolveTokens(template.subject, lead, campaign, brand, senderName)
      : `Hi ${lead.full_name?.split(" ")[0] || lead.handle || "there"}`;
    const meta = template ? parseEmailTemplateMeta(template.cta) : { preview_text: "", plain_text: "" };
    const resolvedPreview = meta.preview_text ? resolveTokens(meta.preview_text, lead, campaign, brand, senderName) : "";
    const resolvedPlain = meta.plain_text ? resolveTokens(meta.plain_text, lead, campaign, brand, senderName) : "";
    const fromDisplay = senderName ? `${senderName} <${emailSenderAddr}>` : emailSenderAddr;
    return {
      subject: resolvedSubject,
      from: fromDisplay || "Not configured",
      to: lead.handle || "(no email address)",
      body: resolvedBody,
      previewText: resolvedPreview || undefined,
      plainText: resolvedPlain || undefined,
    };
  }

  async function confirmEmailSend() {
    if (!pendingEmail) return;
    const { item, isFollowUp } = pendingEmail;
    const { lead, campaign, template } = item;
    const preview = buildEmailPreview(item);

    setEmailSending(true);
    try {
      const res = await fetch("/api/send-email-outreach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: lead.handle,
          subject: preview.subject,
          body: preview.body,
          plain_text: preview.plainText || undefined,
          preview_text: preview.previewText || undefined,
          from_name: senderName,
          from_email: emailSenderAddr,
          reply_to: emailReplyTo || undefined,
          api_key: emailApiKey,
          lead_id: lead.id,
          campaign_id: campaign.id,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Send failed");

      const now = new Date().toISOString();
      const dateStr = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

      if (!isFollowUp) {
        // Ready item: mark as OUTD + schedule Day 3
        await supabase.from("messages_log").insert({ lead_id: lead.id, template_id: template?.id || null, sent_at: now, sent_by: user?.id || null, status: "sent" });
        await supabase.from("leads").update({ status: "OUTD", last_contact_date: now, messages_sent_count: (lead.messages_sent_count || 0) + 1 }).eq("id", lead.id);
        const day3 = new Date(); day3.setDate(day3.getDate() + 3);
        await fetch("/api/follow-up-schedules", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lead_id: lead.id, scheduled_type: "day3", scheduled_for: day3.toISOString().split("T")[0], status: "pending" }) });
        setReadyLeads((prev) => prev.filter((r) => r.lead.id !== lead.id));
        logSystemNote(lead.id, `Email sent via OpsHelm OS - ${dateStr}`);
        toast({ title: "Email sent!", description: `${displayName(lead)} moved to Outreached. Day 3 follow-up scheduled.` });
      } else {
        // Follow-up: complete the schedule
        const fuItem = item as FollowUpItem;
        await supabase.from("messages_log").insert({ lead_id: lead.id, template_id: template?.id || null, sent_at: now, sent_by: user?.id || null, status: "sent" });
        await supabase.from("leads").update({ last_contact_date: now, messages_sent_count: (lead.messages_sent_count || 0) + 1 }).eq("id", lead.id);
        await fetch(`/api/follow-up-schedules/${fuItem.schedule.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "completed", completed_at: now }) });
        const label = fuItem.schedule.scheduled_type === "day3" ? "Day-3" : "Day-7";
        if (fuItem.schedule.scheduled_type === "day3") {
          const day7 = new Date(); day7.setDate(day7.getDate() + 4);
          await fetch("/api/follow-up-schedules", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lead_id: lead.id, scheduled_type: "day7", scheduled_for: day7.toISOString().split("T")[0], status: "pending" }) });
        }
        setFollowUps((prev) => prev.filter((f) => f.schedule.id !== fuItem.schedule.id));
        logSystemNote(lead.id, `${label} email follow-up sent via OpsHelm OS - ${dateStr}`);
        toast({ title: "Follow-up email sent!", description: `${displayName(lead)} - ${label}` });
      }
      setPendingEmail(null);
    } catch (e: any) {
      toast({ title: "Email send failed", description: e.message, variant: "destructive" });
    }
    setEmailSending(false);
  }

  useEffect(() => {
    const links = user?.user_metadata?.signup_links as
      | Record<string, string>
      | undefined;
    if (links && Object.keys(links).length) {
      try {
        const existing = JSON.parse(
          localStorage.getItem("opshelm_signup_links") || "{}",
        );
        localStorage.setItem(
          "opshelm_signup_links",
          JSON.stringify({ ...existing, ...links }),
        );
      } catch {}
    }
  }, [user]);

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!seesOnlyAssigned || !user?.id) { setAssignedLeadIds(null); return; }
    fetch(`/api/lead-assignments?assigned_to=${encodeURIComponent(user.id)}`)
      .then((r) => r.json())
      .then((ids: string[]) => setAssignedLeadIds(new Set(Array.isArray(ids) ? ids : [])))
      .catch(() => setAssignedLeadIds(new Set()));
  }, [seesOnlyAssigned, user?.id]);

  async function loadAll() {
    setLoading(true);
    const today = new Date().toISOString().split("T")[0];
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [brandsRes, campaignsRes, allLeadsStatusRes] = await Promise.all([
      supabase.from("brands").select("*").order("name"),
      supabase.from("campaigns").select("*").in("status", ["active", "draft"]).order("name"),
      supabase.from("leads").select("brand_id, status"),
    ]);

    const brands = (brandsRes.data ?? []) as Brand[];
    const campaigns = (campaignsRes.data ?? []) as Campaign[];
    const allLeads = allLeadsStatusRes.data ?? [];

    const newBMap: Record<string, Brand> = {};
    brands.forEach((b) => { newBMap[b.id] = b; });
    const newCMap: Record<string, Campaign> = {};
    campaigns.forEach((c) => { newCMap[c.id] = c; });
    setBMap(newBMap);
    setCMap(newCMap);

    setBrandsData(
      brands.map((b) => ({
        brand: b,
        converted: allLeads.filter(
          (l) => l.brand_id === b.id && l.status === "CONV",
        ).length,
        target: (b as any).signup_target ?? 0,
      })),
    );

    const [schedulesRaw, repliedRes, hotRes] = await Promise.all([
      fetch(`/api/follow-up-schedules?status=pending&before=${today}`).then((r) =>
        r.json(),
      ),
      supabase
        .from("leads")
        .select("*")
        .eq("status", "RPLD")
        .order("last_contact_date", { ascending: true }),
      supabase
        .from("leads")
        .select("*")
        .eq("status", "DEMO")
        .order("last_contact_date", { ascending: true }),
    ]);

    setRepliedLeads(repliedRes.data ?? []);
    setHotLeads(hotRes.data ?? []);

    // --- Reminders: due today or overdue ---
    try {
      const remRes = await fetch("/api/lead-reminders/due");
      const dueList: LeadReminder[] = remRes.ok ? await remRes.json() : [];
      const remLeadIds = dueList.map((r) => r.lead_id);
      const remLeadsMap: Record<string, Lead> = {};
      if (remLeadIds.length > 0) {
        const { data: remLeadsData } = await supabase.from("leads").select("*").in("id", remLeadIds);
        (remLeadsData || []).forEach((l) => { remLeadsMap[l.id] = l; });
      }
      const reminderItems: ReminderItem[] = dueList
        .filter((r) => remLeadsMap[r.lead_id])
        .map((r) => {
          const lead = remLeadsMap[r.lead_id];
          const campaign = lead.campaign_id ? newCMap[lead.campaign_id] ?? null : null;
          const brand = campaign?.brand_id ? newBMap[campaign.brand_id] ?? null : null;
          return { reminder: r, lead, campaign, brand };
        });
      setReminders(reminderItems);
    } catch {
      setReminders([]);
    }

    const schedules: FollowUpSchedule[] = (
      Array.isArray(schedulesRaw) ? schedulesRaw : []
    ).sort(
      (a: FollowUpSchedule, b: FollowUpSchedule) =>
        new Date(a.scheduled_for).getTime() -
        new Date(b.scheduled_for).getTime(),
    );

    if (schedules.length > 0) {
      const leadIds = [...new Set(schedules.map((s) => s.lead_id))];
      const { data: fuLeads } = await supabase
        .from("leads")
        .select("*")
        .in("id", leadIds);

      const fuLeadsMap: Record<string, Lead> = {};
      (fuLeads ?? []).forEach((l) => { fuLeadsMap[l.id] = l; });

      const campIds = [
        ...new Set((fuLeads ?? []).map((l) => l.campaign_id)),
      ];
      const { data: templates } = await supabase
        .from("templates")
        .select("*")
        .in("campaign_id", campIds)
        .in("template_type", ["day3", "day7"])
        .not("approved_at", "is", null);

      const deleted = getDeletedTemplateIds();
      const validTemplates = (templates ?? []).filter(
        (t) => !deleted.has(t.id),
      );

      const items: FollowUpItem[] = schedules
        .map((s) => {
          const lead = fuLeadsMap[s.lead_id];
          if (!lead) return null;
          const campaign = newCMap[lead.campaign_id];
          if (!campaign) return null;
          const brand = newBMap[campaign.brand_id];
          if (!brand) return null;
          const template =
            validTemplates.find(
              (t) =>
                t.campaign_id === lead.campaign_id &&
                t.template_type === s.scheduled_type,
            ) ?? null;
          return { schedule: s, lead, campaign, brand, template };
        })
        .filter(Boolean) as FollowUpItem[];

      setFollowUps(items);
    } else {
      setFollowUps([]);
    }

    const { data: qualLeads } = await supabase
      .from("leads")
      .select("*")
      .eq("status", "QUAL")
      .order("score", { ascending: false });

    if (qualLeads && qualLeads.length > 0) {
      const campIds = [...new Set(qualLeads.map((l) => l.campaign_id))];

      const sentTodayMap: Record<string, number> = {};
      for (const campId of campIds) {
        const { data: campLeadIds } = await supabase
          .from("leads")
          .select("id")
          .eq("campaign_id", campId);
        const ids = (campLeadIds ?? []).map((l) => l.id);
        if (ids.length === 0) { sentTodayMap[campId] = 0; continue; }
        const { count } = await supabase
          .from("messages_log")
          .select("id", { count: "exact", head: true })
          .in("lead_id", ids)
          .gte("sent_at", todayStart.toISOString());
        sentTodayMap[campId] = count ?? 0;
      }

      const { data: day1Templates } = await supabase
        .from("templates")
        .select("*")
        .in("campaign_id", campIds)
        .eq("template_type", "day1")
        .not("approved_at", "is", null);

      const deleted = getDeletedTemplateIds();
      const validDay1 = (day1Templates ?? []).filter(
        (t) => !deleted.has(t.id),
      );

      const campShown: Record<string, number> = {};
      const readyItems: ReadyItem[] = [];

      for (const lead of qualLeads) {
        const campaign = newCMap[lead.campaign_id];
        if (!campaign) continue;
        const brand = newBMap[campaign.brand_id];
        if (!brand) continue;
        const limit = campaign.daily_limit ?? 0;
        const sent = sentTodayMap[lead.campaign_id] ?? 0;
        const shown = campShown[lead.campaign_id] ?? 0;
        if (limit > 0 && sent + shown >= limit) continue;
        const template =
          validDay1.find(
            (t) => t.campaign_id === lead.campaign_id && t.active,
          ) ??
          validDay1.find((t) => t.campaign_id === lead.campaign_id) ??
          null;
        readyItems.push({ lead, campaign, brand, template });
        campShown[lead.campaign_id] = shown + 1;
      }

      setReadyLeads(readyItems);
    } else {
      setReadyLeads([]);
    }

    setLoading(false);
  }

  function handleCopy(text: string, id: string, leadId?: string, action?: string) {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedIds((prev) => new Set(prev).add(id));
      toast({
        title: "Copied",
        description: "Paste it into Instagram, TikTok, or wherever you're sending.",
      });
      setTimeout(() => {
        setCopiedIds((prev) => {
          const s = new Set(prev);
          s.delete(id);
          return s;
        });
      }, 5000);
      if (leadId && action) {
        const dateStr = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
        logSystemNote(leadId, `${action} - ${dateStr}`);
      }
    });
  }

  async function handleMarkSent(item: ReadyItem) {
    const { lead, campaign } = item;
    setActionLoading((p) => ({ ...p, [lead.id]: true }));
    const now = new Date().toISOString();
    try {
      await supabase.from("messages_log").insert({
        lead_id: lead.id,
        template_id: item.template?.id || null,
        sent_at: now,
        sent_by: user?.id || null,
        status: "sent",
      });
      await supabase
        .from("leads")
        .update({
          status: "OUTD",
          last_contact_date: now,
          messages_sent_count: (lead.messages_sent_count || 0) + 1,
        })
        .eq("id", lead.id);
      const day3Date = new Date();
      day3Date.setDate(day3Date.getDate() + 3);
      await fetch("/api/follow-up-schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_id: lead.id,
          scheduled_type: "day3",
          scheduled_for: day3Date.toISOString().split("T")[0],
          status: "pending",
        }),
      });
      setReadyLeads((prev) => prev.filter((r) => r.lead.id !== lead.id));
      const dateStr = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      logSystemNote(lead.id, `Day-1 message sent and lead moved to Outreached - ${dateStr}`);
      toast({
        title: "Marked as sent",
        description: `${displayName(lead)} moved to Outreached. Day 3 follow-up scheduled.`,
      });
    } catch (err: any) {
      toast({
        title: "Error",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading((p) => ({ ...p, [lead.id]: false }));
    }
  }

  const totalAttention =
    followUps.length + readyLeads.length + repliedLeads.length + hotLeads.length;

  const filteredReadyLeads = (seesOnlyAssigned && assignedLeadIds !== null)
    ? readyLeads.filter((item) => assignedLeadIds.has(item.lead.id))
    : readyLeads;

  const filteredFollowUps = (seesOnlyAssigned && assignedLeadIds !== null)
    ? followUps.filter((item) => assignedLeadIds.has(item.lead.id))
    : followUps;

  if (loading) {
    return (
      <div className="space-y-8 max-w-3xl">
        <div className="space-y-2">
          <Skeleton className="h-8 w-72" />
          <Skeleton className="h-4 w-48" />
        </div>
        <div className="flex gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-10 flex-1 rounded-xl" />
          ))}
        </div>
        {[1, 2, 3].map((i) => (
          <div key={i} className="space-y-3">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-10 max-w-3xl pb-10">

      {/* ── Observer banner ─────────────────────────────────────────── */}
      {isObserver && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl border bg-slate-50 dark:bg-slate-900/40 text-sm text-muted-foreground">
          <Eye className="w-4 h-4 shrink-0" />
          <span>You have read-only Observer access. No actions can be taken from this view.</span>
        </div>
      )}

      {seesOnlyAssigned && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-cyan-200 dark:border-cyan-800/40 bg-cyan-50/50 dark:bg-cyan-900/10 text-sm text-cyan-700 dark:text-cyan-300">
          <Users className="w-4 h-4 shrink-0" />
          <span>Showing only your assigned leads. Contact your admin to assign more leads to your queue.</span>
        </div>
      )}

      {/* ── Greeting ─────────────────────────────────────────────────── */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {timeGreeting(firstName)}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {totalAttention > 0
            ? `You have ${totalAttention} item${totalAttention !== 1 ? "s" : ""} that need your attention today.`
            : "Everything is clear. Nice work."}
        </p>
      </div>

      {/* ── Campaign progress bars ─────────────────────────────────────── */}
      {canSeeRevenue && brandsData.length > 0 && (
        <div
          className="rounded-2xl border px-5 py-4 space-y-3"
          style={{ background: "hsl(219 47% 9%)", borderColor: "rgba(255,255,255,0.07)" }}
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-white/40">
            Campaign Progress
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {brandsData.map(({ brand, converted, target }) => (
              <div key={brand.id} className="flex items-center gap-3">
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 text-white"
                  style={{ background: "hsl(217 35% 18%)" }}
                >
                  {brand.name[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-white/80 truncate">
                      {brand.name}
                    </span>
                    <span className="text-xs text-white/40 shrink-0 ml-2">
                      {converted} / {target || "?"}
                    </span>
                  </div>
                  <BriefingProgressBar value={converted} max={target || 1} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Reminders due today ─────────────────────────────────────────── */}
      {reminders.length > 0 && (
        <div>
          <SectionHeader
            icon={<Bell className="w-4 h-4 text-white" />}
            title="Reminders"
            subtitle="You asked to be reminded about these leads today."
            count={reminders.length}
            accentClass="bg-amber-500"
          />
          <div className="space-y-2">
            {reminders.map(({ reminder, lead, campaign, brand }) => (
              <Card key={lead.id} className="border border-border">
                <CardContent className="p-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {campaign && <LeadHandle lead={lead} campaign={campaign} />}
                      {brand && (
                        <span className="text-xs text-muted-foreground">{brand.name}</span>
                      )}
                      {campaign && (
                        <span className="text-xs text-muted-foreground">- {campaign.name}</span>
                      )}
                    </div>
                    {reminder.reminder_note && (
                      <p className="text-xs text-muted-foreground mt-1 italic">
                        {reminder.reminder_note}
                      </p>
                    )}
                    <p className="text-xs text-amber-600 mt-1">
                      Due: {new Date(reminder.reminder_date + "T12:00:00").toLocaleDateString("en-GB", {
                        weekday: "short", day: "numeric", month: "short",
                      })}
                    </p>
                  </div>
                  <Link
                    to="/pipeline"
                    className="shrink-0 text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open lead
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* ── Section 1: Follow up today ─────────────────────────────────── */}
      <div>
        <SectionHeader
          icon={<CalendarClock className="w-4 h-4 text-white" />}
          title="Follow up today"
          subtitle="Overdue first. Copy the message and send it manually."
          count={filteredFollowUps.length}
          accentClass="bg-rose-500"
        />

        {filteredFollowUps.length === 0 ? (
          <EmptySection label={seesOnlyAssigned ? "No follow-ups assigned to you today." : "No follow-ups due today."} />
        ) : (
          <div className="space-y-3">
            {filteredFollowUps.map((item) => {
              const { schedule, lead, campaign, brand, template } = item;
              const overdue = daysOverdue(schedule.scheduled_for);
              const label = schedule.scheduled_type === "day3" ? "Day 3" : "Day 7";
              const copyId = `fu-${schedule.id}`;
              const message = template
                ? resolveTokens(template.body, lead, campaign, brand, senderName)
                : null;

              return (
                <Card key={schedule.id} className="border-border/60">
                  <CardContent className="py-4 px-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm">
                            {displayName(lead)}
                          </span>
                          <LeadHandle lead={lead} campaign={campaign} />
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 capitalize"
                          >
                            {campaign.platform}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0"
                          >
                            {label}
                          </Badge>
                          {overdue > 0 && (
                            <Badge
                              variant="destructive"
                              className="text-[10px] px-1.5 py-0"
                            >
                              {overdue}d overdue
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {brand.name} · {campaign.name}
                        </p>
                        {lead.notes && (
                          <p className="text-xs text-muted-foreground mt-1 italic truncate">
                            Signal: {lead.notes}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0">
                        {!message ? (
                          <span className="text-xs text-muted-foreground">
                            No {label} template
                          </span>
                        ) : campaign.platform === "email" ? (
                          <Button
                            size="sm"
                            className="gap-1.5 text-xs"
                            style={{ background: "#3ab4d4" }}
                            onClick={() => setPendingEmail({ item, isFollowUp: true })}
                          >
                            <Send className="w-3.5 h-3.5" />
                            Send Email
                          </Button>
                        ) : copiedIds.has(copyId) ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5 text-xs"
                            disabled
                          >
                            <CheckCheck className="w-3.5 h-3.5 text-green-500" />
                            Copied
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5 text-xs"
                            onClick={() => handleCopy(message, copyId, item.lead.id, `${label} follow-up message copied`)}
                          >
                            <Copy className="w-3.5 h-3.5" />
                            Copy {label} Message
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}

            <Link
              to="/followups"
              className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors py-2"
            >
              View all in Follow-ups <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </div>

      {/* ── Section 2: Ready to outreach ──────────────────────────────── */}
      <div>
        <SectionHeader
          icon={<Send className="w-4 h-4 text-white" />}
          title="Ready to outreach"
          subtitle="Qualified leads within today's daily limit. Copy message, send it, then mark as sent."
          count={filteredReadyLeads.length}
          accentClass="bg-cyan-600"
        />

        {filteredReadyLeads.length === 0 ? (
          <EmptySection label={seesOnlyAssigned ? "No leads assigned to you. Your admin will assign leads to your queue." : "No qualified leads within today's limit. Add more leads or increase your daily limit."} />
        ) : (
          <div className="space-y-3">
            {filteredReadyLeads.map((item) => {
              const { lead, campaign, brand, template } = item;
              const copyId = `ready-${lead.id}`;
              const message = template
                ? resolveTokens(template.body, lead, campaign, brand, senderName)
                : null;
              const isCopied = copiedIds.has(copyId);
              const isLoading = actionLoading[lead.id];

              return (
                <Card key={lead.id} className="border-border/60">
                  <CardContent className="py-4 px-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm">
                            {displayName(lead)}
                          </span>
                          <LeadHandle lead={lead} campaign={campaign} />
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 capitalize"
                          >
                            {campaign.platform}
                          </Badge>
                          {lead.score != null && (
                            <Badge
                              variant="secondary"
                              className="text-[10px] px-1.5 py-0"
                            >
                              Score {lead.score}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {brand.name} · {campaign.name}
                        </p>
                        {lead.notes && (
                          <p className="text-xs text-muted-foreground mt-1 italic truncate">
                            Signal: {lead.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col gap-2 shrink-0 items-end">
                        {!message ? (
                          <span className="text-xs text-muted-foreground">
                            No Day 1 template
                          </span>
                        ) : campaign.platform === "email" ? (
                          <Button
                            size="sm"
                            className="gap-1.5 text-xs"
                            style={{ background: "#3ab4d4" }}
                            disabled={isLoading}
                            onClick={() => setPendingEmail({ item, isFollowUp: false })}
                          >
                            <Send className="w-3.5 h-3.5" />
                            Send Now
                          </Button>
                        ) : (
                          <>
                            {isCopied ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 text-xs"
                                disabled
                              >
                                <CheckCheck className="w-3.5 h-3.5 text-green-500" />
                                Copied
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 text-xs"
                                onClick={() => handleCopy(message, copyId, item.lead.id, "Day-1 outreach message copied")}
                              >
                                <Copy className="w-3.5 h-3.5" />
                                Copy Message
                              </Button>
                            )}
                            {isCopied && (
                              <Button
                                size="sm"
                                className="gap-1.5 text-xs"
                                style={{ background: "#3ab4d4" }}
                                disabled={isLoading}
                                onClick={() => handleMarkSent(item)}
                              >
                                <Send className="w-3.5 h-3.5" />
                                {isLoading ? "Saving..." : "Mark as Sent"}
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}

            <Link
              to="/outreach"
              className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors py-2"
            >
              Go to Outreach for bulk sending <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </div>

      {/* ── Section 3: Replied — needs response ───────────────────────── */}
      {!seesOnlyAssigned && <div>
        <SectionHeader
          icon={<MessageSquare className="w-4 h-4 text-white" />}
          title="Replied — needs your response"
          subtitle="These people have responded. Don't leave them waiting."
          count={repliedLeads.length}
          accentClass="bg-amber-500"
        />

        {repliedLeads.length === 0 ? (
          <EmptySection label="No replied leads waiting right now." />
        ) : (
          <div className="space-y-3">
            {repliedLeads.map((lead) => {
              const campaign = cMap[lead.campaign_id];
              const brand = campaign ? bMap[campaign.brand_id] : null;
              const lastContact = lead.last_contact_date
                ? new Date(lead.last_contact_date)
                : null;
              const hoursAgo = lastContact
                ? Math.floor(
                    (Date.now() - lastContact.getTime()) / (1000 * 60 * 60),
                  )
                : null;

              return (
                <Card
                  key={lead.id}
                  className="border-amber-200 dark:border-amber-800/40 bg-amber-50/30 dark:bg-amber-900/10"
                >
                  <CardContent className="py-4 px-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm">
                            {displayName(lead)}
                          </span>
                          {campaign && (
                            <LeadHandle lead={lead} campaign={campaign} />
                          )}
                          {campaign && (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 capitalize"
                            >
                              {campaign.platform}
                            </Badge>
                          )}
                          {hoursAgo != null && hoursAgo > 24 && (
                            <Badge
                              variant="destructive"
                              className="text-[10px] px-1.5 py-0"
                            >
                              <AlertTriangle className="w-2.5 h-2.5 mr-1" />
                              {Math.floor(hoursAgo / 24)}d waiting
                            </Badge>
                          )}
                        </div>
                        {brand && campaign && (
                          <p className="text-xs text-muted-foreground mt-1">
                            {brand.name} · {campaign.name}
                          </p>
                        )}
                        {lead.notes && (
                          <p className="text-xs text-muted-foreground mt-1 italic truncate">
                            {lead.notes}
                          </p>
                        )}
                      </div>
                      <Link
                        to="/followups"
                        className="shrink-0 text-xs font-medium text-primary hover:underline"
                      >
                        Open
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              );
            })}

            <Link
              to="/followups"
              className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors py-2"
            >
              Manage all replied leads <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </div>}

      {/* ── Section 4: Hot — demo booked, not yet converted ───────────── */}
      {!seesOnlyAssigned && <div>
        <SectionHeader
          icon={<Zap className="w-4 h-4 text-white" />}
          title="Hot — demo booked, close the deal"
          subtitle="These leads booked a demo but haven't signed up yet. Follow up directly."
          count={hotLeads.length}
          accentClass="bg-violet-600"
        />

        {hotLeads.length === 0 ? (
          <EmptySection label="No hot leads in demo stage right now." />
        ) : (
          <div className="space-y-3">
            {hotLeads.map((lead) => {
              const campaign = cMap[lead.campaign_id];
              const brand = campaign ? bMap[campaign.brand_id] : null;
              const lastContact = lead.last_contact_date
                ? new Date(lead.last_contact_date)
                : null;
              const daysAgo = lastContact
                ? Math.floor(
                    (Date.now() - lastContact.getTime()) / (1000 * 60 * 60 * 24),
                  )
                : null;

              return (
                <Card
                  key={lead.id}
                  className="border-violet-200 dark:border-violet-800/40 bg-violet-50/30 dark:bg-violet-900/10"
                >
                  <CardContent className="py-4 px-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Star className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                          <span className="font-semibold text-sm">
                            {displayName(lead)}
                          </span>
                          {campaign && (
                            <LeadHandle lead={lead} campaign={campaign} />
                          )}
                          {campaign && (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 capitalize"
                            >
                              {campaign.platform}
                            </Badge>
                          )}
                          {daysAgo != null && daysAgo > 2 && (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 border-violet-400 text-violet-600"
                            >
                              {daysAgo}d since last contact
                            </Badge>
                          )}
                        </div>
                        {brand && campaign && (
                          <p className="text-xs text-muted-foreground mt-1">
                            {brand.name} · {campaign.name}
                          </p>
                        )}
                        {lead.notes && (
                          <p className="text-xs text-muted-foreground mt-1 italic truncate">
                            {lead.notes}
                          </p>
                        )}
                      </div>
                      <Link
                        to="/pipeline"
                        className="shrink-0 text-xs font-medium text-primary hover:underline"
                      >
                        Pipeline
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>}

      <EmailPreviewModal
        open={!!pendingEmail}
        onClose={() => { if (!emailSending) setPendingEmail(null); }}
        onSend={confirmEmailSend}
        sending={emailSending}
        preview={pendingEmail ? buildEmailPreview(pendingEmail.item) : null}
        missingCredentials={emailMissingCreds}
      />
    </div>
  );
}
