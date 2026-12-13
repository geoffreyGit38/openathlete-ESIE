import { useSessionSkippedMutation } from '@/api/event';
import { m } from '@/paraglide/messages';
import { CircleX } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { type Event, type TrainingEvent } from '@openathlete/shared';

import { isMarkedDone, isMarkedSkipped } from '../calendar/utils/compliance';
import { Button } from '../ui/button';
import { SkipSessionDialog } from './skip-session-dialog';

/**
 * In a planned session's details: the athlete's "not done" answer, or the
 * button to give it (ESIE fork)
 */
export function SessionSkipSection({ event }: { event: TrainingEvent }) {
  const [open, setOpen] = useState(false);
  const mutation = useSessionSkippedMutation();
  // Plain booleans: the guards would narrow a training to nothing
  const done = isMarkedDone(event as Event);
  const skipped = isMarkedSkipped(event as Event);
  if (event.relatedActivity?.eventId || done) return null;

  return (
    <>
      {skipped ? (
        <div className="space-y-1 text-sm" data-session-skipped>
          <div className="flex items-center gap-1.5 font-medium">
            <CircleX className="size-4 text-slate-500" />
            {m.calendar_compliance_skipped()}
          </div>
          {event.skipReason && (
            <p className="whitespace-pre-line">{event.skipReason}</p>
          )}
          <div className="flex gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
              {m.edit()}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              isLoading={mutation.isPending}
              onClick={() =>
                mutation.mutate(
                  { eventId: event.eventId, skipped: null },
                  {
                    onSuccess: () =>
                      toast.success(m.session_unmarked_skipped()),
                    onError: () => toast.error(m.session_mark_done_failed()),
                  },
                )
              }
            >
              {m.session_unmark_skipped()}
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="outline"
          className="w-full"
          onClick={() => setOpen(true)}
          data-mark-skipped
        >
          <CircleX />
          {m.session_mark_skipped()}
        </Button>
      )}
      <SkipSessionDialog
        event={event}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
