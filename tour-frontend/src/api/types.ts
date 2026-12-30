/**
 * Short names for the models generated from the OpenAPI spec (`npm run generate:api`).
 * Never define API shapes by hand; change the spec instead.
 */
import type { components } from "./generated/schema";

type Schemas = components["schemas"];

export type HealthStatus = Schemas["HealthStatus"];
export type Problem = Schemas["Problem"];
