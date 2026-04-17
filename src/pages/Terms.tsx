import { Link } from "react-router-dom";
import { Crosshair, ArrowLeft } from "lucide-react";

export default function Terms() {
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

      <main className="max-w-3xl mx-auto px-6 py-20">
        <h1 className="text-4xl font-bold mb-3">Terms of Service</h1>
        <p className="mb-12 text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>Last updated: April 2026</p>

        <div className="space-y-10 text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.7)" }}>
          <section>
            <h2 className="text-xl font-semibold text-white mb-3">1. Acceptance</h2>
            <p>By creating an account or using OpsHelm OS, you agree to these Terms of Service. If you do not agree, do not use the service.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">2. The Service</h2>
            <p>OpsHelm OS provides a growth operating system for managing leads, outreach campaigns, follow-ups, and team workflows across multiple brands and platforms. We reserve the right to modify, suspend, or discontinue any part of the service with reasonable notice.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">3. Accounts</h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>You must be 18 or older to create an account.</li>
              <li>You are responsible for maintaining the security of your account credentials.</li>
              <li>You may not share your account with others outside your invited workspace team.</li>
              <li>We may suspend accounts that violate these terms.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">4. Acceptable Use</h2>
            <p className="mb-2">You agree not to use OpsHelm OS to:</p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Send spam, unsolicited bulk messages, or deceptive content.</li>
              <li>Violate the terms of any third-party platform (Instagram, TikTok, LinkedIn, WhatsApp, etc.).</li>
              <li>Scrape, harvest, or collect data without the consent of the people involved.</li>
              <li>Engage in any illegal activity under Nigerian or applicable international law.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">5. Payments and Subscriptions</h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Paid plans are billed monthly in Naira (NGN) via Paystack.</li>
              <li>Subscriptions auto-renew unless cancelled before the next billing date.</li>
              <li>Refunds are handled on a case-by-case basis. Contact us within 7 days of a charge for disputes.</li>
              <li>We reserve the right to change pricing with 30 days notice to existing subscribers.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">6. Your Data</h2>
            <p>You own your data. We process it only to provide the service as described in our Privacy Policy. We do not sell your data to third parties.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">7. Limitation of Liability</h2>
            <p>OpsHelm OS is provided as-is. We are not liable for any indirect, incidental, or consequential damages arising from your use of the service, including any losses from outreach campaigns, platform bans, or business outcomes.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">8. Governing Law</h2>
            <p>These terms are governed by the laws of the Federal Republic of Nigeria. Any disputes shall be resolved under Nigerian jurisdiction.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">9. Contact</h2>
            <p>Email: <a href="mailto:hello@opshelmos.com" className="underline" style={{ color: "#3ab4d4" }}>hello@opshelmos.com</a><br />Phone: +234 707 104 2782</p>
          </section>
        </div>
      </main>

      <footer className="border-t py-8 px-6 text-center text-xs" style={{ borderColor: "rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.25)" }}>
        2026 OpsHelm OS &middot; <Link to="/terms" className="underline">Terms</Link> &middot; <Link to="/privacy" className="underline">Privacy</Link>
      </footer>
    </div>
  );
}
