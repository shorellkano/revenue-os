import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { User, Link2, Save, CheckCircle2, Bell, Send, MessageSquare, Eye, EyeOff, Info, AlertTriangle } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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

  const [notifyEmail, setNotifyEmail] = useState("");
  const [notifyEnabled, setNotifyEnabled] = useState(false);
  const [notifyHour, setNotifyHour] = useState("8");
  const [savingNotify, setSavingNotify] = useState(false);
  const [notifySaved, setNotifySaved] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);

  // Email Outreach settings
  const [emailSenderAddr, setEmailSenderAddr] = useState("");
  const [emailReplyTo, setEmailReplyTo] = useState("");
  const [emailApiKey, setEmailApiKey] = useState("");
  const [emailApiKeySaved, setEmailApiKeySaved] = useState(false);
  const [showEmailApiKey, setShowEmailApiKey] = useState(false);
  const [emailDailyLimit, setEmailDailyLimit] = useState("100");
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailSaved, setEmailSaved] = useState(false);
  const [emailTestTo, setEmailTestTo] = useState("");
  const [emailOutreachTesting, setEmailOutreachTesting] = useState(false);

  // WhatsApp Business settings
  const [waPhoneId, setWaPhoneId] = useState("");
  const [waToken, setWaToken] = useState("");
  const [waTokenSaved, setWaTokenSaved] = useState(false);
  const [showWaToken, setShowWaToken] = useState(false);
  const [waDailyLimit, setWaDailyLimit] = useState("80");
  const [waSaving, setWaSaving] = useState(false);
  const [waSaved, setWaSaved] = useState(false);
  const [waTestTo, setWaTestTo] = useState("");
  const [waTesting, setWaTesting] = useState(false);

  useEffect(() => {
    fetch("/api/app-settings").then((r) => r.json()).then((map: Record<string, string>) => {
      if (map.notify_email) setNotifyEmail(map.notify_email);
      if (map.notify_enabled) setNotifyEnabled(map.notify_enabled === "true");
      if (map.notify_hour) setNotifyHour(map.notify_hour);
    }).catch(() => {});

    const name = (user?.user_metadata?.full_name as string) || "";
    setSenderName(name);

    const meta = user?.user_metadata as Record<string, unknown> | undefined;

    // Load Email Outreach settings from user_metadata
    if (meta?.email_sender_address) setEmailSenderAddr(meta.email_sender_address as string);
    if (meta?.email_reply_to)       setEmailReplyTo(meta.email_reply_to as string);
    if (meta?.email_daily_limit)    setEmailDailyLimit(String(meta.email_daily_limit));
    if (meta?.resend_api_key) {
      setEmailApiKey(meta.resend_api_key as string);
      setEmailApiKeySaved(true);
    }

    // Load WhatsApp credentials from user_metadata
    if (meta?.wa_phone_id) setWaPhoneId(meta.wa_phone_id as string);
    if (meta?.wa_daily_limit) setWaDailyLimit(String(meta.wa_daily_limit));
    if (meta?.wa_token) {
      setWaToken(meta.wa_token as string);
      setWaTokenSaved(true);
    }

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

  async function saveNotifySettings() {
    if (!notifyEmail.trim()) {
      toast({ title: "Enter an email address first", variant: "destructive" });
      return;
    }
    setSavingNotify(true);
    try {
      await fetch("/api/app-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notify_email: notifyEmail.trim(),
          notify_enabled: notifyEnabled ? "true" : "false",
          notify_hour: notifyHour,
        }),
      });
      setNotifySaved(true);
      setTimeout(() => setNotifySaved(false), 3000);
      toast({ title: "Reminder settings saved", description: notifyEnabled ? `Daily email will go to ${notifyEmail} at ${notifyHour}:00.` : "Reminders are currently off." });
    } catch {
      toast({ title: "Could not save settings", variant: "destructive" });
    }
    setSavingNotify(false);
  }

  async function sendTestEmail() {
    if (!notifyEmail.trim()) {
      toast({ title: "Enter an email address first", variant: "destructive" });
      return;
    }
    setSendingTest(true);
    try {
      const res = await fetch("/api/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: notifyEmail.trim(),
          subject: "OpsHelm OS - Test Reminder Email",
          body: "This is a test from OpsHelm OS.\n\nYour daily follow-up reminder is set up and working. Every morning at your chosen time, you will receive an email listing all the leads due for a follow-up that day.\n\nLog in at any time to copy and send your messages:\nhttps://revenue-os-oyinlagoke.replit.app/followups",
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      toast({ title: "Test email sent!", description: `Check your inbox at ${notifyEmail}` });
    } catch (e: any) {
      toast({ title: "Could not send test", description: e.message, variant: "destructive" });
    }
    setSendingTest(false);
  }

  async function saveEmailSettings() {
    if (!emailSenderAddr.trim()) {
      toast({ title: "Enter a sender email address first", variant: "destructive" });
      return;
    }
    if (!emailApiKey.trim()) {
      toast({ title: "Enter your Resend API key first", variant: "destructive" });
      return;
    }
    setEmailSaving(true);
    const { error } = await supabase.auth.updateUser({
      data: {
        email_sender_address: emailSenderAddr.trim(),
        email_reply_to: emailReplyTo.trim() || null,
        resend_api_key: emailApiKey.trim(),
        email_daily_limit: parseInt(emailDailyLimit) || 100,
      },
    });
    setEmailSaving(false);
    if (error) {
      toast({ title: "Could not save email settings", description: error.message, variant: "destructive" });
    } else {
      setEmailApiKeySaved(true);
      setEmailSaved(true);
      setTimeout(() => setEmailSaved(false), 3000);
      toast({ title: "Email settings saved" });
    }
  }

  async function testEmailOutreach() {
    if (!emailApiKey.trim() || !emailSenderAddr.trim()) {
      toast({ title: "Save your email settings first", variant: "destructive" });
      return;
    }
    if (!emailTestTo.trim()) {
      toast({ title: "Enter a test recipient email address", variant: "destructive" });
      return;
    }
    setEmailOutreachTesting(true);
    try {
      const res = await fetch("/api/send-email-outreach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: emailTestTo.trim(),
          subject: "Test email from OpsHelm OS",
          body: `Hi,\n\nThis is a test email from OpsHelm OS.\n\nYour email outreach channel is configured and working correctly.\n\nSent from: ${emailSenderAddr}`,
          from_name: senderName,
          from_email: emailSenderAddr.trim(),
          reply_to: emailReplyTo.trim() || undefined,
          api_key: emailApiKey.trim(),
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      toast({ title: "Test email sent!", description: `Check inbox for ${emailTestTo}` });
    } catch (e: any) {
      toast({ title: "Test failed", description: e.message, variant: "destructive" });
    }
    setEmailOutreachTesting(false);
  }

  async function saveWhatsAppSettings() {
    if (!waPhoneId.trim()) {
      toast({ title: "Enter your Phone Number ID first", variant: "destructive" });
      return;
    }
    if (!waToken.trim()) {
      toast({ title: "Enter your API access token first", variant: "destructive" });
      return;
    }
    setWaSaving(true);
    const { error } = await supabase.auth.updateUser({
      data: {
        wa_phone_id: waPhoneId.trim(),
        wa_token: waToken.trim(),
        wa_daily_limit: parseInt(waDailyLimit) || 80,
      },
    });
    setWaSaving(false);
    if (error) {
      toast({ title: "Could not save WhatsApp settings", description: error.message, variant: "destructive" });
    } else {
      setWaTokenSaved(true);
      setWaSaved(true);
      setTimeout(() => setWaSaved(false), 3000);
      toast({ title: "WhatsApp settings saved" });
    }
  }

  async function testWhatsAppConnection() {
    if (!waPhoneId.trim() || !waToken.trim()) {
      toast({ title: "Save your WhatsApp settings first", variant: "destructive" });
      return;
    }
    if (!waTestTo.trim()) {
      toast({ title: "Enter a test recipient number", variant: "destructive" });
      return;
    }
    setWaTesting(true);
    try {
      const res = await fetch("/api/whatsapp-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone_id: waPhoneId.trim(),
          token: waToken.trim(),
          to: waTestTo.trim().replace(/\s/g, "").replace(/^\+/, ""),
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      toast({ title: "Test message sent!", description: `Check WhatsApp on ${waTestTo}` });
    } catch (e: any) {
      toast({ title: "Test failed", description: e.message, variant: "destructive" });
    }
    setWaTesting(false);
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

      {/* Daily Reminder Email */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">Daily Follow-Up Reminder</CardTitle>
          </div>
          <CardDescription>
            Get an email every morning listing exactly who needs a follow-up that day, so you are reminded even when you are not logged into OpsHelm OS.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border px-4 py-3">
            <div>
              <p className="text-sm font-semibold">{notifyEnabled ? "Reminders are on" : "Reminders are off"}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{notifyEnabled ? "You will receive a daily email at your chosen time." : "Turn on to receive daily follow-up emails."}</p>
            </div>
            <Switch
              checked={notifyEnabled}
              onCheckedChange={setNotifyEnabled}
              data-testid="switch-notify-enabled"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notify-email">Email address to notify</Label>
            <Input
              id="notify-email"
              type="email"
              placeholder="e.g. you@gmail.com"
              value={notifyEmail}
              onChange={(e) => setNotifyEmail(e.target.value)}
              data-testid="input-notify-email"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notify-hour">Send time (your server timezone)</Label>
            <Select value={notifyHour} onValueChange={setNotifyHour}>
              <SelectTrigger id="notify-hour" data-testid="select-notify-hour">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 24 }, (_, i) => (
                  <SelectItem key={i} value={String(i)}>
                    {i === 0 ? "12:00 AM (midnight)" : i < 12 ? `${i}:00 AM` : i === 12 ? "12:00 PM (noon)" : `${i - 12}:00 PM`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">The email fires once per day at this hour if there are follow-ups due.</p>
          </div>

          <div className="flex gap-2">
            <Button
              className="flex-1"
              onClick={saveNotifySettings}
              disabled={savingNotify}
              data-testid="button-save-notify"
            >
              {notifySaved ? (
                <><CheckCircle2 className="w-4 h-4 mr-2 text-green-400" /> Saved</>
              ) : savingNotify ? "Saving…" : (
                <><Save className="w-4 h-4 mr-2" /> Save Reminder Settings</>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={sendTestEmail}
              disabled={sendingTest || !notifyEmail}
              data-testid="button-test-email"
            >
              {sendingTest ? "Sending…" : <><Send className="w-4 h-4 mr-1.5" /> Test</>}
            </Button>
          </div>

          {notifyEnabled && notifyEmail && (
            <div className="rounded-lg bg-muted/50 border px-4 py-3 text-xs text-muted-foreground space-y-1">
              <p className="font-semibold text-foreground">What the email contains:</p>
              <p>A plain-text list of every lead due for a Day 3 or Day 7 follow-up that day, with their handle and full name. One direct link back to your Follow-ups page so you can act immediately.</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Email Outreach Channel */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Send className="h-4 w-4 text-blue-600" />
            <CardTitle className="text-base">Email Outreach Channel</CardTitle>
          </div>
          <CardDescription>
            Connect Resend to send emails directly from OpsHelm OS. Email leads show a "Send Now" button instead of Copy.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email-sender-addr">Sender Email Address <span className="text-destructive">*</span></Label>
            <Input
              id="email-sender-addr"
              type="email"
              placeholder="e.g. outreach@storvo.co"
              value={emailSenderAddr}
              onChange={(e) => setEmailSenderAddr(e.target.value)}
              data-testid="input-email-sender-addr"
            />
            <p className="text-xs text-muted-foreground">
              Must be a verified sender domain in your Resend account.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email-reply-to">Reply-To Address</Label>
            <Input
              id="email-reply-to"
              type="email"
              placeholder="e.g. you@gmail.com (optional)"
              value={emailReplyTo}
              onChange={(e) => setEmailReplyTo(e.target.value)}
              data-testid="input-email-reply-to"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email-api-key">Resend API Key <span className="text-destructive">*</span></Label>
            <div className="relative">
              <Input
                id="email-api-key"
                type={showEmailApiKey ? "text" : "password"}
                placeholder={emailApiKeySaved ? "Key saved (click eye to reveal)" : "re_xxxxxxxxxxxx (from resend.com/api-keys)"}
                value={emailApiKey}
                onChange={(e) => { setEmailApiKey(e.target.value); setEmailApiKeySaved(false); }}
                className="pr-10"
                data-testid="input-email-api-key"
              />
              <button
                type="button"
                onClick={() => setShowEmailApiKey((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                tabIndex={-1}
              >
                {showEmailApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {emailApiKeySaved && !showEmailApiKey && (
              <p className="text-xs text-green-600 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> API key saved. Click the eye icon to reveal.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email-daily-limit">Daily Send Limit</Label>
            <Input
              id="email-daily-limit"
              type="number"
              min="1"
              max="10000"
              value={emailDailyLimit}
              onChange={(e) => setEmailDailyLimit(e.target.value)}
              className="w-32"
              data-testid="input-email-daily-limit"
            />
            <p className="text-xs text-muted-foreground">
              OpsHelm will not show more than this many email leads in the Ready to Outreach section per day.
            </p>
          </div>

          <Button
            className="w-full"
            onClick={saveEmailSettings}
            disabled={emailSaving}
            data-testid="button-save-email-settings"
          >
            {emailSaved ? (
              <><CheckCircle2 className="w-4 h-4 mr-2 text-green-400" /> Saved</>
            ) : emailSaving ? "Saving..." : (
              <><Save className="w-4 h-4 mr-2" /> Save Email Settings</>
            )}
          </Button>

          <div className="border-t pt-4 space-y-3">
            <p className="text-xs font-semibold text-foreground">Send Test Email</p>
            <p className="text-xs text-muted-foreground">
              Send a test email to confirm your Resend credentials are working.
            </p>
            <div className="flex gap-2">
              <Input
                type="email"
                placeholder="test@example.com"
                value={emailTestTo}
                onChange={(e) => setEmailTestTo(e.target.value)}
                className="flex-1"
                data-testid="input-email-test-to"
              />
              <Button
                variant="outline"
                onClick={testEmailOutreach}
                disabled={emailOutreachTesting || !emailTestTo}
                data-testid="button-email-outreach-test"
              >
                {emailOutreachTesting ? "Sending..." : <><Send className="w-4 h-4 mr-1.5" /> Test</>}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* WhatsApp Business */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-green-600" />
            <CardTitle className="text-base">WhatsApp Business</CardTitle>
          </div>
          <CardDescription>
            Connect your Meta WhatsApp Business account to track and manage WhatsApp leads in OpsHelm OS.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">

          {/* Automation notice */}
          <div className="flex gap-2.5 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 px-4 py-3">
            <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-700 dark:text-amber-400 leading-relaxed">
              <strong>For automated sending via WhatsApp Business API,</strong> your message templates must be pre-approved by Meta. Manual copy-paste sending works immediately with no approval needed.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="wa-phone-id">WhatsApp Phone Number ID</Label>
            <Input
              id="wa-phone-id"
              placeholder="e.g. 123456789012345"
              value={waPhoneId}
              onChange={(e) => setWaPhoneId(e.target.value)}
              data-testid="input-wa-phone-id"
            />
            <p className="text-xs text-muted-foreground">
              Found in Meta Business Manager under WhatsApp Business Account settings.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="wa-token">API Access Token</Label>
            <div className="relative">
              <Input
                id="wa-token"
                type={showWaToken ? "text" : "password"}
                placeholder={waTokenSaved ? "Token saved (click eye to reveal)" : "Paste your access token from Meta Business Manager"}
                value={waToken}
                onChange={(e) => { setWaToken(e.target.value); setWaTokenSaved(false); }}
                className="pr-10"
                data-testid="input-wa-token"
              />
              <button
                type="button"
                onClick={() => setShowWaToken((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                tabIndex={-1}
              >
                {showWaToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {waTokenSaved && !showWaToken && (
              <p className="text-xs text-green-600 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Token saved securely. Click the eye icon to reveal.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="wa-daily-limit">Daily Send Limit</Label>
            <Input
              id="wa-daily-limit"
              type="number"
              min="1"
              max="1000"
              value={waDailyLimit}
              onChange={(e) => setWaDailyLimit(e.target.value)}
              className="w-32"
              data-testid="input-wa-daily-limit"
            />
            <p className="text-xs text-muted-foreground">
              OpsHelm will not show more than this many WhatsApp leads in the Ready to Outreach section per day.
            </p>
          </div>

          <Button
            className="w-full"
            onClick={saveWhatsAppSettings}
            disabled={waSaving}
            data-testid="button-save-wa"
          >
            {waSaved ? (
              <><CheckCircle2 className="w-4 h-4 mr-2 text-green-400" /> Saved</>
            ) : waSaving ? "Saving..." : (
              <><Save className="w-4 h-4 mr-2" /> Save WhatsApp Settings</>
            )}
          </Button>

          <div className="border-t pt-4 space-y-3">
            <p className="text-xs font-semibold text-foreground">Test Connection</p>
            <p className="text-xs text-muted-foreground">
              Send a test message to confirm your credentials work. The recipient must have your WhatsApp number saved.
            </p>
            <div className="flex gap-2">
              <Input
                placeholder="+2348012345678"
                value={waTestTo}
                onChange={(e) => setWaTestTo(e.target.value)}
                className="flex-1"
                data-testid="input-wa-test-to"
              />
              <Button
                variant="outline"
                onClick={testWhatsAppConnection}
                disabled={waTesting || !waTestTo}
                data-testid="button-wa-test"
              >
                {waTesting ? "Sending..." : <><Send className="w-4 h-4 mr-1.5" /> Test</>}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground text-center pb-4">
        Signup links are saved on this device. Re-enter them if you switch browsers or clear browser data.
      </p>
    </div>
  );
}
