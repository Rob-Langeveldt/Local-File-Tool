import "server-only";
import { createHash } from "node:crypto";
import type { GeneralQuestion } from "./schema";

/** Vingerafdruk van een General-antwoord: wijzigt het antwoord, dan vervalt de beoordeling. */
export function generalAnswerHash(q: GeneralQuestion): string {
  return createHash("sha256").update(JSON.stringify([q.question, q.answer, q.explanation])).digest("hex").slice(0, 32);
}
