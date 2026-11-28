import { CreateAccess1764300000000 } from "./1764300000000-create-access";
import { AddPasswordHash1764310000000 } from "./1764310000000-add-password-hash";
import { CreateProducts1764400000000 } from "./1764400000000-create-products";
import { CreateDecisioning1764500000000 } from "./1764500000000-create-decisioning";

/** All migrations in order. The API's data source runs these. */
export const migrations = [
  CreateAccess1764300000000,
  AddPasswordHash1764310000000,
  CreateProducts1764400000000,
  CreateDecisioning1764500000000,
];
