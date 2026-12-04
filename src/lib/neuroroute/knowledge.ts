// Knowledge base ported from the original NeuroRoute data/knowledge_base.json
export interface KbDoc {
  id: string;
  title: string;
  domain: string;
  tags: string[];
  content: string;
}
export const KNOWLEDGE_BASE: KbDoc[] = [
  {
    id: "kb-01",
    title: "Transformer Attention Complexity",
    domain: "ai_systems",
    tags: ["transformer", "attention", "complexity", "kv-cache", "llm"],
    content:
      "Standard self-attention scales quadratically O(n^2 * d) with sequence length n and hidden dimension d. FlashAttention reduces HBM memory reads via tiling, while Grouped-Query Attention (GQA) and KV-cache quantization shrink inference memory bandwidth bottlenecks.",
  },
  {
    id: "kb-02",
    title: "Speculative Decoding and Adaptive Routing",
    domain: "ai_systems",
    tags: ["speculative decoding", "routing", "inference", "latency", "cost"],
    content:
      "Adaptive inference pipelines combine lightweight draft or router models with conditional escalation. Easy queries finish on small 1B-3B models in ~100ms, while low-confidence or high-entropy predictions escalate to larger models or verifier passes, cutting average cost by 50-75%.",
  },
  {
    id: "kb-03",
    title: "Retrieval-Augmented Generation (RAG) Best Practices",
    domain: "ai_systems",
    tags: ["rag", "retrieval", "embeddings", "grounding", "hallucination"],
    content:
      "RAG reduces factual hallucinations by retrieving top-k domain passages before generation. Hybrid sparse (BM25/TF-IDF) plus dense vector retrieval improves recall on exact identifiers, error codes, and specialized terminology.",
  },
  {
    id: "kb-04",
    title: "Microservices Circuit Breaker Pattern",
    domain: "distributed_systems",
    tags: ["circuit breaker", "resilience", "microservices", "timeout", "fallback"],
    content:
      "A circuit breaker wraps downstream service calls in Closed, Open, and Half-Open states. When failure rates exceed a threshold (e.g., 50% over 10 requests), the breaker trips Open to fail fast and protect thread pools before probing recovery in Half-Open state.",
  },
  {
    id: "kb-05",
    title: "Distributed Consensus: Raft vs Paxos",
    domain: "distributed_systems",
    tags: ["raft", "paxos", "consensus", "leader election", "replication"],
    content:
      "Raft decomposes consensus into leader election, log replication, and safety invariants, requiring a majority quorum (floor(N/2) + 1) to commit entries. Multi-Paxos offers similar fault tolerance (surviving f failures with 2f+1 nodes) but allows out-of-order log slots.",
  },
  {
    id: "kb-06",
    title: "Zero-Trust API Security Guidelines",
    domain: "security",
    tags: ["security", "zero trust", "oauth", "jwt", "mtls", "auth"],
    content:
      "Zero-trust architectures enforce mutual TLS (mTLS) for service-to-service traffic, short-lived OAuth2/JWT tokens validated via JWKS, strict RBAC/ABAC policy checks at every hop, and rate limiting with audit logging.",
  },
  {
    id: "kb-07",
    title: "Prompt Injection and LLM Guardrails",
    domain: "security",
    tags: ["prompt injection", "guardrails", "llm security", "verification"],
    content:
      "Defense against prompt injection separates untrusted retrieved context from system instructions, applies input/output schema validation, restricts tool permissions via least privilege, and uses a secondary verifier model for high-risk actions.",
  },
  {
    id: "kb-08",
    title: "Clinical Drug Interaction Screening Protocol",
    domain: "healthcare",
    tags: ["medical", "clinical", "warfarin", "aspirin", "bleeding", "interaction", "dosage"],
    content:
      "Co-administration of anticoagulants (such as warfarin) with antiplatelets or NSAIDs (such as aspirin or ibuprofen) significantly increases gastrointestinal and intracranial bleeding risk. High-risk clinical queries require multi-source verification and explicit clinician escalation disclaimers.",
  },
  {
    id: "kb-09",
    title: "FDA SaMD Risk Classification",
    domain: "healthcare",
    tags: ["medical", "fda", "samd", "risk", "compliance", "verification"],
    content:
      "Software as a Medical Device (SaMD) decisions that inform or drive clinical management in critical conditions require rigorous validation, uncertainty quantification, human-in-the-loop review, and auditable provenance logs.",
  },
  {
    id: "kb-10",
    title: "Portfolio Value-at-Risk (VaR) and Stress Testing",
    domain: "finance",
    tags: ["finance", "var", "risk", "portfolio", "stress test", "hedging"],
    content:
      "Value-at-Risk (VaR) estimates the maximum expected loss over a target horizon at a given confidence level (e.g., 99% 10-day VaR). Because VaR does not capture tail severity beyond the threshold, institutions pair it with Expected Shortfall (CVaR) and historical stress scenarios.",
  },
  {
    id: "kb-11",
    title: "Basel III Liquidity Coverage Ratio (LCR)",
    domain: "finance",
    tags: ["finance", "basel", "lcr", "liquidity", "compliance", "banking"],
    content:
      "Under Basel III, banks must hold High-Quality Liquid Assets (HQLA) equal to at least 100% of projected 30-day net cash outflows under an acute liquidity stress scenario: LCR = HQLA / Net Cash Outflows_30d >= 100%.",
  },
  {
    id: "kb-12",
    title: "PostgreSQL Indexing and Query Optimization",
    domain: "databases",
    tags: ["postgres", "sql", "btree", "gin", "index", "performance"],
    content:
      "B-Tree indexes accelerate equality and range predicates, while GIN indexes optimize JSONB containment and full-text search. Partial indexes reduce storage overhead when queries filter on a selective constant condition (e.g., WHERE status = 'pending').",
  },
  {
    id: "kb-13",
    title: "Multimodal Vision-Language Fusion",
    domain: "multimodal",
    tags: ["vision", "image", "ocr", "vlm", "clip", "multimodal"],
    content:
      "Vision-language pipelines extract patch embeddings via ViT or CLIP encoders and project them into the language model's token space. For dense documents, charts, or receipts, high-resolution tiling and OCR preprocessing preserve small numeric labels.",
  },
  {
    id: "kb-14",
    title: "Audio Speech and Acoustic Feature Extraction",
    domain: "multimodal",
    tags: ["audio", "speech", "asr", "mfcc", "spectrogram", "whisper"],
    content:
      "Audio inference pipelines convert waveforms into log-Mel spectrograms or MFCC features, run Voice Activity Detection (VAD) to trim silence, and route transcribed text plus acoustic cues (tempo, energy, pitch) to downstream reasoning models.",
  },
  {
    id: "kb-15",
    title: "Calibration and Confidence Estimation in AI",
    domain: "ai_systems",
    tags: ["confidence", "calibration", "ece", "uncertainty", "escalation"],
    content:
      "Well-calibrated confidence combines token entropy, self-consistency across sampled reasoning paths, retrieval grounding overlap, and cross-model critique. Expected Calibration Error (ECE) measures alignment between predicted confidence and empirical accuracy.",
  },
  {
    id: "kb-16",
    title: "Kubernetes Horizontal Pod Autoscaling",
    domain: "cloud_infra",
    tags: ["kubernetes", "hpa", "autoscaling", "latency", "gpu", "pods"],
    content:
      "Kubernetes HPA scales replica counts based on CPU, memory, or custom queue-depth/latency metrics. For AI inference workers, scaling on GPU utilization and request queue depth prevents tail-latency spikes during traffic bursts.",
  },
  {
    id: "kb-17",
    title: "GDPR Article 22 Automated Decision-Making",
    domain: "legal",
    tags: ["gdpr", "legal", "compliance", "explainability", "audit"],
    content:
      "GDPR Article 22 restricts solely automated decisions producing legal or similarly significant effects, requiring transparency into logic involved, human oversight mechanisms, and contestability.",
  },
  {
    id: "kb-18",
    title: "Numerical Stability in Gradient Descent",
    domain: "mathematics",
    tags: ["math", "gradient", "optimization", "eigenvalue", "convergence"],
    content:
      "For an L-smooth convex function, gradient descent with step size eta <= 1/L guarantees monotonic decrease and O(1/T) convergence. Ill-conditioned Hessians with high condition number kappa = L/mu slow first-order methods unless preconditioning or momentum is applied.",
  },
];
