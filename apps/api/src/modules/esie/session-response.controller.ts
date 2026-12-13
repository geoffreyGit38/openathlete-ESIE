import { ZodValidationPipe } from 'nestjs-zod';

import {
  Body,
  Controller,
  Delete,
  Param,
  ParseIntPipe,
  Put,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { Event } from '@openathlete/database';
import {
  MarkSessionSkippedDto,
  markSessionSkippedDtoSchema,
} from '@openathlete/shared';

import { JwtUser, UserTypeGuard } from '../auth';
import { AuthUser } from '../auth/decorators/user.decorator';
import { SessionResponseService } from './session-response.service';

@ApiTags('Event')
@Controller('event')
export class SessionResponseController {
  constructor(private readonly sessionResponses: SessionResponseService) {}

  @UseGuards(AuthGuard('jwt'), UserTypeGuard)
  @ApiBearerAuth()
  @Put(':eventId/skipped')
  @ApiOperation({
    summary: 'Answer that a training was not done',
    description:
      'The athlete (or their coach) says the planned session was not done, with an optional reason. It replaces a "done without a recording" answer, and the coaches are told.',
  })
  @ApiParam({ name: 'eventId', type: Number, example: 1 })
  @ApiResponse({ status: 200, description: 'Session marked not done' })
  @ApiResponse({ status: 400, description: 'Not a training' })
  @ApiResponse({ status: 404, description: 'Not found or not editable' })
  markSkipped(
    @JwtUser() user: AuthUser,
    @Param('eventId', ParseIntPipe) eventId: Event['eventId'],
    @Body(new ZodValidationPipe(markSessionSkippedDtoSchema))
    dto: MarkSessionSkippedDto,
  ) {
    return this.sessionResponses.markSkipped(user, eventId, dto);
  }

  @UseGuards(AuthGuard('jwt'), UserTypeGuard)
  @ApiBearerAuth()
  @Delete(':eventId/skipped')
  @ApiOperation({ summary: 'Withdraw a "not done" answer' })
  @ApiParam({ name: 'eventId', type: Number, example: 1 })
  @ApiResponse({ status: 200, description: 'Answer withdrawn' })
  @ApiResponse({ status: 400, description: 'Not a training' })
  @ApiResponse({ status: 404, description: 'Not found or not editable' })
  unmarkSkipped(
    @JwtUser() user: AuthUser,
    @Param('eventId', ParseIntPipe) eventId: Event['eventId'],
  ) {
    return this.sessionResponses.unmarkSkipped(user, eventId);
  }
}
