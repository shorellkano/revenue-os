import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle, XCircle, Loader2 } from "lucide-react";
import { ROLE_LABELS, TeamRole } from "@/hooks/useTeamRole";

export default function JoinWorkspace() {
  const location = useLocation();
  const token = new URLSearchParams(location.search).get("token") || "";

  const [step, setStep] = useState<"loading" | "form" | "done" | "error">("loading");
  const [inviteInfo, setInviteInfo] = useState<{ email: string; role: TeamRole } | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) { setErrorMsg("No invite token found."); setStep("error"); return; }
    fetch(`/api/team-members/me?user_id=__verify_token__&workspace_id=__x__`)
      .catch(() => null);
    fetch(`/api/team-invites/verify?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d?.email) { setInviteInfo({ email: d.email, role: d.role }); setEmail(d.email); setStep("form"); }
        else { setErrorMsg(d?.error || "Invalid or expired invite link."); setStep("error"); }
      })
      .catch(() => { setErrorMsg("Could not verify invite token."); setStep("error"); });
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      let userId = "";
      let userEmail = email;
      let userDisplayName = displayName;
      const { data: existingSession } = await supabase.auth.getSession();
      if (existingSession?.session) {
        userId = existingSession.session.user.id;
        userEmail = existingSession.session.user.email || email;
        userDisplayName = displayName || existingSession.session.user.user_metadata?.full_name || "";
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: displayName } } });
        if (error) {
          const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
          if (signInErr) { setErrorMsg(signInErr.message); setSubmitting(false); return; }
          userId = signInData.user?.id || "";
        } else {
          userId = data.user?.id || "";
        }
      }
      const res = await fetch("/api/team-members/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, user_id: userId, email: userEmail, display_name: userDisplayName }),
      });
      const result = await res.json();
      if (!res.ok) { setErrorMsg(result.error || "Failed to join workspace"); setSubmitting(false); return; }
      await supabase.auth.updateUser({ data: { workspace_id: result.workspace_id } });
      setStep("done");
    } catch (err: any) {
      setErrorMsg(err.message);
    }
    setSubmitting(false);
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: "#0d1520" }}>
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="w-12 h-12 rounded-xl mx-auto mb-3 flex items-center justify-center" style={{ background: "#3ab4d4" }}>
            <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-white">
            Ops<span style={{ color: "#3ab4d4" }}>Helm</span> OS
          </h1>
          <p className="text-slate-400 text-sm mt-1">Join your workspace</p>
        </div>

        {step === "loading" && (
          <Card><CardContent className="py-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-cyan-500" /></CardContent></Card>
        )}

        {step === "error" && (
          <Card><CardContent className="py-8 text-center space-y-3">
            <XCircle className="w-10 h-10 text-red-400 mx-auto" />
            <p className="text-sm text-muted-foreground">{errorMsg}</p>
            <Button variant="outline" size="sm" onClick={() => window.location.href = "/auth"}>Go to Sign In</Button>
          </CardContent></Card>
        )}

        {step === "form" && inviteInfo && (
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="text-center space-y-1 pb-2 border-b">
                <p className="text-sm text-muted-foreground">
                  You have been invited to join as{" "}
                  <span className="font-semibold text-foreground">{ROLE_LABELS[inviteInfo.role]}</span>
                </p>
              </div>
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Full Name</Label>
                  <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Your name" data-testid="input-join-name" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Email</Label>
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required data-testid="input-join-email" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Password</Label>
                  <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Create a password (min 6 chars)" minLength={6} required data-testid="input-join-password" />
                </div>
                {errorMsg && <p className="text-xs text-red-500">{errorMsg}</p>}
                <Button type="submit" className="w-full" style={{ background: "#3ab4d4" }} disabled={submitting} data-testid="button-join-submit">
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                  Accept and join workspace
                </Button>
              </form>
              <p className="text-xs text-center text-muted-foreground">Already have an account? Sign in above and your workspace will be linked.</p>
            </CardContent>
          </Card>
        )}

        {step === "done" && (
          <Card><CardContent className="py-8 text-center space-y-3">
            <CheckCircle className="w-10 h-10 text-green-400 mx-auto" />
            <p className="text-sm font-medium">You have joined the workspace.</p>
            <Button style={{ background: "#3ab4d4" }} size="sm" onClick={() => window.location.href = "/dashboard"} data-testid="button-join-go-dashboard">
              Go to Dashboard
            </Button>
          </CardContent></Card>
        )}
      </div>
    </div>
  );
}
