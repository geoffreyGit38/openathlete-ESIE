import axios from 'axios';

import { ProviderAccount } from '@openathlete/database';

import { GarminProviderService } from '../providers-sync/providers/garmin.provider.service';
import {
  GarminNotificationMode,
  esieGarminSummaries,
} from './garmin-notification-mode';

// The FIT SDK is ESM, which Jest cannot load
jest.mock('../core/helpers/activity-file-parser.service', () => ({
  ActivityFileParserService: class {},
}));

jest.mock('axios', () => {
  const actual = jest.requireActual('axios');
  return {
    __esModule: true,
    ...actual,
    default: { ...actual, get: jest.fn() },
  };
});

const mockedGet = axios.get as jest.Mock;

const ping = {
  summaryType: 'dailies',
  callbackURL: 'https://apis.garmin.com/wellness-api/rest/dailies?token=t',
  entry: {},
};
const push = { summaryType: 'activities', entry: { activityId: 1 } };

describe('esieGarminSummaries', () => {
  const pulled = [{ summaryId: 'pulled' }];

  it.each<[GarminNotificationMode | undefined, unknown, unknown]>([
    [undefined, pulled, [push.entry]],
    ['both', pulled, [push.entry]],
    ['ping', pulled, null],
    ['push', null, [push.entry]],
  ])('%s: saves pings %j and pushes %j', async (mode, fromPing, fromPush) => {
    const pull = jest.fn().mockResolvedValue(pulled);

    await expect(esieGarminSummaries(ping, mode, pull)).resolves.toEqual(
      fromPing,
    );
    // A ping is always pulled: Garmin counts unpulled ones against the app
    expect(pull).toHaveBeenCalledWith(ping.callbackURL);

    pull.mockClear();
    await expect(esieGarminSummaries(push, mode, pull)).resolves.toEqual(
      fromPush,
    );
    expect(pull).not.toHaveBeenCalled();
  });
});

/**
 * Guards the hook in GarminProviderService.processNotification: if an
 * upstream merge drops it, pushed activities are lost again and this fails.
 */
describe('GarminProviderService with GARMIN_NOTIFICATION_MODE', () => {
  const account = {
    providerAccountId: 1,
    athleteId: 7,
    status: 'active',
    externalUserId: 'u1',
    accessToken: 'access',
    refreshToken: 'refresh',
    expiresAt: new Date(Date.now() + 3600_000),
    importActivitiesEnabled: true,
    importMetricsEnabled: true,
  } as unknown as ProviderAccount;

  const pushedActivity = {
    summaryType: 'activities',
    userId: 'u1',
    entry: {
      userId: 'u1',
      summaryId: '1',
      activityId: 1,
      startTimeInSeconds: 1,
      durationInSeconds: 600,
      activityType: 'RUNNING',
    },
  };

  function setup(accounts: ProviderAccount[], mode?: GarminNotificationMode) {
    const prisma = {
      providerAccount: { findMany: jest.fn().mockResolvedValue(accounts) },
      eventActivity: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn(),
    };
    const config = {
      get: jest.fn((key: string) =>
        key === 'GARMIN_NOTIFICATION_MODE' ? mode : undefined,
      ),
    };
    const queue = { addActivityImportJobs: jest.fn() };
    const service = new GarminProviderService(
      prisma as never,
      config as never,
      queue as never,
      {} as never,
    );
    const queuedIds = () =>
      queue.addActivityImportJobs.mock.calls.flatMap(([, activities]) =>
        (activities as { externalId: string }[]).map((a) => a.externalId),
      );
    return { service, prisma, queuedIds };
  }

  beforeEach(() => mockedGet.mockReset());

  it.each([undefined, 'both', 'push'] as const)(
    '%s: saves a pushed activity without pulling',
    async (mode) => {
      const { service, queuedIds } = setup([account], mode);

      await service.processNotification(pushedActivity, { lastAttempt: false });

      expect(mockedGet).not.toHaveBeenCalled();
      expect(queuedIds()).toEqual(['1']);
    },
  );

  // GHSA-9g8m-3434-chjh: a body could carry made-up activities
  it("ping: ignores pushed data, only a pull with the user's token is trusted", async () => {
    const { service, prisma, queuedIds } = setup([account], 'ping');

    await service.processNotification(pushedActivity, { lastAttempt: false });

    expect(mockedGet).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(queuedIds()).toEqual([]);
  });

  it('push: answers a ping without saving it', async () => {
    const { service, prisma } = setup([account], 'push');
    mockedGet.mockResolvedValue({
      data: [{ summaryId: 'd', calendarDate: '2026-10-27', steps: 1000 }],
    });

    await service.processNotification(
      { ...ping, userId: 'u1' },
      { lastAttempt: false },
    );

    expect(mockedGet).toHaveBeenCalledTimes(1);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('saves nothing pushed for an unknown user', async () => {
    const { service, queuedIds } = setup([], 'both');

    await service.processNotification(
      { ...pushedActivity, userId: 'gone' },
      { lastAttempt: false },
    );

    expect(queuedIds()).toEqual([]);
  });
});
