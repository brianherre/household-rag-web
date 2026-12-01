/** Stream event types, generated from the API's OpenAPI schema. */
import type { Schemas } from "./client";

export type RunStarted = Schemas["RunStarted"];
export type MessageDelta = Schemas["MessageDelta"];
export type RunCompleted = Schemas["RunCompleted"];
export type RunError = Schemas["RunError"];

/** Every event the run stream can send, discriminated on `type`. */
export type RunEvent = RunStarted | MessageDelta | RunCompleted | RunError;

export type Passage = Schemas["DocumentOut"];
export type Submission = Schemas["Submission"];
