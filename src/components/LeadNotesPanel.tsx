import { useEffect, useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Trash2, Bot, User, Bell, BellOff } from "lucide-react";

type LeadNote = {
  id: number;
  lead_id: string;
  content: string;
  created_by: string | null;
  created_at: string;
  is_system_generated: boolean;
};

type LeadReminder = {
  lead_id: string;
  reminder_date: string;
  reminder_note: string | null;
};

function formatTs(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface Props {
  leadId: string;
  userName: string;
}

export default function LeadNotesPanel({ leadId, userName }: Props) {
  const { toast } = useToast();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [notes, setNotes] = useState<LeadNote[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(true);
  const [noteText, setNoteText] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);

  const [reminder, setReminder] = useState<LeadReminder | null>(null);
  const [reminderDate, setReminderDate] = useState("");
  const [reminderNote, setReminderNote] = useState("");
  const [savingReminder, setSavingReminder] = useState(false);
  const [clearingReminder, setClearingReminder] = useState(false);

  useEffect(() => {
    if (!leadId) return;
    loadNotes();
    loadReminder();
  }, [leadId]);

  async function loadNotes() {
    setLoadingNotes(true);
    try {
      const res = await fetch(`/api/lead-notes/${leadId}`);
      const data = await res.json();
      setNotes(Array.isArray(data) ? data : []);
    } catch {
      setNotes([]);
    } finally {
      setLoadingNotes(false);
    }
  }

  async function loadReminder() {
    try {
      const res = await fetch(`/api/lead-reminders/${leadId}`);
      const data = await res.json();
      if (data) {
        setReminder(data);
        setReminderDate(data.reminder_date?.slice(0, 10) || "");
        setReminderNote(data.reminder_note || "");
      } else {
        setReminder(null);
        setReminderDate("");
        setReminderNote("");
      }
    } catch {
      setReminder(null);
    }
  }

  async function handleSaveNote() {
    const text = noteText.trim();
    if (!text) return;
    setSaving(true);
    try {
      const res = await fetch("/api/lead-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_id: leadId,
          content: text,
          created_by: userName,
          is_system_generated: false,
        }),
      });
      const note = await res.json();
      setNotes((prev) => [note, ...prev]);
      setNoteText("");
      toast({ title: "Note saved" });
    } catch {
      toast({ title: "Failed to save note", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    setDeleting(id);
    try {
      await fetch(`/api/lead-notes/${id}`, { method: "DELETE" });
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch {
      toast({ title: "Failed to delete note", variant: "destructive" });
    } finally {
      setDeleting(null);
    }
  }

  async function handleSaveReminder() {
    if (!reminderDate) {
      toast({ title: "Pick a date first", variant: "destructive" });
      return;
    }
    setSavingReminder(true);
    try {
      const res = await fetch("/api/lead-reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_id: leadId,
          reminder_date: reminderDate,
          reminder_note: reminderNote.trim() || null,
        }),
      });
      const data = await res.json();
      setReminder(data);
      toast({ title: "Reminder set", description: `You'll see this on ${new Date(reminderDate + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` });
    } catch {
      toast({ title: "Failed to save reminder", variant: "destructive" });
    } finally {
      setSavingReminder(false);
    }
  }

  async function handleClearReminder() {
    setClearingReminder(true);
    try {
      await fetch(`/api/lead-reminders/${leadId}`, { method: "DELETE" });
      setReminder(null);
      setReminderDate("");
      setReminderNote("");
      toast({ title: "Reminder cleared" });
    } catch {
      toast({ title: "Failed to clear reminder", variant: "destructive" });
    } finally {
      setClearingReminder(false);
    }
  }

  return (
    <div className="space-y-5 pt-4 border-t border-border">

      {/* ── Reminder ─────────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Bell className="w-3.5 h-3.5 text-amber-500" />
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Reminder
          </p>
          {reminder && (
            <span className="ml-auto text-xs text-amber-600 font-medium">
              Set for {new Date(reminder.reminder_date + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
            </span>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex gap-2">
            <Input
              type="date"
              value={reminderDate}
              onChange={(e) => setReminderDate(e.target.value)}
              className="flex-1 text-sm h-8"
              min={new Date().toISOString().split("T")[0]}
            />
            {reminder ? (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive h-8 px-2"
                disabled={clearingReminder}
                onClick={handleClearReminder}
              >
                <BellOff className="w-3.5 h-3.5" />
              </Button>
            ) : null}
          </div>
          <Input
            value={reminderNote}
            onChange={(e) => setReminderNote(e.target.value)}
            placeholder="Context for this reminder (optional)"
            className="text-sm h-8"
          />
          <Button
            size="sm"
            variant="outline"
            className="w-full h-8 text-xs"
            disabled={savingReminder || !reminderDate}
            onClick={handleSaveReminder}
          >
            {savingReminder ? "Saving..." : reminder ? "Update Reminder" : "Set Reminder"}
          </Button>
        </div>
      </div>

      {/* ── Add note ─────────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <User className="w-3.5 h-3.5 text-muted-foreground" />
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Notes & Activity
          </p>
        </div>

        <div className="space-y-2">
          <Textarea
            ref={textareaRef}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder='e.g. "She said she is interested but waiting until end of month - follow up May 1st."'
            rows={3}
            className="text-sm resize-none"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleSaveNote();
            }}
          />
          <Button
            size="sm"
            className="w-full h-8 text-xs"
            style={{ background: "#3ab4d4" }}
            disabled={saving || !noteText.trim()}
            onClick={handleSaveNote}
          >
            {saving ? "Saving..." : "Save Note"}
          </Button>
        </div>
      </div>

      {/* ── Timeline ─────────────────────────────────────────────────── */}
      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
        {loadingNotes ? (
          <p className="text-xs text-muted-foreground text-center py-4">Loading...</p>
        ) : notes.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">
            No notes yet. Add your first note above.
          </p>
        ) : (
          notes.map((note) => (
            <div
              key={note.id}
              className={`rounded-lg px-3 py-2.5 text-xs group relative ${
                note.is_system_generated
                  ? "bg-muted/60 border border-border/40"
                  : "bg-card border border-border"
              }`}
            >
              <div className="flex items-start gap-2">
                {note.is_system_generated ? (
                  <Bot className="w-3 h-3 text-muted-foreground shrink-0 mt-0.5" />
                ) : (
                  <User className="w-3 h-3 text-primary shrink-0 mt-0.5" />
                )}
                <div className="flex-1 min-w-0">
                  <p
                    className={`leading-relaxed ${
                      note.is_system_generated
                        ? "text-muted-foreground italic"
                        : "text-foreground"
                    }`}
                  >
                    {note.content}
                  </p>
                  <p className="text-muted-foreground mt-1">
                    {note.created_by
                      ? `${note.created_by} - `
                      : note.is_system_generated
                      ? "System - "
                      : ""}
                    {formatTs(note.created_at)}
                  </p>
                </div>
                {!note.is_system_generated && (
                  <button
                    onClick={() => handleDelete(note.id)}
                    disabled={deleting === note.id}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive shrink-0"
                    title="Delete note"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export async function logSystemNote(leadId: string, content: string): Promise<void> {
  try {
    await fetch("/api/lead-notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lead_id: leadId,
        content,
        created_by: null,
        is_system_generated: true,
      }),
    });
  } catch {
    // System logging is non-critical; silently fail
  }
}
