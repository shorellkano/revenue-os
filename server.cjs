const express = require("express");
const path = require("path");
const fs = require("fs");

const PORT = process.env.PORT || 5000;
const DIST = fs.existsSync(path.join(__dirname, "index.html"))
  ? __dirname
  : path.join(__dirname, "dist");

const app = express();
app.use(express.json());

// ── Local file-based schedule queue (no extra Supabase table needed) ─────────
const QUEUE_FILE = path.join("/tmp", "opshelm_schedule.json");

function readQueue() {
  try {
    if (fs.existsSync(QUEUE_FILE)) {
      return JSON.parse(fs.readFileSync(QUEUE_FILE, "utf8"));
    }
  } catch {}
  return [];
}

function writeQueue(queue) {
  try {
    fs.writeFileSync(QUEUE_FILE, JSON.stringify(queue, null, 2));
  } catch (err) {
    console.error("[Queue] Write error:", err.message);
  }
}

// ── Supabase client (anon key — for existing tables only) ────────────────────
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

// ── Shared email sender ───────────────────────────────────────────────────────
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

// ── After a successful send: log + advance lead + schedule follow-up ──────────
async function postSendActions(leadId, templateId) {
  try {
    const sb = await getSupabase();
    const now = new Date().toISOString();

    await sb.from("messages_log").insert({
      lead_id: leadId,
      template_id: templateId || null,
      sent_at: now,
      status: "sent",
    });

    const { data: lead } = await sb
      .from("leads")
      .select("messages_sent_count")
      .eq("id", leadId)
      .single();

    await sb.from("leads").update({
      status: "OUTD",
      last_contact_date: now,
      messages_sent_count: (lead?.messages_sent_count || 0) + 1,
    }).eq("id", leadId);

    const day3 = new Date();
    day3.setDate(day3.getDate() + 3);
    await sb.from("follow_up_schedules").insert({
      lead_id: leadId,
      scheduled_type: "day3",
      scheduled_for: day3.toISOString().split("T")[0],
      status: "pending",
    });
  } catch (err) {
    console.error("[postSend] Error:", err.message);
  }
}

// ── POST /api/send-email  (single send) ──────────────────────────────────────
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

// ── POST /api/send-batch  (bulk immediate send) ───────────────────────────────
app.post("/api/send-batch", async (req, res) => {
  if (!process.env.RESEND_API_KEY)
    return res.status(400).json({ error: "RESEND_API_KEY not set." });

  const { emails = [] } = req.body;
  if (!emails.length) return res.json({ sent: 0, failed: [] });

  const results = { sent: 0, failed: [] };

  for (const email of emails) {
    try {
      await sendViaResend(email.to, email.subject, email.body);
      await postSendActions(email.leadId, email.templateId);
      results.sent++;
    } catch (err) {
      results.failed.push({ leadId: email.leadId, error: err.message });
    }
    await new Promise((r) => setTimeout(r, 500));
  }

  res.json(results);
});

// ── POST /api/schedule-batch  (queue emails for a future time) ────────────────
app.post("/api/schedule-batch", async (req, res) => {
  const { emails = [], scheduledFor } = req.body;
  if (!emails.length || !scheduledFor)
    return res.status(400).json({ error: "emails and scheduledFor required" });

  const queue = readQueue();
  const newItems = emails.map((e) => ({
    id: Math.random().toString(36).slice(2),
    leadId: e.leadId,
    templateId: e.templateId || null,
    campaignId: e.campaignId,
    to: e.to,
    subject: e.subject,
    body: e.body,
    scheduledFor,
    status: "pending",
    createdAt: new Date().toISOString(),
  }));

  writeQueue([...queue, ...newItems]);
  res.json({ scheduled: newItems.length });
});

// ── GET /api/scheduler/pending  (count pending items) ────────────────────────
app.get("/api/scheduler/pending", (req, res) => {
  const pending = readQueue().filter((i) => i.status === "pending").length;
  res.json({ pending });
});

// ── Background scheduler — checks every 60 s ─────────────────────────────────
let schedulerBusy = false;
setInterval(async () => {
  if (!process.env.RESEND_API_KEY) return;
  if (schedulerBusy) return;

  const now = new Date().toISOString();
  const queue = readQueue();
  const due = queue.filter((i) => i.status === "pending" && i.scheduledFor <= now);
  if (due.length === 0) return;

  schedulerBusy = true;
  console.log(`[Scheduler] Processing ${due.length} scheduled email(s)…`);

  for (const item of due) {
    // Mark as processing in queue file
    const q = readQueue();
    const idx = q.findIndex((i) => i.id === item.id);
    if (idx !== -1) { q[idx].status = "processing"; writeQueue(q); }

    try {
      await sendViaResend(item.to, item.subject, item.body);
      await postSendActions(item.leadId, item.templateId);

      // Remove from queue on success
      writeQueue(readQueue().filter((i) => i.id !== item.id));
      console.log(`[Scheduler] ✓ Sent to ${item.to}`);
    } catch (err) {
      console.error(`[Scheduler] ✗ Failed ${item.to}:`, err.message);
      const q2 = readQueue();
      const i2 = q2.findIndex((i) => i.id === item.id);
      if (i2 !== -1) { q2[i2].status = "failed"; q2[i2].error = err.message; writeQueue(q2); }
    }

    await new Promise((r) => setTimeout(r, 500));
  }

  schedulerBusy = false;
}, 60_000);

// ── Static files + SPA catch-all ─────────────────────────────────────────────
app.use(express.static(DIST));
app.get(/(.*)/, (req, res) => {
  const index = path.join(DIST, "index.html");
  if (fs.existsSync(index)) res.sendFile(index);
  else res.status(404).send("Not found");
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`OpsHelm OS server running on port ${PORT}`);
  console.log(`[Scheduler] Active — checks every 60 s (queue: ${QUEUE_FILE})`);
});
