import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2, Megaphone, Users, TrendingUp, ClipboardCheck, MessageSquare, AlertTriangle, Upload, Kanban, FileText, Send, CalendarClock, BarChart3 } from "lucide-react";
import type { Tables, Enums } from "@/integrations/supabase/types";

type Brand = Tables<"brands">;

interface DashboardStats {
  totalLeads: number;
  converted: number;
  pendingReview: number;
  messagesToday: number;
  totalDailyLimit: number;
  brandsData: Array<{ brand: Brand; converted: number }>;
  stageBreakdown: Partial<Record<Enums<"lead_status">, number>>;
}

const stageLabels: Partial<Record<Enums<"lead_status">, string>> = {
  DISC: "Discovered",
  QUAL: "Qualified",
  HREV: "Human Review",
  OUTD: "Outreached",
  RPLD: "Replied",
  DEMO: "Demo Booked",
  CONV: "Converted",
  NORSP: "No Response",
  ARCH: "Archived",
};

const stageColors: Partial<Record<Enums<"lead_status">, string>> = {
  DISC: "bg-muted-foreground/20",
  QUAL: "bg-info/40",
  HREV: "bg-warning/40",
  OUTD: "bg-primary/40",
  RPLD: "bg-accent/40",
  DEMO: "bg-accent/60",
  CONV: "bg-success/60",
  NORSP: "bg-destructive/30",
  ARCH: "bg-muted-foreground/10",
};

function ProgressBar({ value, max, warn }: { value: number; max: number; warn?: boolean }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  const isWarn = warn && pct >= 80;
  return (
    <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
      <div
        className={`h-full rounded-full transition-all ${isWarn ? "bg-warning" : "bg-primary"}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

const featureLinks = [
  { to: "/brands",       icon: Building2,    label: "Brands",        desc: "Manage your brands",       color: "text-blue-400",   bg: "bg-blue-500/10 hover:bg-blue-500/20" },
  { to: "/campaigns",    icon: Megaphone,    label: "Campaigns",     desc: "Run outreach campaigns",   color: "text-purple-400", bg: "bg-purple-500/10 hover:bg-purple-500/20" },
  { to: "/leads/import", icon: Upload,       label: "Import Leads",  desc: "Upload a CSV of leads",    color: "text-cyan-400",   bg: "bg-cyan-500/10 hover:bg-cyan-500/20" },
  { to: "/pipeline",     icon: Kanban,       label: "Pipeline",      desc: "Drag & drop kanban",       color: "text-orange-400", bg: "bg-orange-500/10 hover:bg-orange-500/20" },
  { to: "/review",       icon: ClipboardCheck, label: "Review Queue", desc: "Approve borderline leads", color: "text-yellow-400", bg: "bg-yellow-500/10 hover:bg-yellow-500/20" },
  { to: "/templates",    icon: FileText,     label: "Templates",     desc: "Write outreach messages",  color: "text-green-400",  bg: "bg-green-500/10 hover:bg-green-500/20" },
  { to: "/outreach",     icon: Send,         label: "Outreach",      desc: "Send & schedule messages", color: "text-primary",    bg: "bg-primary/10 hover:bg-primary/20" },
  { to: "/followups",    icon: CalendarClock, label: "Follow-ups",   desc: "Day 3 & Day 7 sequences",  color: "text-rose-400",   bg: "bg-rose-500/10 hover:bg-rose-500/20" },
  { to: "/analytics",    icon: BarChart3,    label: "Analytics",     desc: "Track growth metrics",     color: "text-teal-400",   bg: "bg-teal-500/10 hover:bg-teal-500/20" },
];

export default function Dashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [brandsRes, leadsRes, messagesRes, campaignsRes] = await Promise.all([
      supabase.from("brands").select("id, name, signup_target").order("name"),
      supabase.from("leads").select("status, brand_id"),
      supabase.from("messages_log").select("id", { count: "exact", head: true }).gte("sent_at", todayStart.toISOString()),
      supabase.from("campaigns").select("daily_limit, status"),
    ]);

    const allLeads = leadsRes.data ?? [];
    const brands = brandsRes.data ?? [];

    const stageBreakdown: Partial<Record<Enums<"lead_status">, number>> = {};
    for (const lead of allLeads) {
      const s = lead.status as Enums<"lead_status">;
      stageBreakdown[s] = (stageBreakdown[s] ?? 0) + 1;
    }

    const brandsData = brands.map((brand) => ({
      brand,
      converted: allLeads.filter((l) => l.brand_id === brand.id && l.status === "CONV").length,
    }));

    const activeCampaigns = (campaignsRes.data ?? []).filter((c) => c.status === "active");
    const totalDailyLimit = activeCampaigns.reduce((sum, c) => sum + (c.daily_limit ?? 0), 0);

    setStats({
      totalLeads: allLeads.length,
      converted: stageBreakdown["CONV"] ?? 0,
      pendingReview: stageBreakdown["HREV"] ?? 0,
      messagesToday: messagesRes.count ?? 0,
      totalDailyLimit,
      brandsData,
      stageBreakdown,
    });
    setLoading(false);
  };

  useEffect(() => {
    load();

    const channel = supabase
      .channel("dashboard-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "leads" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages_log" }, load)
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  const statCards = stats
    ? [
        { title: "Total Leads", value: stats.totalLeads, icon: Users, color: "text-info" },
        { title: "Converted", value: stats.converted, icon: TrendingUp, color: "text-success" },
        { title: "Pending Review", value: stats.pendingReview, icon: ClipboardCheck, color: "text-warning" },
        { title: "Messages Today", value: stats.messagesToday, icon: MessageSquare, color: "text-accent" },
      ]
    : [];

  const funnelStages: Enums<"lead_status">[] = ["DISC", "QUAL", "HREV", "OUTD", "RPLD", "DEMO", "CONV"];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground mt-1">Your growth operating system at a glance.</p>
      </div>

      {/* Feature Quick-Access Buttons */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">Quick Access</p>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9">
          {featureLinks.map((f) => (
            <button
              key={f.to}
              data-testid={`btn-feature-${f.label.toLowerCase().replace(/\s+/g, "-")}`}
              onClick={() => navigate(f.to)}
              className={`flex flex-col items-center gap-2 rounded-xl border border-border/40 p-3 text-center transition-all duration-150 cursor-pointer ${f.bg} hover:border-border hover:shadow-md hover:scale-105 active:scale-95`}
            >
              <div className={`rounded-lg p-2 bg-background/60 ${f.color}`}>
                <f.icon className="h-5 w-5" />
              </div>
              <span className="text-[11px] font-semibold leading-tight text-foreground">{f.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="border-border/50">
                <CardHeader className="pb-2">
                  <div className="h-4 w-24 rounded bg-muted animate-pulse" />
                </CardHeader>
                <CardContent>
                  <div className="h-8 w-16 rounded bg-muted animate-pulse" />
                </CardContent>
              </Card>
            ))
          : statCards.map((card) => (
              <Card key={card.title} className="border-border/50">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">{card.title}</CardTitle>
                  <card.icon className={`h-5 w-5 ${card.color}`} />
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{card.value}</div>
                </CardContent>
              </Card>
            ))}
      </div>

      {/* Messages sent today vs daily limit */}
      {stats && stats.totalDailyLimit > 0 && (
        <Card className="border-border/50">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-accent" />
                Messages Sent Today
              </CardTitle>
              {stats.messagesToday / stats.totalDailyLimit >= 0.8 && (
                <div className="flex items-center gap-1 text-xs text-warning font-medium">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Approaching daily limit
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <ProgressBar value={stats.messagesToday} max={stats.totalDailyLimit} warn />
            <p className="text-xs text-muted-foreground">
              {stats.messagesToday} / {stats.totalDailyLimit} messages sent (active campaigns)
            </p>
          </CardContent>
        </Card>
      )}

      {/* Brand Goal Progress */}
      {stats && stats.brandsData.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {stats.brandsData.map(({ brand, converted }) => {
            const target = brand.signup_target ?? 0;
            return (
              <Card key={brand.id} className="border-border/50">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary text-sm font-bold">
                        {brand.name[0]}
                      </div>
                      <CardTitle className="text-sm font-semibold">{brand.name}</CardTitle>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {converted} / {target || "—"} signups
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  <ProgressBar value={converted} max={target || 1} />
                  <p className="text-xs text-muted-foreground">
                    {target > 0
                      ? `${Math.round((converted / target) * 100)}% of ${target.toLocaleString()} signup goal`
                      : "No signup target set"}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pipeline Funnel */}
      {stats && stats.totalLeads > 0 && (
        <Card className="border-border/50">
          <CardHeader>
            <CardTitle className="text-base">Pipeline Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {funnelStages.map((stage) => {
                const count = stats.stageBreakdown[stage] ?? 0;
                const pct = stats.totalLeads > 0 ? (count / stats.totalLeads) * 100 : 0;
                return (
                  <div key={stage} className="flex items-center gap-3">
                    <span className="w-28 shrink-0 text-xs text-muted-foreground">{stageLabels[stage]}</span>
                    <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full ${stageColors[stage]}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right text-xs font-medium text-foreground">{count}</span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Pending Review Alert */}
      {stats && stats.pendingReview > 0 && (
        <Card className="border-warning/30 bg-warning/5">
          <CardContent className="flex items-center gap-3 py-4">
            <ClipboardCheck className="h-5 w-5 text-warning shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-semibold">
                {stats.pendingReview} lead{stats.pendingReview !== 1 ? "s" : ""} waiting in Human Review queue
              </p>
              <p className="text-xs text-muted-foreground">Scored 3–4. Needs your approval before outreach.</p>
            </div>
            <a
              href="/review"
              className="shrink-0 text-xs font-medium text-primary hover:underline"
            >
              Review now →
            </a>
          </CardContent>
        </Card>
      )}

      {/* Getting Started (only shown when no data yet) */}
      {stats && stats.totalLeads === 0 && (
        <Card className="border-border/50">
          <CardHeader>
            <CardTitle className="text-lg">Getting Started</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>1. <strong>Set up brands</strong> — Create Storvo and ZebraLink Card with their signup targets.</p>
            <p>2. <strong>Create a campaign</strong> — Define your ICP, pick a platform, set daily limits.</p>
            <p>3. <strong>Import leads</strong> — Upload a CSV of Instagram handles or LinkedIn profiles.</p>
            <p>4. <strong>Track the pipeline</strong> — Watch leads move from Discovered → Converted.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
