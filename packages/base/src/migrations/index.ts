import { CreateAccess1764300000000 } from "./1764300000000-create-access";
import { AddPasswordHash1764310000000 } from "./1764310000000-add-password-hash";
import { CreateProducts1764400000000 } from "./1764400000000-create-products";
import { CreateDecisioning1764500000000 } from "./1764500000000-create-decisioning";
import { CreateApplications1764600000000 } from "./1764600000000-create-applications";
import { CreateBookings1764700000000 } from "./1764700000000-create-bookings";
import { AddSignatureDelivery1764710000000 } from "./1764710000000-add-signature-delivery";
import { CreateRecommendations1764720000000 } from "./1764720000000-create-recommendations";
import { CreateAuditEvents1764730000000 } from "./1764730000000-create-audit-events";

/** All migrations in order. The API's data source runs these. */
export const migrations = [
  CreateAccess1764300000000,
  AddPasswordHash1764310000000,
  CreateProducts1764400000000,
  CreateDecisioning1764500000000,
  CreateApplications1764600000000,
  CreateBookings1764700000000,
  AddSignatureDelivery1764710000000,
  CreateRecommendations1764720000000,
  CreateAuditEvents1764730000000,
];
