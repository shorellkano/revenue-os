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

        const url = (req.url as string).replace(/\?.*$/, "");
        res.setHeader("Content-Type", "application/json");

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
