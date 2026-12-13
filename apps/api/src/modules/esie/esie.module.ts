import { Module } from '@nestjs/common';

import { AuthModule } from '../auth';
import { CoreModule } from '../core';
import { NotificationModule } from '../notification';
import { EsieZonesController } from './esie-zones.controller';
import { EsieZonesListener } from './esie-zones.listener';
import { EsieZonesService } from './esie-zones.service';
import { SessionDoneLoadService } from './session-done-load.service';
import { SessionResponseController } from './session-response.controller';
import { SessionResponseListener } from './session-response.listener';
import { SessionResponseService } from './session-response.service';

/**
 * What the ESIE fork adds to OpenAthlete, kept apart so upstream updates
 * merge cleanly: sessions answered without a recording, ESIE zones.
 */
@Module({
  imports: [AuthModule, CoreModule, NotificationModule],
  controllers: [SessionResponseController, EsieZonesController],
  providers: [
    SessionResponseService,
    SessionDoneLoadService,
    SessionResponseListener,
    EsieZonesService,
    EsieZonesListener,
  ],
})
export class EsieModule {}
