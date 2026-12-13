import { subject } from '@casl/ability';

import {
  Controller,
  ForbiddenException,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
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

import { CaslAbilityFactory, JwtUser, UserTypeGuard } from '../auth';
import { AuthUser } from '../auth/decorators/user.decorator';
import { PrismaService } from '../prisma/services/prisma.service';
import { EsieZonesService } from './esie-zones.service';

@ApiTags('Training Zone')
@Controller('athlete')
export class EsieZonesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly abilities: CaslAbilityFactory,
    private readonly zones: EsieZonesService,
  ) {}

  @UseGuards(AuthGuard('jwt'), UserTypeGuard)
  @ApiBearerAuth()
  @Post(':athleteId/esie-zones/recalculate')
  @ApiOperation({
    summary: "Recalculate an ESIE athlete's zones now",
    description:
      'Rewrites the I1-I7 power zones from the latest PMA and the I1-I5 heart rate zones from the latest maximal heart rate, as a new value of either does in the background. Nothing changes for an athlete who does not train by ESIE.',
  })
  @ApiParam({ name: 'athleteId', type: Number })
  @ApiResponse({ status: 201, description: 'The zone types rewritten' })
  async recalculate(
    @JwtUser() user: AuthUser,
    @Param('athleteId', ParseIntPipe) athleteId: number,
  ) {
    const athlete = await this.prisma.athlete.findUnique({
      where: { athleteId },
    });
    if (!athlete) throw new NotFoundException('Athlete not found');
    const ability = await this.abilities.getFor({ user });
    if (!ability.can('update', subject('Athlete', athlete))) {
      throw new ForbiddenException('Not allowed to update this athlete');
    }
    return { rewritten: await this.zones.recalculate(athleteId) };
  }
}
