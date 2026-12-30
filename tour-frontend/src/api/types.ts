/**
 * Short names for the models generated from the OpenAPI spec (`npm run generate:api`).
 * Never define API shapes by hand; change the spec instead.
 */
import type { components } from "./generated/schema";

type Schemas = components["schemas"];

export type Classification = Schemas["Classification"];
export type Edition = Schemas["Edition"];
export type EntryData = Schemas["EntryData"];
export type FinalResults = Schemas["FinalResultsInput"];
export type MyEntry = Schemas["MyEntry"];
export type Participant = Schemas["Participant"];
export type PlayerDetail = Schemas["PlayerDetail"];
export type Problem = Schemas["Problem"];
export type PublicEntry = Schemas["PublicEntry"];
export type PublishedStageResult = Schemas["PublishedStageResult"];
export type Rider = Schemas["Rider"];
export type ScoringRule = Schemas["ScoringRule"];
export type StageHistory = Schemas["StageHistory"];
export type Standings = Schemas["Standings"];
