import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle, Crosshair, ArrowRight, Loader2 } from "lucide-react";

export default function PaymentSuccess() {
  const [params] = useSearchParams();
  const reference = params.get("reference") || params.get("trxref");
  const [status, setStatus] = useState<"loading" | "success" | "failed">("loading");
  const [plan, setPlan] = useState("");

  useEffect(() => {
    if (!reference) { setStatus("failed"); return; }
    fetch(`/api/paystack/verify/${reference}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.status === "success") {
          setPlan(d.plan || "");
          setStatus("success");
        } else {
          setStatus("failed");
        }
      })
      .catch(() => setStatus("failed"));
  }, [reference]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-white" style={{ background: "#0d1520" }}>
      {status === "loading" && (
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 animate-spin" style={{ color: "#3ab4d4" }} />
          <p style={{ color: "rgba(255,255,255,0.5)" }}>Confirming your payment...</p>
        </div>
      )}

      {status === "success" && (
        <div className="text-center max-w-md">
          <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-8" style={{ background: "rgba(58,180,212,0.15)" }}>
            <CheckCircle className="w-10 h-10" style={{ color: "#3ab4d4" }} />
          </div>
          <h1 className="text-3xl font-bold mb-3">Payment confirmed.</h1>
          {plan && <p className="text-base mb-2" style={{ color: "rgba(255,255,255,0.6)" }}>{plan} payment verified.</p>}
          <p className="text-sm mb-10" style={{ color: "rgba(255,255,255,0.4)" }}>
            Your account is ready. Sign in to start growing.
          </p>
          <Link
            to="/auth"
            className="inline-flex items-center gap-2 font-semibold px-8 py-3.5 rounded-lg"
            style={{ background: "#3ab4d4", color: "#fff" }}
            data-testid="link-payment-go-to-app"
          >
            Go to Dashboard <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      )}

      {status === "failed" && (
        <div className="text-center max-w-md">
          <h1 className="text-3xl font-bold mb-3">Payment not confirmed.</h1>
          <p className="text-sm mb-10" style={{ color: "rgba(255,255,255,0.5)" }}>
            If you were charged, please contact us at hello@opshelmos.com with your reference: <code className="text-xs">{reference}</code>
          </p>
          <div className="flex gap-3 justify-center">
            <Link to="/" className="text-sm underline" style={{ color: "#3ab4d4" }}>Back to home</Link>
            <a href="mailto:hello@opshelmos.com" className="text-sm underline" style={{ color: "rgba(255,255,255,0.5)" }}>Contact support</a>
          </div>
        </div>
      )}

      <Link to="/" className="mt-16 flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl shrink-0" style={{ background: "hsl(195 68% 45%)" }}>
          <Crosshair className="h-4 w-4 text-white" strokeWidth={1.5} />
        </div>
        <span className="text-sm font-bold">
          <span className="text-white">Ops</span>
          <span style={{ color: "#3ab4d4" }}>Helm OS</span>
        </span>
      </Link>
    </div>
  );
}
