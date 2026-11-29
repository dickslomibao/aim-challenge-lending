import type { DataSource } from "typeorm";

import { SEED } from "../access/seed";
import { APPLICANT_SEED } from "./seed-ids";

/**
 * Synthetic applicants (challenge rule: synthetic data only). Dates of birth keep all three
 * within the age rule (21–65) until at least 2041. Employers are assumptions.
 */
export const APPLICANTS = [
  {
    ...APPLICANT_SEED.maria,
    dateOfBirth: "1990-05-12",
    employer: "Ayala Land Inc.",
    email: "maria.santos@example.test",
    mobile: "+63 917 555 0101",
    // Her WhiteBank savings account (a core customer since 2020).
    disbursementAccount: "001234567890",
  },
  {
    ...APPLICANT_SEED.joel,
    dateOfBirth: "1996-02-20",
    employer: "Freelance designer",
    email: "joel.reyes@example.test",
    mobile: "+63 917 555 0102",
    // An account at another bank he named (not a WhiteBank customer).
    disbursementAccount: "009876543210",
  },
  {
    ...APPLICANT_SEED.rosa,
    dateOfBirth: "1979-09-03",
    employer: "Villanueva Trading",
    email: "rosa.villanueva@example.test",
    mobile: "+63 917 555 0103",
    disbursementAccount: "005551234567",
  },
] as const;

/**
 * Inserts the applicants once; existing rows keep their details and only gain the contact
 * fields (synthetic `example.test` addresses) and the disbursement account the borrower chose.
 * Run after `seedAccess`.
 */
export async function seedApplicants(db: DataSource): Promise<void> {
  for (const a of APPLICANTS) {
    await db.query(
      `INSERT INTO applicants (id, tenant_id, full_name, date_of_birth, employer, email, mobile,
         disbursement_account)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET email = COALESCE(applicants.email, EXCLUDED.email),
         mobile = COALESCE(applicants.mobile, EXCLUDED.mobile),
         disbursement_account = COALESCE(applicants.disbursement_account,
                                         EXCLUDED.disbursement_account)`,
      [
        a.id,
        SEED.tenant,
        a.name,
        a.dateOfBirth,
        a.employer,
        a.email,
        a.mobile,
        a.disbursementAccount,
      ],
    );
  }
}
