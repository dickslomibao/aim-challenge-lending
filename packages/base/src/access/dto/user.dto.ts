import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from "class-validator";

import type { UserStatus } from "../entities";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
const DECIMAL = /^\d{1,13}(\.\d{1,2})?$/;
const code = (c: string) => ({ context: { code: c } });

/** POST /users. Role-dependent rules (limit) are checked in the service. */
export class InviteUserDto {
  @ApiProperty({ example: "Ana Cruz", maxLength: 120 })
  @Transform(trim)
  @IsString(code("name_required"))
  @IsNotEmpty(code("name_required"))
  @MaxLength(120, code("name_too_long"))
  name!: string;

  @ApiProperty({ example: "ana.cruz@whitebank.test", description: "Unique per bank" })
  @Transform(trim)
  @IsEmail({}, code("email_invalid"))
  email!: string;

  @ApiProperty({
    example: "loanOfficer",
    description:
      "Role key, e.g. one of the seeded templates: [loanOfficer, approver, opsMaker, opsChecker, tenantAdmin]",
  })
  @IsString(code("role_required"))
  @IsNotEmpty(code("role_required"))
  roleKey!: string;

  /** Decimal string in PHP, e.g. "1000000.00" (ADR-003 R5). Only for roles that approve. */
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: null,
    description:
      'PHP decimal string, e.g. "250000.00". Required for roles that approve, else omit or null.',
  })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @Matches(DECIMAL, code("limit_format"))
  approvalLimit?: string | null;
}

/** PATCH /users/:id. Every field optional; omitted fields keep their value. */
export class UpdateUserDto {
  @ApiPropertyOptional({ example: "Ben O. Ocampo", maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString(code("name_required"))
  @IsNotEmpty(code("name_required"))
  @MaxLength(120, code("name_too_long"))
  name?: string;

  @ApiPropertyOptional({ example: "ben.ocampo@whitebank.test" })
  @IsOptional()
  @Transform(trim)
  @IsEmail({}, code("email_invalid"))
  email?: string;

  @ApiPropertyOptional({ example: "approver", description: "Role key" })
  @IsOptional()
  @IsString(code("role_required"))
  @IsNotEmpty(code("role_required"))
  roleKey?: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: "150000.00",
    description: "PHP decimal string. Required for roles that approve; null removes it.",
  })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @Matches(DECIMAL, code("limit_format"))
  approvalLimit?: string | null;

  @ApiPropertyOptional({ enum: ["active", "inactive"], example: "active" })
  @IsOptional()
  @IsIn(["active", "inactive"], code("status_invalid"))
  status?: UserStatus;
}

/** PATCH /users/:id/status. */
export class SetStatusDto {
  @ApiProperty({ enum: ["active", "inactive"], example: "inactive" })
  @IsIn(["active", "inactive"], code("status_invalid"))
  status!: UserStatus;
}

/** POST /auth/login. Swagger pre-fills the demo tenant admin (seeded, demo password). */
export class LoginDto {
  @ApiProperty({ example: "leo.santiago@whitebank.test", description: "Work email" })
  @Transform(trim)
  @IsEmail({}, code("email_invalid"))
  email!: string;

  @ApiProperty({ example: "12345678", description: "Password (demo accounts use 12345678)" })
  @IsString(code("password_required"))
  @IsNotEmpty(code("password_required"))
  @MaxLength(200)
  password!: string;
}

/** Response shapes. */
export type UserView = {
  id: string;
  name: string;
  email: string;
  roleKey: string;
  approvalLimit: string | null;
  status: UserStatus;
};

export type RoleView = {
  key: string;
  name: string;
  description: string;
  isTemplate: boolean;
  permissions: string[];
};

export type PermissionView = {
  key: string;
  title: string;
  area: string;
  level: "view" | "manage";
  description: string;
};

export type LoginView = { token: string; expiresAt: string; user: MeView };

export type MeView = {
  id: string;
  name: string;
  email: string;
  roleKey: string;
  permissions: string[];
  /** Current authority limit as a decimal string; null when the user has none. */
  authorityLimit: string | null;
};
