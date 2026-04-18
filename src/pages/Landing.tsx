import { useState, useEffect } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowRight, CheckCircle, Crosshair, Loader2 } from "lucide-react";

const cyclingPhrases = ["Multi-brand", "Multi-platform", "Human-in-the-loop"];

const brands = ["Storvo", "ZebraLink Card", "Savvi", "BrandVerse Legacy"];

const channels = ["Instagram", "TikTok", "LinkedIn", "Email", "WhatsApp"];

const layers = [
  { step: "01", line: "Find the right people" },
  { step: "02", line: "Know who is worth your time" },
  { step: "03", line: "Say the right thing, every time" },
  { step: "04", line: "Follow up until they buy" },
  { step: "05", line: "See exactly what is working" },
];

const features = [
  { name: "Daily Briefing", desc: "Know exactly who to contact today." },
  { name: "Copy Queue", desc: "Messages written. You just copy and send." },
  { name: "Follow-up Engine", desc: "Day 3 and Day 7 fire automatically." },
  { name: "Lead Scoring", desc: "High scorers go straight to outreach." },
  { name: "Conversation Memory", desc: "Every note, every interaction, logged." },
  { name: "Referral Loop", desc: "Converted leads bring more leads." },
  { name: "Team & VA Mode", desc: "Assign leads. Track who did what." },
  { name: "Inbound DM Engine", desc: "Catch leads from your content 24/7." },
  { name: "Revenue Tracker", desc: "Your signup goal. Visible everywhere." },
];

const icpPoints = [
  "You run 1 to 4 brands simultaneously",
  "You do outreach manually with no system",
  "Your team is 1 to 3 people",
  "You are building in Africa",
  "You know distribution is the hard part",
];

type Plan = {
  name: string;
  price: string;
  sub: string;
  amountKobo: number | null;
  bullets: string[];
  cta: string;
  highlight: boolean;
};

const plans: Plan[] = [
  {
    name: "Solo",
    price: "Free",
    sub: "",
    amountKobo: null,
    bullets: ["1 brand · 100 leads", "Instagram and Email", "Dashboard and pipeline"],
    cta: "Get Started Free",
    highlight: false,
  },
  {
    name: "Growth",
    price: "₦15,000",
    sub: "/mo",
    amountKobo: 1500000,
    bullets: ["3 brands · All channels", "2 team members", "Follow-up engine + analytics"],
    cta: "Start Growing",
    highlight: true,
  },
  {
    name: "Scale",
    price: "₦35,000",
    sub: "/mo",
    amountKobo: 3500000,
    bullets: ["Unlimited brands and leads", "Full team mode", "Inbound DM engine"],
    cta: "Go All In",
    highlight: false,
  },
];

function PlanButton({ plan, onPaidClick }: { plan: Plan; onPaidClick: (p: Plan) => void }) {
  if (!plan.amountKobo) {
    return (
      <Link
        to="/auth"
        className="inline-flex items-center justify-center font-semibold py-3 rounded-lg transition-colors text-sm w-full"
        style={{ border: "1px solid rgba(255,255,255,0.2)", color: "rgba(255,255,255,0.8)", background: "transparent" }}
        data-testid={`button-pay-${plan.name.toLowerCase()}`}
      >
        {plan.cta}
      </Link>
    );
  }
  return (
    <button
      onClick={() => onPaidClick(plan)}
      className="inline-flex items-center justify-center font-semibold py-3 rounded-lg transition-colors text-sm w-full"
      style={{ background: "#3ab4d4", color: "#fff" }}
      data-testid={`button-pay-${plan.name.toLowerCase()}`}
    >
      {plan.cta}
    </button>
  );
}

export default function Landing() {
  const { user, loading } = useAuth();
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [visible, setVisible] = useState(true);
  const [payingPlan, setPayingPlan] = useState<Plan | null>(null);
  const [payEmail, setPayEmail] = useState("");
  const [payLoading, setPayLoading] = useState(false);
  const [payError, setPayError] = useState("");

  async function handlePaySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!payingPlan) return;
    setPayError("");
    setPayLoading(true);
    try {
      const res = await fetch("/api/paystack/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: payEmail,
          plan: payingPlan.name,
          amount_kobo: payingPlan.amountKobo,
          callback_url: `${window.location.origin}/payment-success`,
        }),
      });
      const data = await res.json();
      if (data.authorization_url) {
        window.location.href = data.authorization_url;
      } else {
        setPayError(data.error || "Could not initiate payment. Please try again.");
      }
    } catch {
      setPayError("Network error. Please check your connection and try again.");
    } finally {
      setPayLoading(false);
    }
  }

  useEffect(() => {
    const interval = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setPhraseIndex((i) => (i + 1) % cyclingPhrases.length);
        setVisible(true);
      }, 400);
    }, 2500);
    return () => clearInterval(interval);
  }, []);

  if (loading) return null;
  if (user) return <Navigate to="/dashboard" replace />;

  return (
    <div className="min-h-screen text-white" style={{ background: "#0d1520" }}>

      {/* Nav */}
      <header className="border-b border-white/10 px-6 py-4 flex items-center justify-between max-w-6xl mx-auto">
        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-2xl shrink-0"
            style={{ background: "hsl(195 68% 45%)" }}
          >
            <Crosshair className="h-6 w-6 text-white" strokeWidth={1.5} />
          </div>
          <div>
            <div className="text-2xl font-bold tracking-tight leading-none">
              <span className="text-white">Ops</span>
              <span style={{ color: "#3ab4d4" }}>Helm OS</span>
            </div>
            <p className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.4)" }}>control your growth engine.</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <a href="#pricing" className="hidden sm:block text-sm font-medium" style={{ color: "rgba(255,255,255,0.6)" }}>Pricing</a>
          <Link
            to="/auth"
            className="text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors"
            style={{ background: "#3ab4d4", color: "#fff" }}
            data-testid="link-nav-signin"
          >
            Sign In
          </Link>
        </div>
      </header>

      {/* SECTION 1 — Hero */}
      <section id="hero" className="max-w-4xl mx-auto px-6 text-center" style={{ paddingTop: "120px", paddingBottom: "120px" }}>
        <div className="h-8 flex items-center justify-center mb-8">
          <span
            className="text-sm font-bold tracking-widest uppercase transition-all duration-300"
            style={{
              color: "#3ab4d4",
              opacity: visible ? 1 : 0,
              transform: visible ? "translateY(0)" : "translateY(-8px)",
            }}
          >
            {cyclingPhrases[phraseIndex]}
          </span>
        </div>

        <h1
          className="font-extrabold leading-tight mb-6"
          style={{ fontSize: "clamp(2.5rem, 6vw, 4.5rem)" }}
        >
          Distribution is<br />
          <span style={{ color: "#3ab4d4" }}>the actual product.</span>
        </h1>

        <p
          className="mx-auto mb-4 leading-relaxed"
          style={{ color: "rgba(255,255,255,0.55)", maxWidth: "560px", fontSize: "1.125rem" }}
        >
          Find leads. Send outreach. Follow up. Convert. All from one dashboard.
        </p>

        <p className="text-sm mb-12" style={{ color: "rgba(255,255,255,0.3)" }}>
          Currently powering: {brands.join(" · ")}
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/auth"
            className="inline-flex items-center justify-center gap-2 font-semibold px-7 py-3.5 rounded-lg transition-colors text-sm"
            style={{ background: "#3ab4d4", color: "#fff" }}
            data-testid="link-hero-get-started"
          >
            Get Started Free <ArrowRight className="w-4 h-4" />
          </Link>
          <a
            href="#how-it-works"
            className="inline-flex items-center justify-center gap-2 border font-medium px-7 py-3.5 rounded-lg transition-colors text-sm"
            style={{ borderColor: "rgba(255,255,255,0.18)", color: "rgba(255,255,255,0.7)" }}
            data-testid="link-hero-how-it-works"
          >
            See How It Works
          </a>
        </div>
      </section>

      {/* SECTION 2 — The Problem */}
      <section
        className="border-y px-6"
        style={{
          background: "rgba(255,255,255,0.03)",
          borderColor: "rgba(255,255,255,0.08)",
          paddingTop: "120px",
          paddingBottom: "120px",
        }}
      >
        <div className="max-w-3xl mx-auto text-center">
          <p
            className="font-bold leading-tight mb-8"
            style={{ fontSize: "clamp(1.75rem, 4vw, 2.75rem)", lineHeight: 1.25 }}
          >
            Most founders send one message.<br />
            Then forget.<br />
            Then wonder why nothing converts.
          </p>
          <p style={{ color: "rgba(255,255,255,0.4)", fontSize: "0.9375rem" }}>
            OpsHelm OS is the system that fixes that.
          </p>
        </div>
      </section>

      {/* SECTION 3 — Five Distribution Layers */}
      <section
        id="how-it-works"
        className="max-w-3xl mx-auto px-6"
        style={{ paddingTop: "120px", paddingBottom: "120px" }}
      >
        <div className="space-y-7">
          {layers.map(({ step, line }) => (
            <div key={step} className="flex items-baseline gap-6">
              <span
                className="font-black shrink-0 tabular-nums"
                style={{ color: "#3ab4d4", fontSize: "1.125rem", minWidth: "2.5rem" }}
              >
                {step}
              </span>
              <span
                className="font-bold leading-tight"
                style={{ fontSize: "clamp(1.5rem, 3.5vw, 2.25rem)" }}
              >
                {line}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-14 text-sm" style={{ color: "rgba(255,255,255,0.35)" }}>
          Every step tracked. Every lead accountable.
        </p>
      </section>

      {/* SECTION 4 — Channels */}
      <section
        className="border-y px-6"
        style={{
          background: "rgba(255,255,255,0.03)",
          borderColor: "rgba(255,255,255,0.08)",
          paddingTop: "120px",
          paddingBottom: "120px",
        }}
      >
        <div className="max-w-4xl mx-auto text-center">
          <h2
            className="font-bold mb-12"
            style={{ fontSize: "clamp(2rem, 4vw, 3rem)" }}
          >
            Every channel. One system.
          </h2>
          <div className="flex flex-wrap justify-center gap-4">
            {channels.map((ch) => (
              <span
                key={ch}
                className="font-bold rounded-full"
                style={{
                  border: "2px solid #3ab4d4",
                  color: "#fff",
                  background: "rgba(58,180,212,0.08)",
                  padding: "0.75rem 2rem",
                  fontSize: "1.125rem",
                  letterSpacing: "0.01em",
                }}
              >
                {ch}
              </span>
            ))}
          </div>
          <p className="mt-10 text-sm" style={{ color: "rgba(255,255,255,0.35)" }}>
            More channels coming. One dashboard, always.
          </p>
        </div>
      </section>

      {/* SECTION 5 — Features Grid */}
      <section
        id="features"
        className="max-w-5xl mx-auto px-6"
        style={{ paddingTop: "120px", paddingBottom: "120px" }}
      >
        <h2
          className="font-bold text-center mb-14"
          style={{ fontSize: "clamp(2rem, 4vw, 2.75rem)" }}
        >
          Built to run your entire growth operation.
        </h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div
              key={f.name}
              className="rounded-2xl p-6"
              style={{
                background: "rgba(255,255,255,0.03)",
                border: "1px solid rgba(255,255,255,0.07)",
                borderLeft: "3px solid #3ab4d4",
              }}
            >
              <p className="font-bold mb-2" style={{ fontSize: "1.25rem" }}>
                {f.name}
              </p>
              <p style={{ fontSize: "0.875rem", color: "rgba(255,255,255,0.5)" }}>
                {f.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 6 — ICP */}
      <section
        className="border-y px-6"
        style={{
          background: "rgba(255,255,255,0.03)",
          borderColor: "rgba(255,255,255,0.08)",
          paddingTop: "120px",
          paddingBottom: "120px",
        }}
      >
        <div className="max-w-2xl mx-auto">
          <h2
            className="font-bold text-center mb-14"
            style={{ fontSize: "clamp(2rem, 4vw, 2.75rem)" }}
          >
            This is for you if...
          </h2>
          <ul className="space-y-6">
            {icpPoints.map((point) => (
              <li key={point} className="flex items-center gap-4">
                <CheckCircle className="w-6 h-6 shrink-0" style={{ color: "#3ab4d4" }} />
                <span
                  className="font-semibold"
                  style={{ fontSize: "1.0625rem", color: "rgba(255,255,255,0.85)" }}
                >
                  {point}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* SECTION 7 — Pricing */}
      <section
        id="pricing"
        className="max-w-5xl mx-auto px-6"
        style={{ paddingTop: "120px", paddingBottom: "120px" }}
      >
        <h2
          className="font-bold text-center mb-4"
          style={{ fontSize: "clamp(2rem, 4vw, 2.75rem)" }}
        >
          Simple pricing.
        </h2>
        <p className="text-center mb-14 text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>
          All prices in Naira. Cancel anytime.
        </p>
        <div className="grid gap-6 sm:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className="rounded-2xl p-8 flex flex-col"
              style={{
                background: plan.highlight ? "rgba(58,180,212,0.1)" : "rgba(255,255,255,0.03)",
                border: plan.highlight
                  ? "2px solid #3ab4d4"
                  : "1px solid rgba(255,255,255,0.08)",
              }}
            >
              <p className="font-black mb-1" style={{ fontSize: "1.375rem" }}>
                {plan.name}
              </p>
              <div className="flex items-end gap-1 mb-6">
                <span className="font-black leading-none" style={{ fontSize: "2.75rem" }}>
                  {plan.price}
                </span>
                {plan.sub && (
                  <span className="mb-1" style={{ color: "rgba(255,255,255,0.4)", fontSize: "0.9375rem" }}>
                    {plan.sub}
                  </span>
                )}
              </div>
              <ul className="space-y-2.5 flex-1 mb-8">
                {plan.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2.5">
                    <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "#3ab4d4" }} />
                    <span style={{ fontSize: "0.9375rem", color: "rgba(255,255,255,0.7)" }}>{b}</span>
                  </li>
                ))}
              </ul>
              <PlanButton plan={plan} onPaidClick={setPayingPlan} />
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 8 — Final CTA */}
      <section
        className="border-t px-6 text-center"
        style={{
          borderColor: "rgba(255,255,255,0.08)",
          paddingTop: "120px",
          paddingBottom: "120px",
        }}
      >
        <h2
          className="font-bold mb-4"
          style={{ fontSize: "clamp(2rem, 4vw, 3rem)" }}
        >
          Control your growth engine.
        </h2>
        <p className="mb-10" style={{ color: "rgba(255,255,255,0.4)", fontSize: "1rem" }}>
          Free to start. No credit card required.
        </p>
        <Link
          to="/auth"
          className="inline-flex items-center gap-2 font-semibold px-10 py-4 rounded-lg transition-colors"
          style={{ background: "#3ab4d4", color: "#fff", fontSize: "1rem" }}
          data-testid="link-final-cta"
        >
          Get Started Free <ArrowRight className="w-5 h-5" />
        </Link>
      </section>

      {/* SECTION 9 — Footer */}
      <footer
        className="border-t px-6 py-16"
        style={{ borderColor: "rgba(255,255,255,0.08)" }}
      >
        <div className="max-w-5xl mx-auto grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Col 1 — Brand */}
          <div>
            <div className="flex items-center gap-2.5 mb-3">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-xl shrink-0"
                style={{ background: "hsl(195 68% 45%)" }}
              >
                <Crosshair className="h-5 w-5 text-white" strokeWidth={1.5} />
              </div>
              <span className="font-bold text-base">
                <span className="text-white">Ops</span>
                <span style={{ color: "#3ab4d4" }}>Helm OS</span>
              </span>
            </div>
            <p style={{ color: "rgba(255,255,255,0.35)", fontSize: "0.875rem" }}>
              Built for African founders.
            </p>
          </div>

          {/* Col 2 — Product */}
          <div>
            <p className="font-semibold mb-4 text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>
              Product
            </p>
            <ul className="space-y-2.5">
              <li>
                <a href="#features" className="text-sm transition-opacity hover:opacity-80" style={{ color: "rgba(255,255,255,0.55)" }}>
                  Features
                </a>
              </li>
              <li>
                <a href="#pricing" className="text-sm transition-opacity hover:opacity-80" style={{ color: "rgba(255,255,255,0.55)" }}>
                  Pricing
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="text-sm transition-opacity hover:opacity-80" style={{ color: "rgba(255,255,255,0.55)" }}>
                  How It Works
                </a>
              </li>
            </ul>
          </div>

          {/* Col 3 — Company / Contact */}
          <div>
            <p className="font-semibold mb-4 text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>
              Company
            </p>
            <ul className="space-y-2.5">
              <li>
                <Link to="/contact" className="text-sm transition-opacity hover:opacity-80" style={{ color: "rgba(255,255,255,0.55)" }}>
                  Contact
                </Link>
              </li>
              <li>
                <a href="tel:+2347071042782" className="text-sm transition-opacity hover:opacity-80" style={{ color: "rgba(255,255,255,0.55)" }}>
                  +234 707 104 2782
                </a>
              </li>
              <li>
                <a href="mailto:hello@opshelmos.com" className="text-sm transition-opacity hover:opacity-80" style={{ color: "rgba(255,255,255,0.55)" }}>
                  hello@opshelmos.com
                </a>
              </li>
            </ul>
          </div>

          {/* Col 4 — Legal */}
          <div>
            <p className="font-semibold mb-4 text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>
              Legal
            </p>
            <ul className="space-y-2.5">
              <li>
                <Link to="/privacy" className="text-sm transition-opacity hover:opacity-80" style={{ color: "rgba(255,255,255,0.55)" }}>
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="text-sm transition-opacity hover:opacity-80" style={{ color: "rgba(255,255,255,0.55)" }}>
                  Terms of Service
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div
          className="max-w-5xl mx-auto mt-12 pt-8 border-t text-sm"
          style={{ borderColor: "rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.2)" }}
        >
          2026 OpsHelm OS
        </div>
      </footer>


      {/* Payment email modal */}
      {payingPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4"
          style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)" }}
          onClick={(e) => { if (e.target === e.currentTarget) { setPayingPlan(null); setPayEmail(""); setPayError(""); } }}
        >
          <div
            className="w-full max-w-sm rounded-2xl p-8"
            style={{ background: "#0d1520", border: "1px solid rgba(255,255,255,0.12)" }}
          >
            <div className="mb-6">
              <p className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: "#3ab4d4" }}>
                {payingPlan.name} Plan
              </p>
              <p className="text-2xl font-black text-white">
                {payingPlan.price}<span className="text-base font-normal" style={{ color: "rgba(255,255,255,0.4)" }}>{payingPlan.sub}</span>
              </p>
            </div>

            <form onSubmit={handlePaySubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-white mb-2">
                  Your email address
                </label>
                <input
                  type="email"
                  required
                  autoFocus
                  placeholder="you@example.com"
                  value={payEmail}
                  onChange={(e) => setPayEmail(e.target.value)}
                  className="w-full rounded-lg px-4 py-3 text-sm outline-none"
                  style={{
                    background: "rgba(255,255,255,0.07)",
                    border: "1px solid rgba(255,255,255,0.15)",
                    color: "#fff",
                  }}
                  data-testid="input-pay-email"
                />
                {payError && (
                  <p className="mt-2 text-xs" style={{ color: "#f87171" }}>{payError}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={payLoading || !payEmail}
                className="w-full py-3 rounded-lg font-semibold text-sm flex items-center justify-center gap-2"
                style={{ background: "#3ab4d4", color: "#fff", opacity: (payLoading || !payEmail) ? 0.6 : 1 }}
                data-testid="button-proceed-to-payment"
              >
                {payLoading ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Processing...</>
                ) : (
                  <>Proceed to Payment <ArrowRight className="w-4 h-4" /></>
                )}
              </button>

              <button
                type="button"
                onClick={() => { setPayingPlan(null); setPayEmail(""); setPayError(""); }}
                className="w-full py-2 text-sm"
                style={{ color: "rgba(255,255,255,0.4)" }}
                data-testid="button-cancel-payment"
              >
                Cancel
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
