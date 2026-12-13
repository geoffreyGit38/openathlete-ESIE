import { BadRequestException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { CaslAbilityFactory } from 'src/modules/auth';
import { AuthUser } from 'src/modules/auth/decorators/user.decorator';
import {
  DELETED_ATHLETE_ID,
  DELETED_USER_ID,
  accountFixtureSql,
} from 'src/modules/auth/services/account-deletion.fixture';
import { EventService } from 'src/modules/core/services/event.service';
import { TrainingLoadService } from 'src/modules/core/services/training-load.service';
import { PrismaService } from 'src/modules/prisma/services/prisma.service';

import { SessionDoneLoadService } from './session-done-load.service';
import { SessionResponseService } from './session-response.service';

// An ESM package Jest cannot load: Node's own require loads it for the export
jest.mock('@garmin/fitsdk', () =>
  process.getBuiltinModule('module').createRequire(__filename)(
    '@garmin/fitsdk',
  ),
);

const databaseUrl = process.env.INTEGRATION_DATABASE_URL;
if (!databaseUrl)
  throw new Error(
    'INTEGRATION_DATABASE_URL must point to a disposable test database',
  );

// The fixture's training (event 3001, training 3101) and its run (event 3002)
const TRAINING_EVENT_ID = 3001;
const TRAINING_ID = 3101;
const RUN_EVENT_ID = 3002;

describe('sessions answered without a recording (PostgreSQL)', () => {
  let prisma: PrismaService;
  let events: EventService;
  let responses: SessionResponseService;
  let loads: SessionDoneLoadService;
  let hasProfile = true;
  const athlete = {
    userId: DELETED_USER_ID,
    email: 'athlete@example.com',
    athlete: { athleteId: DELETED_ATHLETE_ID },
    coachAthletes: [],
  } as unknown as AuthUser;
  const training = () =>
    prisma.eventTraining.findUniqueOrThrow({
      where: { eventId: TRAINING_EVENT_ID },
      select: {
        doneAt: true,
        doneRpe: true,
        skippedAt: true,
        skipReason: true,
      },
    });
  const entries = () =>
    prisma.trainingLoadEntry.findMany({
      where: { trainingId: TRAINING_ID },
      select: {
        value: true,
        date: true,
        activityId: true,
        calculation: { select: { type: true } },
      },
      orderBy: { calculation: { type: 'asc' } },
    });

  beforeAll(async () => {
    prisma = new PrismaService({ datasourceUrl: databaseUrl });
    await prisma.$connect();
    const emitter = new EventEmitter2();
    events = new EventService(
      prisma,
      new CaslAbilityFactory(),
      emitter,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    responses = new SessionResponseService(
      prisma,
      new CaslAbilityFactory(),
      emitter,
    );
    loads = new SessionDoneLoadService(prisma, {
      getHeartRateProfile: async () =>
        hasProfile ? { hrMax: 200, hrRest: 50, gender: 'MALE' } : null,
    } as unknown as TrainingLoadService);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    hasProfile = true;
    const tables = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations'`;
    await prisma.$executeRawUnsafe(
      `TRUNCATE ${tables.map((t) => `"${t.table_name}"`).join(', ')} RESTART IDENTITY CASCADE`,
    );
    for (const sql of accountFixtureSql) await prisma.$executeRawUnsafe(sql);
    await prisma.eventTraining.updateMany({
      data: { relatedActivityId: null },
    });
  });

  it('keeps done and not done exclusive', async () => {
    await events.markSessionDone(athlete, TRAINING_EVENT_ID, { rpe: 0.5 });
    await responses.markSkipped(athlete, TRAINING_EVENT_ID, {
      reason: 'Sick',
    });
    expect(await training()).toMatchObject({
      doneAt: null,
      doneRpe: null,
      skippedAt: expect.any(Date),
      skipReason: 'Sick',
    });

    await events.markSessionDone(athlete, TRAINING_EVENT_ID, { rpe: 0.5 });
    expect(await training()).toMatchObject({
      doneAt: expect.any(Date),
      skippedAt: null,
      skipReason: null,
    });

    await responses.markSkipped(athlete, TRAINING_EVENT_ID, {});
    await responses.unmarkSkipped(athlete, TRAINING_EVENT_ID);
    expect(await training()).toMatchObject({ skippedAt: null, doneAt: null });
  });

  it('refuses a done answer without RPE when the coach asks for one', async () => {
    await prisma.athleteSettings.update({
      where: { athleteId: DELETED_ATHLETE_ID },
      data: { requireRpe: true },
    });
    await expect(
      events.markSessionDone(athlete, TRAINING_EVENT_ID, { duration: 600 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await events.markSessionDone(athlete, TRAINING_EVENT_ID, { rpe: 0.4 });
    expect((await training()).doneRpe).toBe(0.4);
  });

  it('turns the RPE and duration into load, on the session day', async () => {
    await events.markSessionDone(athlete, TRAINING_EVENT_ID, {
      duration: 3600,
      rpe: 0.5,
    });
    await loads.recompute(TRAINING_EVENT_ID);

    const [foster, trimp] = await entries();
    // Session RPE: 5 x 60 minutes
    expect(foster).toMatchObject({
      value: 300,
      activityId: null,
      calculation: { type: 'FOSTER_RPE' },
    });
    expect(foster.date.toISOString().slice(0, 10)).toBe('2026-01-06');
    expect(trimp.calculation.type).toBe('TRIMP');
    expect(trimp.value).toBeGreaterThan(0);
  });

  it('gives only the session RPE load without a heart rate profile', async () => {
    hasProfile = false;
    await events.markSessionDone(athlete, TRAINING_EVENT_ID, {
      duration: 1800,
      rpe: 0.6,
    });
    await loads.recompute(TRAINING_EVENT_ID);
    expect((await entries()).map((e) => e.calculation.type)).toEqual([
      'FOSTER_RPE',
    ]);
  });

  it('drops the load when the answer goes or a recording is linked', async () => {
    await events.markSessionDone(athlete, TRAINING_EVENT_ID, {
      duration: 1800,
      rpe: 0.6,
    });
    await loads.recompute(TRAINING_EVENT_ID);
    expect(await entries()).toHaveLength(2);

    await events.setRelatedActivity(athlete, TRAINING_EVENT_ID, RUN_EVENT_ID);
    await loads.recompute(TRAINING_EVENT_ID);
    expect(await entries()).toHaveLength(0);

    await events.unsetRelatedActivity(athlete, TRAINING_EVENT_ID);
    await loads.recompute(TRAINING_EVENT_ID);
    expect(await entries()).toHaveLength(2);

    await responses.markSkipped(athlete, TRAINING_EVENT_ID, {});
    await loads.recompute(TRAINING_EVENT_ID);
    expect(await entries()).toHaveLength(0);
  });
});
