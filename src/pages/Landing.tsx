import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Navigate } from "react-router-dom";
import {
  Zap, BarChart3, Send, Users, CheckCircle, ArrowRight,
  ShoppingBag, Clock, MessageSquareX, TrendingUp,
} from "lucide-react";

const features = [
  {
    icon: Users,
    title: "Lead Pipeline",
    desc: "Add leads one by one as you find them on Instagram or TikTok. Each lead is auto-scored and routed instantly — no spreadsheet needed.",
  },
  {
    icon: Send,
    title: "Personalised Outreach",
    desc: "Day 1 DMs are generated automatically for every lead with their name, what caught your eye, and your signup link already filled in. You just copy and send.",
  },
  {
    icon: Zap,
    title: "Automated Follow-ups",
    desc: "Day 3 and Day 7 follow-up messages queue up automatically after each outreach. Never lose a lead because you forgot to follow up.",
  },
  {
    icon: BarChart3,
    title: "Sales Analytics",
    desc: "Track how many leads are in each stage, how many DMs have been sent, and which campaigns are converting — all in one dashboard.",
  },
];

const pains = [
  { icon: MessageSquareX, text: 'Answering "how much?" and "is this available?" all day' },
  { icon: Clock, text: "Sending product images one by one to every interested person" },
  { icon: ShoppingBag, text: "Time wasters who ask but never buy" },
  { icon: TrendingUp, text: "No system to track who you've messaged or follow up with" },
];

const icpPoints = [
  "You sell physical products on Instagram or TikTok — wigs, clothes, thrift, bags, shoes, food",
  "You currently take orders through DMs or WhatsApp and it's becoming unmanageable",
  "You want a free storefront where customers browse, pick, and pay — without the back-and-forth",
  "You're a founder or solo operator who needs a system, not just another app",
];

export default function Landing() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/dashboard" replace />;

  return (
    <div className="min-h-screen bg-[#0d1117] text-white">

      {/* Nav */}
      <header className="border-b border-white/10 px-6 py-4 flex items-center justify-between max-w-6xl mx-auto">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-cyan-500 flex items-center justify-center">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-lg tracking-tight">OpsHelm OS</span>
        </div>
        <Link
          to="/auth"
          className="text-sm font-medium bg-cyan-500 hover:bg-cyan-400 text-white px-4 py-2 rounded-lg transition-colors"
        >
          Sign In
        </Link>
      </header>

      {/* Hero */}
      <section className="max-w-4xl mx-auto px-6 pt-24 pb-20 text-center">
        <div className="inline-flex items-center gap-2 bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-xs font-medium px-3 py-1.5 rounded-full mb-6">
          <Zap className="w-3 h-3" /> Built for social commerce founders
        </div>
        <h1 className="text-4xl sm:text-5xl font-extrabold leading-tight mb-6">
          Stop managing sales in DMs.<br />
          <span className="text-cyan-400">Start running a real operation.</span>
        </h1>
        <p className="text-lg text-white/60 max-w-2xl mx-auto mb-10">
          OpsHelm OS is a growth operating system for Instagram and TikTok sellers. It manages your entire outreach pipeline — from finding leads to sending personalised messages and following up automatically.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/auth"
            className="inline-flex items-center justify-center gap-2 bg-cyan-500 hover:bg-cyan-400 text-white font-semibold px-6 py-3 rounded-lg transition-colors text-sm"
          >
            Get Started Free <ArrowRight className="w-4 h-4" />
          </Link>
          <a
            href="#how-it-works"
            className="inline-flex items-center justify-center gap-2 border border-white/20 hover:border-white/40 text-white/80 font-medium px-6 py-3 rounded-lg transition-colors text-sm"
          >
            See how it works
          </a>
        </div>
      </section>

      {/* Pain points */}
      <section className="bg-white/5 border-y border-white/10 py-14 px-6">
        <div className="max-w-4xl mx-auto">
          <p className="text-center text-white/50 text-sm uppercase tracking-widest mb-8 font-medium">Sound familiar?</p>
          <div className="grid sm:grid-cols-2 gap-4">
            {pains.map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-start gap-3 bg-white/5 border border-white/10 rounded-xl p-4">
                <div className="w-8 h-8 rounded-lg bg-red-500/20 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-red-400" />
                </div>
                <p className="text-sm text-white/70 leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="how-it-works" className="max-w-4xl mx-auto px-6 py-20">
        <p className="text-center text-white/50 text-sm uppercase tracking-widest mb-3 font-medium">What OpsHelm OS does</p>
        <h2 className="text-3xl font-bold text-center mb-12">Everything in one place</h2>
        <div className="grid sm:grid-cols-2 gap-6">
          {features.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="bg-white/5 border border-white/10 rounded-2xl p-6 hover:border-cyan-500/40 transition-colors">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/20 flex items-center justify-center mb-4">
                <Icon className="w-5 h-5 text-cyan-400" />
              </div>
              <h3 className="font-semibold text-base mb-2">{title}</h3>
              <p className="text-sm text-white/60 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ICP */}
      <section className="bg-white/5 border-y border-white/10 py-16 px-6">
        <div className="max-w-3xl mx-auto">
          <p className="text-center text-white/50 text-sm uppercase tracking-widest mb-3 font-medium">Who it's built for</p>
          <h2 className="text-3xl font-bold text-center mb-10">This is for you if…</h2>
          <ul className="space-y-4">
            {icpPoints.map((point) => (
              <li key={point} className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                <p className="text-white/70 text-sm leading-relaxed">{point}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-3xl mx-auto px-6 py-24 text-center">
        <h2 className="text-3xl font-bold mb-4">Ready to run your outreach like a pro?</h2>
        <p className="text-white/60 mb-8 text-sm">Free to sign up. No credit card. Set up in minutes.</p>
        <Link
          to="/auth"
          className="inline-flex items-center gap-2 bg-cyan-500 hover:bg-cyan-400 text-white font-semibold px-8 py-3.5 rounded-lg transition-colors"
        >
          Get Started Free <ArrowRight className="w-4 h-4" />
        </Link>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 py-6 px-6 text-center text-white/30 text-xs">
        © {new Date().getFullYear()} OpsHelm OS. Built for social commerce founders.
      </footer>

    </div>
  );
}
