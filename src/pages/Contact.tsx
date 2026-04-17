import { Link } from "react-router-dom";
import { Crosshair, ArrowLeft, Mail, Phone, MessageCircle } from "lucide-react";

export default function Contact() {
  return (
    <div className="min-h-screen text-white" style={{ background: "#0d1520" }}>
      <header className="border-b border-white/10 px-6 py-4 flex items-center justify-between max-w-5xl mx-auto">
        <Link to="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl shrink-0" style={{ background: "hsl(195 68% 45%)" }}>
            <Crosshair className="h-5 w-5 text-white" strokeWidth={1.5} />
          </div>
          <span className="text-xl font-bold">
            <span className="text-white">Ops</span>
            <span style={{ color: "#3ab4d4" }}>Helm OS</span>
          </span>
        </Link>
        <Link to="/" className="flex items-center gap-1.5 text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>
          <ArrowLeft className="w-4 h-4" /> Back
        </Link>
      </header>

      <main className="max-w-2xl mx-auto px-6 py-24 text-center">
        <h1 className="text-4xl font-bold mb-4">Get in Touch</h1>
        <p className="mb-16 text-base" style={{ color: "rgba(255,255,255,0.5)" }}>
          We are a small team. Real people will respond.
        </p>

        <div className="grid gap-6 sm:grid-cols-3">
          <a
            href="mailto:hello@opshelmos.com"
            className="flex flex-col items-center gap-4 rounded-2xl p-8 transition-colors"
            style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
            data-testid="link-contact-email"
          >
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: "rgba(58,180,212,0.15)" }}>
              <Mail className="w-7 h-7" style={{ color: "#3ab4d4" }} />
            </div>
            <div>
              <p className="font-semibold text-base mb-1">Email</p>
              <p className="text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>hello@opshelmos.com</p>
            </div>
          </a>

          <a
            href="tel:+2347071042782"
            className="flex flex-col items-center gap-4 rounded-2xl p-8 transition-colors"
            style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
            data-testid="link-contact-phone"
          >
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: "rgba(58,180,212,0.15)" }}>
              <Phone className="w-7 h-7" style={{ color: "#3ab4d4" }} />
            </div>
            <div>
              <p className="font-semibold text-base mb-1">Phone</p>
              <p className="text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>+234 707 104 2782</p>
            </div>
          </a>

          <a
            href="https://wa.me/2347071042782"
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center gap-4 rounded-2xl p-8 transition-colors"
            style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
            data-testid="link-contact-whatsapp"
          >
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: "rgba(58,180,212,0.15)" }}>
              <MessageCircle className="w-7 h-7" style={{ color: "#3ab4d4" }} />
            </div>
            <div>
              <p className="font-semibold text-base mb-1">WhatsApp</p>
              <p className="text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>+234 707 104 2782</p>
            </div>
          </a>
        </div>

        <p className="mt-16 text-sm" style={{ color: "rgba(255,255,255,0.3)" }}>
          We typically respond within 24 hours on working days.
        </p>
      </main>

      <footer className="border-t py-8 px-6 text-center text-xs" style={{ borderColor: "rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.25)" }}>
        2026 OpsHelm OS &middot; <Link to="/terms" className="underline">Terms</Link> &middot; <Link to="/privacy" className="underline">Privacy</Link>
      </footer>
    </div>
  );
}
