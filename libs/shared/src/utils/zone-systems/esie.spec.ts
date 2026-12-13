import { describe, expect, it } from 'vitest';

import { TRAINING_ZONE_TYPE } from '../../types/misc/core/training-zone-type.enum';
import { esieThreeZoneSplit, esieZones, isEsieZoneName } from './esie';

describe('ESIE zones', () => {
  it('splits a PMA of 300 W into seven contiguous zones', () => {
    const zones = esieZones(TRAINING_ZONE_TYPE.POWER, 300)!;
    expect(zones.map(({ name, min, max }) => [name, min, max])).toEqual([
      ['I1', 0, 149],
      ['I2', 150, 194],
      ['I3', 195, 224],
      ['I4', 225, 260],
      ['I5', 261, 374],
      ['I6', 375, 599],
      ['I7', 600, 750],
    ]);
    for (let i = 1; i < zones.length; i++) {
      expect(zones[i].min).toBe(zones[i - 1].max + 1);
    }
  });

  it('gives five heart rate zones from the maximal heart rate', () => {
    const zones = esieZones(TRAINING_ZONE_TYPE.HEARTRATE, 200)!;
    expect(zones.map(({ name, min, max }) => [name, min, max])).toEqual([
      ['I1', 0, 149],
      ['I2', 150, 169],
      ['I3', 170, 183],
      ['I4', 184, 191],
      ['I5', 192, 250],
    ]);
  });

  it('has no pace zones and refuses a missing reference', () => {
    expect(esieZones(TRAINING_ZONE_TYPE.PACE, 4)).toBeNull();
    expect(esieZones(TRAINING_ZONE_TYPE.POWER, 0)).toBeNull();
    expect(esieZones(TRAINING_ZONE_TYPE.POWER, Number.NaN)).toBeNull();
  });

  it('splits ESIE zones at the ventilatory thresholds', () => {
    expect(
      esieThreeZoneSplit(['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7']),
    ).toEqual([2, 2, 3]);
    expect(esieThreeZoneSplit(['I1', 'I2', 'I3', 'I4', 'I5'])).toEqual([
      2, 2, 1,
    ]);
    expect(
      esieThreeZoneSplit(['Zone 1', 'Zone 2', 'Zone 3', 'Zone 4', 'Zone 5']),
    ).toBeNull();
    expect(esieThreeZoneSplit([undefined, 'I2', 'I3', 'I4', 'I5'])).toBeNull();
  });

  it('recognises zone names', () => {
    expect(isEsieZoneName('I4')).toBe(true);
    expect(isEsieZoneName('Zone 4')).toBe(false);
    expect(isEsieZoneName('I8')).toBe(false);
  });
});
