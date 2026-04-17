import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ArrowRight } from "lucide-react";

interface Props {
  open: boolean;
  fromName?: string;
  toName?: string;
  onConfirm: (note: string) => void;
  onSkip: () => void;
  onClose: () => void;
}

export function HandoffNoteModal({ open, fromName, toName, onConfirm, onSkip, onClose }: Props) {
  const [note, setNote] = useState("");

  function handleConfirm() {
    onConfirm(note.trim());
    setNote("");
  }

  function handleSkip() {
    onSkip();
    setNote("");
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <ArrowRight className="w-4 h-4 text-amber-500" />
            Handoff Note
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          {fromName && toName && (
            <p className="text-sm text-muted-foreground">
              Reassigning from <span className="font-medium text-foreground">{fromName}</span> to{" "}
              <span className="font-medium text-foreground">{toName}</span>.
            </p>
          )}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Context for the new owner (optional)</Label>
            <Textarea
              placeholder='e.g. "She is interested but needs sign-off from her business partner. Follow up Thursday."'
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={4}
              className="text-sm resize-none"
              data-testid="textarea-handoff-note"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            This note will be pinned at the top of the lead card for the new owner and saved to the lead timeline as a handoff note.
          </p>
        </div>
        <DialogFooter className="gap-2 flex-col sm:flex-row">
          <Button variant="ghost" size="sm" onClick={handleSkip} data-testid="button-handoff-skip">
            Skip note
          </Button>
          <Button
            size="sm"
            className="gap-1.5"
            style={{ background: "#3ab4d4" }}
            onClick={handleConfirm}
            disabled={!note.trim()}
            data-testid="button-handoff-confirm"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            Reassign with note
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
