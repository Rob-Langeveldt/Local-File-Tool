import { z } from "zod";
import type { ChartImage } from "./build";

const storedChart = z.object({
  kind: z.enum(["legal", "organisational"]),
  mime: z.enum(["image/png", "image/jpeg", "image/gif"]),
  base64: z.string().max(6_000_000),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

/** Leest de bij de import bewaarde Charts-afbeeldingen (jsonb) veilig uit. Ongeldige items vallen weg. */
export function readCharts(value: unknown): ChartImage[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const r = storedChart.safeParse(v);
    if (!r.success) return [];
    return [{ kind: r.data.kind, mime: r.data.mime, width: r.data.width, height: r.data.height, data: new Uint8Array(Buffer.from(r.data.base64, "base64")) }];
  });
}
