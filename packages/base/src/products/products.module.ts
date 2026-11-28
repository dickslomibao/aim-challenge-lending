import { Module } from "@nestjs/common";

import { AccessModule } from "../access/access.module";
import { ProductsController } from "./products.controller";
import { ProductsService } from "./products.service";

/**
 * Loan products (read-only). Needs a `CORE_PRODUCT_CATALOG` provider from the app (the
 * simulated core in apps/api), and the access module for the permission guard.
 */
@Module({
  imports: [AccessModule],
  controllers: [ProductsController],
  providers: [ProductsService],
})
export class ProductsModule {}
