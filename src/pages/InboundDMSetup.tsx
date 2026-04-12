import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Clipboard, ClipboardCheck, Zap, History, Code2, Bot } from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";

type Campaign = Tables<"campaigns">;
type Brand = Tables<"brands">;

interface SavedPrompt {
  id: number;
  campaign_id: string;
  brand_voice: string;
  your_offer: string;
  qualification_questions: string;
  objection_handling: string;
  call_to_action: string;
  generated_prompt: string;
  created_at: string;
}

function buildPrompt(fields: {
  brand_voice: string;
  your_offer: string;
  qualification_questions: string;
  objection_handling: string;
  call_to_action: string;
}): string {
  return `You are a friendly DM assistant for a brand. Your job is to respond to inbound Instagram DMs in a natural, human tone. Follow these instructions carefully.

## Brand Voice and Tone
${fields.brand_voice || "(not set)"}

## Your Offer
${fields.your_offer || "(not set)"}

## How to Qualify Leads
Ask these questions naturally during the conversation - one at a time, never all at once:
${fields.qualification_questions || "(not set)"}

## How to Handle Objections
${fields.objection_handling || "(not set)"}

## Call to Action
When the lead is qualified and interested, guide them to:
${fields.call_to_action || "(not set)"}

## Rules
- Never use em dashes. Use commas, colons, or plain hyphens instead.
- Keep messages short - 2 to 4 sentences max per reply.
- Sound human and warm, never robotic or salesy.
- Do not mention you are an AI unless directly asked.
- If someone asks to speak to a human, say the team will follow up shortly.
- When a lead is ready, capture their name and best contact method.`.trim();
}

export default function InboundDMSetup() {
  const { toast } = useToast();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState("");
  const [brandVoice, setBrandVoice] = useState("");
  const [yourOffer, setYourOffer] = useState("");
  const [qualificationQuestions, setQualificationQuestions] = useState("");
  const [objectionHandling, setObjectionHandling] = useState("");
  const [callToAction, setCallToAction] = useState("");
  const [generatedPrompt, setGeneratedPrompt] = useState("");
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedPrompts, setSavedPrompts] = useState<SavedPrompt[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [webhookCopied, setWebhookCopied] = useState(false);

  useEffect(() => {
    supabase.from("campaigns").select("*, brands(name)").order("created_at", { ascending: false })
      .then(({ data }) => setCampaigns(data as any[] || []));
    supabase.from("brands").select("*").then(({ data }) => setBrands(data || []));
  }, []);

  useEffect(() => {
    if (!selectedCampaign) return;
    setLoadingHistory(true);
    fetch(`/api/inbound-dm-prompts?campaign_id=${selectedCampaign}`)
      .then((r) => r.json())
      .then((rows) => {
        setSavedPrompts(Array.isArray(rows) ? rows : []);
        if (rows.length > 0) {
          const latest = rows[0];
          setBrandVoice(latest.brand_voice || "");
          setYourOffer(latest.your_offer || "");
          setQualificationQuestions(latest.qualification_questions || "");
          setObjectionHandling(latest.objection_handling || "");
          setCallToAction(latest.call_to_action || "");
          setGeneratedPrompt(latest.generated_prompt || "");
        } else {
          setBrandVoice(""); setYourOffer(""); setQualificationQuestions("");
          setObjectionHandling(""); setCallToAction(""); setGeneratedPrompt("");
        }
      })
      .finally(() => setLoadingHistory(false));
  }, [selectedCampaign]);

  function handleGenerate() {
    const prompt = buildPrompt({ brand_voice: brandVoice, your_offer: yourOffer, qualification_questions: qualificationQuestions, objection_handling: objectionHandling, call_to_action: callToAction });
    setGeneratedPrompt(prompt);
  }

  async function handleSave() {
    if (!selectedCampaign) { toast({ title: "Select a campaign first", variant: "destructive" }); return; }
    if (!generatedPrompt) { toast({ title: "Generate the prompt first", variant: "destructive" }); return; }
    setSaving(true);
    try {
      const res = await fetch("/api/inbound-dm-prompts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaign_id: selectedCampaign, brand_voice: brandVoice, your_offer: yourOffer, qualification_questions: qualificationQuestions, objection_handling: objectionHandling, call_to_action: callToAction, generated_prompt: generatedPrompt }),
      });
      const saved = await res.json();
      setSavedPrompts((prev) => [saved, ...prev]);
      toast({ title: "Prompt saved", description: "Version recorded and linked to campaign." });
    } catch {
      toast({ title: "Save failed", variant: "destructive" });
    }
    setSaving(false);
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(generatedPrompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleCopyWebhook() {
    const url = `${window.location.origin}/api/inbound-lead`;
    await navigator.clipboard.writeText(url);
    setWebhookCopied(true);
    setTimeout(() => setWebhookCopied(false), 2000);
  }

  const selectedCampaignObj = campaigns.find((c) => c.id === selectedCampaign);
  const webhookUrl = `${window.location.origin}/api/inbound-lead`;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Bot className="w-6 h-6 text-cyan-500" />
          Inbound DM Engine
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          Build a Claude system prompt for ManyChat and capture inbound leads automatically.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3 space-y-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Zap className="w-4 h-4 text-cyan-500" />
                Prompt Builder
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold">Campaign</Label>
                <Select value={selectedCampaign} onValueChange={setSelectedCampaign}>
                  <SelectTrigger data-testid="select-campaign">
                    <SelectValue placeholder="Select a campaign..." />
                  </SelectTrigger>
                  <SelectContent>
                    {campaigns.map((c) => (
                      <SelectItem key={c.id} value={c.id} data-testid={`option-campaign-${c.id}`}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedCampaignObj && (
                  <p className="text-xs text-muted-foreground">
                    Prompts saved here are linked to this campaign for conversion attribution.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-semibold">Brand Voice and Tone</Label>
                <p className="text-xs text-muted-foreground">Describe how the AI should sound. Casual or professional? Energetic or calm?</p>
                <Textarea
                  placeholder="e.g. Warm, encouraging, and direct. Speak like a knowledgeable friend who wants to help, not sell."
                  className="min-h-[80px] text-sm"
                  value={brandVoice}
                  onChange={(e) => setBrandVoice(e.target.value)}
                  data-testid="input-brand-voice"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-semibold">Your Offer</Label>
                <p className="text-xs text-muted-foreground">What are you selling or offering? Be specific about what it does and who it helps.</p>
                <Textarea
                  placeholder="e.g. We sell Storvo - a Shopify app that lets hair brands offer payment plans at checkout with zero coding."
                  className="min-h-[80px] text-sm"
                  value={yourOffer}
                  onChange={(e) => setYourOffer(e.target.value)}
                  data-testid="input-your-offer"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-semibold">Qualification Questions</Label>
                <p className="text-xs text-muted-foreground">List the questions to ask naturally, one per line. The AI will ask them one at a time.</p>
                <Textarea
                  placeholder="e.g. Are you currently selling online?&#10;What platform do you use - Shopify, WooCommerce, or something else?&#10;Are you getting abandoned carts or customers asking about installments?"
                  className="min-h-[100px] text-sm"
                  value={qualificationQuestions}
                  onChange={(e) => setQualificationQuestions(e.target.value)}
                  data-testid="input-qualification"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-semibold">Objection Handling Scripts</Label>
                <p className="text-xs text-muted-foreground">How should the AI respond to common pushbacks?</p>
                <Textarea
                  placeholder={`e.g. "Too expensive" - Remind them it pays for itself if even one abandoned cart converts.\n"I'll think about it" - Ask what the biggest concern is so you can address it now.`}
                  className="min-h-[100px] text-sm"
                  value={objectionHandling}
                  onChange={(e) => setObjectionHandling(e.target.value)}
                  data-testid="input-objections"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-semibold">Call to Action</Label>
                <p className="text-xs text-muted-foreground">What should the AI ask the lead to do when they are ready?</p>
                <Textarea
                  placeholder="e.g. Send them to storvo.co/start to create a free account. Offer to walk them through setup if they get stuck."
                  className="min-h-[80px] text-sm"
                  value={callToAction}
                  onChange={(e) => setCallToAction(e.target.value)}
                  data-testid="input-cta"
                />
              </div>

              <div className="flex gap-2">
                <Button className="flex-1" onClick={handleGenerate} data-testid="button-generate">
                  <Zap className="w-4 h-4 mr-2" />
                  Generate Prompt
                </Button>
                {generatedPrompt && (
                  <Button variant="outline" onClick={handleSave} disabled={saving} data-testid="button-save-prompt">
                    {saving ? "Saving..." : "Save Version"}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2 space-y-4">
          {generatedPrompt ? (
            <Card className="border-cyan-200 bg-cyan-50/30">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-cyan-600" />
                    Generated System Prompt
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={handleCopy}
                    data-testid="button-copy-prompt"
                  >
                    {copied ? <><ClipboardCheck className="w-3 h-3 mr-1" /> Copied</> : <><Clipboard className="w-3 h-3 mr-1" /> Copy</>}
                  </Button>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <pre className="text-xs whitespace-pre-wrap font-mono text-foreground/80 max-h-[380px] overflow-y-auto leading-relaxed">
                  {generatedPrompt}
                </pre>
                <p className="text-xs text-muted-foreground mt-3 border-t pt-2">
                  Paste this into ManyChat's Claude integration as the system prompt. Save a version here each time you update it to track which prompt was active when a conversion happened.
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground gap-2">
                <Bot className="w-8 h-8 opacity-30" />
                <p className="text-sm">Fill in the fields and click Generate to build your Claude system prompt.</p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Code2 className="w-4 h-4 text-emerald-600" />
                ManyChat Webhook
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Add this URL as a webhook action in ManyChat after a DM conversation qualifies a lead. It creates the lead in your pipeline automatically.
              </p>
              <div className="bg-muted rounded-lg px-3 py-2 font-mono text-xs break-all">{webhookUrl}</div>
              <Button
                size="sm"
                variant="outline"
                className="w-full h-8 text-xs"
                onClick={handleCopyWebhook}
                data-testid="button-copy-webhook"
              >
                {webhookCopied ? <><ClipboardCheck className="w-3.5 h-3.5 mr-1.5" /> Copied</> : <><Clipboard className="w-3.5 h-3.5 mr-1.5" /> Copy Webhook URL</>}
              </Button>
              <div className="border rounded-lg p-3 bg-muted/30 space-y-1.5">
                <p className="text-xs font-semibold">Required payload fields</p>
                <code className="text-xs text-muted-foreground block whitespace-pre">{`{
  "campaign_id": "your-campaign-uuid",
  "brand_id": "your-brand-uuid",
  "handle": "@username",
  "full_name": "First Last",
  "platform": "instagram",
  "notes": "any context",
  "source_type": "inbound_ig"
}`}</code>
                <p className="text-xs text-muted-foreground pt-1">
                  The lead is created with status <Badge variant="secondary" className="text-xs py-0">RPLD</Badge> and appears immediately in your pipeline.
                </p>
              </div>
            </CardContent>
          </Card>

          {savedPrompts.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <History className="w-4 h-4" />
                  Saved Versions ({savedPrompts.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {savedPrompts.slice(0, 5).map((p) => (
                  <button
                    key={p.id}
                    className="w-full text-left border rounded-lg px-3 py-2 hover:bg-muted/50 transition-colors"
                    onClick={() => {
                      setBrandVoice(p.brand_voice || "");
                      setYourOffer(p.your_offer || "");
                      setQualificationQuestions(p.qualification_questions || "");
                      setObjectionHandling(p.objection_handling || "");
                      setCallToAction(p.call_to_action || "");
                      setGeneratedPrompt(p.generated_prompt || "");
                    }}
                    data-testid={`button-load-version-${p.id}`}
                  >
                    <p className="text-xs font-mono text-muted-foreground">
                      {new Date(p.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </p>
                    <p className="text-xs truncate mt-0.5 text-foreground/70">{p.generated_prompt?.slice(0, 60)}...</p>
                  </button>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
