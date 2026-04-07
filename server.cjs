const express = require("express");
const path = require("path");
const fs = require("fs");

const PORT = process.env.PORT || 5000;
// When deployed, this file lives inside dist/ so __dirname IS the dist folder.
// In local testing from the project root, fall back to ./dist.
const DIST = fs.existsSync(path.join(__dirname, "index.html"))
  ? __dirname
  : path.join(__dirname, "dist");

const app = express();
app.use(express.json());

app.post("/api/send-email", async (req, res) => {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return res.status(400).json({
      error: "RESEND_API_KEY not set. Add it to your environment variables.",
    });
  }
  try {
    const { Resend } = await import("resend");
    const resend = new Resend(apiKey);
    const fromEmail = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
    const { to, subject, body } = req.body;
    const { data, error } = await resend.emails.send({
      from: `Revenue OS <${fromEmail}>`,
      to: [to],
      subject: subject || "(No subject)",
      text: body,
    });
    if (error) {
      return res.status(400).json({ error: error.message || "Send failed" });
    }
    res.json({ id: data?.id, success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.use(express.static(DIST));

// Express 5 compatible catch-all using regex instead of '*'
app.get(/(.*)/, (req, res) => {
  const index = path.join(DIST, "index.html");
  if (fs.existsSync(index)) {
    res.sendFile(index);
  } else {
    res.status(404).send("Not found");
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Revenue OS server running on port ${PORT}`);
});
