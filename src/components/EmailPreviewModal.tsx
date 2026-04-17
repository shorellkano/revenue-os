import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Send, Edit2, AlertTriangle } from "lucide-react";

export interface EmailPreviewData {
  subject: string;
  from: string;
  to: string;
  body: string;
  previewText?: string;
  plainText?: string;
}

interface EmailPreviewModalProps {
  open: boolean;
  onClose: () => void;
  onSend: () => void;
  sending: boolean;
  preview: EmailPreviewData | null;
  missingCredentials?: boolean;
}

export function EmailPreviewModal({
  open,
  onClose,
  onSend,
  sending,
  preview,
  missingCredentials = false,
}: EmailPreviewModalProps) {
  if (!preview) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && !sending) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Preview email before sending</DialogTitle>
        </DialogHeader>

        {missingCredentials && (
          <div className="flex gap-2.5 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 px-4 py-3">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-700 dark:text-amber-400 leading-relaxed">
              Email credentials are not fully configured. Go to Settings to add your Resend API key and sender email.
            </p>
          </div>
        )}

        <div className="space-y-4">
          <div className="rounded-lg border divide-y text-sm bg-muted/30">
            <div className="grid grid-cols-[90px_1fr] px-4 py-2.5 gap-2 items-start">
              <span className="font-medium text-muted-foreground text-xs uppercase tracking-wide pt-0.5">From</span>
              <span className="font-medium">{preview.from}</span>
            </div>
            <div className="grid grid-cols-[90px_1fr] px-4 py-2.5 gap-2 items-start">
              <span className="font-medium text-muted-foreground text-xs uppercase tracking-wide pt-0.5">To</span>
              <span>{preview.to}</span>
            </div>
            <div className="grid grid-cols-[90px_1fr] px-4 py-2.5 gap-2 items-start">
              <span className="font-medium text-muted-foreground text-xs uppercase tracking-wide pt-0.5">Subject</span>
              <span className="font-semibold">{preview.subject || <span className="italic text-muted-foreground">(no subject)</span>}</span>
            </div>
            {preview.previewText && (
              <div className="grid grid-cols-[90px_1fr] px-4 py-2.5 gap-2 items-start">
                <span className="font-medium text-muted-foreground text-xs uppercase tracking-wide pt-0.5">Preview</span>
                <span className="text-muted-foreground italic text-sm">{preview.previewText}</span>
              </div>
            )}
          </div>

          <div className="rounded-lg border bg-white dark:bg-neutral-900 px-5 py-4 text-sm whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
            {preview.body || <span className="italic text-muted-foreground">No body text</span>}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              variant="outline"
              onClick={onClose}
              disabled={sending}
              data-testid="button-email-edit-first"
            >
              <Edit2 className="w-4 h-4 mr-1.5" />
              Edit First
            </Button>
            <Button
              onClick={onSend}
              disabled={sending || missingCredentials}
              data-testid="button-email-send-now-confirm"
            >
              <Send className="w-4 h-4 mr-1.5" />
              {sending ? "Sending..." : "Send Now"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
