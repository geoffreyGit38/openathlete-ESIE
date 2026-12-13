import client from '@/utils/axios';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  EVENT_TYPE,
  Event,
  type MarkSessionSkippedDto,
} from '@openathlete/shared';

import { invalidateTrainingLoadQueries } from '../training-load/training-load.keys';
import { restoreCachedEvents, updateCachedEvents } from './event.hooks';
import { eventKeys } from './event.keys';

/** "Not done" answers for planned sessions (ESIE fork) */
export const sessionSkippedRoute = (eventId: Event['eventId']) =>
  `/event/${eventId}/skipped`;

/** Cached events once a training is answered not done, or the answer withdrawn */
export function markSkippedInEvents(
  events: Event[],
  sessionId: Event['eventId'],
  skipped: MarkSessionSkippedDto | null,
): Event[] {
  return events.map((event) =>
    event.type === EVENT_TYPE.TRAINING && event.eventId === sessionId
      ? {
          ...event,
          skippedAt: skipped ? new Date() : null,
          skipReason: skipped?.reason || null,
          ...(skipped && {
            doneAt: null,
            doneDuration: null,
            doneRpe: null,
            doneNote: null,
          }),
        }
      : event,
  );
}

/**
 * Answers that a training was not done, or withdraws the answer with
 * `skipped: null`; shown at once in the calendar
 */
export const useSessionSkippedMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      eventId,
      skipped,
    }: {
      eventId: Event['eventId'];
      skipped: MarkSessionSkippedDto | null;
    }) => {
      if (skipped) await client.put(sessionSkippedRoute(eventId), skipped);
      else await client.delete(sessionSkippedRoute(eventId));
    },
    onMutate: ({ eventId, skipped }) =>
      updateCachedEvents(queryClient, (events) =>
        markSkippedInEvents(events, eventId, skipped),
      ),
    onError: (_error, _variables, snapshot) =>
      restoreCachedEvents(queryClient, snapshot),
    onSettled: (_data, _error, variables) => {
      queryClient.invalidateQueries({
        queryKey: [eventKeys.getEvent, variables.eventId],
      });
      queryClient.invalidateQueries({ queryKey: [eventKeys.getMyEvents] });
      invalidateTrainingLoadQueries(queryClient);
    },
  });
};
