/** What the graph on Home shows. Kept as the setting `graph`. */
export type GraphKind = "line" | "area" | "bars";
export type GraphRange = "30" | "month" | "since";
export interface GraphChoice {
  kind: GraphKind;
  range: GraphRange;
  /** The first day of the month it starts at, for `since`. */
  since: string;
  /** null: every account that is money to spend, also ones added later. */
  accounts: string[] | null;
}
export const GRAPH: GraphChoice = { kind: "line", range: "30", since: "", accounts: null };

export function readGraph(text: string): GraphChoice {
  if (!text) return GRAPH;
  try {
    return { ...GRAPH, ...(JSON.parse(text) as Partial<GraphChoice>) };
  } catch {
    return GRAPH;
  }
}

/** The setting after an account got another name. */
export function renameInGraph(text: string, old: string, name: string): string {
  const g = readGraph(text);
  if (!g.accounts?.some((a) => a.toLowerCase() === old.toLowerCase())) return text;
  return JSON.stringify({ ...g, accounts: g.accounts.map((a) => (a.toLowerCase() === old.toLowerCase() ? name : a)) });
}
