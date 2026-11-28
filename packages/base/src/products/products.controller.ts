import { Controller, Get, Param, UseGuards } from "@nestjs/common";
import { ApiBearerAuth } from "@nestjs/swagger";
import { CurrentUser, PermissionsGuard, RequirePermission, type Principal } from "@whitebank/core";

import { ProductsService } from "./products.service";

/** Read-only product catalog (the MVP seeds its products). */
@Controller("products")
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @RequirePermission("products.view")
  list(@CurrentUser() me: Principal) {
    return this.products.list(me.tenantId);
  }

  @Get(":code")
  @RequirePermission("products.view")
  get(@CurrentUser() me: Principal, @Param("code") code: string) {
    return this.products.get(me.tenantId, code);
  }
}
