/**
 * An athlete answered for a planned session without a recording (done or
 * not done), changed or withdrew that answer, or a recorded activity was
 * linked to or unlinked from it. The load of the session is computed again
 * and, for an answer of the athlete, their coaches are told (ESIE fork).
 */
export class SessionResponseChangedEvent {
  static readonly SLUG = 'training.session-response-changed';

  constructor(
    public readonly payload: {
      eventId: number;
      /** Who answered: set when the answer is new, to notify the coaches */
      actorUserId?: number;
      kind?: 'DONE' | 'SKIPPED';
      /** RPE reported with a done answer, 0-10 */
      rpe?: number | null;
    },
  ) {}
}
