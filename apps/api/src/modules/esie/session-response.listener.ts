import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';

import { CoachActivityNoticeEvent } from '../../events/coach-activity-notice.event';
import { HeartRateProfileChangedEvent } from '../../events/heart-rate-profile-changed.event';
import { SessionResponseChangedEvent } from '../../events/session-response-changed.event';
import { SessionDoneLoadService } from './session-done-load.service';

/** Load and coach notice of a session answered without a recording */
@Injectable()
export class SessionResponseListener {
  private readonly logger = new Logger(SessionResponseListener.name);

  constructor(
    private readonly loads: SessionDoneLoadService,
    private readonly emitter: EventEmitter2,
  ) {}

  @OnEvent(SessionResponseChangedEvent.SLUG, { async: true })
  async handle({ payload }: SessionResponseChangedEvent) {
    try {
      await this.loads.recompute(payload.eventId);
    } catch {
      this.logger.error(
        `Load of session ${payload.eventId} could not be computed`,
      );
    }
    if (payload.kind && payload.actorUserId) {
      this.emitter.emit(
        CoachActivityNoticeEvent.SLUG,
        new CoachActivityNoticeEvent({
          eventId: payload.eventId,
          kind: payload.kind === 'DONE' ? 'SESSION_DONE' : 'SESSION_SKIPPED',
          // Each answer is new: a changed answer refreshes the unread notice
          deliveryKey: `${payload.eventId}:${Date.now()}`,
          actorUserId: payload.actorUserId,
          rpe: payload.rpe,
        }),
      );
    }
  }

  @OnEvent(HeartRateProfileChangedEvent.SLUG, { async: true })
  async handleProfile({ payload }: HeartRateProfileChangedEvent) {
    try {
      await this.loads.recomputeAthlete(payload.athleteId);
    } catch {
      this.logger.error('Loads of sessions done without a recording failed');
    }
  }
}
