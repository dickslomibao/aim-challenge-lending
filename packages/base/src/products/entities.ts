import { Column, CreateDateColumn, Entity, PrimaryColumn, PrimaryGeneratedColumn } from "typeorm";

/** numeric columns stay strings end to end (ADR-003 R5). */
const decimal = { from: (v: string | null) => v, to: (v: string | null) => v };

/** A loan product's identity (docs/ERD.md). Terms live in versions. */
@Entity("products")
export class ProductEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("uuid", { name: "tenant_id" }) tenantId!: string;
  @Column("text") code!: string;
  @Column("text") name!: string;
  @Column("text", { name: "core_product_code" }) coreProductCode!: string;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
}

export type ProductVersionStatus = "draft" | "published" | "superseded";

/** The terms of one product version; a change creates a new row (LND-PC-005, PC-006). */
@Entity("product_versions")
export class ProductVersionEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("uuid", { name: "product_id" }) productId!: string;
  @Column("int") version!: number;
  @Column("text") status!: ProductVersionStatus;
  @Column("numeric", { name: "min_amount", precision: 15, scale: 2, transformer: decimal })
  minAmount!: string;
  @Column("numeric", { name: "max_amount", precision: 15, scale: 2, transformer: decimal })
  maxAmount!: string;
  @Column("int", { name: "min_tenor_months" }) minTenorMonths!: number;
  @Column("int", { name: "max_tenor_months" }) maxTenorMonths!: number;
  @Column("text", { array: true }) channels!: string[];
  @Column("boolean") secured!: boolean;
  @Column("timestamptz", { name: "effective_from" }) effectiveFrom!: Date;
  @Column("uuid", { name: "published_by", nullable: true }) publishedBy!: string | null;
}

/** Monthly add-on interest rate in percent for one risk grade of one version (LND-PC-002). */
@Entity("product_rates")
export class ProductRateEntity {
  @PrimaryColumn("uuid", { name: "product_version_id" }) productVersionId!: string;
  @PrimaryColumn("char", { name: "risk_grade", length: 1 }) riskGrade!: string;
  @Column("numeric", {
    name: "monthly_add_on_rate",
    precision: 5,
    scale: 2,
    transformer: decimal,
  })
  monthlyAddOnRate!: string;
}

export const productEntities = [ProductEntity, ProductVersionEntity, ProductRateEntity];
