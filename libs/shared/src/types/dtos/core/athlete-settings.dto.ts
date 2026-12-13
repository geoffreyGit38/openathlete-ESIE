import { z } from 'zod';

import { ZONE_SYSTEMS } from '../../../utils/zone-systems/esie';
import { METRIC_TYPE } from '../../misc';

export const updateAthleteSettingsDtoSchema = z.object({
  requireRpe: z.boolean().optional(),
  requireComment: z.boolean().optional(),
  requireFeedbackQuestions: z.boolean().optional(),
  /** ESIE fork: Coggan or ESIE zones, null for OpenAthlete's default */
  zoneSystem: z.enum(ZONE_SYSTEMS).nullable().optional(),
  pinnedMetrics: z
    .array(z.nativeEnum(METRIC_TYPE))
    .max(Object.values(METRIC_TYPE).length)
    .optional(),
  dismissedRecordSuspects: z
    .array(z.number().int().positive())
    .max(5000)
    .optional(),
});

export type UpdateAthleteSettingsDto = z.infer<
  typeof updateAthleteSettingsDtoSchema
>;
