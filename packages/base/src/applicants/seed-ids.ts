/**
 * Seeded applicants (synthetic, challenge rule: synthetic data only). Fixed IDs so the simulators
 * in this release and the applicants table in the F1 change refer to the same people.
 */
export const APPLICANT_SEED = {
  maria: { id: "50000000-0000-4000-8000-000000000001", name: "Maria Santos" },
  joel: { id: "50000000-0000-4000-8000-000000000002", name: "Joel Reyes" },
  rosa: { id: "50000000-0000-4000-8000-000000000003", name: "Rosa Villanueva" },
} as const;
