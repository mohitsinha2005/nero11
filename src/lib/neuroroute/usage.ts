/** Server-side FinOps helpers: response cache, daily spend cap and aggregate usage counters. Pure, no I/O. */

/** Small TTL + LRU cache. */
export class TtlCache<T> {
  private map = new Map<string, { value: T; at: number }>();
  constructor(
    private max = 200,
    private ttlMs = 10 * 60 * 1000,
    private now: () => number = Date.now,
  ) {}
  get(key: string): { value: T; ageMs: number } | null {
    const hit = this.map.get(key);
    if (!hit) return null;
    const age = this.now() - hit.at;
    if (age > this.ttlMs) {
      this.map.delete(key);
      return null;
    }
    this.map.delete(key); // refresh recency
    this.map.set(key, hit);
    return { value: hit.value, ageMs: age };
  }
  set(key: string, value: T) {
    this.map.delete(key);
    this.map.set(key, { value, at: this.now() });
    while (this.map.size > this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }
  get size() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
}

/** Daily (UTC) spend cap that protects the API key from runaway cost. */
export class SpendGuard {
  private day = "";
  private spent = 0;
  constructor(
    public capUsd: number,
    private now: () => number = Date.now,
  ) {}
  private roll() {
    const d = new Date(this.now()).toISOString().slice(0, 10);
    if (d !== this.day) {
      this.day = d;
      this.spent = 0;
    }
  }
  canSpend(): boolean {
    this.roll();
    return this.spent < this.capUsd;
  }
  add(costUsd: number) {
    this.roll();
    if (Number.isFinite(costUsd) && costUsd > 0) this.spent += costUsd;
  }
  get spentUsd() {
    this.roll();
    return this.spent;
  }
}

export interface UsageSnapshot {
  since: string;
  requests: number;
  cacheHits: number;
  cacheHitRate: number;
  totalCostUsd: number;
  avgLatencyMs: number;
  escalationRate: number;
  lowConfidenceRate: number;
  tiers: Record<string, number>;
}

/** Aggregate counters only: no queries or answers are stored. */
export class UsageTracker {
  private requests = 0;
  private cacheHits = 0;
  private cost = 0;
  private latency = 0;
  private escalated = 0;
  private lowConf = 0;
  private tiers: Record<string, number> = {};
  private since = new Date().toISOString();
  record(
    r: {
      tier: string;
      costUsd: number;
      latencyMs: number;
      escalations: number;
      confidence: number;
    },
    cached: boolean,
  ) {
    this.requests++;
    if (cached) this.cacheHits++;
    this.cost += r.costUsd;
    this.latency += r.latencyMs;
    if (r.escalations > 0) this.escalated++;
    if (r.confidence < 0.5) this.lowConf++;
    this.tiers[r.tier] = (this.tiers[r.tier] ?? 0) + 1;
  }
  snapshot(): UsageSnapshot {
    const n = this.requests;
    return {
      since: this.since,
      requests: n,
      cacheHits: this.cacheHits,
      cacheHitRate: n ? this.cacheHits / n : 0,
      totalCostUsd: this.cost,
      avgLatencyMs: n ? this.latency / n : 0,
      escalationRate: n ? this.escalated / n : 0,
      lowConfidenceRate: n ? this.lowConf / n : 0,
      tiers: { ...this.tiers },
    };
  }
}
