import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "fs";
import type { ViteDevServer } from "vite";

function copyServerPlugin() {
  return {
    name: "copy-server",
    apply: "build" as const,
    closeBundle() {
      fs.copyFileSync(
        path.resolve(__dirname, "server.cjs"),
        path.resolve(__dirname, "dist/index.cjs")
      );
    },
  };
}

let _pgPool: any = null;
let _pgInited = false;
async function getPool() {
  if (_pgPool) return _pgPool;
  const { Pool } = await import("pg");
  _pgPool = new Pool({ connectionString: process.env.DATABASE_URL });
  return _pgPool;
}
async function getPoolInited() {
  const pool = await getPool();
  if (_pgInited) return pool;
  _pgInited = true;
  await pool.query(`CREATE TABLE IF NOT EXISTS email_tracking (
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
  )`).catch(() => {});
  return pool;
}

function apiPlugin() {
  return {
    name: "api-server",
    apply: "serve" as const,
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req: any, res: any, next: any) => {
        if (!req.url?.startsWith("/api/")) return next();

        const bodyStr: string = await new Promise((resolve) => {
          let data = "";
          req.on("data", (chunk: Buffer) => { data += chunk.toString(); });
          req.on("end", () => resolve(data));
        });

        let body: any = {};
        try { body = JSON.parse(bodyStr || "{}"); } catch {}

        const fullUrl = req.url as string;
        const url = fullUrl.replace(/\?.*$/, "");
        const qs = new URLSearchParams(fullUrl.includes("?") ? fullUrl.split("?")[1] : "");
        res.setHeader("Content-Type", "application/json");

        // ── Follow-up schedules (local PostgreSQL) ────────────────────────────
        if (url === "/api/follow-up-schedules" && req.method === "GET") {
          try {
            const pool = await getPool();
            const status = qs.get("status") || "pending";
            const before = qs.get("before");  // scheduled_for <= before
            const after  = qs.get("after");   // scheduled_for >  after
            let q = "SELECT id, lead_id, scheduled_type, TO_CHAR(scheduled_for, 'YYYY-MM-DD') as scheduled_for, status, completed_at, created_at FROM follow_up_schedules WHERE status = $1";
            const params: any[] = [status];
            if (before) { params.push(before); q += ` AND scheduled_for <= $${params.length}`; }
            if (after)  { params.push(after);  q += ` AND scheduled_for >  $${params.length}`; }
            q += " ORDER BY scheduled_for ASC";
            if (qs.get("limit")) { params.push(parseInt(qs.get("limit")!)); q += ` LIMIT $${params.length}`; }
            const { rows } = await pool.query(q, params);
            res.end(JSON.stringify(rows));
          } catch (err: any) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }

        if (url === "/api/follow-up-schedules/lead-ids" && req.method === "GET") {
          try {
            const pool = await getPool();
            const { rows } = await pool.query("SELECT lead_id FROM follow_up_schedules WHERE status = 'pending'");
            res.end(JSON.stringify(rows.map((r: any) => r.lead_id)));
          } catch (err: any) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }

        if (url === "/api/follow-up-schedules" && req.method === "POST") {
          try {
            const pool = await getPool();
            const rows = Array.isArray(body) ? body : [body];
            const inserted: any[] = [];
            for (const row of rows) {
              const { rows: r } = await pool.query(
                "INSERT INTO follow_up_schedules (lead_id, scheduled_type, scheduled_for, status) VALUES ($1,$2,$3,$4) RETURNING *",
                [row.lead_id, row.scheduled_type, row.scheduled_for, row.status || "pending"]
              );
              inserted.push(r[0]);
            }
            res.statusCode = 201;
            res.end(JSON.stringify(inserted));
          } catch (err: any) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }

        // PATCH /api/follow-up-schedules/cancel-for-lead  (cancel all pending for a lead)
        if (url === "/api/follow-up-schedules/cancel-for-lead" && req.method === "PATCH") {
          try {
            const pool = await getPool();
            const { lead_id } = body;
            await pool.query(
              "UPDATE follow_up_schedules SET status='cancelled' WHERE lead_id=$1 AND status='pending'",
              [lead_id]
            );
            res.end(JSON.stringify({ ok: true }));
          } catch (err: any) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }

        // PATCH /api/follow-up-schedules/:id
        const patchMatch = url.match(/^\/api\/follow-up-schedules\/([^/]+)$/);
        if (patchMatch && req.method === "PATCH") {
          try {
            const pool = await getPool();
            const id = patchMatch[1];
            const { status, completed_at } = body;
            const { rows } = await pool.query(
              "UPDATE follow_up_schedules SET status=$1, completed_at=$2 WHERE id=$3 RETURNING *",
              [status, completed_at || null, id]
            );
            res.end(JSON.stringify(rows[0] || null));
          } catch (err: any) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }

        // ── App Settings (local PostgreSQL) ─────────────────────────────────
        if (url === "/api/app-settings" && req.method === "GET") {
          try {
            const pool = await getPool();
            const { rows } = await pool.query("SELECT key, value FROM app_settings");
            const map: Record<string, string> = {};
            rows.forEach((r: any) => { map[r.key] = r.value; });
            res.end(JSON.stringify(map));
          } catch (err: any) {
            res.statusCode = 500; res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }

        if (url === "/api/app-settings" && req.method === "POST") {
          try {
            const pool = await getPool();
            const entries = Object.entries(body as Record<string, string>);
            for (const [key, value] of entries) {
              await pool.query(
                "INSERT INTO app_settings (key, value, updated_at) VALUES ($1,$2,NOW()) ON CONFLICT (key) DO UPDATE SET value=$2, updated_at=NOW()",
                [key, value]
              );
            }
            res.end(JSON.stringify({ ok: true }));
          } catch (err: any) {
            res.statusCode = 500; res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }

        // ── Inbound DM Prompts (local PostgreSQL) ────────────────────────────
        if (url === "/api/inbound-dm-prompts" && req.method === "GET") {
          try {
            const pool = await getPool();
            const campaign_id = qs.get("campaign_id");
            let q = "SELECT * FROM inbound_dm_prompts";
            const params: any[] = [];
            if (campaign_id) { params.push(campaign_id); q += ` WHERE campaign_id = $1`; }
            q += " ORDER BY created_at DESC";
            const { rows } = await pool.query(q, params);
            res.end(JSON.stringify(rows));
          } catch (err: any) {
            res.statusCode = 500; res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }

        if (url === "/api/inbound-dm-prompts" && req.method === "POST") {
          try {
            const pool = await getPool();
            const { campaign_id, brand_voice, your_offer, qualification_questions, objection_handling, call_to_action, generated_prompt } = body;
            const { rows } = await pool.query(
              `INSERT INTO inbound_dm_prompts (campaign_id, brand_voice, your_offer, qualification_questions, objection_handling, call_to_action, generated_prompt)
               VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
              [campaign_id, brand_voice, your_offer, qualification_questions, objection_handling, call_to_action, generated_prompt]
            );
            res.statusCode = 201; res.end(JSON.stringify(rows[0]));
          } catch (err: any) {
            res.statusCode = 500; res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }

        // ── Inbound Lead Webhook ─────────────────────────────────────────────
        if (url === "/api/inbound-lead" && req.method === "POST") {
          try {
            const { createClient } = await import("@supabase/supabase-js");
            const sb = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_PUBLISHABLE_KEY!);
            const { handle, full_name, campaign_id, brand_id, platform, notes, email, source_type = "inbound_ig" } = body;
            if (!campaign_id || !brand_id) {
              res.statusCode = 400; res.end(JSON.stringify({ error: "campaign_id and brand_id are required" })); return;
            }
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
            if (error) { res.statusCode = 500; res.end(JSON.stringify({ error: error.message })); return; }
            const pool = await getPool();
            await pool.query(
              "INSERT INTO lead_source_types (lead_id, source_type) VALUES ($1,$2) ON CONFLICT (lead_id) DO UPDATE SET source_type=$2",
              [lead.id, source_type]
            );
            res.statusCode = 201; res.end(JSON.stringify({ lead, source_type }));
          } catch (err: any) {
            res.statusCode = 500; res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }

        // ── Lead source types (for analytics) ───────────────────────────────
        if (url === "/api/lead-source-types" && req.method === "GET") {
          try {
            const pool = await getPool();
            const { rows } = await pool.query("SELECT lead_id, source_type FROM lead_source_types");
            res.end(JSON.stringify(rows));
          } catch (err: any) {
            res.statusCode = 500; res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }

        // ── Lead Notes ────────────────────────────────────────────────────────
        const leadNotesGetMatch = url.match(/^\/api\/lead-notes\/([^/]+)$/);
        if (leadNotesGetMatch && req.method === "GET") {
          try {
            const pool = await getPool();
            const { rows } = await pool.query(
              "SELECT * FROM lead_notes WHERE lead_id=$1 ORDER BY created_at DESC",
              [leadNotesGetMatch[1]]
            );
            res.end(JSON.stringify(rows));
          } catch (err: any) { res.statusCode = 500; res.end(JSON.stringify({ error: err.message })); }
          return;
        }
        if (url === "/api/lead-notes" && req.method === "POST") {
          try {
            const pool = await getPool();
            const { lead_id, content, created_by, is_system_generated = false } = body;
            const { rows } = await pool.query(
              "INSERT INTO lead_notes (lead_id, content, created_by, is_system_generated) VALUES ($1,$2,$3,$4) RETURNING *",
              [lead_id, content, created_by || null, is_system_generated]
            );
            res.statusCode = 201; res.end(JSON.stringify(rows[0]));
          } catch (err: any) { res.statusCode = 500; res.end(JSON.stringify({ error: err.message })); }
          return;
        }
        const leadNotesDeleteMatch = url.match(/^\/api\/lead-notes\/([^/]+)$/);
        if (leadNotesDeleteMatch && req.method === "DELETE") {
          try {
            const pool = await getPool();
            await pool.query("DELETE FROM lead_notes WHERE id=$1 AND is_system_generated=FALSE", [leadNotesDeleteMatch[1]]);
            res.end(JSON.stringify({ ok: true }));
          } catch (err: any) { res.statusCode = 500; res.end(JSON.stringify({ error: err.message })); }
          return;
        }

        // ── Lead Reminders ────────────────────────────────────────────────────
        if (url === "/api/lead-reminders/due" && req.method === "GET") {
          try {
            const pool = await getPool();
            const today = new Date().toISOString().split("T")[0];
            const { rows } = await pool.query(
              "SELECT * FROM lead_reminders WHERE reminder_date <= $1 ORDER BY reminder_date ASC",
              [today]
            );
            res.end(JSON.stringify(rows));
          } catch (err: any) { res.statusCode = 500; res.end(JSON.stringify({ error: err.message })); }
          return;
        }
        const leadReminderByIdMatch = url.match(/^\/api\/lead-reminders\/([^/]+)$/);
        if (leadReminderByIdMatch && req.method === "GET") {
          try {
            const pool = await getPool();
            const { rows } = await pool.query("SELECT * FROM lead_reminders WHERE lead_id=$1", [leadReminderByIdMatch[1]]);
            res.end(JSON.stringify(rows[0] || null));
          } catch (err: any) { res.statusCode = 500; res.end(JSON.stringify({ error: err.message })); }
          return;
        }
        if (url === "/api/lead-reminders" && req.method === "POST") {
          try {
            const pool = await getPool();
            const { lead_id, reminder_date, reminder_note } = body;
            const { rows } = await pool.query(
              `INSERT INTO lead_reminders (lead_id, reminder_date, reminder_note)
               VALUES ($1,$2,$3)
               ON CONFLICT (lead_id) DO UPDATE SET reminder_date=$2, reminder_note=$3, created_at=NOW()
               RETURNING *`,
              [lead_id, reminder_date, reminder_note || null]
            );
            res.statusCode = 201; res.end(JSON.stringify(rows[0]));
          } catch (err: any) { res.statusCode = 500; res.end(JSON.stringify({ error: err.message })); }
          return;
        }
        if (leadReminderByIdMatch && req.method === "DELETE") {
          try {
            const pool = await getPool();
            await pool.query("DELETE FROM lead_reminders WHERE lead_id=$1", [leadReminderByIdMatch[1]]);
            res.end(JSON.stringify({ ok: true }));
          } catch (err: any) { res.statusCode = 500; res.end(JSON.stringify({ error: err.message })); }
          return;
        }

        // ── GET /api/email-tracking/:lead_id ─────────────────────────────────
        const emailTrackMatch = url.match(/^\/api\/email-tracking\/(.+)$/);
        if (emailTrackMatch && req.method === "GET") {
          try {
            const pool = await getPoolInited();
            const { rows } = await pool.query(
              "SELECT * FROM email_tracking WHERE lead_id = $1 ORDER BY sent_at DESC LIMIT 10",
              [emailTrackMatch[1]]
            );
            res.end(JSON.stringify(rows));
          } catch (err: any) { res.statusCode = 500; res.end(JSON.stringify({ error: err.message })); }
          return;
        }

        // ── POST /api/send-email-outreach ─────────────────────────────────────
        if (url === "/api/send-email-outreach" && req.method === "POST") {
          try {
            const { to, subject, body: emailBody, plain_text, from_name, from_email, reply_to, api_key, lead_id, campaign_id, preview_text } = body;
            if (!api_key)    { res.statusCode = 400; res.end(JSON.stringify({ error: "Resend API key not provided. Configure it in Settings." })); return; }
            if (!to)         { res.statusCode = 400; res.end(JSON.stringify({ error: "Recipient email address (to) is required." })); return; }
            if (!from_email) { res.statusCode = 400; res.end(JSON.stringify({ error: "Sender email address not configured. Go to Settings to add it." })); return; }

            const fromField = from_name ? `${from_name} <${from_email}>` : from_email;
            const emailPayload: any = {
              from: fromField,
              to: [to],
              subject: subject || "(no subject)",
              text: plain_text || emailBody,
              html: (emailBody || "").replace(/\n/g, "<br>"),
              ...(reply_to ? { reply_to } : {}),
            };
            const resendRes = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${api_key}` },
              body: JSON.stringify(emailPayload),
            });
            const resendData = await resendRes.json() as any;
            if (!resendRes.ok) {
              const msg = resendData?.message || resendData?.name || `Resend API error ${resendRes.status}`;
              res.statusCode = 400; res.end(JSON.stringify({ error: msg })); return;
            }
            const resend_id = resendData.id || null;
            if (lead_id && resend_id) {
              const pool = await getPoolInited();
              await pool.query(
                "INSERT INTO email_tracking (lead_id, campaign_id, resend_message_id) VALUES ($1,$2,$3) ON CONFLICT (resend_message_id) DO NOTHING",
                [lead_id, campaign_id || null, resend_id]
              ).catch(() => {});
            }
            res.end(JSON.stringify({ ok: true, resend_id }));
          } catch (err: any) { res.statusCode = 500; res.end(JSON.stringify({ error: err.message })); }
          return;
        }

        // ── POST /api/webhooks/resend ─────────────────────────────────────────
        if (url === "/api/webhooks/resend" && req.method === "POST") {
          try {
            const type  = body?.type;
            const msgId = body?.data?.email_id || body?.data?.id;
            if (msgId) {
              const pool = await getPoolInited();
              const now = new Date().toISOString();
              if (type === "email.opened")    await pool.query("UPDATE email_tracking SET opened_at=$1, email_opened=TRUE WHERE resend_message_id=$2", [now, msgId]).catch(() => {});
              else if (type === "link.clicked")   await pool.query("UPDATE email_tracking SET clicked_at=$1 WHERE resend_message_id=$2", [now, msgId]).catch(() => {});
              else if (type === "email.bounced")  await pool.query("UPDATE email_tracking SET bounced_at=$1 WHERE resend_message_id=$2", [now, msgId]).catch(() => {});
              else if (type === "email.complained") await pool.query("UPDATE email_tracking SET unsubscribed_at=$1 WHERE resend_message_id=$2", [now, msgId]).catch(() => {});
            }
            res.end(JSON.stringify({ ok: true }));
          } catch (err: any) { res.statusCode = 500; res.end(JSON.stringify({ error: err.message })); }
          return;
        }

        // ── WhatsApp test message ────────────────────────────────────────────
        if (url === "/api/whatsapp-test" && req.method === "POST") {
          try {
            const { phone_id, token, to } = body;
            if (!phone_id || !token || !to) throw new Error("phone_id, token, and to are required");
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
            const waData = await waRes.json() as any;
            if (!waRes.ok) {
              const msg = waData?.error?.message || `WhatsApp API error ${waRes.status}`;
              throw new Error(msg);
            }
            res.end(JSON.stringify({ ok: true, message_id: waData?.messages?.[0]?.id }));
          } catch (err: any) {
            res.statusCode = 400; res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }

        // ── Email send ────────────────────────────────────────────────────────
        if (url === "/api/send-email" && req.method === "POST") {
          const apiKey = process.env.RESEND_API_KEY;
          if (!apiKey) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: "RESEND_API_KEY not set. Add it to your environment variables." }));
            return;
          }
          try {
            const { Resend } = await import("resend");
            const resend = new Resend(apiKey);
            const fromEmail = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
            const { data: result, error } = await resend.emails.send({
              from: `Revenue OS <${fromEmail}>`,
              to: [body.to],
              subject: body.subject || "(No subject)",
              text: body.body,
            });
            if (error) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: (error as any).message || "Send failed" }));
            } else {
              res.statusCode = 200;
              res.end(JSON.stringify({ id: result?.id, success: true }));
            }
          } catch (err: any) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message }));
          }
        } else {
          res.statusCode = 404;
          res.end(JSON.stringify({ error: "Not found" }));
        }
      });
    },
  };
}

export default defineConfig({
  server: {
    host: "0.0.0.0",
    port: 5000,
    allowedHosts: true,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), copyServerPlugin(), apiPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@tanstack/react-query",
      "@tanstack/query-core",
    ],
  },
});
