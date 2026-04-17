import { Link } from "react-router-dom";
import { Crosshair, ArrowLeft } from "lucide-react";

export default function Privacy() {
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
        <h1 className="text-4xl font-bold mb-3">Privacy Policy</h1>
        <p className="mb-12 text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>Last updated: April 2026</p>

        <div className="space-y-10 text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.7)" }}>
          <section>
            <h2 className="text-xl font-semibold text-white mb-3">1. Who We Are</h2>
            <p>OpsHelm OS is a growth operating system built for African founders and small teams. We are operated by the OpsHelm OS team, based in Nigeria. You can reach us at <a href="mailto:hello@opshelmos.com" className="underline" style={{ color: "#3ab4d4" }}>hello@opshelmos.com</a> or +234 707 104 2782.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">2. What Data We Collect</h2>
            <p className="mb-3">We collect only the information required to run the service:</p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Account data — your name, email address, and password (stored hashed).</li>
              <li>Workspace data — brand names, campaign settings, lead data you import, message templates.</li>
              <li>Usage data — pages visited, features used, actions taken inside the app.</li>
              <li>Payment data — billing records processed through Paystack. We do not store card numbers.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">3. How We Use Your Data</h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>To provide and operate the OpsHelm OS platform.</li>
              <li>To send transactional emails (invites, reminders, reports).</li>
              <li>To process subscription payments via Paystack.</li>
              <li>To improve the product based on anonymised usage patterns.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">4. Third-Party Services</h2>
            <p>We use the following third-party processors:</p>
            <ul className="list-disc pl-5 mt-2 space-y-1.5">
              <li><strong className="text-white">Supabase</strong> — cloud database and authentication.</li>
              <li><strong className="text-white">Resend</strong> — transactional email delivery.</li>
              <li><strong className="text-white">Paystack</strong> — payment processing. Paystack's privacy policy applies to all payment data.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">5. Data Retention</h2>
            <p>We retain your data for as long as your account is active. On account deletion, all workspace data is removed within 30 days. Billing records are retained for 7 years as required by Nigerian financial regulations.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">6. Your Rights</h2>
            <p>You may request access to, correction of, or deletion of your data at any time by emailing <a href="mailto:hello@opshelmos.com" className="underline" style={{ color: "#3ab4d4" }}>hello@opshelmos.com</a>. We will respond within 14 days.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">7. Changes to This Policy</h2>
            <p>We may update this policy occasionally. We will notify active users by email of any material changes. Continued use of the platform after a change constitutes acceptance.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">8. Contact</h2>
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
