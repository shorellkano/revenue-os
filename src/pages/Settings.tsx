import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { User, Link2, Save, CheckCircle2 } from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";

type Brand = Tables<"brands">;

const LS_KEY = "opshelm_signup_links";

export function getSignupLink(brandId: string): string {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return "";
    const map = JSON.parse(raw) as Record<string, string>;
    return map[brandId] || "";
  } catch {
    return "";
  }
}

function saveSignupLinks(map: Record<string, string>) {
  localStorage.setItem(LS_KEY, JSON.stringify(map));
}

export default function Settings() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [senderName, setSenderName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [nameSaved, setNameSaved] = useState(false);

  const [brands, setBrands] = useState<Brand[]>([]);
  const [signupLinks, setSignupLinks] = useState<Record<string, string>>({});
  const [savingLinks, setSavingLinks] = useState(false);
  const [linksSaved, setLinksSaved] = useState(false);

  useEffect(() => {
    const name = (user?.user_metadata?.full_name as string) || "";
    setSenderName(name);

    supabase.from("brands").select("*").order("name").then(({ data }) => {
      if (data) {
        setBrands(data);
        // Try user_metadata first (syncs across devices), fall back to localStorage
        const fromMeta = (user?.user_metadata?.signup_links as Record<string, string>) || {};
        const stored: Record<string, string> = {};
        try {
          const raw = localStorage.getItem(LS_KEY);
          if (raw) Object.assign(stored, JSON.parse(raw));
        } catch {}
        const init: Record<string, string> = {};
        data.forEach((b) => { init[b.id] = fromMeta[b.id] || stored[b.id] || ""; });
        setSignupLinks(init);
        // Seed localStorage from metadata so resolveTokens can find the links
        const merged = { ...stored, ...fromMeta };
        if (Object.keys(merged).length) saveSignupLinks(merged);
      }
    });
  }, [user]);

  async function saveSenderName() {
    if (!senderName.trim()) {
      toast({ title: "Enter your name first", variant: "destructive" });
      return;
    }
    setSavingName(true);
    const { error } = await supabase.auth.updateUser({ data: { full_name: senderName.trim() } });
    if (error) {
      toast({ title: "Could not save name", description: error.message, variant: "destructive" });
    } else {
      setNameSaved(true);
      setTimeout(() => setNameSaved(false), 3000);
      toast({ title: "Sender name saved" });
    }
    setSavingName(false);
  }

  async function saveLinks() {
    setSavingLinks(true);
    saveSignupLinks(signupLinks);
    // Also persist to Supabase user_metadata so links sync across devices (desktop + mobile)
    const { error } = await supabase.auth.updateUser({ data: { signup_links: signupLinks } });
    setSavingLinks(false);
    if (error) {
      toast({ title: "Saved locally but could not sync to cloud", description: error.message, variant: "destructive" });
    } else {
      setLinksSaved(true);
      setTimeout(() => setLinksSaved(false), 3000);
      toast({ title: "Signup links saved and synced" });
    }
  }

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Set your sender name and signup links so your templates resolve correctly.
        </p>
      </div>

      {/* Sender Name */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">Your Sender Name</CardTitle>
          </div>
          <CardDescription>
            This is what replaces <code className="font-mono bg-muted px-1 rounded text-xs">{"{{sender_name}}"}</code> in every DM template. Use the name you actually send DMs from (e.g. your first name, or the brand rep name).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="sender-name">Your name as it appears in DMs</Label>
            <Input
              id="sender-name"
              placeholder="e.g. Tunde, Sarah, or Storvo Team"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              data-testid="input-sender-name"
            />
          </div>
          <Button
            onClick={saveSenderName}
            disabled={savingName}
            className="w-full"
            data-testid="button-save-sender-name"
          >
            {nameSaved ? (
              <><CheckCircle2 className="w-4 h-4 mr-2 text-green-400" /> Saved</>
            ) : savingName ? "Saving…" : (
              <><Save className="w-4 h-4 mr-2" /> Save Sender Name</>
            )}
          </Button>
          {nameSaved && (
            <p className="text-xs text-green-600 text-center">
              Your sender name is now live across Outreach and Follow-ups.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Signup Links per brand */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">Signup Links per Brand</CardTitle>
          </div>
          <CardDescription>
            This is what replaces <code className="font-mono bg-muted px-1 rounded text-xs">{"{{signup_link}}"}</code> in your DMs. Paste the exact URL you want people to click: your landing page, signup page, or Linktree.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {brands.length === 0 ? (
            <p className="text-sm text-muted-foreground">No brands found. Create a brand first.</p>
          ) : (
            brands.map((brand) => (
              <div key={brand.id} className="space-y-1.5">
                <Label htmlFor={`link-${brand.id}`} className="font-semibold">
                  {brand.name}
                </Label>
                <Input
                  id={`link-${brand.id}`}
                  placeholder={`e.g. https://storvo.co/start or https://linktr.ee/storvo`}
                  value={signupLinks[brand.id] || ""}
                  onChange={(e) =>
                    setSignupLinks((prev) => ({ ...prev, [brand.id]: e.target.value }))
                  }
                  data-testid={`input-signup-link-${brand.id}`}
                />
              </div>
            ))
          )}
          {brands.length > 0 && (
            <>
              <Button
                onClick={saveLinks}
                disabled={savingLinks}
                className="w-full"
                data-testid="button-save-links"
              >
                {linksSaved ? (
                  <><CheckCircle2 className="w-4 h-4 mr-2 text-green-400" /> Saved</>
                ) : (
                  <><Save className="w-4 h-4 mr-2" /> Save Signup Links</>
                )}
              </Button>
              {linksSaved && (
                <p className="text-xs text-green-600 text-center">
                  Links saved. Your templates will now use these URLs when generating messages.
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground text-center pb-4">
        Signup links are saved on this device. Re-enter them if you switch browsers or clear browser data.
      </p>
    </div>
  );
}
