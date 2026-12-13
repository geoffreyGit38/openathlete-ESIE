import { MetricType, TrainingZoneType } from '@openathlete/database';

import {
  DELETED_ATHLETE_ID,
  accountFixtureSql,
} from 'src/modules/auth/services/account-deletion.fixture';
import { PrismaService } from 'src/modules/prisma/services/prisma.service';

import { EsieZonesService } from './esie-zones.service';

const databaseUrl = process.env.INTEGRATION_DATABASE_URL;
if (!databaseUrl)
  throw new Error(
    'INTEGRATION_DATABASE_URL must point to a disposable test database',
  );

// The fixture's heart rate zone, a Z1 the athlete made by hand
const HAND_MADE_ZONE_ID = 2201;

describe('ESIE zones follow the latest PMA and HR max (PostgreSQL)', () => {
  let prisma: PrismaService;
  let service: EsieZonesService;

  const metric = (type: MetricType, value: number, date: string) =>
    prisma.athleteMetric.create({
      data: {
        athleteId: DELETED_ATHLETE_ID,
        type,
        value,
        date: new Date(`${date}T00:00:00Z`),
      },
    });
  const zones = (type: TrainingZoneType) =>
    prisma.trainingZone.findMany({
      where: { athleteId: DELETED_ATHLETE_ID, type },
      include: { values: { select: { min: true, max: true } } },
      orderBy: { index: 'asc' },
    });
  const useEsie = () =>
    prisma.athleteSettings.update({
      where: { athleteId: DELETED_ATHLETE_ID },
      data: { zoneSystem: 'esie' },
    });

  beforeAll(async () => {
    prisma = new PrismaService({ datasourceUrl: databaseUrl });
    await prisma.$connect();
    service = new EsieZonesService(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    const tables = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations'`;
    await prisma.$executeRawUnsafe(
      `TRUNCATE ${tables.map((t) => `"${t.table_name}"`).join(', ')} RESTART IDENTITY CASCADE`,
    );
    for (const sql of accountFixtureSql) await prisma.$executeRawUnsafe(sql);
  });

  it('leaves a Coggan athlete alone', async () => {
    await metric(MetricType.PMA_CYCLING, 300, '2026-01-10');
    expect(await service.recalculate(DELETED_ATHLETE_ID)).toEqual([]);
    expect(await zones(TrainingZoneType.POWER)).toEqual([]);
  });

  it('writes I1-I7 from the PMA, then keeps their ids on a new test', async () => {
    await useEsie();
    await metric(MetricType.PMA_CYCLING, 300, '2026-01-10');

    expect(await service.recalculate(DELETED_ATHLETE_ID)).toEqual([
      TrainingZoneType.POWER,
    ]);
    const first = await zones(TrainingZoneType.POWER);
    expect(first.map((zone) => zone.name)).toEqual([
      'I1',
      'I2',
      'I3',
      'I4',
      'I5',
      'I6',
      'I7',
    ]);
    expect(first[3].values).toEqual([{ min: 225, max: 260 }]);
    // No HR max yet: the hand-made heart rate zone stays
    expect(
      (await zones(TrainingZoneType.HEARTRATE)).map((z) => z.trainingZoneId),
    ).toEqual([HAND_MADE_ZONE_ID]);

    // Nothing new: nothing rewritten
    expect(await service.recalculate(DELETED_ATHLETE_ID)).toEqual([]);

    await metric(MetricType.PMA_CYCLING, 320, '2026-03-01');
    expect(await service.recalculate(DELETED_ATHLETE_ID)).toEqual([
      TrainingZoneType.POWER,
    ]);
    const second = await zones(TrainingZoneType.POWER);
    expect(second.map((zone) => zone.trainingZoneId)).toEqual(
      first.map((zone) => zone.trainingZoneId),
    );
    expect(second[3].values).toEqual([{ min: 240, max: 277 }]);
  });

  it('keeps the latest test when an older one is entered later', async () => {
    await useEsie();
    await metric(MetricType.PMA_CYCLING, 300, '2026-01-10');
    await service.recalculate(DELETED_ATHLETE_ID);

    await metric(MetricType.PMA_CYCLING, 250, '2025-06-01');
    expect(await service.recalculate(DELETED_ATHLETE_ID)).toEqual([]);
    expect((await zones(TrainingZoneType.POWER))[3].values).toEqual([
      { min: 225, max: 260 },
    ]);
  });

  it('rewrites the heart rate zones from the HR max, the hand-made one included', async () => {
    await useEsie();
    await metric(MetricType.HR_MAX, 200, '2026-01-10');

    expect(await service.recalculate(DELETED_ATHLETE_ID)).toEqual([
      TrainingZoneType.HEARTRATE,
    ]);
    const heartRate = await zones(TrainingZoneType.HEARTRATE);
    expect(heartRate[0].trainingZoneId).toBe(HAND_MADE_ZONE_ID);
    expect(
      heartRate.map((zone) => [
        zone.name,
        zone.values[0].min,
        zone.values[0].max,
      ]),
    ).toEqual([
      ['I1', 0, 149],
      ['I2', 150, 169],
      ['I3', 170, 183],
      ['I4', 184, 191],
      ['I5', 192, 250],
    ]);
  });
});
