import {
  Body,
  Controller,
  Get,
  Patch,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../../auth/JwtAuthGuard';
import { Roles } from '../../../auth/roles.decorator';
import { RolesGuard } from '../../../auth/roles.guard';
import { UpdateRolePermissionsDto } from '../dto/update-role-permissions.dto';
import { CreateManagedAccountDto } from '../dto/create-managed-account.dto';
import { UpdateManagedAccountStatusDto } from '../dto/update-managed-account-status.dto';
import { AccessControlService } from '../services/access-control.service';

@Controller('access-control')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AccessControlController {
  constructor(private readonly accessControlService: AccessControlService) {}

  @Get('roles')
  getRoleMatrix() {
    return this.accessControlService.getRoleMatrix();
  }

  @Get('accounts')
  findManagedAccounts() {
    return this.accessControlService.findManagedAccounts();
  }

  @Get('accounts/options')
  getAccountOptions() {
    return this.accessControlService.getAccountOptions();
  }

  @Post('accounts')
  createManagedAccount(@Body() body: CreateManagedAccountDto) {
    return this.accessControlService.createManagedAccount(body);
  }

  @Patch('accounts/:userId/status')
  updateManagedAccountStatus(
    @Param('userId', ParseIntPipe) userId: number,
    @Body() body: UpdateManagedAccountStatusDto,
  ) {
    return this.accessControlService.updateManagedAccountStatus(
      userId,
      body.activo,
    );
  }

  @Put('roles/:roleId/permissions')
  updateRolePermissions(
    @Param('roleId', ParseIntPipe) roleId: number,
    @Body() body: UpdateRolePermissionsDto,
  ) {
    return this.accessControlService.updateRolePermissions(
      roleId,
      body.permissions,
    );
  }
}
