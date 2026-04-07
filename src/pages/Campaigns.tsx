import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { Plus, Megaphone } from "lucide-react";
import type { Tables, Enums } from "@/integrations/supabase/types";

type Brand = Tables<"brands">;
type Campaign = Tables<"campaigns"> & { brands?: { name: string } | null };

const platformLabels: Record<Enums<"platform_type">, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  email: "Email",
  whatsapp: "WhatsApp",
};

const statusColors: Record<Enums<"campaign_status">, string> = {
  draft: "bg-muted text-muted-foreground",
  active: "bg-accent/15 text-accent",
  paused: "bg-warning/15 text-warning",
  completed: "bg-success/15 text-success",
};

const defaultLimits: Record<string, number> = {
  instagram: 50,
  tiktok: 30,
  linkedin: 100,
  email: 500,
  whatsapp: 250,
};

export default function Campaigns() {
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [platform, setPlatform] = useState<string>("");

  const fetchData = async () => {
    const [c, b] = await Promise.all([
      supabase.from("campaigns").select("*, brands(name)").order("created_at", { ascending: false }),
      supabase.from("brands").select("*"),
    ]);
    if (c.data) setCampaigns(c.data);
    if (b.data) setBrands(b.data);
  };

  useEffect(() => { fetchData(); }, []);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const platformVal = form.get("platform") as Enums<"platform_type">;

    const { error } = await supabase.from("campaigns").insert({
      brand_id: form.get("brand_id") as string,
      name: form.get("name") as string,
      platform: platformVal,
      icp_definition: (form.get("icp_definition") as string) || null,
      daily_limit: parseInt(form.get("daily_limit") as string) || defaultLimits[platformVal] || 50,
      start_date: (form.get("start_date") as string) || null,
      end_date: (form.get("end_date") as string) || null,
      signup_target: parseInt(form.get("signup_target") as string) || 0,
      created_by: user?.id,
    });

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Campaign created" });
      setOpen(false);
      fetchData();
    }
    setLoading(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Campaigns</h1>
          <p className="text-muted-foreground mt-1">Create and manage outreach campaigns.</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" />New Campaign</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Create Campaign</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4">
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
                <Label htmlFor="camp-name">Campaign Name</Label>
                <Input id="camp-name" name="name" required placeholder="e.g. Lagos Social Sellers Q2" />
              </div>
              <div className="space-y-2">
                <Label>Platform</Label>
                <Select name="platform" required onValueChange={setPlatform}>
                  <SelectTrigger><SelectValue placeholder="Select platform" /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(platformLabels).map(([val, label]) => (
                      <SelectItem key={val} value={val}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="icp">ICP Definition</Label>
                <Textarea id="icp" name="icp_definition" placeholder="Describe your ideal customer profile..." rows={3} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="daily-limit">Daily Limit</Label>
                  <Input
                    id="daily-limit"
                    name="daily_limit"
                    type="number"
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
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Creating..." : "Create Campaign"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {campaigns.length === 0 ? (
        <Card className="border-dashed border-2 border-border">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Megaphone className="h-12 w-12 text-muted-foreground/40 mb-4" />
            <h3 className="text-lg font-semibold mb-1">No campaigns yet</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Create a brand first, then set up your first campaign.
            </p>
            <Button onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />Create Campaign
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {campaigns.map((c) => (
            <Card key={c.id} className="border-border/50">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{c.name}</CardTitle>
                  <Badge className={statusColors[c.status]} variant="secondary">
                    {c.status}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {c.brands?.name} · {platformLabels[c.platform]}
                </p>
              </CardHeader>
              <CardContent>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Daily limit</span>
                  <span className="font-medium">{c.daily_limit}/day</span>
                </div>
                {c.signup_target ? (
                  <div className="flex justify-between text-sm mt-1">
                    <span className="text-muted-foreground">Target</span>
                    <span className="font-medium">{c.signup_target} signups</span>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
