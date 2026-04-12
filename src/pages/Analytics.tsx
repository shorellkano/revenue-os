import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  LineChart,
  Line,
} from "recharts";
import { Tables } from "@/integrations/supabase/types";
import { TrendingUp, Users, Send, CheckCircle, FileBarChart, RefreshCw, ArrowUpRight, ArrowDownLeft } from "lucide-react";

type Lead = Tables<"leads">;
type MessagesLog = { id: string; sent_at: string; template_id: string | null };
type Campaign = Tables<"campaigns">;
type Brand = Tables<"brands">;
type WeeklyReport = Tables<"weekly_reports">;

const STAGES = ["NEW", "QUAL", "HREV", "DISC", "OUTD", "REPL", "CONV", "ARCH", "LOST"];

const STAGE_COLORS: Record<string, string> = {
  NEW: "#94a3b8",
  QUAL: "#22c55e",
  HREV: "#f59e0b",
  DISC: "#ef4444",
  OUTD: "#3b82f6",
  REPL: "#8b5cf6",
  CONV: "#10b981",
  ARCH: "#64748b",
  LOST: "#f43f5e",
};

function getMonday(d = new Date()) {
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const m = new Date(d);
  m.setDate(diff);
  m.setHours(0, 0, 0, 0);
  return m;
}

function getSunday(monday: Date) {
  const s = new Date(monday);
  s.setDate(s.getDate() + 6);
  s.setHours(23, 59, 59, 999);
  return s;
}

export default function Analytics() {
  const { toast } = useToast();

  const [leads, setLeads] = useState<Lead[]>([]);
  const [messages, setMessages] = useState<MessagesLog[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [weeklyReports, setWeeklyReports] = useState<WeeklyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [sourceTypeMap, setSourceTypeMap] = useState<Record<string, string>>({});

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const [
      { data: leadsData },
      { data: messagesData },
      { data: campaignsData },
      { data: brandsData },
      { data: reportsData },
    ] = await Promise.all([
      supabase.from("leads").select("*"),
      supabase
        .from("messages_log")
        .select("id, sent_at, template_id")
        .gte("sent_at", sevenDaysAgo.toISOString()),
      supabase.from("campaigns").select("*"),
      supabase.from("brands").select("*"),
      supabase
        .from("weekly_reports")
        .select("*")
        .order("week_start", { ascending: false })
        .limit(12),
    ]);

    setLeads(leadsData || []);
    setMessages(messagesData || []);
    setCampaigns(campaignsData || []);
    setBrands(brandsData || []);
    setWeeklyReports(reportsData || []);

    try {
      const stRes = await fetch("/api/lead-source-types");
      const stRows: { lead_id: string; source_type: string }[] = await stRes.json();
      const map: Record<string, string> = {};
      stRows.forEach((r) => { map[r.lead_id] = r.source_type; });
      setSourceTypeMap(map);
    } catch {}

    setLoading(false);
  }

  async function generateWeeklyReport() {
    setGenerating(true);
    const monday = getMonday();
    const sunday = getSunday(monday);
    const weekStart = monday.toISOString().split("T")[0];
    const weekEnd = sunday.toISOString().split("T")[0];

    const { data: weekLeads } = await supabase
      .from("leads")
      .select("id, status, score")
      .gte("created_at", monday.toISOString());

    const { count: msgCount } = await supabase
      .from("messages_log")
      .select("id", { count: "exact", head: true })
      .gte("sent_at", monday.toISOString());

    const total = weekLeads?.length || 0;
    const qualified = weekLeads?.filter((l) => l.score >= 5).length || 0;
    const converted = weekLeads?.filter((l) => l.status === "CONV").length || 0;
    const replCount = leads.filter((l) => l.status === "REPL").length;
    const outdCount = leads.filter((l) => ["OUTD", "REPL", "CONV"].includes(l.status)).length;
    const responseRate = outdCount > 0 ? Math.round((replCount / outdCount) * 100) : 0;

    const { error } = await supabase.from("weekly_reports").upsert({
      week_start: weekStart,
      week_end: weekEnd,
      total_leads: total,
      leads_qualified: qualified,
      leads_converted: converted,
      messages_sent: msgCount || 0,
      response_rate: responseRate,
    }, { onConflict: "week_start" });

    if (error) {
      toast({ title: "Error generating report", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Weekly report saved", description: `Week of ${weekStart}` });
      fetchData();
    }
    setGenerating(false);
  }

  const brandsMap: Record<string, Brand> = {};
  brands.forEach((b) => { brandsMap[b.id] = b; });

  const campaignsMap: Record<string, Campaign> = {};
  campaigns.forEach((c) => { campaignsMap[c.id] = c; });

  const totalLeads = leads.length;
  const qualLeads = leads.filter((l) => ["QUAL", "OUTD", "REPL", "CONV"].includes(l.status)).length;
  const convLeads = leads.filter((l) => l.status === "CONV").length;
  const replLeads = leads.filter((l) => l.status === "REPL").length;
  const outdLeads = leads.filter((l) => ["OUTD", "REPL", "CONV"].includes(l.status)).length;
  const convRate = totalLeads > 0 ? Math.round((convLeads / totalLeads) * 100) : 0;
  const responseRate = outdLeads > 0 ? Math.round((replLeads / outdLeads) * 100) : 0;

  const stageCounts = STAGES.map((stage) => ({
    stage,
    count: leads.filter((l) => l.status === stage).length,
  }));

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return d.toISOString().split("T")[0];
  });

  const messagsByDay = last7Days.map((day) => ({
    day: new Date(day).toLocaleDateString("en-US", { weekday: "short", month: "numeric", day: "numeric" }),
    sent: messages.filter((m) => m.sent_at.startsWith(day)).length,
  }));

  const brandStats = brands.map((brand) => {
    const brandCampaignIds = campaigns.filter((c) => c.brand_id === brand.id).map((c) => c.id);
    const brandLeads = leads.filter((l) => brandCampaignIds.includes(l.campaign_id));
    const bTotal = brandLeads.length;
    const bQual = brandLeads.filter((l) => ["QUAL", "OUTD", "REPL", "CONV"].includes(l.status)).length;
    const bOutd = brandLeads.filter((l) => ["OUTD", "REPL", "CONV"].includes(l.status)).length;
    const bRepl = brandLeads.filter((l) => l.status === "REPL").length;
    const bConv = brandLeads.filter((l) => l.status === "CONV").length;
    const bRate = bTotal > 0 ? Math.round((bConv / bTotal) * 100) : 0;
    const bResponseRate = bOutd > 0 ? Math.round((bRepl / bOutd) * 100) : 0;
    return { brand, bTotal, bQual, bOutd, bRepl, bConv, bRate, bResponseRate };
  });

  const SOURCE_LABELS: Record<string, string> = {
    outbound: "Outbound DM",
    inbound_ig: "Inbound Instagram",
    inbound_tiktok: "Inbound TikTok",
    inbound_email: "Inbound Email",
  };

  const sourceBreakdown = Object.entries(
    leads.reduce<Record<string, { leads: number; conversions: number }>>((acc, lead) => {
      const src = sourceTypeMap[lead.id] || "outbound";
      if (!acc[src]) acc[src] = { leads: 0, conversions: 0 };
      acc[src].leads++;
      if (lead.status === "CONV") acc[src].conversions++;
      return acc;
    }, {})
  ).map(([source, stats]) => ({
    source,
    label: SOURCE_LABELS[source] || source,
    ...stats,
    convRate: stats.leads > 0 ? Math.round((stats.conversions / stats.leads) * 100) : 0,
  })).sort((a, b) => b.leads - a.leads);

  const campaignStats = campaigns.map((camp) => {
    const campLeads = leads.filter((l) => l.campaign_id === camp.id);
    const cTotal = campLeads.length;
    const cQual = campLeads.filter((l) => ["QUAL", "OUTD", "REPL", "CONV"].includes(l.status)).length;
    const cConv = campLeads.filter((l) => l.status === "CONV").length;
    const cMsgs = messages.filter((m) => {
      return true;
    }).length;
    const qualPct = cTotal > 0 ? Math.round((cQual / cTotal) * 100) : 0;
    return { camp, cTotal, cQual, cConv, qualPct, brand: brandsMap[camp.brand_id] };
  }).sort((a, b) => b.cTotal - a.cTotal);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Analytics</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Pipeline health, outreach performance, and weekly snapshots</p>
        </div>
        <Button variant="outline" onClick={fetchData} size="sm">
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <KpiCard
              icon={<Users className="w-5 h-5 text-blue-500" />}
              label="Total Leads"
              value={totalLeads}
              sub={`${qualLeads} qualified (${totalLeads > 0 ? Math.round((qualLeads / totalLeads) * 100) : 0}%)`}
            />
            <KpiCard
              icon={<TrendingUp className="w-5 h-5 text-green-500" />}
              label="Converted"
              value={convLeads}
              sub={`${convRate}% of all leads`}
              highlight={convRate > 0}
            />
            <KpiCard
              icon={<Send className="w-5 h-5 text-violet-500" />}
              label="Messages (7d)"
              value={messages.length}
              sub="Sent in last 7 days"
            />
            <KpiCard
              icon={<CheckCircle className="w-5 h-5 text-orange-500" />}
              label="Response Rate"
              value={`${responseRate}%`}
              sub={`${replLeads} replies from ${outdLeads} outreached`}
              highlight={responseRate > 20}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Pipeline Funnel</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart
                    data={stageCounts}
                    layout="vertical"
                    margin={{ left: 8, right: 24, top: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 12 }} />
                    <YAxis
                      type="category"
                      dataKey="stage"
                      tick={{ fontSize: 12 }}
                      width={44}
                    />
                    <Tooltip
                      contentStyle={{ fontSize: 12, borderRadius: 8 }}
                      formatter={(v) => [`${v} leads`, ""]}
                    />
                    <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                      {stageCounts.map((entry) => (
                        <Cell key={entry.stage} fill={STAGE_COLORS[entry.stage] || "#94a3b8"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Messages Sent: Last 7 Days</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={messagsByDay} margin={{ left: 0, right: 16, top: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{ fontSize: 12, borderRadius: 8 }}
                      formatter={(v) => [`${v} messages`, ""]}
                    />
                    <Bar dataKey="sent" fill="#22c55e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {brands.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Brand Performance</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-muted-foreground text-xs uppercase tracking-wider">
                        <th className="text-left pb-2 font-medium">Brand</th>
                        <th className="text-right pb-2 font-medium">Total</th>
                        <th className="text-right pb-2 font-medium">Qualified</th>
                        <th className="text-right pb-2 font-medium">Outreached</th>
                        <th className="text-right pb-2 font-medium">Replied</th>
                        <th className="text-right pb-2 font-medium">Converted</th>
                        <th className="text-right pb-2 font-medium">Conv %</th>
                        <th className="text-right pb-2 font-medium">Reply %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {brandStats.map(({ brand, bTotal, bQual, bOutd, bRepl, bConv, bRate, bResponseRate }) => (
                        <tr key={brand.id} className="hover:bg-muted/30 transition-colors" data-testid={`row-brand-${brand.id}`}>
                          <td className="py-2.5 font-medium">{brand.name}</td>
                          <td className="py-2.5 text-right">{bTotal}</td>
                          <td className="py-2.5 text-right text-green-700">{bQual}</td>
                          <td className="py-2.5 text-right text-blue-700">{bOutd}</td>
                          <td className="py-2.5 text-right text-violet-700">{bRepl}</td>
                          <td className="py-2.5 text-right text-emerald-700 font-semibold">{bConv}</td>
                          <td className="py-2.5 text-right">
                            <span className={`font-semibold ${bRate > 0 ? "text-emerald-600" : "text-muted-foreground"}`}>
                              {bRate}%
                            </span>
                          </td>
                          <td className="py-2.5 text-right">
                            <span className={`font-semibold ${bResponseRate > 20 ? "text-violet-600" : "text-muted-foreground"}`}>
                              {bResponseRate}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          {campaignStats.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Campaign Breakdown</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-muted-foreground text-xs uppercase tracking-wider">
                        <th className="text-left pb-2 font-medium">Campaign</th>
                        <th className="text-left pb-2 font-medium">Brand</th>
                        <th className="text-left pb-2 font-medium">Platform</th>
                        <th className="text-right pb-2 font-medium">Total</th>
                        <th className="text-right pb-2 font-medium">Qualified</th>
                        <th className="text-right pb-2 font-medium">Converted</th>
                        <th className="text-right pb-2 font-medium">Qual %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {campaignStats.map(({ camp, cTotal, cQual, cConv, qualPct, brand }) => (
                        <tr key={camp.id} className="hover:bg-muted/30 transition-colors" data-testid={`row-campaign-${camp.id}`}>
                          <td className="py-2.5 font-medium">{camp.name}</td>
                          <td className="py-2.5 text-muted-foreground">{brand?.name || "-"}</td>
                          <td className="py-2.5">
                            <Badge variant="outline" className="text-xs capitalize">{camp.platform}</Badge>
                          </td>
                          <td className="py-2.5 text-right">{cTotal}</td>
                          <td className="py-2.5 text-right text-green-700">{cQual}</td>
                          <td className="py-2.5 text-right text-emerald-700 font-semibold">{cConv}</td>
                          <td className="py-2.5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-green-500 rounded-full"
                                  style={{ width: `${Math.min(100, qualPct)}%` }}
                                />
                              </div>
                              <span className="w-8 text-right text-muted-foreground">{qualPct}%</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          {sourceBreakdown.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <ArrowUpRight className="w-4 h-4 text-cyan-500" />
                  Lead Source Breakdown
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-muted-foreground text-xs uppercase tracking-wider">
                        <th className="text-left pb-2 font-medium">Source</th>
                        <th className="text-right pb-2 font-medium">Leads</th>
                        <th className="text-right pb-2 font-medium">Conversions</th>
                        <th className="text-right pb-2 font-medium">Conv. Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {sourceBreakdown.map(({ source, label, leads: sLeads, conversions, convRate }) => (
                        <tr key={source} className="hover:bg-muted/30" data-testid={`row-source-${source}`}>
                          <td className="py-2.5 flex items-center gap-2">
                            {source === "outbound"
                              ? <ArrowUpRight className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                              : <ArrowDownLeft className="w-3.5 h-3.5 text-cyan-500 shrink-0" />}
                            <span className="font-medium">{label}</span>
                          </td>
                          <td className="py-2.5 text-right">{sLeads}</td>
                          <td className="py-2.5 text-right text-emerald-700 font-semibold">{conversions}</td>
                          <td className="py-2.5 text-right">
                            <span className={convRate > 0 ? "text-emerald-600 font-semibold" : "text-muted-foreground"}>
                              {convRate}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-muted-foreground mt-3 pt-2 border-t">
                  Leads with no recorded source are counted as Outbound. Inbound leads come through the ManyChat webhook.
                </p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileBarChart className="w-4 h-4" /> Weekly Reports
                </CardTitle>
                <Button
                  size="sm"
                  onClick={generateWeeklyReport}
                  disabled={generating}
                  data-testid="button-generate-report"
                >
                  {generating ? (
                    <><RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />Generating…</>
                  ) : (
                    <>Generate This Week's Report</>
                  )}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {weeklyReports.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No reports yet. Click "Generate This Week's Report" to create your first snapshot.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-muted-foreground text-xs uppercase tracking-wider">
                        <th className="text-left pb-2 font-medium">Week</th>
                        <th className="text-right pb-2 font-medium">Total Leads</th>
                        <th className="text-right pb-2 font-medium">Qualified</th>
                        <th className="text-right pb-2 font-medium">Converted</th>
                        <th className="text-right pb-2 font-medium">Messages Sent</th>
                        <th className="text-right pb-2 font-medium">Response Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {weeklyReports.map((r) => (
                        <tr key={r.id} className="hover:bg-muted/30 transition-colors" data-testid={`row-report-${r.id}`}>
                          <td className="py-2.5 font-medium">
                            {r.week_start} → {r.week_end}
                          </td>
                          <td className="py-2.5 text-right">{r.total_leads ?? "-"}</td>
                          <td className="py-2.5 text-right text-green-700">{r.leads_qualified ?? "-"}</td>
                          <td className="py-2.5 text-right text-emerald-700 font-semibold">{r.leads_converted ?? "-"}</td>
                          <td className="py-2.5 text-right">{r.messages_sent ?? "-"}</td>
                          <td className="py-2.5 text-right">
                            {r.response_rate != null ? (
                              <span className={Number(r.response_rate) > 20 ? "text-violet-600 font-semibold" : "text-muted-foreground"}>
                                {Number(r.response_rate)}%
                              </span>
                            ) : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  sub,
  highlight = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  sub: string;
  highlight?: boolean;
}) {
  return (
    <Card className="border" data-testid={`card-kpi-${label.toLowerCase().replace(/\s+/g, "-")}`}>
      <CardContent className="p-5">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm text-muted-foreground font-medium">{label}</span>
          {icon}
        </div>
        <p className={`text-3xl font-bold tracking-tight ${highlight ? "text-green-600" : ""}`}>
          {value}
        </p>
        <p className="text-xs text-muted-foreground mt-1">{sub}</p>
      </CardContent>
    </Card>
  );
}
