import type { SpendTotal } from '../api/client';

export interface Totals {
  requests: number;
  promptTokens: number;
  completionTokens: number;
  costMicros: number;
}

/** sumTotals adds up report rows. */
export function sumTotals(rows: SpendTotal[]): Totals {
  const sum: Totals = { requests: 0, promptTokens: 0, completionTokens: 0, costMicros: 0 };
  for (const row of rows) {
    sum.requests += row.requests ?? 0;
    sum.promptTokens += row.prompt_tokens ?? 0;
    sum.completionTokens += row.completion_tokens ?? 0;
    sum.costMicros += row.cost_micros ?? 0;
  }
  return sum;
}
