import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { ThrottlerModule } from "@nestjs/throttler";
import { TypeOrmModule } from "@nestjs/typeorm";
import { PermissionsGuard, PRINCIPAL_RESOLVER } from "@whitebank/core";

import { AuditRecorderModule } from "../audit/audit-recorder.module";
import { AccessController } from "./access.controller";
import { AccessService } from "./access.service";
import { AuthController } from "./auth.controller";
import { readAuthSecret } from "./auth-secret";
import { accessEntities } from "./entities";
import { loginThrottlers } from "./login-limits";

@Module({
  imports: [
    TypeOrmModule.forFeature(accessEntities),
    AuditRecorderModule,
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: readAuthSecret(),
        signOptions: { expiresIn: "8h", algorithm: "HS256" },
      }),
    }),
    // Sign-in limits per account and per account + client (see login-limits.ts).
    ThrottlerModule.forRootAsync({ useFactory: () => loginThrottlers() }),
  ],
  controllers: [AuthController, AccessController],
  providers: [
    AccessService,
    { provide: PRINCIPAL_RESOLVER, useExisting: AccessService },
    PermissionsGuard,
  ],
  exports: [AccessService, PRINCIPAL_RESOLVER, PermissionsGuard],
})
export class AccessModule {}
