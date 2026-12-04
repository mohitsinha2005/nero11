/** Business-impact maths. Inputs should come from the MEASURED real-model benchmark, never from assumptions. */
export interface ImpactInput {
  monthlyQueries: number;
  fixedCostPerQuery: number;
  adaptiveCostPerQuery: number;
  platformCostMonthly: number;
}
export interface ImpactResult {
  fixedMonthly: number;
  adaptiveMonthly: number;
  netMonthlySaving: number;
  savingPct: number;
  netAnnualSaving: number;
  /** Monthly queries needed before savings cover the platform cost; null if there is no per-query saving. */
  breakEvenQueries: number | null;
}

const clean = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);

export function projectImpact(i: ImpactInput): ImpactResult {
  const q = clean(i.monthlyQueries);
  const fixed = clean(i.fixedCostPerQuery);
  const adaptive = clean(i.adaptiveCostPerQuery);
  const platform = clean(i.platformCostMonthly);
  const fixedMonthly = q * fixed;
  const adaptiveMonthly = q * adaptive + platform;
  const net = fixedMonthly - adaptiveMonthly;
  const perQuery = fixed - adaptive;
  return {
    fixedMonthly,
    adaptiveMonthly,
    netMonthlySaving: net,
    savingPct: fixedMonthly > 0 ? net / fixedMonthly : 0,
    netAnnualSaving: net * 12,
    breakEvenQueries: perQuery > 0 ? Math.ceil(platform / perQuery) : null,
  };
}
