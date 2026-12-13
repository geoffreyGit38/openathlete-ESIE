import { z } from 'zod';

/** A planned session the athlete says they did not do, and why if they like */
export const markSessionSkippedDtoSchema = z.object({
  reason: z.string().trim().max(500).nullish(),
});

export type MarkSessionSkippedDto = z.infer<typeof markSessionSkippedDtoSchema>;
