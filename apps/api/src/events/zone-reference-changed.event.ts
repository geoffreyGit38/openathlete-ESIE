/**
 * What an athlete's ESIE zones are computed from changed: their maximal
 * aerobic power, or their zone system turned to ESIE (ESIE fork). Maximal
 * heart rate changes come as HeartRateProfileChangedEvent.
 */
export class ZoneReferenceChangedEvent {
  static readonly SLUG = 'athlete.zone-reference-changed';

  constructor(public readonly payload: { athleteId: number }) {}
}
