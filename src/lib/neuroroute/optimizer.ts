/** Self-optimizing per-tier confidence policy calibrator (pure TS, optional localStorage persistence). */
import type { Tier } from "./engine";

export interface PolicyCalibrationEvent {
  step: number;
  tier: Tier;
  oldTarget: number;
  newTarget: number;
  helpful: boolean;
  reason: string;
}

export interface PolicySnapshot {
  targets: Record<Tier, number>;
  helpfulCounts: Record<Tier, number>;
  needsDepthCounts: Record<Tier, number>;
  events: PolicyCalibrationEvent[];
}

export const DEFAULT_TIER_TARGETS: Record<Tier, number> = {
  EASY: 0.7,
  MODERATE: 0.78,
  HARD: 0.84,
  HIGH_RISK: 0.9,
};

const BOUNDS: Record<Tier, [number, number]> = {
  EASY: [0.62, 0.82],
  MODERATE: [0.7, 0.88],
  HARD: [0.78, 0.93],
  HIGH_RISK: [0.85, 0.96],
};

const STORAGE_KEY = "neuroroute_policy_state_v1";

function emptyCounts(): Record<Tier, number> {
  return { EASY: 0, MODERATE: 0, HARD: 0, HIGH_RISK: 0 };
}

export class PolicyOptimizer {
  private state: PolicySnapshot;

  constructor(initial?: Partial<PolicySnapshot>) {
    this.state = {
      targets: { ...DEFAULT_TIER_TARGETS, ...(initial?.targets ?? {}) },
      helpfulCounts: { ...emptyCounts(), ...(initial?.helpfulCounts ?? {}) },
      needsDepthCounts: { ...emptyCounts(), ...(initial?.needsDepthCounts ?? {}) },
      events: [...(initial?.events ?? [])],
    };
  }

  static loadFromStorage(): PolicyOptimizer {
    if (typeof window === "undefined" || !window.localStorage) return new PolicyOptimizer();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return new PolicyOptimizer();
      const parsed = JSON.parse(raw) as Partial<PolicySnapshot>;
      return new PolicyOptimizer(parsed);
    } catch {
      return new PolicyOptimizer();
    }
  }

  private persist(): void {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      /* ignore quota/private-mode storage errors */
    }
  }

  snapshot(): PolicySnapshot {
    return {
      targets: { ...this.state.targets },
      helpfulCounts: { ...this.state.helpfulCounts },
      needsDepthCounts: { ...this.state.needsDepthCounts },
      events: [...this.state.events],
    };
  }

  recordFeedback(tier: Tier, helpful: boolean, note = ""): PolicySnapshot {
    const oldTarget = this.state.targets[tier];
    const [minBound, maxBound] = BOUNDS[tier];
    const delta = helpful ? -0.01 : 0.025;
    const newTarget =
      Math.round(Math.max(minBound, Math.min(maxBound, oldTarget + delta)) * 1000) / 1000;
    if (helpful) this.state.helpfulCounts[tier] += 1;
    else this.state.needsDepthCounts[tier] += 1;

    this.state.targets[tier] = newTarget;
    const step = this.state.events.length + 1;
    const reason = helpful
      ? note || "Positive feedback relaxed threshold for faster, lower-cost routing"
      : note || "Negative feedback tightened threshold to trigger earlier escalation";
    this.state.events = [
      { step, tier, oldTarget, newTarget, helpful, reason },
      ...this.state.events,
    ].slice(0, 12);
    this.persist();
    return this.snapshot();
  }

  reset(): PolicySnapshot {
    this.state = {
      targets: { ...DEFAULT_TIER_TARGETS },
      helpfulCounts: emptyCounts(),
      needsDepthCounts: emptyCounts(),
      events: [],
    };
    this.persist();
    return this.snapshot();
  }
}
