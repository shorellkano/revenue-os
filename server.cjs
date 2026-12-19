const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { Pool } = require("pg");

const PORT = process.env.PORT || 5000;
const DIST = fs.existsSync(path.join(__dirname, "index.html"))
  ? __dirname
  : path.join(__dirname, "dist");

const app = express();
app.use(express.json());

// ── Local PostgreSQL ──────────────────────────────────────────────────────────
const pgPool = new Pool({ connectionString: process.env.DATABASE_URL });

async function initLocalTables() {
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS lead_notes (
      id SERIAL PRIMARY KEY,
      lead_id UUID NOT NULL,
      content TEXT NOT NULL,
      created_by TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      is_system_generated BOOLEAN DEFAULT FALSE
    )
  `);
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS lead_reminders (
      lead_id UUID PRIMARY KEY,
      reminder_date DATE NOT NULL,
      reminder_note TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS email_tracking (
      id SERIAL PRIMARY KEY,
      lead_id TEXT NOT NULL,
      campaign_id TEXT,
      resend_message_id TEXT NOT NULL UNIQUE,
      sent_at TIMESTAMPTZ DEFAULT NOW(),
      opened_at TIMESTAMPTZ,
      clicked_at TIMESTAMPTZ,
      bounced_at TIMESTAMPTZ,
      unsubscribed_at TIMESTAMPTZ,
      email_opened BOOLEAN DEFAULT FALSE
    )
  `);
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS team_members (
      id SERIAL PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      user_id TEXT,
      email TEXT NOT NULL,
      display_name TEXT,
      role TEXT NOT NULL DEFAULT 'operator',
      invited_by TEXT,
      invited_at TIMESTAMPTZ DEFAULT NOW(),
      joined_at TIMESTAMPTZ,
      last_active_at TIMESTAMPTZ,
      is_active BOOLEAN DEFAULT TRUE
    )
  `);
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS team_invites (
      id SERIAL PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      email TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'operator',
      token TEXT NOT NULL UNIQUE,
      invited_by TEXT,
      invited_at TIMESTAMPTZ DEFAULT NOW(),
      expires_at TIMESTAMPTZ,
      accepted_at TIMESTAMPTZ
    )
  `);
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS lead_assignments (
      id SERIAL PRIMARY KEY,
      lead_id TEXT NOT NULL UNIQUE,
      assigned_to TEXT,
      assigned_by TEXT,
      workspace_id TEXT NOT NULL,
      assigned_at TIMESTAMPTZ DEFAULT NOW(),
      handoff_note TEXT,
      handoff_dismissed BOOLEAN DEFAULT FALSE
    )
  `);
  await pgPool.query(`ALTER TABLE lead_notes ADD COLUMN IF NOT EXISTS note_type TEXT DEFAULT 'note'`).catch(() => {});
  await pgPool.query(`CREATE TABLE IF NOT EXISTS campaign_templates (
    id SERIAL PRIMARY KEY,
    workspace_id TEXT,
    name TEXT NOT NULL,
    description TEXT,
    target_platform TEXT NOT NULL DEFAULT 'instagram',
    icp_definition TEXT,
    suggested_hashtags TEXT,
    day1_template TEXT,
    day3_template TEXT,
    day7_template TEXT,
    daily_limit_suggestion INTEGER DEFAULT 50,
    is_builtin BOOLEAN DEFAULT FALSE,
    created_by TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    times_used INTEGER DEFAULT 0
  )`).catch(() => {});
  console.log("[DB] Local tables ready");
}
initLocalTables().catch((e) => console.error("[DB] Init error:", e.message));

app.get("/api/follow-up-schedules", async (req, res) => {
  try {
    const { status = "pending", before, after, limit } = req.query;
    let q = "SELECT id, lead_id, scheduled_type, TO_CHAR(scheduled_for, 'YYYY-MM-DD') as scheduled_for, status, completed_at, created_at FROM follow_up_schedules WHERE status = $1";
    const params = [status];
    if (before) { params.push(before); q += ` AND scheduled_for <= $${params.length}`; }
    if (after)  { params.push(after);  q += ` AND scheduled_for >  $${params.length}`; }
    q += " ORDER BY scheduled_for ASC";
    if (limit)  { params.push(parseInt(limit)); q += ` LIMIT $${params.length}`; }
    const { rows } = await pgPool.query(q, params);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get("/api/follow-up-schedules/lead-ids", async (req, res) => {
  try {
    const { rows } = await pgPool.query("SELECT lead_id FROM follow_up_schedules WHERE status = 'pending'");
    res.json(rows.map((r) => r.lead_id));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post("/api/follow-up-schedules", async (req, res) => {
  try {
    const rows = Array.isArray(req.body) ? req.body : [req.body];
    const inserted = [];
    for (const row of rows) {
      const { rows: r } = await pgPool.query(
        "INSERT INTO follow_up_schedules (lead_id, scheduled_type, scheduled_for, status) VALUES ($1,$2,$3,$4) RETURNING *",
        [row.lead_id, row.scheduled_type, row.scheduled_for, row.status || "pending"]
      );
      inserted.push(r[0]);
    }
    res.status(201).json(inserted);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.patch("/api/follow-up-schedules/cancel-for-lead", async (req, res) => {
  try {
    const { lead_id } = req.body;
    await pgPool.query(
      "UPDATE follow_up_schedules SET status='cancelled' WHERE lead_id=$1 AND status='pending'",
      [lead_id]
    );
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.patch("/api/follow-up-schedules/:id", async (req, res) => {
  try {
    const { status, completed_at } = req.body;
    const { rows } = await pgPool.query(
      "UPDATE follow_up_schedules SET status=$1, completed_at=$2 WHERE id=$3 RETURNING *",
      [status, completed_at || null, req.params.id]
    );
    res.json(rows[0] || null);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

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

// ── App Settings ─────────────────────────────────────────────────────────────
app.get("/api/app-settings", async (req, res) => {
  try {
    const { rows } = await pgPool.query("SELECT key, value FROM app_settings");
    const map = {};
    rows.forEach((r) => { map[r.key] = r.value; });
    res.json(map);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post("/api/app-settings", async (req, res) => {
  try {
    const entries = Object.entries(req.body);
    for (const [key, value] of entries) {
      await pgPool.query(
        "INSERT INTO app_settings (key, value, updated_at) VALUES ($1,$2,NOW()) ON CONFLICT (key) DO UPDATE SET value=$2, updated_at=NOW()",
        [key, value]
      );
    }
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Inbound DM Prompts ────────────────────────────────────────────────────────
app.get("/api/inbound-dm-prompts", async (req, res) => {
  try {
    const { campaign_id } = req.query;
    let q = "SELECT * FROM inbound_dm_prompts";
    const params = [];
    if (campaign_id) { params.push(campaign_id); q += " WHERE campaign_id = $1"; }
    q += " ORDER BY created_at DESC";
    const { rows } = await pgPool.query(q, params);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post("/api/inbound-dm-prompts", async (req, res) => {
  try {
    const { campaign_id, brand_voice, your_offer, qualification_questions, objection_handling, call_to_action, generated_prompt } = req.body;
    const { rows } = await pgPool.query(
      `INSERT INTO inbound_dm_prompts (campaign_id, brand_voice, your_offer, qualification_questions, objection_handling, call_to_action, generated_prompt)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [campaign_id, brand_voice, your_offer, qualification_questions, objection_handling, call_to_action, generated_prompt]
    );
    res.status(201).json(rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Inbound Lead Webhook ──────────────────────────────────────────────────────
app.post("/api/inbound-lead", async (req, res) => {
  try {
    const sb = await getSupabase();
    const { handle, full_name, campaign_id, brand_id, platform, notes, source_type = "inbound_ig" } = req.body;
    if (!campaign_id || !brand_id) return res.status(400).json({ error: "campaign_id and brand_id are required" });
    const { data: lead, error } = await sb.from("leads").insert({
      handle: handle || `inbound_${Date.now()}`,
      full_name: full_name || null,
      campaign_id,
      brand_id,
      platform: platform || "instagram",
      notes: notes || null,
      status: "RPLD",
      reply_received: true,
      discovery_date: new Date().toISOString().split("T")[0],
    }).select().single();
    if (error) return res.status(500).json({ error: error.message });
    await pgPool.query(
      "INSERT INTO lead_source_types (lead_id, source_type) VALUES ($1,$2) ON CONFLICT (lead_id) DO UPDATE SET source_type=$2",
      [lead.id, source_type]
    );
    res.status(201).json({ lead, source_type });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Lead source types (analytics) ────────────────────────────────────────────
app.get("/api/lead-source-types", async (req, res) => {
  try {
    const { rows } = await pgPool.query("SELECT lead_id, source_type FROM lead_source_types");
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Lead Notes (local PostgreSQL) ────────────────────────────────────────────
app.get("/api/lead-notes/:leadId", async (req, res) => {
  try {
    const { rows } = await pgPool.query(
      "SELECT * FROM lead_notes WHERE lead_id=$1 ORDER BY created_at DESC",
      [req.params.leadId]
    );
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post("/api/lead-notes", async (req, res) => {
  try {
    const { lead_id, content, created_by, is_system_generated = false } = req.body;
    const { rows } = await pgPool.query(
      "INSERT INTO lead_notes (lead_id, content, created_by, is_system_generated) VALUES ($1,$2,$3,$4) RETURNING *",
      [lead_id, content, created_by || null, is_system_generated]
    );
    res.status(201).json(rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete("/api/lead-notes/:id", async (req, res) => {
  try {
    await pgPool.query("DELETE FROM lead_notes WHERE id=$1 AND is_system_generated=FALSE", [req.params.id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Lead Reminders (local PostgreSQL) ────────────────────────────────────────
app.get("/api/lead-reminders/due", async (req, res) => {
  try {
    const today = new Date().toISOString().split("T")[0];
    const { rows } = await pgPool.query(
      "SELECT * FROM lead_reminders WHERE reminder_date <= $1 ORDER BY reminder_date ASC",
      [today]
    );
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get("/api/lead-reminders/:leadId", async (req, res) => {
  try {
    const { rows } = await pgPool.query("SELECT * FROM lead_reminders WHERE lead_id=$1", [req.params.leadId]);
    res.json(rows[0] || null);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post("/api/lead-reminders", async (req, res) => {
  try {
    const { lead_id, reminder_date, reminder_note } = req.body;
    const { rows } = await pgPool.query(
      `INSERT INTO lead_reminders (lead_id, reminder_date, reminder_note)
       VALUES ($1,$2,$3)
       ON CONFLICT (lead_id) DO UPDATE SET reminder_date=$2, reminder_note=$3, created_at=NOW()
       RETURNING *`,
      [lead_id, reminder_date, reminder_note || null]
    );
    res.status(201).json(rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete("/api/lead-reminders/:leadId", async (req, res) => {
  try {
    await pgPool.query("DELETE FROM lead_reminders WHERE lead_id=$1", [req.params.leadId]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── GET /api/email-tracking/:lead_id ─────────────────────────────────────────
app.get("/api/email-tracking/:lead_id", async (req, res) => {
  try {
    const { rows } = await pgPool.query(
      "SELECT * FROM email_tracking WHERE lead_id = $1 ORDER BY sent_at DESC LIMIT 10",
      [req.params.lead_id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/send-email-outreach ─────────────────────────────────────────────
app.post("/api/send-email-outreach", async (req, res) => {
  try {
    const { to, subject, body, plain_text, from_name, from_email, reply_to, api_key, lead_id, campaign_id, preview_text } = req.body;
    if (!api_key) return res.status(400).json({ error: "Resend API key not provided. Configure it in Settings." });
    if (!to)      return res.status(400).json({ error: "Recipient email address (to) is required." });
    if (!from_email) return res.status(400).json({ error: "Sender email address is not configured. Go to Settings to add it." });

    const fromField = from_name ? `${from_name} <${from_email}>` : from_email;

    const emailPayload = {
      from: fromField,
      to: [to],
      subject: subject || "(no subject)",
      text: plain_text || body,
      html: body.replace(/\n/g, "<br>"),
      ...(reply_to ? { reply_to } : {}),
      ...(preview_text ? { headers: { "X-Preview-Text": preview_text } } : {}),
    };

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${api_key}`,
      },
      body: JSON.stringify(emailPayload),
    });
    const resendData = await resendRes.json();
    if (!resendRes.ok) {
      const msg = resendData?.message || resendData?.name || `Resend API error ${resendRes.status}`;
      return res.status(400).json({ error: msg });
    }
    const resend_id = resendData.id || null;

    // Store tracking record if we have a lead_id and resend_id
    if (lead_id && resend_id) {
      try {
        await pgPool.query(
          "INSERT INTO email_tracking (lead_id, campaign_id, resend_message_id) VALUES ($1, $2, $3) ON CONFLICT (resend_message_id) DO NOTHING",
          [lead_id, campaign_id || null, resend_id]
        );
      } catch (_trackErr) { /* non-fatal */ }
    }

    res.json({ ok: true, resend_id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/webhooks/resend ─────────────────────────────────────────────────
app.post("/api/webhooks/resend", async (req, res) => {
  try {
    const event = req.body;
    const type  = event?.type;
    const msgId = event?.data?.email_id || event?.data?.id;

    if (!msgId) return res.json({ ok: true, skipped: "no message id" });

    const now = new Date().toISOString();

    if (type === "email.opened") {
      await pgPool.query(
        "UPDATE email_tracking SET opened_at = $1, email_opened = TRUE WHERE resend_message_id = $2",
        [now, msgId]
      );
    } else if (type === "link.clicked") {
      await pgPool.query(
        "UPDATE email_tracking SET clicked_at = $1 WHERE resend_message_id = $2",
        [now, msgId]
      );
    } else if (type === "email.bounced") {
      await pgPool.query(
        "UPDATE email_tracking SET bounced_at = $1 WHERE resend_message_id = $2",
        [now, msgId]
      );
    } else if (type === "email.complained") {
      await pgPool.query(
        "UPDATE email_tracking SET unsubscribed_at = $1 WHERE resend_message_id = $2",
        [now, msgId]
      );
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/whatsapp-test ───────────────────────────────────────────────────
app.post("/api/whatsapp-test", async (req, res) => {
  try {
    const { phone_id, token, to } = req.body;
    if (!phone_id || !token || !to) {
      return res.status(400).json({ error: "phone_id, token, and to are required" });
    }
    const waRes = await fetch(
      `https://graph.facebook.com/v18.0/${encodeURIComponent(phone_id)}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to,
          type: "text",
          text: {
            body: "Test message from OpsHelm OS - your WhatsApp Business connection is working.",
          },
        }),
      }
    );
    const waData = await waRes.json();
    if (!waRes.ok) {
      const msg = waData?.error?.message || `WhatsApp API error ${waRes.status}`;
      return res.status(400).json({ error: msg });
    }
    res.json({ ok: true, message_id: waData?.messages?.[0]?.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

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

// ── Daily digest reminder ─────────────────────────────────────────────────────
async function getAppSetting(key) {
  try {
    const { rows } = await pgPool.query("SELECT value FROM app_settings WHERE key=$1", [key]);
    return rows[0]?.value || null;
  } catch { return null; }
}

async function setAppSetting(key, value) {
  try {
    await pgPool.query(
      "INSERT INTO app_settings (key, value, updated_at) VALUES ($1,$2,NOW()) ON CONFLICT (key) DO UPDATE SET value=$2, updated_at=NOW()",
      [key, value]
    );
  } catch {}
}

async function maybeSendDailyDigest() {
  if (!process.env.RESEND_API_KEY) return;
  const notifyEmail = await getAppSetting("notify_email");
  const notifyEnabled = await getAppSetting("notify_enabled");
  if (!notifyEmail || notifyEnabled !== "true") return;

  const notifyHour = parseInt(await getAppSetting("notify_hour") || "8", 10);
  const now = new Date();
  const currentHour = now.getHours();
  if (currentHour !== notifyHour) return;

  const todayStr = now.toISOString().split("T")[0];
  const lastSent = await getAppSetting("digest_last_sent");
  if (lastSent === todayStr) return; // Already sent today

  // Fetch follow-ups due today
  const { rows: schedules } = await pgPool.query(
    "SELECT lead_id, scheduled_type FROM follow_up_schedules WHERE status='pending' AND scheduled_for <= $1",
    [todayStr]
  );
  if (schedules.length === 0) {
    await setAppSetting("digest_last_sent", todayStr);
    return; // Nothing due, skip but mark sent so we don't check again this hour
  }

  // Get lead info from Supabase
  const sb = await getSupabase();
  const leadIds = [...new Set(schedules.map((s) => s.lead_id))];
  const { data: leads } = await sb.from("leads").select("id, handle, full_name, campaign_id").in("id", leadIds);
  const leadsMap = {};
  (leads || []).forEach((l) => { leadsMap[l.id] = l; });

  // Group by type
  const day3 = schedules.filter((s) => s.scheduled_type === "day3");
  const day7 = schedules.filter((s) => s.scheduled_type === "day7");

  const formatList = (items) =>
    items.map((s) => {
      const l = leadsMap[s.lead_id];
      return `  - ${l ? (l.full_name || `@${l.handle}`) : s.lead_id}${l?.handle && l?.full_name ? ` (@${l.handle})` : ""}`;
    }).join("\n");

  const lines = [
    `OpsHelm OS - Daily Follow-Up Reminder`,
    `Date: ${now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`,
    "",
    `You have ${schedules.length} follow-up${schedules.length !== 1 ? "s" : ""} due today.`,
    "",
  ];

  if (day3.length > 0) {
    lines.push(`DAY 3 FOLLOW-UPS (${day3.length})`);
    lines.push(formatList(day3));
    lines.push("");
  }
  if (day7.length > 0) {
    lines.push(`DAY 7 FOLLOW-UPS (${day7.length})`);
    lines.push(formatList(day7));
    lines.push("");
  }

  lines.push("Log in to OpsHelm OS to copy and send each message.");
  lines.push(`${process.env.VITE_APP_URL || "https://revenue-os-oyinlagoke.replit.app"}/followups`);

  try {
    await sendViaResend(notifyEmail, `OpsHelm: ${schedules.length} follow-up${schedules.length !== 1 ? "s" : ""} due today`, lines.join("\n"));
    await setAppSetting("digest_last_sent", todayStr);
    console.log(`[Digest] Sent daily reminder to ${notifyEmail} (${schedules.length} follow-ups)`);
  } catch (err) {
    console.error("[Digest] Failed to send:", err.message);
  }
}

// ── Background scheduler — checks every 60 s ─────────────────────────────────
let schedulerBusy = false;
setInterval(async () => {
  if (!process.env.RESEND_API_KEY) return;
  if (schedulerBusy) return;

  // Daily digest check (runs every minute, self-throttles internally)
  maybeSendDailyDigest().catch((e) => console.error("[Digest]", e.message));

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

// ── POST /api/scrape-website  (extract brand text from a URL) ────────────────
app.post("/api/scrape-website", async (req, res) => {
  const { url } = req.body || {};
  if (!url || typeof url !== "string") return res.status(400).json({ error: "url required" });

  // Normalise URL
  let target = url.trim();
  if (!/^https?:\/\//i.test(target)) target = "https://" + target;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);

    const response = await fetch(target, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; OpshelmBot/1.0; +https://opshelmos.com)",
        "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
      },
      redirect: "follow",
    });
    clearTimeout(timeout);

    if (!response.ok) return res.status(502).json({ error: `Site returned ${response.status}` });

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) return res.status(422).json({ error: "URL does not return an HTML page" });

    const html = await response.text();

    // ── Extract signals ──────────────────────────────────────────────────────
    const clean = (s) => s ? s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
    const findMeta  = (name) => {
      const m = html.match(new RegExp(`<meta[^>]+name=["']${name}["'][^>]+content=["']([^"']+)["']`, "i"))
                || html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+name=["']${name}["']`, "i"));
      return m ? clean(m[1]) : "";
    };
    const findOG = (prop) => {
      const m = html.match(new RegExp(`<meta[^>]+property=["']og:${prop}["'][^>]+content=["']([^"']+)["']`, "i"))
               || html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:${prop}["']`, "i"));
      return m ? clean(m[1]) : "";
    };

    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? clean(titleMatch[1]) : "";

    const description = findMeta("description") || findOG("description") || "";
    const keywords    = findMeta("keywords") || "";
    const ogTitle     = findOG("title") || "";

    // Pull all headings h1–h3
    const headingMatches = [...html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)];
    const headings = headingMatches.map((m) => clean(m[1])).filter(Boolean).slice(0, 15);

    // Pull first 10 paragraphs of meaningful text
    const paraMatches = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)];
    const paras = paraMatches
      .map((m) => clean(m[1]))
      .filter((p) => p.length > 40)
      .slice(0, 10);

    res.json({
      title,
      description,
      keywords,
      ogTitle,
      headings,
      paras,
      // Composite text for ICP engine
      fullText: [title, ogTitle, description, keywords, ...headings, ...paras].join(" "),
    });
  } catch (err) {
    if (err.name === "AbortError") return res.status(504).json({ error: "Request timed out. The site took too long to respond." });
    console.error("[scrape-website]", err.message);
    res.status(500).json({ error: err.message || "Could not fetch website" });
  }
});

// ── Team Members ─────────────────────────────────────────────────────────────
app.get("/api/team-members", async (req, res) => {
  try {
    const { workspace_id } = req.query;
    if (!workspace_id) return res.status(400).json({ error: "workspace_id required" });
    const { rows } = await pgPool.query(
      "SELECT * FROM team_members WHERE workspace_id = $1 ORDER BY invited_at ASC",
      [workspace_id]
    );
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get("/api/team-members/me", async (req, res) => {
  try {
    const { user_id, workspace_id } = req.query;
    if (!user_id) return res.status(400).json({ error: "user_id required" });
    let row = null;
    if (workspace_id) {
      const { rows } = await pgPool.query(
        "SELECT * FROM team_members WHERE user_id = $1 AND workspace_id = $2 AND is_active = TRUE LIMIT 1",
        [user_id, workspace_id]
      );
      row = rows[0] || null;
    }
    if (!row) {
      const { rows } = await pgPool.query(
        "SELECT * FROM team_members WHERE user_id = $1 AND is_active = TRUE ORDER BY joined_at ASC LIMIT 1",
        [user_id]
      );
      row = rows[0] || null;
    }
    res.json(row || null);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post("/api/team-members/invite", async (req, res) => {
  try {
    const { workspace_id, email, role, invited_by, invited_by_name, app_url } = req.body;
    if (!workspace_id || !email || !role) return res.status(400).json({ error: "workspace_id, email, role required" });
    const existing = await pgPool.query(
      "SELECT id FROM team_members WHERE workspace_id = $1 AND email = $2 AND is_active = TRUE",
      [workspace_id, email]
    );
    if (existing.rows.length > 0) return res.status(409).json({ error: "Member already in this workspace" });
    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await pgPool.query(
      "INSERT INTO team_invites (workspace_id, email, role, token, invited_by, expires_at) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (token) DO NOTHING",
      [workspace_id, email, role, token, invited_by || null, expiresAt]
    );
    const joinUrl = `${app_url || "https://opshelm.replit.app"}/join?token=${token}`;
    const roleLabel = { admin: "Admin", growth_manager: "Growth Manager", operator: "Outreach Operator", va: "Virtual Assistant", observer: "Observer" }[role] || role;
    const apiKey = process.env.RESEND_API_KEY;
    if (apiKey) {
      try {
        const { Resend } = require("resend");
        const resend = new Resend(apiKey);
        await resend.emails.send({
          from: "OpsHelm OS <onboarding@resend.dev>",
          to: [email],
          subject: `You have been invited to join OpsHelm OS`,
          text: `${invited_by_name || "Your team"} has invited you to join OpsHelm OS as ${roleLabel}.\n\nClick the link below to accept:\n${joinUrl}\n\nThis link expires in 7 days.`,
          html: `<p>${invited_by_name || "Your team"} has invited you to join <strong>OpsHelm OS</strong> as <strong>${roleLabel}</strong>.</p><p><a href="${joinUrl}" style="background:#3ab4d4;color:white;padding:10px 20px;border-radius:6px;text-decoration:none;display:inline-block;margin:12px 0">Accept Invitation</a></p><p style="font-size:12px;color:#666">This link expires in 7 days. If you did not expect this email, ignore it.</p>`,
        });
      } catch (e) { console.warn("[invite-email]", e.message); }
    }
    res.json({ token, joinUrl });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get("/api/team-invites/verify", async (req, res) => {
  try {
    const { token } = req.query;
    if (!token) return res.status(400).json({ error: "token required" });
    const { rows } = await pgPool.query(
      "SELECT workspace_id, email, role FROM team_invites WHERE token=$1 AND accepted_at IS NULL AND expires_at > NOW()",
      [token]
    );
    if (!rows.length) return res.status(400).json({ error: "Invalid or expired invite link" });
    res.json(rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post("/api/team-members/join", async (req, res) => {
  try {
    const { token, user_id, email, display_name } = req.body;
    if (!token || !user_id) return res.status(400).json({ error: "token and user_id required" });
    const { rows: invRows } = await pgPool.query(
      "SELECT * FROM team_invites WHERE token = $1 AND accepted_at IS NULL AND expires_at > NOW()",
      [token]
    );
    if (!invRows.length) return res.status(400).json({ error: "Invalid or expired invite link" });
    const inv = invRows[0];
    await pgPool.query("UPDATE team_invites SET accepted_at = NOW() WHERE id = $1", [inv.id]);
    const existing = await pgPool.query(
      "SELECT id FROM team_members WHERE workspace_id = $1 AND user_id = $2",
      [inv.workspace_id, user_id]
    );
    if (existing.rows.length) {
      await pgPool.query(
        "UPDATE team_members SET is_active=TRUE, role=$1, joined_at=NOW() WHERE workspace_id=$2 AND user_id=$3",
        [inv.role, inv.workspace_id, user_id]
      );
    } else {
      await pgPool.query(
        "INSERT INTO team_members (workspace_id, user_id, email, display_name, role, invited_by, joined_at) VALUES ($1,$2,$3,$4,$5,$6,NOW())",
        [inv.workspace_id, user_id, email || inv.email, display_name || null, inv.role, inv.invited_by || null]
      );
    }
    res.json({ workspace_id: inv.workspace_id, role: inv.role });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.patch("/api/team-members/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { role, display_name } = req.body;
    const sets = []; const params = [];
    if (role) { params.push(role); sets.push(`role=$${params.length}`); }
    if (display_name) { params.push(display_name); sets.push(`display_name=$${params.length}`); }
    if (!sets.length) return res.status(400).json({ error: "Nothing to update" });
    params.push(id);
    await pgPool.query(`UPDATE team_members SET ${sets.join(",")} WHERE id=$${params.length}`, params);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.patch("/api/team-members/:id/last-active", async (req, res) => {
  try {
    await pgPool.query("UPDATE team_members SET last_active_at=NOW() WHERE id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete("/api/team-members/:id", async (req, res) => {
  try {
    await pgPool.query("UPDATE team_members SET is_active=FALSE WHERE id=$1", [req.params.id]);
    await pgPool.query("UPDATE lead_assignments SET assigned_to=NULL WHERE assigned_to=(SELECT user_id FROM team_members WHERE id=$1)", [req.params.id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Lead Assignments ──────────────────────────────────────────────────────────
app.get("/api/lead-assignments", async (req, res) => {
  try {
    const { lead_id, assigned_to, workspace_id } = req.query;
    if (lead_id) {
      const { rows } = await pgPool.query("SELECT * FROM lead_assignments WHERE lead_id=$1 LIMIT 1", [lead_id]);
      return res.json(rows[0] || null);
    }
    if (assigned_to) {
      const { rows } = await pgPool.query("SELECT lead_id FROM lead_assignments WHERE assigned_to=$1", [assigned_to]);
      return res.json(rows.map((r) => r.lead_id));
    }
    if (workspace_id) {
      const { rows } = await pgPool.query("SELECT * FROM lead_assignments WHERE workspace_id=$1 ORDER BY assigned_at DESC", [workspace_id]);
      return res.json(rows);
    }
    res.status(400).json({ error: "lead_id, assigned_to, or workspace_id required" });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post("/api/lead-assignments", async (req, res) => {
  try {
    const { lead_id, assigned_to, assigned_by, workspace_id, handoff_note } = req.body;
    if (!lead_id || !workspace_id) return res.status(400).json({ error: "lead_id and workspace_id required" });
    const { rows } = await pgPool.query(
      `INSERT INTO lead_assignments (lead_id, assigned_to, assigned_by, workspace_id, handoff_note, handoff_dismissed)
       VALUES ($1,$2,$3,$4,$5,FALSE)
       ON CONFLICT (lead_id) DO UPDATE SET assigned_to=$2, assigned_by=$3, assigned_at=NOW(), handoff_note=$5, handoff_dismissed=FALSE
       RETURNING *`,
      [lead_id, assigned_to || null, assigned_by || null, workspace_id, handoff_note || null]
    );
    if (handoff_note && assigned_to) {
      await pgPool.query(
        "INSERT INTO lead_notes (lead_id, content, created_by, note_type) VALUES ($1,$2,$3,'handoff')",
        [lead_id, handoff_note, assigned_by || null]
      );
    }
    res.json(rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post("/api/bulk-assign", async (req, res) => {
  try {
    const { lead_ids, assigned_to, assigned_by, workspace_id } = req.body;
    if (!Array.isArray(lead_ids) || !workspace_id) return res.status(400).json({ error: "lead_ids array and workspace_id required" });
    for (const lead_id of lead_ids) {
      await pgPool.query(
        `INSERT INTO lead_assignments (lead_id, assigned_to, assigned_by, workspace_id, handoff_dismissed)
         VALUES ($1,$2,$3,$4,FALSE)
         ON CONFLICT (lead_id) DO UPDATE SET assigned_to=$2, assigned_by=$3, assigned_at=NOW(), handoff_dismissed=FALSE`,
        [lead_id, assigned_to || null, assigned_by || null, workspace_id]
      );
    }
    res.json({ assigned: lead_ids.length });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.patch("/api/lead-assignments/dismiss-handoff", async (req, res) => {
  try {
    const { lead_id } = req.body;
    if (!lead_id) return res.status(400).json({ error: "lead_id required" });
    await pgPool.query("UPDATE lead_assignments SET handoff_dismissed=TRUE WHERE lead_id=$1", [lead_id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Campaign Templates ────────────────────────────────────────────────────────
app.get("/api/campaign-templates", async (req, res) => {
  try {
    const { workspace_id } = req.query;
    const { rows } = await pgPool.query(
      "SELECT * FROM campaign_templates WHERE workspace_id=$1 OR workspace_id IS NULL ORDER BY is_builtin DESC, times_used DESC, created_at ASC",
      [workspace_id || ""]
    );
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post("/api/campaign-templates", async (req, res) => {
  try {
    const { workspace_id, name, description, target_platform, icp_definition, suggested_hashtags, day1_template, day3_template, day7_template, daily_limit_suggestion, created_by } = req.body;
    if (!name || !target_platform) return res.status(400).json({ error: "name and target_platform required" });
    const { rows } = await pgPool.query(
      `INSERT INTO campaign_templates (workspace_id, name, description, target_platform, icp_definition, suggested_hashtags, day1_template, day3_template, day7_template, daily_limit_suggestion, is_builtin, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,FALSE,$11) RETURNING *`,
      [workspace_id || null, name, description || null, target_platform, icp_definition || null, suggested_hashtags || null, day1_template || null, day3_template || null, day7_template || null, daily_limit_suggestion || 50, created_by || null]
    );
    res.status(201).json(rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.patch("/api/campaign-templates/:id/use", async (req, res) => {
  try {
    await pgPool.query("UPDATE campaign_templates SET times_used=times_used+1 WHERE id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete("/api/campaign-templates/:id", async (req, res) => {
  try {
    await pgPool.query("DELETE FROM campaign_templates WHERE id=$1 AND is_builtin=FALSE", [req.params.id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Paystack Payment Routes ───────────────────────────────────────────────────
const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET_KEY || "";

// Initialize a Paystack transaction (returns authorization_url)
app.post("/api/paystack/initialize", async (req, res) => {
  try {
    const { email, plan } = req.body || {};
    const prices = { Growth: 1500000, Scale: 3500000 };
    const amount_kobo = prices[plan];
    if (!email || !amount_kobo) return res.status(400).json({ error: "Valid email and paid plan required" });
    if (!PAYSTACK_SECRET) return res.status(503).json({ error: "Payment service not configured" });

    const response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        amount: amount_kobo,
        currency: "NGN",
        callback_url: `${process.env.PUBLIC_APP_URL || "https://" + req.get("host")}/payment-success`,
        metadata: { plan, custom_fields: [{ display_name: "Plan", variable_name: "plan", value: plan }] },
      }),
    });
    const data = await response.json();
    if (!data.status) return res.status(400).json({ error: data.message || "Paystack initialization failed" });
    res.json({ authorization_url: data.data.authorization_url, reference: data.data.reference });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Verify a Paystack transaction by reference
app.get("/api/paystack/verify/:reference", async (req, res) => {
  try {
    const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(req.params.reference)}`, {
      headers: { Authorization: `Bearer ${PAYSTACK_SECRET}` },
    });
    const data = await response.json();
    if (!data.status) return res.status(400).json({ error: data.message });
    res.json({ status: data.data.status, amount: data.data.amount, email: data.data.customer.email, plan: data.data.metadata?.plan });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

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
