import { useState, useEffect } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowRight, CheckCircle, Search, UserCheck, Send, CalendarClock, BarChart3, Crosshair } from "lucide-react";

const cyclingPhrases = ["Multi-brand", "Multi-platform", "Human-in-the-loop"];

const layers = [
  {
    icon: Search,
    step: "01",
    title: "Lead Discovery",
    desc: "Find the right people on Instagram, TikTok, LinkedIn and email. Bulk paste usernames, import a CSV, or use guided workflows per platform. Duplicate detection prevents double-outreach across brands.",
  },
  {
    icon: UserCheck,
    step: "02",
    title: "Lead Qualification",
    desc: "Every imported lead is auto-scored against your ICP signals. High scorers go straight to outreach. Borderline leads go to a human review queue. Low-quality leads are archived automatically.",
  },
  {
    icon: Send,
    step: "03",
    title: "Personalised Outreach",
    desc: "Build message templates once with dynamic tokens: first name, product signal, signup link, sender name. Approve the template, and the system generates a personalised DM for every lead in the queue.",
  },
  {
    icon: CalendarClock,
    step: "04",
    title: "Follow-up Orchestration",
    desc: "Day 3 and Day 7 follow-up sequences queue automatically after every initial outreach. If a lead replies, all further messages pause. Most conversions happen in the follow-ups.",
  },
  {
    icon: BarChart3,
    step: "05",
    title: "Conversion Analytics",
    desc: "Track every lead across all 9 pipeline stages. See response rates, conversion rates, and messages sent vs daily limits per brand and per campaign from a single dashboard.",
  },
];

const icpPoints = [
  "You're a founder running 1 to 4 brands and doing outreach manually with no real system",
  "You're targeting Instagram sellers, TikTok creators, LinkedIn professionals, or cold email lists",
  "You want personalised, human-approved outreach, not a bot that blasts 1,000 people",
  "Your team is small (1 to 3 people) and you need one tool that scales across all your brands",
  "You're building in Africa and you know distribution, not product, is the hardest part",
];

const brands = ["Storvo", "ZebraLink Card", "Savvi", "BrandVerse Legacy"];

export default function Landing() {
  const { user, loading } = useAuth();
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [visible, setVisible] = useState(true);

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
              <span style={{ color: "hsl(195 68% 65%)" }}>Helm OS</span>
            </div>
            <p className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.4)" }}>control your growth engine.</p>
          </div>
        </div>
        <Link
          to="/auth"
          className="text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors"
          style={{ background: "#3ab4d4", color: "#fff" }}
        >
          Sign In
        </Link>
      </header>

      {/* Hero */}
      <section className="max-w-4xl mx-auto px-6 pt-24 pb-20 text-center">

        {/* Cycling phrase */}
        <div className="h-8 flex items-center justify-center mb-6">
          <span
            className="text-base font-bold tracking-wide transition-all duration-300"
            style={{
              color: "#3ab4d4",
              opacity: visible ? 1 : 0,
              transform: visible ? "translateY(0)" : "translateY(-8px)",
            }}
          >
            {cyclingPhrases[phraseIndex]}
          </span>
        </div>

        <h1 className="text-4xl sm:text-5xl font-extrabold leading-tight mb-6">
          Distribution is<br />
          <span style={{ color: "#3ab4d4" }}>the actual product.</span>
        </h1>
        <p className="text-lg max-w-2xl mx-auto mb-4" style={{ color: "rgba(255,255,255,0.6)" }}>
          OpsHelm OS is the growth operating system that helps you find the right leads, send personalised outreach, and follow up automatically across every brand, on every platform, from one dashboard.
        </p>
        <p className="text-sm mb-10" style={{ color: "rgba(255,255,255,0.35)" }}>
          Currently powering: {brands.join(" · ")}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/auth"
            className="inline-flex items-center justify-center gap-2 font-semibold px-6 py-3 rounded-lg transition-colors text-sm"
            style={{ background: "#3ab4d4", color: "#fff" }}
          >
            Get Started Free <ArrowRight className="w-4 h-4" />
          </Link>
          <a
            href="#how-it-works"
            className="inline-flex items-center justify-center gap-2 border font-medium px-6 py-3 rounded-lg transition-colors text-sm"
            style={{ borderColor: "rgba(255,255,255,0.2)", color: "rgba(255,255,255,0.75)" }}
          >
            See how it works
          </a>
        </div>
      </section>

      {/* Problem */}
      <section className="border-y py-14 px-6" style={{ background: "rgba(255,255,255,0.03)", borderColor: "rgba(255,255,255,0.08)" }}>
        <div className="max-w-3xl mx-auto text-center">
          <p className="text-xs uppercase tracking-widest font-semibold mb-4" style={{ color: "rgba(255,255,255,0.4)" }}>The problem</p>
          <h2 className="text-2xl sm:text-3xl font-bold mb-4">
            The graveyard of African tech is full of<br className="hidden sm:block" /> well-built tools that never found their users.
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.55)" }}>
            Most founders send one message and give up. They manage outreach in DMs, spreadsheets, and memory. There is no system tracking who has been contacted, no follow-ups firing automatically, and no way to see what is actually converting. OpsHelm OS is the system that fixes that.
          </p>
        </div>
      </section>

      {/* 5 Layers */}
      <section id="how-it-works" className="max-w-5xl mx-auto px-6 py-20">
        <p className="text-center text-xs uppercase tracking-widest font-semibold mb-3" style={{ color: "rgba(255,255,255,0.4)" }}>The five distribution layers</p>
        <h2 className="text-3xl font-bold text-center mb-12">Everything in one operating system</h2>
        <div className="space-y-4">
          {layers.map(({ icon: Icon, step, title, desc }) => (
            <div
              key={step}
              className="flex items-start gap-5 rounded-2xl p-6 border transition-colors"
              style={{ background: "rgba(255,255,255,0.03)", borderColor: "rgba(255,255,255,0.08)" }}
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: "rgba(58,180,212,0.15)" }}
              >
                <Icon className="w-5 h-5" style={{ color: "#3ab4d4" }} />
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-bold" style={{ color: "#3ab4d4" }}>{step}</span>
                  <h3 className="font-semibold text-sm">{title}</h3>
                </div>
                <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.55)" }}>{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ICP */}
      <section className="border-y py-16 px-6" style={{ background: "rgba(255,255,255,0.03)", borderColor: "rgba(255,255,255,0.08)" }}>
        <div className="max-w-3xl mx-auto">
          <p className="text-center text-xs uppercase tracking-widest font-semibold mb-3" style={{ color: "rgba(255,255,255,0.4)" }}>Who it is built for</p>
          <h2 className="text-3xl font-bold text-center mb-10">This is for you if...</h2>
          <ul className="space-y-4">
            {icpPoints.map((point) => (
              <li key={point} className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 shrink-0 mt-0.5" style={{ color: "#3ab4d4" }} />
                <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.65)" }}>{point}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-3xl mx-auto px-6 py-24 text-center">
        <h2 className="text-3xl font-bold mb-3">Control your growth engine.</h2>
        <p className="text-sm mb-8" style={{ color: "rgba(255,255,255,0.5)" }}>Free to get started. No credit card required.</p>
        <Link
          to="/auth"
          className="inline-flex items-center gap-2 font-semibold px-8 py-3.5 rounded-lg transition-colors"
          style={{ background: "#3ab4d4", color: "#fff" }}
        >
          Get Started Free <ArrowRight className="w-4 h-4" />
        </Link>
      </section>

      {/* Footer */}
      <footer className="border-t py-6 px-6 text-center text-xs" style={{ borderColor: "rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.25)" }}>
        {new Date().getFullYear()} OpsHelm OS. Control your growth engine.
      </footer>

    </div>
  );
}
