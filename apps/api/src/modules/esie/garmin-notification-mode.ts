import { Logger } from '@nestjs/common';

import type { GarminNotificationJobData } from '../queue/queue.service';

/**
 * Which Garmin notifications are saved, set by GARMIN_NOTIFICATION_MODE to
 * match the Garmin portal. Upstream OpenAthlete saves pings only.
 */
export type GarminNotificationMode = 'ping' | 'push' | 'both';

const logger = new Logger('GarminNotificationMode');

/**
 * The summaries a Garmin notification brings, or null when none is saved.
 * A ping is pulled with the user's token. A push carries its data, trusted
 * because the webhook URL holds GARMIN_WEBHOOK_SECRET. In push mode a ping
 * is still pulled, since Garmin counts unpulled pings, but nothing is saved.
 */
export async function esieGarminSummaries<T>(
  notification: Pick<
    GarminNotificationJobData,
    'summaryType' | 'callbackURL' | 'entry'
  >,
  mode: GarminNotificationMode | undefined = 'both',
  pull: (callbackURL: string) => Promise<T[]>,
): Promise<T[] | null> {
  const { summaryType, callbackURL, entry } = notification;
  if (callbackURL) {
    const pulled = await pull(callbackURL);
    return mode === 'push' ? null : pulled;
  }
  if (mode === 'ping') {
    logger.debug(
      `Garmin ${summaryType} push ignored: GARMIN_NOTIFICATION_MODE is ping`,
    );
    return null;
  }
  return [entry as T];
}
