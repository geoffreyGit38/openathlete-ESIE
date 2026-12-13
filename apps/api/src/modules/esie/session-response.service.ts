import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Event, EventType } from '@openathlete/database';
import { MarkSessionSkippedDto } from '@openathlete/shared';

import { SessionResponseChangedEvent } from '../../events/session-response-changed.event';
import { CaslAbilityFactory } from '../auth';
import { AuthUser } from '../auth/decorators/user.decorator';
import { accessibleBy } from '../auth/services/casl-prisma';
import { PrismaService } from '../prisma/services/prisma.service';

/**
 * The athlete's "not done" answer for a planned session, next to the "done
 * without a recording" one of EventService (ESIE fork). The two exclude each
 * other: each clears the other.
 */
@Injectable()
export class SessionResponseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly abilities: CaslAbilityFactory,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async markSkipped(
    user: AuthUser,
    eventId: Event['eventId'],
    dto: MarkSessionSkippedDto,
  ): Promise<void> {
    await this.findTrainingToUpdate(user, eventId);
    await this.prisma.eventTraining.update({
      where: { eventId },
      data: {
        skippedAt: new Date(),
        skipReason: dto.reason || null,
        doneAt: null,
        doneDuration: null,
        doneRpe: null,
        doneNote: null,
      },
    });
    this.eventEmitter.emit(
      SessionResponseChangedEvent.SLUG,
      new SessionResponseChangedEvent({
        eventId,
        actorUserId: user.userId,
        kind: 'SKIPPED',
      }),
    );
  }

  async unmarkSkipped(user: AuthUser, eventId: Event['eventId']) {
    await this.findTrainingToUpdate(user, eventId);
    await this.prisma.eventTraining.update({
      where: { eventId },
      data: { skippedAt: null, skipReason: null },
    });
  }

  private async findTrainingToUpdate(user: AuthUser, eventId: number) {
    const ability = await this.abilities.getFor({ user });
    const event = await this.prisma.event.findFirst({
      where: {
        AND: [{ eventId }, accessibleBy(ability, 'update').Event],
      },
    });
    if (!event) throw new NotFoundException('Event not found');
    if (event.type !== EventType.TRAINING) {
      throw new BadRequestException('eventId must refer to a training');
    }
    return event;
  }
}
