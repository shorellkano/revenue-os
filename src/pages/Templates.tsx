import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, CheckCircle, Eye, Edit2, Zap, Trash2 } from "lucide-react";
import { Tables } from "@/integrations/supabase/types";

type Template = Tables<"templates">;
type Campaign = Tables<"campaigns">;
type Brand = Tables<"brands">;

const TOKENS = [
  { label: "First Name", value: "{{first_name}}" },
  { label: "Platform", value: "{{platform}}" },
  { label: "Product Signal", value: "{{product_signal}}" },
  { label: "Brand Name", value: "{{brand_name}}" },
  { label: "Signup Link", value: "{{signup_link}}" },
  { label: "Sender Name", value: "{{sender_name}}" },
];

const TYPE_LABELS: Record<string, string> = {
  day1: "Day 1: Initial Outreach",
  day3: "Day 3: Follow-up",
  day7: "Day 7: Final Follow-up",
};

const SAMPLE: Record<string, string> = {
  "{{first_name}}": "Alex",
  "{{platform}}": "Instagram",
  "{{product_signal}}": "your recent reel about growth hacking",
  "{{brand_name}}": "ZebraLink",
  "{{signup_link}}": "https://app.zebralink.com/signup?ref=abc123",
  "{{sender_name}}": "Sarah",
};

function resolvePreview(text: string) {
  return text.replace(/\{\{(\w+)\}\}/g, (match) => SAMPLE[match] || match);
}

const BLANK_FORM = {
  template_type: "day1" as "day1" | "day3" | "day7",
  variant: "A" as "A" | "B",
  subject: "",
  body: "",
  cta: "",
  emailPreviewText: "",
  emailPlainText: "",
};

function parseEmailMeta(cta: string | null): { preview_text: string; plain_text: string } {
  if (!cta) return { preview_text: "", plain_text: "" };
  try {
    const p = JSON.parse(cta);
    if (p && typeof p === "object" && ("preview_text" in p || "plain_text" in p)) {
      return { preview_text: p.preview_text || "", plain_text: p.plain_text || "" };
    }
  } catch {}
  return { preview_text: "", plain_text: "" };
}

const DELETED_KEY = "opshelm_deleted_templates";

function getDeletedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function addDeletedId(id: string) {
  const ids = getDeletedIds();
  ids.add(id);
  localStorage.setItem(DELETED_KEY, JSON.stringify([...ids]));
}

export default function Templates() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [brands, setBrands] = useState<Record<string, Brand>>({});
  const [selectedCampaign, setSelectedCampaign] = useState<string>("all");
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Template | null>(null);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...BLANK_FORM });
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    fetchCampaigns();
  }, []);

  useEffect(() => {
    fetchTemplates();
  }, [selectedCampaign]);

  async function fetchCampaigns() {
    const { data: camps } = await supabase.from("campaigns").select("*").order("name");
    const { data: brnds } = await supabase.from("brands").select("*");
    if (camps) setCampaigns(camps);
    if (brnds) {
      const map: Record<string, Brand> = {};
      brnds.forEach((b) => { map[b.id] = b; });
      setBrands(map);
    }
    if (camps && camps.length > 0 && selectedCampaign === "all") {
      setSelectedCampaign(camps[0].id);
    }
  }

  async function fetchTemplates() {
    setLoading(true);
    let q = supabase.from("templates").select("*").order("template_type").order("variant");
    if (selectedCampaign !== "all") q = q.eq("campaign_id", selectedCampaign);
    const { data } = await q;
    if (data) {
      const deleted = getDeletedIds();
      setTemplates(data.filter((t) => !deleted.has(t.id)));
    }
    setLoading(false);
  }

  function openCreate(type: "day1" | "day3" | "day7" = "day1") {
    const existing = grouped[type] || [];
    const hasA = existing.some((t) => (t.variant || "A") === "A");
    const hasB = existing.some((t) => t.variant === "B");
    if (hasA && hasB) {
      toast({
        title: "Both variants already exist",
        description: `Day ${type.replace("day", "")} already has a Variant A and B. Delete one first before adding a new template.`,
        variant: "destructive",
      });
      return;
    }
    const nextVariant: "A" | "B" = hasA ? "B" : "A";
    setEditTarget(null);
    setForm({ ...BLANK_FORM, template_type: type, variant: nextVariant });
    setDialogOpen(true);
  }

  function openEdit(t: Template) {
    const camp = campaigns.find((c) => c.id === t.campaign_id);
    const isEmail = camp?.platform === "email";
    const emailMeta = isEmail ? parseEmailMeta(t.cta) : { preview_text: "", plain_text: "" };
    setEditTarget(t);
    setForm({
      template_type: t.template_type as "day1" | "day3" | "day7",
      variant: (t.variant || "A") as "A" | "B",
      subject: t.subject || "",
      body: t.body || "",
      cta: isEmail ? "" : (t.cta || ""),
      emailPreviewText: emailMeta.preview_text,
      emailPlainText: emailMeta.plain_text,
    });
    setDialogOpen(true);
  }

  function insertToken(token: string) {
    const el = bodyRef.current;
    if (!el) {
      setForm((f) => ({ ...f, body: f.body + token }));
      return;
    }
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const newVal = el.value.slice(0, start) + token + el.value.slice(end);
    setForm((f) => ({ ...f, body: newVal }));
    requestAnimationFrame(() => {
      el.selectionStart = start + token.length;
      el.selectionEnd = start + token.length;
      el.focus();
    });
  }

  async function handleSave() {
    if (!form.body.trim()) {
      toast({ title: "Body is required", variant: "destructive" });
      return;
    }
    if (selectedCampaign === "all") {
      toast({ title: "Select a campaign first", variant: "destructive" });
      return;
    }
    setSaving(true);
    // Duplicate guard: prevent two templates with same campaign+type+variant
    if (!editTarget) {
      const existing = (grouped[form.template_type] || []);
      const clash = existing.find((t) => (t.variant || "A") === form.variant);
      if (clash) {
        toast({
          title: `Variant ${form.variant} already exists`,
          description: `${TYPE_LABELS[form.template_type]} already has a Variant ${form.variant}. Delete the existing one or choose Variant ${form.variant === "A" ? "B" : "A"}.`,
          variant: "destructive",
        });
        setSaving(false);
        return;
      }
    }
    const ctaToSave = isEmailCampaign
      ? JSON.stringify({ preview_text: form.emailPreviewText || "", plain_text: form.emailPlainText || "" })
      : (form.cta || null);

    const payload = {
      campaign_id: selectedCampaign,
      template_type: form.template_type,
      variant: form.variant,
      subject: form.subject || null,
      body: form.body,
      cta: ctaToSave,
    };
    if (editTarget) {
      const { error } = await supabase.from("templates").update(payload).eq("id", editTarget.id);
      if (error) toast({ title: "Error saving", description: error.message, variant: "destructive" });
      else { toast({ title: "Template updated" }); setDialogOpen(false); fetchTemplates(); }
    } else {
      const { error } = await supabase.from("templates").insert(payload);
      if (error) toast({ title: "Error saving", description: error.message, variant: "destructive" });
      else { toast({ title: "Template created" }); setDialogOpen(false); fetchTemplates(); }
    }
    setSaving(false);
  }

  async function handleApprove(t: Template) {
    setApproving(t.id);
    const { error } = await supabase.from("templates").update({
      approved_by: user?.id,
      approved_at: new Date().toISOString(),
      active: true,
    }).eq("id", t.id);
    if (error) toast({ title: "Error approving", description: error.message, variant: "destructive" });
    else { toast({ title: "Template approved and set active" }); fetchTemplates(); }
    setApproving(null);
  }

  async function handleToggleActive(t: Template) {
    const { error } = await supabase.from("templates").update({ active: !t.active }).eq("id", t.id);
    if (!error) fetchTemplates();
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    addDeletedId(id);
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    supabase.from("templates").delete().eq("id", id).then(() => {});
    // Sync deleted list to Supabase so it works on all devices/browsers
    const allDeleted = [...getDeletedIds()];
    supabase.auth.updateUser({ data: { deleted_template_ids: allDeleted } }).then(() => {});
    toast({ title: "Template deleted" });
    setDeletingId(null);
    setConfirmDeleteId(null);
  }

  const campaign = campaigns.find((c) => c.id === selectedCampaign);
  const isEmailCampaign = campaign?.platform === "email";
  const isWhatsAppCampaign = campaign?.platform === "whatsapp";
  const grouped: Record<string, Template[]> = { day1: [], day3: [], day7: [] };
  templates.forEach((t) => {
    if (grouped[t.template_type]) grouped[t.template_type].push(t);
  });

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Templates</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Build and manage message templates with dynamic tokens</p>
        </div>
        <Button onClick={openCreate} data-testid="button-new-template">
          <Plus className="w-4 h-4 mr-2" /> New Template
        </Button>
      </div>

      <div className="flex items-center gap-3">
        <Label className="shrink-0 text-sm">Campaign</Label>
        <Select value={selectedCampaign} onValueChange={setSelectedCampaign} data-testid="select-campaign">
          <SelectTrigger className="w-72">
            <SelectValue placeholder="Select campaign" />
          </SelectTrigger>
          <SelectContent>
            {campaigns.map((c) => {
              const brand = brands[c.brand_id];
              return (
                <SelectItem key={c.id} value={c.id}>
                  {brand?.name}: {c.name} ({c.platform})
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => <Skeleton key={i} className="h-32 rounded-xl" />)}
        </div>
      ) : (
        <div className="space-y-8">
          {(["day1", "day3", "day7"] as const).map((type) => {
            return (
              <div key={type}>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                    {TYPE_LABELS[type]}
                  </h2>
                  <button
                    className="text-xs text-primary underline hover:opacity-80"
                    onClick={() => openCreate(type)}
                  >
                    + New
                  </button>
                </div>
                {grouped[type].length === 0 ? (
                  <div className="border border-dashed rounded-xl p-6 text-center text-muted-foreground text-sm">
                    No {TYPE_LABELS[type]} template yet.{" "}
                    <button className="underline text-primary hover:opacity-80" onClick={() => openCreate(type)}>
                      Create one
                    </button>
                  </div>
                ) : (() => {
                  const aGroup = grouped[type].filter((t) => (t.variant || "A") === "A");
                  const bGroup = grouped[type].filter((t) => t.variant === "B");
                  const hasDuplicates = aGroup.length > 1 || bGroup.length > 1;
                  const defaultTab = aGroup.length > 0 ? "A" : "B";
                  return (
                  <Tabs defaultValue={defaultTab} className="w-full">
                    <TabsList className="mb-3">
                      <TabsTrigger value="A" disabled={aGroup.length === 0} data-testid={`tab-variant-A-${type}`}>
                        Variant A {aGroup.length === 0 && <span className="ml-1 text-muted-foreground text-xs">(none)</span>}
                        {aGroup.length > 1 && <span className="ml-1 text-xs text-destructive font-semibold">({aGroup.length} duplicates)</span>}
                      </TabsTrigger>
                      <TabsTrigger value="B" disabled={bGroup.length === 0} data-testid={`tab-variant-B-${type}`}>
                        Variant B {bGroup.length === 0 && <span className="ml-1 text-muted-foreground text-xs">(none)</span>}
                        {bGroup.length > 1 && <span className="ml-1 text-xs text-destructive font-semibold">({bGroup.length} duplicates)</span>}
                      </TabsTrigger>
                    </TabsList>
                    {hasDuplicates && (
                      <p className="text-xs text-destructive mb-2 font-medium">Duplicate templates found. Delete the wrong one below.</p>
                    )}
                    <TabsContent value="A">
                      <div className="space-y-3">
                        {aGroup.map((t) => (
                          <TemplateCard
                            key={t.id}
                            template={t}
                            approving={approving === t.id}
                            deleting={deletingId === t.id}
                            confirmingDelete={confirmDeleteId === t.id}
                            onApprove={() => handleApprove(t)}
                            onEdit={() => openEdit(t)}
                            onToggleActive={() => handleToggleActive(t)}
                            onRequestDelete={() => setConfirmDeleteId(t.id)}
                            onCancelDelete={() => setConfirmDeleteId(null)}
                            onConfirmDelete={() => handleDelete(t.id)}
                          />
                        ))}
                        {aGroup.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No Variant A template yet.</p>}
                      </div>
                    </TabsContent>
                    <TabsContent value="B">
                      <div className="space-y-3">
                        {bGroup.map((t) => (
                          <TemplateCard
                            key={t.id}
                            template={t}
                            approving={approving === t.id}
                            deleting={deletingId === t.id}
                            confirmingDelete={confirmDeleteId === t.id}
                            onApprove={() => handleApprove(t)}
                            onEdit={() => openEdit(t)}
                            onToggleActive={() => handleToggleActive(t)}
                            onRequestDelete={() => setConfirmDeleteId(t.id)}
                            onCancelDelete={() => setConfirmDeleteId(null)}
                            onConfirmDelete={() => handleDelete(t.id)}
                          />
                        ))}
                        {bGroup.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No Variant B template yet.</p>}
                      </div>
                    </TabsContent>
                  </Tabs>
                  );
                })()
                }
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editTarget ? "Edit Template" : "New Template"}</DialogTitle>
          </DialogHeader>

          <Tabs defaultValue="edit">
            <TabsList className="mb-4">
              <TabsTrigger value="edit"><Edit2 className="w-3.5 h-3.5 mr-1.5" />Edit</TabsTrigger>
              <TabsTrigger value="preview"><Eye className="w-3.5 h-3.5 mr-1.5" />Preview</TabsTrigger>
            </TabsList>

            <TabsContent value="edit" className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Template Type</Label>
                  <Select
                    value={form.template_type}
                    onValueChange={(v) => setForm((f) => ({ ...f, template_type: v as "day1" | "day3" | "day7" }))}
                  >
                    <SelectTrigger data-testid="select-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="day1">Day 1: Initial Outreach</SelectItem>
                      <SelectItem value="day3">Day 3: Follow-up</SelectItem>
                      <SelectItem value="day7">Day 7: Final Follow-up</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Variant</Label>
                  <Select
                    value={form.variant}
                    onValueChange={(v) => setForm((f) => ({ ...f, variant: v as "A" | "B" }))}
                  >
                    <SelectTrigger data-testid="select-variant">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="A">Variant A</SelectItem>
                      <SelectItem value="B">Variant B</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {isEmailCampaign && (
                <div className="space-y-1.5">
                  <Label>Subject Line</Label>
                  <Input
                    placeholder="e.g. Quick question for {{first_name}}"
                    value={form.subject}
                    onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                    data-testid="input-subject"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Message Body</Label>
                <div className="flex flex-wrap gap-1.5 mb-1">
                  {TOKENS.map((tk) => (
                    <button
                      key={tk.value}
                      type="button"
                      onClick={() => insertToken(tk.value)}
                      className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary hover:bg-primary/20 font-mono transition-colors"
                      data-testid={`token-${tk.label.replace(/ /g, "-").toLowerCase()}`}
                    >
                      {tk.value}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mb-1">
                  Tip: place <code className="font-mono bg-muted px-0.5 rounded">{"{{product_signal}}"}</code> as its own sentence - it fills from the lead's Notes field verbatim. Write notes as a complete compliment, e.g. "Love your 5x5 luxury wig post!" so it reads naturally in the DM.
                </p>
                <Textarea
                  ref={bodyRef}
                  placeholder="Hey {{first_name}}, {{product_signal}} Here's the truth: while you're manually answering DMs, your competitors are closing on autopilot..."
                  value={form.body}
                  onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                  className="min-h-[140px] font-mono text-sm"
                  data-testid="textarea-body"
                />
                {/* Character counter - always shown, WhatsApp thresholds highlighted */}
                <div className="flex items-center justify-between mt-1">
                  <span
                    className={`text-xs font-mono font-medium ${
                      form.body.length > 300
                        ? "text-red-500"
                        : form.body.length > 150
                        ? "text-amber-500"
                        : "text-green-600"
                    }`}
                    data-testid="text-char-count"
                  >
                    {form.body.length} chars
                    {form.body.length > 300 ? " - over limit" : form.body.length > 150 ? " - getting long" : " - great"}
                  </span>
                  {isWhatsAppCampaign && (
                    <span className="text-xs text-muted-foreground">
                      WhatsApp: keep under 300 chars for best delivery
                    </span>
                  )}
                </div>
              </div>

              {isEmailCampaign ? (
                <>
                  <div className="space-y-1.5">
                    <Label>Preview Text</Label>
                    <Input
                      placeholder="e.g. Quick question about your growth strategy..."
                      value={form.emailPreviewText}
                      onChange={(e) => setForm((f) => ({ ...f, emailPreviewText: e.target.value }))}
                      data-testid="input-email-preview-text"
                    />
                    <p className="text-xs text-muted-foreground">
                      Shown in inbox previews before the email is opened (50-100 chars works best).
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Plain Text Fallback</Label>
                    <Textarea
                      placeholder="Plain text version for email clients that don't render HTML..."
                      value={form.emailPlainText}
                      onChange={(e) => setForm((f) => ({ ...f, emailPlainText: e.target.value }))}
                      className="min-h-[80px] font-mono text-sm"
                      data-testid="textarea-email-plain-text"
                    />
                    <p className="text-xs text-muted-foreground">
                      If blank, the message body is used as the plain text fallback.
                    </p>
                  </div>
                </>
              ) : (
                <div className="space-y-1.5">
                  <Label>Call to Action (CTA)</Label>
                  <Input
                    placeholder="e.g. Would love to send you access. Are you open to it?"
                    value={form.cta}
                    onChange={(e) => setForm((f) => ({ ...f, cta: e.target.value }))}
                    data-testid="input-cta"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSave} disabled={saving} data-testid="button-save-template">
                  {saving ? "Saving…" : editTarget ? "Save Changes" : "Create Template"}
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="preview">
              <div className="bg-muted/40 rounded-xl p-5 space-y-3 text-sm">
                {isEmailCampaign && (
                  <div className="rounded-lg border divide-y bg-white dark:bg-neutral-900 text-xs">
                    {form.subject && (
                      <div className="grid grid-cols-[80px_1fr] px-3 py-2 gap-2">
                        <span className="text-muted-foreground font-medium">Subject</span>
                        <span className="font-semibold">{resolvePreview(form.subject)}</span>
                      </div>
                    )}
                    {form.emailPreviewText && (
                      <div className="grid grid-cols-[80px_1fr] px-3 py-2 gap-2">
                        <span className="text-muted-foreground font-medium">Preview</span>
                        <span className="italic text-muted-foreground">{resolvePreview(form.emailPreviewText)}</span>
                      </div>
                    )}
                  </div>
                )}
                <div className="whitespace-pre-wrap leading-relaxed">
                  {form.body ? resolvePreview(form.body) : <span className="text-muted-foreground italic">Write your message body to see preview…</span>}
                </div>
                {!isEmailCampaign && form.cta && (
                  <div className="pt-2 border-t">
                    <span className="font-semibold text-muted-foreground">CTA: </span>
                    <span>{resolvePreview(form.cta)}</span>
                  </div>
                )}
                <p className="text-xs text-muted-foreground pt-2 italic">
                  Tokens replaced with sample data for preview
                </p>
              </div>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TemplateCard({
  template,
  approving,
  deleting,
  confirmingDelete,
  onApprove,
  onEdit,
  onToggleActive,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  template: Template;
  approving: boolean;
  deleting: boolean;
  confirmingDelete: boolean;
  onApprove: () => void;
  onEdit: () => void;
  onToggleActive: () => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const isApproved = !!template.approved_at;

  return (
    <Card
      className="border transition-shadow hover:shadow-md"
      data-testid={`card-template-${template.id}`}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="outline" className="font-mono text-xs">Variant {template.variant || "A"}</Badge>
            {isApproved ? (
              <Badge className="bg-green-100 text-green-700 border-green-200 text-xs">
                <CheckCircle className="w-3 h-3 mr-1" /> Approved
              </Badge>
            ) : (
              <Badge variant="secondary" className="text-xs">Draft</Badge>
            )}
            {template.active && (
              <Badge className="bg-blue-100 text-blue-700 border-blue-200 text-xs">
                <Zap className="w-3 h-3 mr-1" /> Active
              </Badge>
            )}
          </div>
        </div>
        {template.subject && (
          <p className="text-xs text-muted-foreground font-medium mt-1">
            Subject: {template.subject}
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground leading-relaxed font-mono whitespace-pre-wrap">
          {template.body || ""}
        </p>
        {template.cta && (
          <p className="text-xs text-primary font-medium border-t pt-2">{template.cta}</p>
        )}
        {confirmingDelete ? (
          <div className="border border-destructive/30 bg-destructive/5 rounded-lg p-3 space-y-2">
            <p className="text-xs font-medium text-destructive">Permanently delete this template? This cannot be undone.</p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs flex-1"
                onClick={onCancelDelete}
                data-testid={`button-cancel-delete-${template.id}`}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                className="h-7 text-xs flex-1 bg-destructive hover:bg-destructive/90 text-white"
                onClick={onConfirmDelete}
                disabled={deleting}
                data-testid={`button-confirm-delete-${template.id}`}
              >
                <Trash2 className="w-3 h-3 mr-1" />
                {deleting ? "Deleting…" : "Yes, Delete"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 pt-1 flex-wrap">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={onEdit}
              data-testid={`button-edit-${template.id}`}
            >
              <Edit2 className="w-3 h-3 mr-1" /> Edit
            </Button>
            {!isApproved && (
              <Button
                size="sm"
                className="h-7 text-xs bg-green-600 hover:bg-green-700"
                onClick={onApprove}
                disabled={approving}
                data-testid={`button-approve-${template.id}`}
              >
                <CheckCircle className="w-3 h-3 mr-1" />
                {approving ? "Approving…" : "Approve"}
              </Button>
            )}
            {isApproved && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={onToggleActive}
                data-testid={`button-toggle-active-${template.id}`}
              >
                {template.active ? "Deactivate" : "Set Active"}
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs text-destructive hover:bg-destructive/10 border-destructive/30 ml-auto"
              onClick={onRequestDelete}
              data-testid={`button-delete-${template.id}`}
            >
              <Trash2 className="w-3 h-3 mr-1" /> Delete
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
