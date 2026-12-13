import { useSessionSkippedMutation } from '@/api/event';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { m } from '@/paraglide/messages';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { type TrainingEvent } from '@openathlete/shared';

type Props = {
  event: TrainingEvent;
  open: boolean;
  onClose: () => void;
};

/** "I did not do it", with a reason if the athlete likes (ESIE fork) */
export function SkipSessionDialog({ event, open, onClose }: Props) {
  const mutation = useSessionSkippedMutation();
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (open) setReason(event.skipReason ?? '');
  }, [open, event.skipReason]);

  const submit = () =>
    mutation.mutate(
      { eventId: event.eventId, skipped: { reason: reason.trim() || null } },
      {
        onSuccess: () => {
          toast.success(m.session_marked_skipped());
          onClose();
        },
        onError: () => toast.error(m.session_mark_done_failed()),
      },
    );

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{m.session_mark_skipped()}</DialogTitle>
          <DialogDescription>{m.session_mark_skipped_hint()}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor="skip-reason">{m.session_skip_reason()}</Label>
          <Textarea
            id="skip-reason"
            value={reason}
            maxLength={500}
            rows={3}
            placeholder={m.session_skip_reason_placeholder()}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            {m.cancel()}
          </Button>
          <Button onClick={submit} isLoading={mutation.isPending}>
            {m.session_mark_skipped()}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
