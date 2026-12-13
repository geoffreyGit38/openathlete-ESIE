import { Injectable, Logger, Optional } from '@nestjs/common';

import { MetricType, TrainingZoneType } from '@openathlete/database';
import {
  ESIE_ZONE_LABELS,
  TRAINING_ZONE_TYPE,
  esieZones,
} from '@openathlete/shared';

import { PushNotificationService } from '../notification/services/push-notification.service';
import { PrismaService } from '../prisma/services/prisma.service';

const REFERENCES = [
  { type: TrainingZoneType.POWER, metric: MetricType.PMA_CYCLING },
  { type: TrainingZoneType.HEARTRATE, metric: MetricType.HR_MAX },
] as const;

const PUSH: Record<string, (reference: string) => [string, string]> = {
  FR: (r) => ['Zones ESIE recalculées', `Vos zones suivent maintenant : ${r}`],
  EN: (r) => ['ESIE zones updated', `Your zones now follow: ${r}`],
  IT: (r) => ['Zone ESIE aggiornate', `Le tue zone ora seguono: ${r}`],
  ES: (r) => ['Zonas ESIE actualizadas', `Tus zonas siguen ahora: ${r}`],
  PT_BR: (r) => ['Zonas ESIE atualizadas', `Suas zonas agora seguem: ${r}`],
  DE: (r) => ['ESIE-Zonen aktualisiert', `Deine Zonen folgen jetzt: ${r}`],
  PL: (r) => [
    'Strefy ESIE zaktualizowane',
    `Twoje strefy opierają się teraz na: ${r}`,
  ],
  NL: (r) => ['ESIE-zones bijgewerkt', `Je zones volgen nu: ${r}`],
};

/**
 * Keeps an ESIE athlete's zones on their latest PMA and maximal heart rate
 * (ESIE fork): a new test value rewrites I1-I7 at once, whoever entered it.
 *
 * Zones are rewritten in place, in index order: their ids stay, so the steps
 * of planned sessions that target I4 still target I4, with its new limits.
 * Adjustments made by hand are replaced too.
 */
@Injectable()
export class EsieZonesService {
  private readonly logger = new Logger(EsieZonesService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly push?: PushNotificationService,
  ) {}

  /** Recalculates the zones of an ESIE athlete; returns the types rewritten */
  async recalculate(athleteId: number): Promise<TrainingZoneType[]> {
    const athlete = await this.prisma.athlete.findUnique({
      where: { athleteId },
      select: {
        settings: { select: { zoneSystem: true } },
        user: { select: { userId: true, language: true } },
        coachAthletes: { select: { userId: true } },
      },
    });
    if (athlete?.settings?.zoneSystem !== 'esie') return [];
    const language = athlete.user?.language ?? 'EN';
    const labels = ESIE_ZONE_LABELS[language] ?? ESIE_ZONE_LABELS.EN;

    const rewritten: TrainingZoneType[] = [];
    const references: string[] = [];
    for (const { type, metric } of REFERENCES) {
      // The latest by date: an older test entered later does not win
      const latest = await this.prisma.athleteMetric.findFirst({
        where: { athleteId, type: metric },
        orderBy: { date: 'desc' },
        select: { value: true, date: true },
      });
      const zones =
        latest && esieZones(type as TRAINING_ZONE_TYPE, latest.value);
      if (!latest || !zones) continue;
      const changed = await this.rewrite(athleteId, type, zones, labels);
      if (changed) {
        rewritten.push(type);
        references.push(
          `${metric === MetricType.PMA_CYCLING ? 'PMA' : 'FC max'} ${Math.round(latest.value)} ${metric === MetricType.PMA_CYCLING ? 'W' : 'bpm'}`,
        );
      }
    }
    if (!rewritten.length) return [];

    // Time in zones depends on the zones: the background job reads it again
    await this.prisma.eventActivity.updateMany({
      where: { event: { athleteId } },
      data: { intensityVersion: 0 },
    });
    const [title, body] = (PUSH[language] ?? PUSH.EN)(references.join(', '));
    const userIds = [
      ...new Set([
        ...(athlete.user ? [athlete.user.userId] : []),
        ...athlete.coachAthletes.map((coach) => coach.userId),
      ]),
    ];
    // Without Firebase, nothing is sent: the editor shows the reference
    await this.push
      ?.sendPushNotificationToUsers(userIds, title, body, {
        type: 'esie_zones',
        athleteId: String(athleteId),
      })
      .catch(() => this.logger.warn('ESIE zones push not sent'));
    return rewritten;
  }

  /** Whether the zones of the type changed */
  private async rewrite(
    athleteId: number,
    type: TrainingZoneType,
    zones: NonNullable<ReturnType<typeof esieZones>>,
    labels: string[],
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.trainingZone.findMany({
        where: { athleteId, type },
        include: { values: true },
        orderBy: { index: 'asc' },
      });
      const same =
        existing.length === zones.length &&
        zones.every((zone, index) => {
          const row = existing[index];
          return (
            row.name === zone.name &&
            row.values.length === 1 &&
            row.values[0].min === zone.min &&
            row.values[0].max === zone.max
          );
        });
      if (same) return false;

      for (const [index, zone] of zones.entries()) {
        const data = {
          name: zone.name,
          description: labels[index] ?? '',
          index,
          color: zone.color,
        };
        const row = existing[index];
        if (row) {
          await tx.trainingZone.update({
            where: { trainingZoneId: row.trainingZoneId },
            data,
          });
          await tx.trainingZoneValue.deleteMany({
            where: { trainingZoneId: row.trainingZoneId },
          });
          await tx.trainingZoneValue.create({
            data: {
              trainingZoneId: row.trainingZoneId,
              min: zone.min,
              max: zone.max,
              sports: [],
            },
          });
        } else {
          await tx.trainingZone.create({
            data: {
              ...data,
              type,
              athleteId,
              values: {
                create: [{ min: zone.min, max: zone.max, sports: [] }],
              },
            },
          });
        }
      }
      // ESIE has fewer zones than the athlete had: the extra ones go
      const extra = existing
        .slice(zones.length)
        .map((row) => row.trainingZoneId);
      if (extra.length) {
        await tx.trainingZoneValue.deleteMany({
          where: { trainingZoneId: { in: extra } },
        });
        await tx.trainingZone.deleteMany({
          where: { trainingZoneId: { in: extra } },
        });
      }
      return true;
    });
  }
}
