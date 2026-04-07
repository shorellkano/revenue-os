import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2, Megaphone, Users, TrendingUp } from "lucide-react";

export default function Dashboard() {
  const [stats, setStats] = useState({ brands: 0, campaigns: 0, leads: 0, converted: 0 });

  useEffect(() => {
    async function load() {
      const [brands, campaigns, leads, converted] = await Promise.all([
        supabase.from("brands").select("id", { count: "exact", head: true }),
        supabase.from("campaigns").select("id", { count: "exact", head: true }),
        supabase.from("leads").select("id", { count: "exact", head: true }),
        supabase.from("leads").select("id", { count: "exact", head: true }).eq("status", "CONV"),
      ]);
      setStats({
        brands: brands.count ?? 0,
        campaigns: campaigns.count ?? 0,
        leads: leads.count ?? 0,
        converted: converted.count ?? 0,
      });
    }
    load();
  }, []);

  const cards = [
    { title: "Brands", value: stats.brands, icon: Building2, color: "text-primary" },
    { title: "Campaigns", value: stats.campaigns, icon: Megaphone, color: "text-accent" },
    { title: "Total Leads", value: stats.leads, icon: Users, color: "text-info" },
    { title: "Converted", value: stats.converted, icon: TrendingUp, color: "text-success" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground mt-1">Your growth operating system at a glance.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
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
    </div>
  );
}
