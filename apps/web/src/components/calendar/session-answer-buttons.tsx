import { m } from '@/paraglide/messages';
import { Check, X } from 'lucide-react';
import { type SyntheticEvent, useState } from 'react';

import { EVENT_TYPE, type Event, endOfDay } from '@openathlete/shared';

import { MarkDoneDialog } from '../event-details/mark-done-dialog';
import { SkipSessionDialog } from '../event-details/skip-session-dialog';
import { Button } from '../ui/button';
import { isSessionAnswered } from './utils/compliance';

/**
 * Two big buttons on a planned session of today or before that nobody
 * answered yet: young athletes without a watch say done (with their RPE) or
 * not done in one tap (ESIE fork)
 */
export function SessionAnswerButtons({ event }: { event: Event }) {
  const [dialog, setDialog] = useState<'done' | 'skipped' | null>(null);
  if (
    event.type !== EVENT_TYPE.TRAINING ||
    isSessionAnswered(event) ||
    new Date(event.startDate) > endOfDay(new Date())
  )
    return null;

  // The card opens the details and drags: the buttons keep their clicks
  const stop = (e: SyntheticEvent) => e.stopPropagation();
  return (
    <div
      className="flex w-full gap-1 px-1 pt-1"
      onClick={stop}
      onPointerDown={stop}
      onKeyDown={stop}
      data-session-answer
    >
      <Button
        size="sm"
        variant="outline"
        className="h-8 flex-1 border-green-600/50 px-1 text-green-700 dark:text-green-400"
        aria-label={m.session_mark_done()}
        onClick={() => setDialog('done')}
      >
        <Check className="size-4" />
        {m.session_answer_done()}
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="h-8 flex-1 px-1 text-muted-foreground"
        aria-label={m.session_mark_skipped()}
        onClick={() => setDialog('skipped')}
      >
        <X className="size-4" />
        {m.session_answer_skipped()}
      </Button>
      <MarkDoneDialog
        event={event}
        open={dialog === 'done'}
        onClose={() => setDialog(null)}
      />
      <SkipSessionDialog
        event={event}
        open={dialog === 'skipped'}
        onClose={() => setDialog(null)}
      />
    </div>
  );
}
