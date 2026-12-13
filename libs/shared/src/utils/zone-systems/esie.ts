import { TRAINING_ZONE_TYPE } from '../../types/misc/core/training-zone-type.enum';

/**
 * Zone systems an athlete can train by. Coggan is OpenAthlete's own (zones
 * from FTP); ESIE is the French scale of Grappe et al. (1999), zones from
 * maximal aerobic power (PMA) and maximal heart rate (ESIE fork).
 */
export const ZONE_SYSTEMS = ['coggan', 'esie'] as const;
export type ZoneSystem = (typeof ZONE_SYSTEMS)[number];

/**
 * ESIE power zones, as shares of PMA. The published table leaves gaps
 * (I4 75-80 %, I5 about 100 %, I6 above 150 %, I7 250 %): the limits split
 * them, so every watt has a zone.
 * I1 < 50, I2 50-65, I3 65-75, I4 75-87, I5 87-125, I6 125-200, I7 > 200 %.
 */
export const ESIE_POWER_STARTS = [0, 0.5, 0.65, 0.75, 0.87, 1.25, 2];
/** I7 tops out at 250 % of PMA, the peak power of a sprint */
export const ESIE_POWER_CEILING_SHARE = 2.5;

/**
 * ESIE heart rate zones, as shares of maximal heart rate:
 * I1 < 75, I2 75-85, I3 85-92, I4 92-96, I5 > 96 %. Above I5 heart rate
 * says nothing of the effort: I6 and I7 have no heart rate zone.
 */
export const ESIE_HR_STARTS = [0, 0.75, 0.85, 0.92, 0.96];
export const ESIE_HR_CEILING = 250;

/** I1 to I7 */
export const ESIE_ZONE_NAMES = ['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7'];

/** The colours of the ESIE table coaches know, I1 to I7 */
export const ESIE_ZONE_COLORS = [
  '#22C55E',
  '#FACC15',
  '#22D3EE',
  '#2563EB',
  '#EF4444',
  '#D946EF',
  '#9CA3AF',
];

/**
 * What each zone feels like, by language (the API's language codes), for
 * zones the server creates. The web app has its own translated messages.
 */
export const ESIE_ZONE_LABELS: Record<string, string[]> = {
  FR: [
    'Légère',
    'Moyenne',
    'Soutenue',
    'Critique',
    'Sur-critique',
    'Sous-maximale',
    'Maximale',
  ],
  EN: [
    'Light',
    'Moderate',
    'Sustained',
    'Critical',
    'Supra-critical',
    'Sub-maximal',
    'Maximal',
  ],
  IT: [
    'Leggera',
    'Media',
    'Sostenuta',
    'Critica',
    'Sovra-critica',
    'Sub-massimale',
    'Massimale',
  ],
  ES: [
    'Ligera',
    'Media',
    'Sostenida',
    'Crítica',
    'Supracrítica',
    'Submáxima',
    'Máxima',
  ],
  PT_BR: [
    'Leve',
    'Moderada',
    'Sustentada',
    'Crítica',
    'Supracrítica',
    'Submáxima',
    'Máxima',
  ],
  DE: [
    'Leicht',
    'Mittel',
    'Zügig',
    'Kritisch',
    'Überkritisch',
    'Submaximal',
    'Maximal',
  ],
  PL: [
    'Lekka',
    'Średnia',
    'Mocna',
    'Krytyczna',
    'Nadkrytyczna',
    'Submaksymalna',
    'Maksymalna',
  ],
  NL: [
    'Licht',
    'Matig',
    'Stevig',
    'Kritiek',
    'Superkritiek',
    'Submaximaal',
    'Maximaal',
  ],
};

export interface EsieZone {
  name: string;
  index: number;
  min: number;
  max: number;
  color: string;
}

/** A zone name of the ESIE scale: I1 to I7 */
export const isEsieZoneName = (name: string) => /^I[1-7]$/.test(name.trim());

/**
 * The low, middle and high domains of ESIE zones, lowest first: below the
 * first ventilatory threshold I1-I2, between the thresholds I3-I4, above
 * I5 and up. Null when the zones are not the whole ESIE scale (7 power
 * zones or 5 heart rate zones named I1…).
 */
export function esieThreeZoneSplit(
  names: (string | undefined)[],
): [number, number, number] | null {
  if (!names.every((name) => name && isEsieZoneName(name))) return null;
  if (names.length === 7) return [2, 2, 3];
  if (names.length === 5) return [2, 2, 1];
  return null;
}

/**
 * The ESIE zones of a type from their reference: PMA in watts for power,
 * maximal heart rate in bpm for heart rate. Limits do not overlap: a zone
 * ends a watt or a beat before the next one starts. Null for a reference
 * that is not a number above zero, or a type ESIE has no zones of.
 */
export function esieZones(
  type: TRAINING_ZONE_TYPE,
  reference: number,
): EsieZone[] | null {
  if (!(reference > 0) || !Number.isFinite(reference)) return null;
  const shares =
    type === TRAINING_ZONE_TYPE.POWER
      ? ESIE_POWER_STARTS
      : type === TRAINING_ZONE_TYPE.HEARTRATE
        ? ESIE_HR_STARTS
        : null;
  if (!shares) return null;
  const starts = shares.map((share) => Math.round(share * reference));
  const ceiling =
    type === TRAINING_ZONE_TYPE.POWER
      ? Math.round(reference * ESIE_POWER_CEILING_SHARE)
      : Math.max(ESIE_HR_CEILING, Math.round(reference));
  return starts.map((min, index) => ({
    name: ESIE_ZONE_NAMES[index],
    index,
    min,
    max: index + 1 < starts.length ? starts[index + 1] - 1 : ceiling,
    color: ESIE_ZONE_COLORS[index],
  }));
}
