import { subject } from '@casl/ability';

import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { MetricType } from '@openathlete/database';
import { UpdateAthleteSettingsDto } from '@openathlete/shared';

import { CaslAbilityFactory } from 'src/modules/auth';
import { AuthUser } from 'src/modules/auth/decorators/user.decorator';
import { PrismaService } from 'src/modules/prisma/services/prisma.service';

import { ZoneReferenceChangedEvent } from '../../../events/zone-reference-changed.event';

@Injectable()
export class AthleteSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly abilities: CaslAbilityFactory,
    @Optional() private readonly eventEmitter?: EventEmitter2,
  ) {}

  async getSettingsForAthlete(user: AuthUser, athleteId: number) {
    const ability = await this.abilities.getFor({ user });
    // Check access to athlete
    const athlete = await this.prisma.athlete.findUnique({
      where: { athleteId: athleteId },
    });
    if (!athlete) throw new NotFoundException('Athlete not found');
    if (!ability.can('read', subject('Athlete', athlete))) {
      throw new ForbiddenException('Not allowed to access this athlete');
    }

    const settings = await this.prisma.athleteSettings.findUnique({
      where: { athleteId: athleteId },
    });
    if (settings) return settings;

    // The first pages of a new account ask for the settings at the same
    // time: ON CONFLICT DO NOTHING lets every request create them, and
    // read back the same row, instead of failing on the unique key
    await this.prisma.athleteSettings.createMany({
      data: [{ athleteId }],
      skipDuplicates: true,
    });
    return this.prisma.athleteSettings.findUniqueOrThrow({
      where: { athleteId: athleteId },
    });
  }

  async updateSettings(
    user: AuthUser,
    athleteId: number,
    dto: UpdateAthleteSettingsDto,
  ) {
    const ability = await this.abilities.getFor({ user });
    // Check access to athlete
    const athlete = await this.prisma.athlete.findUnique({
      where: { athleteId: athleteId },
    });
    if (!athlete) throw new NotFoundException('Athlete not found');
    if (!ability.can('update', subject('Athlete', athlete))) {
      throw new ForbiddenException('Not allowed to update this athlete');
    }

    const pinnedMetrics = dto.pinnedMetrics && [
      ...new Set(dto.pinnedMetrics as MetricType[]),
    ];

    const dismissedRecordSuspects = dto.dismissedRecordSuspects && [
      ...new Set(dto.dismissedRecordSuspects),
    ];

    // Upsert settings
    const settings = await this.prisma.athleteSettings.upsert({
      where: { athleteId: athleteId },
      create: {
        athleteId: athleteId,
        requireRpe: dto.requireRpe ?? false,
        requireComment: dto.requireComment ?? false,
        requireFeedbackQuestions: dto.requireFeedbackQuestions ?? true,
        ...(pinnedMetrics && { pinnedMetrics }),
        ...(dismissedRecordSuspects && { dismissedRecordSuspects }),
        ...(dto.zoneSystem !== undefined && { zoneSystem: dto.zoneSystem }),
      },
      update: {
        ...(dto.zoneSystem !== undefined && { zoneSystem: dto.zoneSystem }),
        ...(dto.requireRpe !== undefined && { requireRpe: dto.requireRpe }),
        ...(dto.requireComment !== undefined && {
          requireComment: dto.requireComment,
        }),
        ...(dto.requireFeedbackQuestions !== undefined && {
          requireFeedbackQuestions: dto.requireFeedbackQuestions,
        }),
        ...(pinnedMetrics && { pinnedMetrics }),
        ...(dismissedRecordSuspects && { dismissedRecordSuspects }),
      },
    });

    // Turning to ESIE computes the zones from the latest PMA and HR max
    if (dto.zoneSystem === 'esie') {
      this.eventEmitter?.emit(
        ZoneReferenceChangedEvent.SLUG,
        new ZoneReferenceChangedEvent({ athleteId }),
      );
    }

    return settings;
  }
}
