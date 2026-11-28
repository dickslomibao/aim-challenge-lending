import { Body, Controller, HttpCode, Post, UseGuards } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";

import { AccessService } from "./access.service";
import { LoginDto } from "./dto/user.dto";

@Controller("auth")
export class AuthController {
  constructor(private readonly access: AccessService) {}

  /** Email + password sign-in. Limited per account and per account + client (login-limits.ts). */
  @Post("login")
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  login(@Body() dto: LoginDto) {
    return this.access.login(dto.email, dto.password);
  }
}
