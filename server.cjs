const express = require("express");
const path = require("path");
const fs = require("fs");

const PORT = process.env.PORT || 5000;
const DIST = fs.existsSync(path.join(__dirname, "index.html"))
  ? __dirname
  : path.join(__dirname, "dist");

const app = express();
app.use(express.json());

// ── Supabase client (anon key — works because scheduled_sends has RLS disabled) ─
let _supabase = null;
async function getSupabase() {
  if (_supabase) return _supabase;
  const { createClient } = await import("@supabase/supabase-js");
  _supabase = createClient(
    process.env.VITE_SUPABASE_URL,
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  );
  return _supabase;
}

// ── Shared email sender ──────────────────────────────────────────────────────
async function sendViaResend(to, subject, body) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("RESEND_API_KEY not configured");
  const { Resend } = await import("resend");
  const resend = new Resend(apiKey);
  const from = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
  const { data, error } = await resend.emails.send({
    from: `OpsHelm OS <${from}>`,
    to: [to],
    subject: subject || "(No subject)",
    text: body,
  });
  if (error) throw new Error(error.message || "Send failed");
  return data?.id;
}

// ── POST /api/send-email  (single send, existing behaviour) ─────────────────
app.post("/api/send-email", async (req, res) => {
  if (!process.env.RESEND_API_KEY)
    return res.status(400).json({ error: "RESEND_API_KEY not set." });
  try {
    const { to, subject, body } = req.body;
    const id = await sendViaResend(to, subject, body);
    res.json({ id, success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/send-batch  (bulk immediate send) ──────────────────────────────
// Body: { emails: [{to, subject, body, leadId, templateId, campaignId}] }
app.post("/api/send-batch", async (req, res) => {
  if (!process.env.RESEND_API_KEY)
    return res.status(400).json({ error: "RESEND_API_KEY not set." });

  const { emails = [] } = req.body;
  if (!emails.length) return res.json({ sent: 0, failed: [] });

  const results = { sent: 0, failed: [] };
  const sb = await getSupabase();

  for (const email of emails) {
    try {
      await sendViaResend(email.to, email.subject, email.body);
      const now = new Date().toISOString();

      // Log to messages_log
      await sb.from("messages_log").insert({
        lead_id: email.leadId,
        template_id: email.templateId || null,
        sent_at: now,
        status: "sent",
      });

      // Advance lead to OUTD
      const { data: lead } = await sb
        .from("leads")
        .select("messages_sent_count")
        .eq("id", email.leadId)
        .single();
      await sb.from("leads").update({
        status: "OUTD",
        last_contact_date: now,
        messages_sent_count: ((lead?.messages_sent_count || 0) + 1),
      }).eq("id", email.leadId);

      // Schedule Day 3 follow-up
      const day3 = new Date();
      day3.setDate(day3.getDate() + 3);
      await sb.from("follow_up_schedules").insert({
        lead_id: email.leadId,
        scheduled_type: "day3",
        scheduled_for: day3.toISOString().split("T")[0],
        status: "pending",
      });

      results.sent++;
    } catch (err) {
      results.failed.push({ leadId: email.leadId, error: err.message });
    }

    // Respect platform rate limits — 500ms between sends
    await new Promise((r) => setTimeout(r, 500));
  }

  res.json(results);
});

// ── POST /api/schedule-batch  (schedule emails for a future time) ────────────
// Body: { emails: [{to, subject, body, leadId, templateId, campaignId}], scheduledFor: ISO string }
app.post("/api/schedule-batch", async (req, res) => {
  const { emails = [], scheduledFor } = req.body;
  if (!emails.length || !scheduledFor)
    return res.status(400).json({ error: "emails and scheduledFor required" });

  const sb = await getSupabase();
  const rows = emails.map((e) => ({
    lead_id: e.leadId,
    template_id: e.templateId || null,
    campaign_id: e.campaignId,
    email_to: e.to,
    email_subject: e.subject,
    email_body: e.body,
    scheduled_for: scheduledFor,
    status: "pending",
    created_by: e.userId || null,
  }));

  const { error } = await sb.from("scheduled_sends").insert(rows);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ scheduled: rows.length });
});

// ── GET /api/scheduler/pending  (count pending scheduled sends) ──────────────
app.get("/api/scheduler/pending", async (req, res) => {
  try {
    const sb = await getSupabase();
    const { count } = await sb
      .from("scheduled_sends")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");
    res.json({ pending: count || 0 });
  } catch {
    res.json({ pending: 0 });
  }
});

// ── Background scheduler — runs every 60 s ───────────────────────────────────
let schedulerBusy = false;
setInterval(async () => {
  if (!process.env.RESEND_API_KEY) return;
  if (schedulerBusy) return;
  schedulerBusy = true;
  try {
    const sb = await getSupabase();
    const now = new Date().toISOString();
    const { data: pending } = await sb
      .from("scheduled_sends")
      .select("*")
      .eq("status", "pending")
      .lte("scheduled_for", now)
      .limit(20);

    if (!pending || pending.length === 0) return;
    console.log(`[Scheduler] Processing ${pending.length} scheduled email(s)…`);

    for (const row of pending) {
      try {
        // Mark as processing to avoid double-send
        await sb.from("scheduled_sends").update({ status: "processing" }).eq("id", row.id);

        await sendViaResend(row.email_to, row.email_subject, row.email_body);
        const sentAt = new Date().toISOString();

        await sb.from("scheduled_sends").update({ status: "sent", sent_at: sentAt }).eq("id", row.id);

        // Log & advance lead
        await sb.from("messages_log").insert({
          lead_id: row.lead_id,
          template_id: row.template_id,
          sent_at: sentAt,
          status: "sent",
        });
        const { data: lead } = await sb.from("leads").select("messages_sent_count").eq("id", row.lead_id).single();
        await sb.from("leads").update({
          status: "OUTD",
          last_contact_date: sentAt,
          messages_sent_count: ((lead?.messages_sent_count || 0) + 1),
        }).eq("id", row.lead_id);

        // Day 3 follow-up
        const day3 = new Date();
        day3.setDate(day3.getDate() + 3);
        await sb.from("follow_up_schedules").insert({
          lead_id: row.lead_id,
          scheduled_type: "day3",
          scheduled_for: day3.toISOString().split("T")[0],
          status: "pending",
        });

        console.log(`[Scheduler] ✓ Sent to ${row.email_to}`);
        await new Promise((r) => setTimeout(r, 500));
      } catch (err) {
        console.error(`[Scheduler] ✗ Failed ${row.email_to}:`, err.message);
        await sb.from("scheduled_sends").update({ status: "failed", error_message: err.message }).eq("id", row.id);
      }
    }
  } catch (err) {
    console.error("[Scheduler] Error:", err.message);
  } finally {
    schedulerBusy = false;
  }
}, 60_000);

// ── Static + SPA catch-all ───────────────────────────────────────────────────
app.use(express.static(DIST));
app.get(/(.*)/, (req, res) => {
  const index = path.join(DIST, "index.html");
  if (fs.existsSync(index)) res.sendFile(index);
  else res.status(404).send("Not found");
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`OpsHelm OS server running on port ${PORT}`);
  console.log(`[Scheduler] Email scheduler active — checks every 60 s`);
});
