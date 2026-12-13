import { Injectable } from '@nestjs/common';

import { TrainingLoadCalculationType } from '@openathlete/database';

import {
  activityDayStart,
  estimatePlannedTrimp,
} from '../core/helpers/training-load';
import { TrainingLoadService } from '../core/services/training-load.service';
import { PrismaService } from '../prisma/services/prisma.service';

/**
 * Load of a planned session done without a recording (ESIE fork): young
 * athletes without a watch or a heart rate strap still build fitness.
 *
 * - Session RPE (Foster): RPE (0-10) x minutes, when they gave an RPE.
 * - TRIMP: the same estimate as for a planned session, from the duration and
 *   the RPE, when the heart rate profile is known. Form and fitness read TRIMP.
 *
 * A linked activity wins: the session then has no load of its own.
 */
@Injectable()
export class SessionDoneLoadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly trainingLoad: TrainingLoadService,
  ) {}

  async recompute(eventId: number): Promise<void> {
    const training = await this.prisma.eventTraining.findUnique({
      where: { eventId },
      select: {
        eventTrainingId: true,
        doneAt: true,
        doneDuration: true,
        doneRpe: true,
        goalDuration: true,
        relatedActivityId: true,
        event: {
          select: {
            startDate: true,
            athleteId: true,
            athlete: { select: { user: { select: { timeZone: true } } } },
          },
        },
      },
    });
    if (!training) return;
    const { eventTrainingId } = training;
    const athleteId = training.event.athleteId;
    const duration = training.doneDuration ?? training.goalDuration;
    const counts =
      !!training.doneAt &&
      training.relatedActivityId === null &&
      athleteId !== null &&
      !!duration &&
      duration > 0;

    const loads: {
      type: TrainingLoadCalculationType;
      value: number;
      metadata: object;
    }[] = [];
    if (counts && athleteId !== null && duration) {
      if (training.doneRpe != null) {
        loads.push({
          type: TrainingLoadCalculationType.FOSTER_RPE,
          value: training.doneRpe * 10 * (duration / 60),
          metadata: {
            calculationType: 'FOSTER_RPE',
            rpe: training.doneRpe * 10,
            duration,
            source: 'SESSION_DONE_WITHOUT_RECORDING',
          },
        });
      }
      const profile = await this.trainingLoad.getHeartRateProfile(athleteId);
      const trimp = profile
        ? estimatePlannedTrimp(duration, training.doneRpe, profile)
        : null;
      if (trimp != null) {
        loads.push({
          type: TrainingLoadCalculationType.TRIMP,
          value: trimp,
          metadata: {
            calculationType: 'TRIMP',
            duration,
            rpe: training.doneRpe == null ? null : training.doneRpe * 10,
            source: 'SESSION_DONE_WITHOUT_RECORDING',
          },
        });
      }
    }

    const date = activityDayStart(
      training.event.startDate,
      training.event.athlete?.user.timeZone,
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.trainingLoadEntry.deleteMany({
        where: { trainingId: eventTrainingId },
      });
      for (const load of loads) {
        const calculation = await tx.trainingLoadCalculation.upsert({
          where: { athleteId_type: { athleteId: athleteId!, type: load.type } },
          create: { athleteId: athleteId!, type: load.type },
          update: {},
        });
        await tx.trainingLoadEntry.create({
          data: {
            calculationId: calculation.trainingLoadCalculationId,
            trainingId: eventTrainingId,
            date,
            value: load.value,
            metadata: load.metadata,
          },
        });
      }
    });
  }

  /** Every session an athlete marked done: their heart rate profile changed */
  async recomputeAthlete(athleteId: number): Promise<void> {
    const trainings = await this.prisma.eventTraining.findMany({
      where: {
        doneAt: { not: null },
        relatedActivityId: null,
        event: { athleteId },
      },
      select: { eventId: true },
    });
    for (const { eventId } of trainings) await this.recompute(eventId);
  }
}
