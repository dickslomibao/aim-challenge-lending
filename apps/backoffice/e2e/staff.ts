import path from "node:path";

/** The seeded staff (packages/base/src/access/seed.ts); every password is 12345678. */
export const STAFF = {
  paolo: { name: "Paolo Tan", email: "paolo.tan@whitebank.test" },
  ben: { name: "Ben Ocampo", email: "ben.ocampo@whitebank.test" },
  rina: { name: "Rina Aquino", email: "rina.aquino@whitebank.test" },
  marco: { name: "Marco Bautista", email: "marco.bautista@whitebank.test" },
  lara: { name: "Lara Gomez", email: "lara.gomez@whitebank.test" },
  leo: { name: "Leo Santiago", email: "leo.santiago@whitebank.test" },
  diane: { name: "Diane Yu", email: "diane.yu@whitebank.test" },
} as const;

export type StaffKey = keyof typeof STAFF;

export const sessionFile = (who: StaffKey) => path.join(__dirname, ".auth", `${who}.json`);
