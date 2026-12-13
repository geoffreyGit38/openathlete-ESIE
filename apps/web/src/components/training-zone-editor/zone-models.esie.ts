import { m } from '@/paraglide/messages';

import {
  ESIE_HR_STARTS,
  ESIE_POWER_STARTS,
  ESIE_ZONE_COLORS,
  ESIE_ZONE_NAMES,
  TRAINING_ZONE_TYPE,
} from '@openathlete/shared';

import type { ModelZone, ZoneModel } from './zone-models';

const ESIE_LABELS = [
  m.zones_esie_i1,
  m.zones_esie_i2,
  m.zones_esie_i3,
  m.zones_esie_i4,
  m.zones_esie_i5,
  m.zones_esie_i6,
  m.zones_esie_i7,
];

const ESIE_ROLES: [ModelZone['role'], ModelZone['merged']][] = [
  ['recovery', 0],
  ['endurance', 1],
  ['tempo', 2],
  ['threshold', 3],
  ['vo2max', 4],
  ['anaerobic', 4],
  ['neuromuscular', 4],
];

const esieZone = (index: number): ModelZone => ({
  id: String(index + 1),
  role: ESIE_ROLES[index][0],
  merged: ESIE_ROLES[index][1],
  name: ESIE_ZONE_NAMES[index],
  label: ESIE_LABELS[index],
  color: ESIE_ZONE_COLORS[index],
});

/**
 * ESIE (Grappe et al. 1999), the scale of French cycling: power as shares
 * of maximal aerobic power, heart rate as shares of maximal heart rate. The
 * limits come from libs/shared, which the API also recalculates zones with.
 */
export const ESIE_MODEL: ZoneModel = {
  id: 'esie',
  // Shown on the model's chip
  author: 'ESIE (Grappe)',
  source:
    "Échelle de Sensation de l'Intensité de l'Effort (Grappe et al. 1999)",
  tables: [
    {
      type: TRAINING_ZONE_TYPE.POWER,
      sport: 'bike',
      zones: ESIE_POWER_STARTS.map((_, index) => esieZone(index)),
      starts: ESIE_POWER_STARTS,
      reference: 'pma',
      whole: true,
    },
    {
      type: TRAINING_ZONE_TYPE.HEARTRATE,
      // A cycling scale: offered for cycling sets only
      sport: 'bike',
      zones: ESIE_HR_STARTS.map((_, index) => esieZone(index)),
      starts: ESIE_HR_STARTS,
      reference: 'hrMax',
      whole: true,
    },
  ],
};
