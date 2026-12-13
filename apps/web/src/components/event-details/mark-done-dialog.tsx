import { useGetAthleteSettingsQuery } from '@/api/athlete';
import { useSessionDoneMutation } from '@/api/event';
import {
  FormProvider,
  RHFDuration,
  RHFRpe,
  RHFTextarea,
} from '@/components/hook-form';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { m } from '@/paraglide/messages';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import {
  type MarkSessionDoneDto,
  type TrainingEvent,
  markSessionDoneDtoSchema,
} from '@openathlete/shared';

type Props = {
  event: TrainingEvent;
  open: boolean;
  onClose: () => void;
};

/**
 * What the athlete did, for a session done without a recording: prefilled
 * with what was reported already, else with the plan.
 */
export function MarkDoneDialog({ event, open, onClose }: Props) {
  const mutation = useSessionDoneMutation();
  // A coach can ask for an RPE on every session (ESIE fork)
  const { data: settings } = useGetAthleteSettingsQuery(
    event.athleteId ?? 0,
    open && !!event.athleteId,
  );
  const requireRpe = !!settings?.requireRpe;
  const methods = useForm<MarkSessionDoneDto>({
    resolver: zodResolver(markSessionDoneDtoSchema),
  });
  const { reset, handleSubmit, setError } = methods;

  useEffect(() => {
    if (!open) return;
    reset(
      event.doneAt
        ? {
            duration: event.doneDuration ?? undefined,
            rpe: event.doneRpe ?? undefined,
            note: event.doneNote ?? '',
          }
        : {
            duration: event.goalDuration ?? undefined,
            // When the coach asks for it, the athlete gives their own RPE
            rpe: requireRpe ? undefined : (event.goalRpe ?? undefined),
            note: '',
          },
    );
  }, [open, event, reset, requireRpe]);

  const submit = handleSubmit((done) => {
    if (requireRpe && done.rpe == null) {
      setError('rpe', { message: m.session_mark_done_rpe_required() });
      toast.error(m.session_mark_done_rpe_required());
      return;
    }
    mutation.mutate(
      {
        eventId: event.eventId,
        done: { ...done, duration: done.duration || null },
      },
      {
        onSuccess: () => {
          toast.success(m.session_marked_done());
          onClose();
        },
        onError: () => toast.error(m.session_mark_done_failed()),
      },
    );
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{m.session_mark_done()}</DialogTitle>
          <DialogDescription>
            {m.session_mark_done_hint_load()}
          </DialogDescription>
        </DialogHeader>
        <FormProvider methods={methods} onSubmit={submit}>
          <div className="flex flex-col gap-4">
            <RHFDuration name="duration" label={m.duration()} />
            <RHFRpe
              name="rpe"
              label={requireRpe ? `${m.rpe()} *` : m.rpe()}
              compact
            />
            <RHFTextarea name="note" label={m.session_done_note()} />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={mutation.isPending}
              >
                {m.cancel()}
              </Button>
              <Button type="submit" isLoading={mutation.isPending}>
                {m.session_mark_done()}
              </Button>
            </div>
          </div>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
