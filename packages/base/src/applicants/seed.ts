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
  },
  {
    ...APPLICANT_SEED.joel,
    dateOfBirth: "1996-02-20",
    employer: "Freelance designer",
    email: "joel.reyes@example.test",
    mobile: "+63 917 555 0102",
  },
  {
    ...APPLICANT_SEED.rosa,
    dateOfBirth: "1979-09-03",
    employer: "Villanueva Trading",
    email: "rosa.villanueva@example.test",
    mobile: "+63 917 555 0103",
  },
] as const;

/**
 * Inserts the applicants once; existing rows keep their details and only gain the contact
 * fields (synthetic `example.test` addresses). Run after `seedAccess`.
 */
export async function seedApplicants(db: DataSource): Promise<void> {
  for (const a of APPLICANTS) {
    await db.query(
      `INSERT INTO applicants (id, tenant_id, full_name, date_of_birth, employer, email, mobile)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET email = COALESCE(applicants.email, EXCLUDED.email),
                                      mobile = COALESCE(applicants.mobile, EXCLUDED.mobile)`,
      [a.id, SEED.tenant, a.name, a.dateOfBirth, a.employer, a.email, a.mobile],
    );
  }
}
