import { ApiBearerAuth } from "@nestjs/swagger";
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { CurrentUser, PermissionsGuard, RequirePermission, type Principal } from "@whitebank/core";

import { wantsPage } from "../common/paging";
import { AccessService } from "./access.service";
import { P } from "./catalog";
import { InviteUserDto, SetStatusDto, UpdateUserDto } from "./dto/user.dto";

@Controller()
// Tells Swagger to send the Authorize token on every endpoint here (PermissionsGuard needs it).
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
export class AccessController {
  constructor(private readonly access: AccessService) {}

  /** The caller: any active user. */
  @Get("me")
  me(@CurrentUser() me: Principal) {
    return this.access.me(me);
  }

  @Get("users")
  @RequirePermission(P.usersView)
  /** With `page` or `pageSize`: one page with the total (q, role, status); without: every user. */
  users(@CurrentUser() me: Principal, @Query() query: Record<string, unknown>) {
    return wantsPage(query)
      ? this.access.listUsersPage(me.tenantId, query)
      : this.access.listUsers(me.tenantId);
  }

  @Post("users")
  @RequirePermission(P.usersManage)
  invite(@CurrentUser() me: Principal, @Body() dto: InviteUserDto) {
    return this.access.invite(me, dto);
  }

  @Patch("users/:id")
  @RequirePermission(P.usersManage)
  update(@CurrentUser() me: Principal, @Param("id") id: string, @Body() dto: UpdateUserDto) {
    return this.access.update(me, id, dto);
  }

  @Patch("users/:id/status")
  @HttpCode(200)
  @RequirePermission(P.usersManage)
  setStatus(@CurrentUser() me: Principal, @Param("id") id: string, @Body() dto: SetStatusDto) {
    return this.access.setStatus(me, id, dto.status);
  }

  @Get("roles")
  // Managing users means assigning roles, so user managers may read them too.
  @RequirePermission(P.rolesView, P.usersManage)
  roles(@CurrentUser() me: Principal) {
    return this.access.listRoles(me.tenantId);
  }

  @Get("permissions")
  @RequirePermission(P.permissionsView)
  permissions() {
    return this.access.listPermissions();
  }
}
