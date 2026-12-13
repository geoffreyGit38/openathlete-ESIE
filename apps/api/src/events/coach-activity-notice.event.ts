export type CoachActivityNoticeKind =
  | 'COMMENT'
  | 'RPE'
  | 'ACTIVITY'
  // A planned session answered without a recording (ESIE fork)
  | 'SESSION_DONE'
  | 'SESSION_SKIPPED';

/** Notices about a planned session rather than a recorded activity */
export const SESSION_NOTICE_KINDS: readonly CoachActivityNoticeKind[] = [
  'SESSION_DONE',
  'SESSION_SKIPPED',
];

export class CoachActivityNoticeEvent {
  static readonly SLUG = 'coach.activity.notice';
  constructor(
    public readonly payload: {
      eventId: number;
      kind: CoachActivityNoticeKind;
      deliveryKey: string;
      actorUserId?: number;
      rpe?: number | null;
      // Thread the comment was written in: its participants already saw it
      sourceThreadId?: number;
    },
  ) {}
}
