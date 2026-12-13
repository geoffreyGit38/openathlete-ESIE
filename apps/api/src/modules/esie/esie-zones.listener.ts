import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { HeartRateProfileChangedEvent } from '../../events/heart-rate-profile-changed.event';
import { ZoneReferenceChangedEvent } from '../../events/zone-reference-changed.event';
import { EsieZonesService } from './esie-zones.service';

/** A new PMA or maximal heart rate rewrites an ESIE athlete's zones */
@Injectable()
export class EsieZonesListener {
  private readonly logger = new Logger(EsieZonesListener.name);

  constructor(private readonly zones: EsieZonesService) {}

  @OnEvent(ZoneReferenceChangedEvent.SLUG, { async: true })
  async onReference({ payload }: ZoneReferenceChangedEvent) {
    await this.recalculate(payload.athleteId);
  }

  @OnEvent(HeartRateProfileChangedEvent.SLUG, { async: true })
  async onHeartRate({ payload }: HeartRateProfileChangedEvent) {
    await this.recalculate(payload.athleteId);
  }

  private async recalculate(athleteId: number) {
    try {
      await this.zones.recalculate(athleteId);
    } catch {
      this.logger.error(`ESIE zones of athlete ${athleteId} not recalculated`);
    }
  }
}
