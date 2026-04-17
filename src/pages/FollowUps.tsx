import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { logSystemNote } from "@/components/LeadNotesPanel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Send,
  Copy,
  CheckCheck,
  AlertTriangle,
  CalendarClock,
  Clock,
  PlusCircle,
  MessageSquare,
  Star,
  XCircle,
} from "lucide-react";
import { Tables } from "@/integrations/supabase/types";
import { EmailPreviewModal, EmailPreviewData } from "@/components/EmailPreviewModal";

type FollowUpSchedule = {
  id: string;
  lead_id: string;
  scheduled_type: string;
  scheduled_for: string;
  status: string;
  completed_at: string | null;
  created_at: string | null;
};
type Lead = Tables<"leads">;
type Campaign = Tables<"campaigns">;
type Brand = Tables<"brands">;
type Template = Tables<"templates">;

interface FollowUpItem {
  schedule: FollowUpSchedule;
  lead: Lead;
  campaign: Campaign;
  brand: Brand;
  template: Template | null;
}

function getStoredSignupLink(brandId: string): string {
  try {
    const raw = localStorage.getItem("opshelm_signup_links");
    if (!raw) return "";
    const map = JSON.parse(raw) as Record<string, string>;
    return map[brandId]?.trim() || "";
  } catch { return ""; }
}

function getDeletedTemplateIds(): Set<string> {
  try {
    const raw = localStorage.getItem("opshelm_deleted_templates");
    return new Set(raw ? JSON.parse(raw) : []);
  } catch { return new Set(); }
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

function daysOverdue(scheduledFor: string, today: string): number {
  const diff = new Date(today).getTime() - new Date(scheduledFor).getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

function parseEmailTemplateMeta(cta: string | null): { preview_text: string; plain_text: string } {
  if (!cta) return { preview_text: "", plain_text: "" };
  try {
    const p = JSON.parse(cta);
    if (p && typeof p === "object") return { preview_text: p.preview_text || "", plain_text: p.plain_text || "" };
  } catch {}
  return { preview_text: "", plain_text: "" };
}

const TYPE_LABELS: Record<string, string> = {
  day3: "Day 3: Follow-up",
  day7: "Day 7: Final Follow-up",
};

export default function FollowUps() {
  const { user } = useAuth();
  const { toast } = useToast();
  const senderName = (user?.user_metadata?.full_name as string) || user?.email?.split("@")[0] || "The Team";

  const [items, setItems] = useState<FollowUpItem[]>([]);
  const [upcomingItems, setUpcomingItems] = useState<FollowUpItem[]>([]);
  const [unscheduledLeads, setUnscheduledLeads] = useState<Lead[]>([]);
  const [repliedLeads, setRepliedLeads] = useState<Lead[]>([]);
  const [scheduling, setScheduling] = useState(false);
  const [replyActionLoading, setReplyActionLoading] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [sentToday, setSentToday] = useState<Record<string, number>>({});
  const [dailyLimits, setDailyLimits] = useState<Record<string, number>>({});
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [emailPreviewItem, setEmailPreviewItem] = useState<FollowUpItem | null>(null);
  const [emailSending, setEmailSending] = useState(false);

  const emailApiKey = (user?.user_metadata?.resend_api_key as string) || "";
  const emailSenderAddr = (user?.user_metadata?.email_sender_address as string) || "";
  const emailReplyTo = (user?.user_metadata?.email_reply_to as string) || "";

  function buildEmailPreview(item: FollowUpItem): EmailPreviewData {
    const { lead, campaign, brand, template } = item;
    const bodyText = template ? resolveTokens(template.body, lead, campaign, brand, senderName) : "";
    const subjectText = template?.subject
      ? resolveTokens(template.subject, lead, campaign, brand, senderName)
      : `Following up, ${lead.full_name?.split(" ")[0] || lead.handle}`;
    const meta = template ? parseEmailTemplateMeta(template.cta) : { preview_text: "", plain_text: "" };
    const previewText = meta.preview_text ? resolveTokens(meta.preview_text, lead, campaign, brand, senderName) : "";
    const plainText = meta.plain_text ? resolveTokens(meta.plain_text, lead, campaign, brand, senderName) : "";
    const fromDisplay = senderName ? `${senderName} <${emailSenderAddr}>` : (emailSenderAddr || "Not configured");
    return {
      subject: subjectText,
      from: fromDisplay,
      to: lead.handle || "(no email)",
      body: bodyText,
      previewText: previewText || undefined,
      plainText: plainText || undefined,
    };
  }

  // Sync signup links from Supabase user_metadata to localStorage so they work on any device
  useEffect(() => {
    const links = user?.user_metadata?.signup_links as Record<string, string> | undefined;
    if (links && Object.keys(links).length) {
      try {
        const existing = JSON.parse(localStorage.getItem("opshelm_signup_links") || "{}");
        localStorage.setItem("opshelm_signup_links", JSON.stringify({ ...existing, ...links }));
      } catch {}
    }
  }, [user]);

  useEffect(() => {
    fetchFollowUps();
  }, []);

  async function fetchFollowUps() {
    setLoading(true);
    const today = new Date().toISOString().split("T")[0];

    // Fetch schedules AND unscheduled OUTD leads AND replied leads in parallel
    const [schedulesRes, upcomingRes, outreachedRes, pendingIdsRes, repliedRes] = await Promise.all([
      fetch(`/api/follow-up-schedules?status=pending&before=${today}`).then((r) => r.json()),
      fetch(`/api/follow-up-schedules?status=pending&after=${today}&limit=200`).then((r) => r.json()),
      supabase.from("leads").select("*").eq("status", "OUTD").order("last_contact_date", { ascending: false }),
      fetch("/api/follow-up-schedules/lead-ids").then((r) => r.json()),
      supabase.from("leads").select("*").eq("status", "RPLD").order("last_contact_date", { ascending: false }),
    ]);

    const schedules: FollowUpSchedule[] = Array.isArray(schedulesRes) ? schedulesRes : [];
    const upcoming: FollowUpSchedule[] = Array.isArray(upcomingRes) ? upcomingRes : [];
    const pendingLeadIds: string[] = Array.isArray(pendingIdsRes) ? pendingIdsRes : [];

    // Always compute which OUTD leads are missing a pending schedule
    const scheduledLeadIds = new Set(pendingLeadIds);
    const unscheduled = (outreachedRes.data || []).filter((l: Lead) => !scheduledLeadIds.has(l.id));
    setUnscheduledLeads(unscheduled);
    setRepliedLeads(repliedRes.data || []);

    const allSchedules = [...(schedules || []), ...(upcoming || [])];

    if (allSchedules.length === 0) {
      setItems([]);
      setUpcomingItems([]);
      setLoading(false);
      return;
    }

    const leadIds = [...new Set(allSchedules.map((s) => s.lead_id))];
    const { data: leads } = await supabase.from("leads").select("*").in("id", leadIds);
    if (!leads) { setLoading(false); return; }

    const campaignIds = [...new Set(leads.map((l) => l.campaign_id))];
    const { data: campaigns } = await supabase.from("campaigns").select("*").in("id", campaignIds);
    if (!campaigns) { setLoading(false); return; }

    const brandIds = [...new Set(campaigns.map((c) => c.brand_id))];
    const { data: brands } = await supabase.from("brands").select("*").in("id", brandIds);

    const { data: templates } = await supabase
      .from("templates")
      .select("*")
      .in("campaign_id", campaignIds)
      .in("template_type", ["day3", "day7"])
      .not("approved_at", "is", null);

    const leadsMap: Record<string, Lead> = {};
    leads.forEach((l) => { leadsMap[l.id] = l; });

    const campaignsMap: Record<string, Campaign> = {};
    campaigns.forEach((c) => { campaignsMap[c.id] = c; });

    const brandsMap: Record<string, Brand> = {};
    (brands || []).forEach((b) => { brandsMap[b.id] = b; });

    const deleted = getDeletedTemplateIds();
    const templateMap: Record<string, Template> = {};
    (templates || []).filter((t) => !deleted.has(t.id)).forEach((t) => {
      const key = `${t.campaign_id}:${t.template_type}`;
      if (!templateMap[key] || t.active) templateMap[key] = t;
    });

    function buildItems(scheduleList: typeof allSchedules): FollowUpItem[] {
      return scheduleList
        .map((schedule) => {
          const lead = leadsMap[schedule.lead_id];
          if (!lead) return null;
          const campaign = campaignsMap[lead.campaign_id];
          if (!campaign) return null;
          const brand = brandsMap[campaign.brand_id];
          const template = templateMap[`${campaign.id}:${schedule.scheduled_type}`] || null;
          return { schedule, lead, campaign, brand, template };
        })
        .filter(Boolean) as FollowUpItem[];
    }

    setItems(buildItems(schedules || []));
    setUpcomingItems(buildItems(upcoming || []));

    const limits: Record<string, number> = {};
    campaigns.forEach((c) => { limits[c.id] = c.daily_limit || 50; });
    setDailyLimits(limits);

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const counts: Record<string, number> = {};
    for (const campId of campaignIds) {
      const campLeadIds = leads.filter((l) => l.campaign_id === campId).map((l) => l.id);
      if (campLeadIds.length === 0) { counts[campId] = 0; continue; }
      const { count } = await supabase
        .from("messages_log")
        .select("id", { count: "exact", head: true })
        .in("lead_id", campLeadIds)
        .gte("sent_at", todayStart.toISOString());
      counts[campId] = count || 0;
    }
    setSentToday(counts);
    setLoading(false);
  }

  async function scheduleAllUnscheduled() {
    if (unscheduledLeads.length === 0) return;
    setScheduling(true);
    const day3 = new Date(); day3.setDate(day3.getDate() + 3);
    const scheduledFor = day3.toISOString().split("T")[0];
    const rows = unscheduledLeads.map((l) => ({
      lead_id: l.id,
      scheduled_type: "day3" as const,
      scheduled_for: scheduledFor,
      status: "pending",
    }));
    const res = await fetch("/api/follow-up-schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rows),
    });
    const result = await res.json();
    if (!res.ok) {
      toast({ title: "Error scheduling", description: result.error || "Unknown error", variant: "destructive" });
    } else {
      toast({ title: `${rows.length} follow-ups scheduled`, description: `Day 3 follow-ups set for ${scheduledFor}` });
      setUnscheduledLeads([]);
      fetchFollowUps();
    }
    setScheduling(false);
  }

  async function handleReplyReceived(item: FollowUpItem) {
    setReplyActionLoading((prev) => ({ ...prev, [item.lead.id]: true }));
    // Mark lead as Replied
    await supabase.from("leads").update({ status: "RPLD" }).eq("id", item.lead.id);
    // Cancel all pending follow-up schedules for this lead
    await fetch("/api/follow-up-schedules/cancel-for-lead", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lead_id: item.lead.id }),
    });
    setItems((prev) => prev.filter((i) => i.lead.id !== item.lead.id));
    setRepliedLeads((prev) => [...prev, item.lead]);
    toast({ title: "Reply logged", description: `${item.lead.handle} moved to Replied. Follow-up schedule cancelled.` });
    setReplyActionLoading((prev) => ({ ...prev, [item.lead.id]: false }));
  }

  async function handleMarkConverted(lead: Lead) {
    setReplyActionLoading((prev) => ({ ...prev, [lead.id]: true }));
    await supabase.from("leads").update({ status: "CONV", converted_date: new Date().toISOString() }).eq("id", lead.id);
    setRepliedLeads((prev) => prev.filter((l) => l.id !== lead.id));
    toast({ title: "Signed up!", description: `${lead.handle} marked as Converted.` });
    setReplyActionLoading((prev) => ({ ...prev, [lead.id]: false }));
  }

  async function handleMarkNoResponse(lead: Lead) {
    setReplyActionLoading((prev) => ({ ...prev, [lead.id]: true }));
    await supabase.from("leads").update({ status: "NORSP" }).eq("id", lead.id);
    setRepliedLeads((prev) => prev.filter((l) => l.id !== lead.id));
    toast({ title: "Marked no response", description: `${lead.handle} archived as No Response.` });
    setReplyActionLoading((prev) => ({ ...prev, [lead.id]: false }));
  }

  function handleSendEmail(item: FollowUpItem) {
    setEmailPreviewItem(item);
  }

  async function confirmEmailSend() {
    const item = emailPreviewItem;
    if (!item) return;
    setEmailSending(true);
    const preview = buildEmailPreview(item);
    try {
      const res = await fetch("/api/send-email-outreach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: item.lead.handle,
          subject: preview.subject,
          body: preview.body,
          plain_text: preview.plainText || undefined,
          preview_text: preview.previewText || undefined,
          from_name: senderName,
          from_email: emailSenderAddr,
          reply_to: emailReplyTo || undefined,
          api_key: emailApiKey,
          lead_id: item.lead.id,
          campaign_id: item.campaign.id,
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        toast({ title: "Email failed", description: result.error, variant: "destructive" });
        setEmailSending(false);
        return;
      }
      await completeFollowUp(item);
      const label = item.schedule.scheduled_type === "day3" ? "Day-3" : "Day-7";
      const dateStr = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      logSystemNote(item.lead.id, `${label} email follow-up sent via OpsHelm OS - ${dateStr}`);
      toast({ title: "Follow-up email sent", description: `Email sent to ${item.lead.handle}` });
      setEmailPreviewItem(null);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setEmailSending(false);
  }

  async function handleMarkSent(item: FollowUpItem) {
    setActionLoading((prev) => ({ ...prev, [item.schedule.id]: true }));
    await completeFollowUp(item);
    const dateStr = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const label = item.schedule.scheduled_type === "day3" ? "Day-3" : "Day-7";
    logSystemNote(item.lead.id, `${label} follow-up marked as sent - ${dateStr}`);
    toast({ title: "Marked as sent", description: `${item.lead.handle} follow-up logged` });
    setActionLoading((prev) => ({ ...prev, [item.schedule.id]: false }));
  }

  async function completeFollowUp(item: FollowUpItem) {
    const now = new Date().toISOString();

    await supabase.from("messages_log").insert({
      lead_id: item.lead.id,
      template_id: item.template?.id || null,
      sent_at: now,
      sent_by: user?.id || null,
      status: "sent",
    });

    await supabase.from("leads").update({
      last_contact_date: now,
      messages_sent_count: (item.lead.messages_sent_count || 0) + 1,
    }).eq("id", item.lead.id);

    await fetch(`/api/follow-up-schedules/${item.schedule.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "completed", completed_at: now }),
    });

    if (item.schedule.scheduled_type === "day3") {
      const day7 = new Date();
      day7.setDate(day7.getDate() + 4);
      await fetch("/api/follow-up-schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_id: item.lead.id,
          scheduled_type: "day7",
          scheduled_for: day7.toISOString().split("T")[0],
          status: "pending",
        }),
      });
    }

    setSentToday((prev) => ({
      ...prev,
      [item.campaign.id]: (prev[item.campaign.id] || 0) + 1,
    }));
    setItems((prev) => prev.filter((i) => i.schedule.id !== item.schedule.id));
  }

  function handleCopy(text: string, id: string, leadId?: string, scheduleType?: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
    if (leadId && scheduleType) {
      const label = scheduleType === "day3" ? "Day-3" : "Day-7";
      const dateStr = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      logSystemNote(leadId, `${label} follow-up message copied - ${dateStr}`);
    }
  }

  const today = new Date().toISOString().split("T")[0];
  const overdueItems = items.filter((i) => i.schedule.scheduled_for < today);
  const day3Items = items.filter((i) => i.schedule.scheduled_type === "day3");
  const day7Items = items.filter((i) => i.schedule.scheduled_type === "day7");

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Follow-ups</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Day 3 and Day 7 follow-ups queued and due for sending
          </p>
        </div>
        <div className="flex gap-2">
          {items.length > 0 && (
            <Badge className="bg-orange-100 text-orange-700 border-orange-200 text-sm px-3 py-1">
              <CalendarClock className="w-3.5 h-3.5 mr-1.5" />
              {items.length} due now
            </Badge>
          )}
          {upcomingItems.length > 0 && (
            <Badge variant="outline" className="text-sm px-3 py-1">
              <Clock className="w-3.5 h-3.5 mr-1.5" />
              {upcomingItems.length} scheduled
            </Badge>
          )}
        </div>
      </div>

      {unscheduledLeads.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-amber-800">
              {unscheduledLeads.length} outreached lead{unscheduledLeads.length !== 1 ? "s" : ""} with no follow-up scheduled
            </p>
            <p className="text-xs text-amber-700 mt-0.5">
              These leads are marked as Outreached but were never logged via "Mark Sent" in the app, so no Day 3 follow-up was created. Click below to schedule them now.
            </p>
            <div className="mt-3 flex gap-2">
              <Button
                size="sm"
                onClick={scheduleAllUnscheduled}
                disabled={scheduling}
                className="bg-amber-600 hover:bg-amber-700 text-white"
                data-testid="button-schedule-all-unscheduled"
              >
                <PlusCircle className="w-3.5 h-3.5 mr-1.5" />
                {scheduling ? "Scheduling…" : `Schedule Day 3 Follow-up for All ${unscheduledLeads.length}`}
              </Button>
            </div>
          </div>
        </div>
      )}

      {overdueItems.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-center gap-2 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            <strong>{overdueItems.length}</strong> overdue follow-up{overdueItems.length > 1 ? "s" : ""}. These should have gone out already. Send as soon as possible.
          </span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-40 rounded-xl" />)}
        </div>
      ) : items.length === 0 ? (
        <div className="space-y-4">
          <div className="border border-dashed rounded-xl p-10 text-center text-muted-foreground">
            <CheckCheck className="w-10 h-10 mx-auto mb-3 text-green-500" />
            <p className="font-semibold text-base">All caught up!</p>
            <p className="text-sm mt-1">
              {upcomingItems.length > 0
                ? `No follow-ups due today. Your next ${upcomingItems.length} are scheduled below.`
                : "No follow-ups due. They'll appear here automatically when Day 3 or Day 7 arrives after outreach."}
            </p>
          </div>
          {upcomingItems.length > 0 && (
          <UpcomingSection
            items={upcomingItems}
            onReplyReceived={handleReplyReceived}
            replyActionLoading={replyActionLoading}
          />
        )}
        </div>
      ) : (
        <>
        <div className="space-y-8">
          {(
            [
              { label: "Day 3: Follow-up", list: day3Items },
              { label: "Day 7: Final Follow-up", list: day7Items },
            ] as const
          ).map(({ label, list }) =>
            list.length > 0 ? (
              <div key={label}>
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                  {label}
                </h2>
                <div className="space-y-3">
                  {list.map((item) => {
                    const isEmail = item.campaign.platform === "email";
                    const bodyText = item.template
                      ? resolveTokens(item.template.body, item.lead, item.campaign, item.brand, senderName)
                      : null;
                    const ctaText = item.template?.cta
                      ? resolveTokens(item.template.cta, item.lead, item.campaign, item.brand, senderName)
                      : null;
                    const message = bodyText
                      ? (ctaText ? `${bodyText}\n\n${ctaText}` : bodyText)
                      : null;
                    const subject = item.template?.subject
                      ? resolveTokens(item.template.subject, item.lead, item.campaign, item.brand, senderName)
                      : null;
                    const overdueDays = daysOverdue(item.schedule.scheduled_for, today);
                    const isBusy = actionLoading[item.schedule.id];
                    const isCopied = copiedId === item.schedule.id;
                    const sent = sentToday[item.campaign.id] || 0;
                    const limit = dailyLimits[item.campaign.id] || 50;
                    const atLimit = sent >= limit;

                    return (
                      <Card
                        key={item.schedule.id}
                        className="border hover:shadow-md transition-shadow"
                        data-testid={`card-followup-${item.schedule.id}`}
                      >
                        <CardContent className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-4">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-sm">
                                  {item.lead.full_name || item.lead.handle}
                                </span>
                                {item.lead.full_name && (
                                  <span className="text-xs text-muted-foreground font-mono">
                                    @{item.lead.handle}
                                  </span>
                                )}
                                <Badge variant="outline" className="text-xs">
                                  {item.brand.name}: {item.campaign.name}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                <Clock className="w-3 h-3" />
                                {overdueDays > 0 ? (
                                  <span className="text-red-600 font-medium">
                                    {overdueDays} day{overdueDays > 1 ? "s" : ""} overdue
                                  </span>
                                ) : (
                                  <span>Due today</span>
                                )}
                                <span className="text-muted-foreground/50">·</span>
                                <span>{item.campaign.platform}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {!item.template ? (
                                <Badge variant="secondary" className="text-xs text-orange-600 bg-orange-50">
                                  No template
                                </Badge>
                              ) : (
                                <>
                                  {!isEmail && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 text-xs"
                                      onClick={() => handleCopy(message!, item.schedule.id, item.lead.id, item.schedule.scheduled_type)}
                                      disabled={!message}
                                      data-testid={`button-copy-${item.schedule.id}`}
                                    >
                                      {isCopied ? (
                                        <><CheckCheck className="w-3.5 h-3.5 mr-1 text-green-600" />Copied</>
                                      ) : (
                                        <><Copy className="w-3.5 h-3.5 mr-1" />Copy</>
                                      )}
                                    </Button>
                                  )}
                                  {isEmail ? (
                                    <Button
                                      size="sm"
                                      className="h-8 text-xs"
                                      onClick={() => handleSendEmail(item)}
                                      disabled={isBusy || atLimit}
                                      data-testid={`button-send-${item.schedule.id}`}
                                    >
                                      <Send className="w-3.5 h-3.5 mr-1.5" />
                                      {isBusy ? "Sending…" : "Send Email"}
                                    </Button>
                                  ) : (
                                    <Button
                                      size="sm"
                                      className="h-8 text-xs bg-green-600 hover:bg-green-700"
                                      onClick={() => handleMarkSent(item)}
                                      disabled={isBusy || atLimit}
                                      data-testid={`button-mark-sent-${item.schedule.id}`}
                                    >
                                      <CheckCheck className="w-3.5 h-3.5 mr-1.5" />
                                      {isBusy ? "Saving…" : "Mark Sent"}
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 text-xs border-blue-300 text-blue-700 hover:bg-blue-50"
                                    onClick={() => handleReplyReceived(item)}
                                    disabled={replyActionLoading[item.lead.id]}
                                    data-testid={`button-reply-received-${item.schedule.id}`}
                                  >
                                    <MessageSquare className="w-3.5 h-3.5 mr-1.5" />
                                    {replyActionLoading[item.lead.id] ? "Saving…" : "Reply Received"}
                                  </Button>
                                </>
                              )}
                            </div>
                          </div>

                          {!item.template && (
                            <p className="text-xs text-orange-600 bg-orange-50 rounded-lg px-3 py-2">
                              No approved {item.schedule.scheduled_type === "day3" ? "Day 3" : "Day 7"} template for this campaign.{" "}
                              <a href="/templates" className="underline">Create one in Templates →</a>
                            </p>
                          )}

                          {message && (
                            <>
                              {subject && (
                                <p className="text-xs text-muted-foreground font-medium">
                                  Subject: <span className="text-foreground">{subject}</span>
                                </p>
                              )}
                              <div
                                className="bg-muted/40 rounded-lg p-3 text-sm whitespace-pre-wrap font-mono leading-relaxed max-h-36 overflow-y-auto"
                                data-testid={`text-message-${item.schedule.id}`}
                              >
                                {message}
                              </div>
                              {item.template?.cta && (
                                <p className="text-xs text-primary font-medium">
                                  CTA: {resolveTokens(item.template.cta, item.lead, item.campaign, item.brand, senderName)}
                                </p>
                              )}
                            </>
                          )}

                          {atLimit && (
                            <p className="text-xs text-red-600 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> Daily limit reached for this campaign. Come back tomorrow.
                            </p>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </div>
            ) : null
          )}
        </div>
        {upcomingItems.length > 0 && (
          <UpcomingSection
            items={upcomingItems}
            onReplyReceived={handleReplyReceived}
            replyActionLoading={replyActionLoading}
          />
        )}

        {repliedLeads.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-blue-500" />
              Replies Received ({repliedLeads.length})
            </h2>
            <div className="space-y-2">
              {repliedLeads.map((lead) => (
                <div
                  key={lead.id}
                  className="border border-blue-200 bg-blue-50/50 rounded-xl px-4 py-3 flex items-center justify-between gap-4"
                  data-testid={`card-replied-${lead.id}`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{lead.full_name || `@${lead.handle}`}</p>
                    {lead.full_name && (
                      <p className="text-xs text-muted-foreground font-mono">@{lead.handle}</p>
                    )}
                    {lead.notes && (
                      <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-xs">{lead.notes}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700"
                      onClick={() => handleMarkConverted(lead)}
                      disabled={replyActionLoading[lead.id]}
                      data-testid={`button-signed-up-${lead.id}`}
                    >
                      <Star className="w-3.5 h-3.5 mr-1.5" />
                      {replyActionLoading[lead.id] ? "Saving…" : "Signed Up"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs text-muted-foreground"
                      onClick={() => handleMarkNoResponse(lead)}
                      disabled={replyActionLoading[lead.id]}
                      data-testid={`button-no-response-${lead.id}`}
                    >
                      <XCircle className="w-3.5 h-3.5 mr-1.5" />
                      No Response
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        </>
      )}
    </div>
  );
}

function UpcomingSection({
  items,
  onReplyReceived,
  replyActionLoading,
}: {
  items: FollowUpItem[];
  onReplyReceived: (item: FollowUpItem) => void;
  replyActionLoading: Record<string, boolean>;
}) {
  // Group by date
  const byDate: Record<string, FollowUpItem[]> = {};
  items.forEach((item) => {
    const d = item.schedule.scheduled_for;
    if (!byDate[d]) byDate[d] = [];
    byDate[d].push(item);
  });

  return (
    <div>
      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
        <Clock className="w-4 h-4" /> Scheduled Upcoming ({items.length})
      </h2>
      <div className="space-y-3">
        {Object.entries(byDate).map(([date, dateItems]) => {
          const due = new Date(date + "T00:00:00");
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const daysUntil = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
          const label = daysUntil === 1 ? "Tomorrow" : daysUntil === 2 ? "In 2 days" : `In ${daysUntil} days`;
          const dateStr = due.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

          return (
            <div key={date} className="border border-border rounded-xl overflow-hidden">
              <div className="bg-muted/40 px-4 py-2 flex items-center justify-between border-b border-border">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{dateStr}</span>
                <Badge variant="outline" className="text-xs">
                  <CalendarClock className="w-3 h-3 mr-1" />
                  {label} - {dateItems.length} lead{dateItems.length !== 1 ? "s" : ""}
                </Badge>
              </div>
              <div className="divide-y divide-border">
                {dateItems.map((item) => (
                  <div key={item.schedule.id} className="px-4 py-2.5 flex items-center gap-3 text-sm">
                    <div className="flex-1 min-w-0">
                      <span className="font-medium truncate">{item.lead.full_name || `@${item.lead.handle}`}</span>
                      {item.lead.full_name && item.lead.handle && (
                        <span className="text-muted-foreground ml-1.5 text-xs">@{item.lead.handle}</span>
                      )}
                    </div>
                    <Badge variant="secondary" className="text-xs shrink-0">
                      {item.schedule.scheduled_type === "day3" ? "Day 3" : "Day 7"}
                    </Badge>
                    <span className="text-xs text-muted-foreground shrink-0">{item.campaign.name}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs border-blue-300 text-blue-700 hover:bg-blue-50 shrink-0"
                      onClick={() => onReplyReceived(item)}
                      disabled={replyActionLoading[item.lead.id]}
                      data-testid={`button-reply-upcoming-${item.schedule.id}`}
                    >
                      <MessageSquare className="w-3 h-3 mr-1" />
                      {replyActionLoading[item.lead.id] ? "Saving…" : "Reply Received"}
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <EmailPreviewModal
        open={!!emailPreviewItem}
        onClose={() => { if (!emailSending) setEmailPreviewItem(null); }}
        onSend={confirmEmailSend}
        sending={emailSending}
        preview={emailPreviewItem ? buildEmailPreview(emailPreviewItem) : null}
        missingCredentials={!emailApiKey || !emailSenderAddr}
      />
    </div>
  );
}
