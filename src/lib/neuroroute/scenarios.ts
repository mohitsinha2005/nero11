/** Curated real-world problem playbooks showcasing NeuroRoute's dynamic pathways. */
import type { Modality } from "./engine";

export interface RealWorldScenario {
  id: string;
  domain:
    | "Healthcare"
    | "FinOps"
    | "DevSecOps"
    | "Logistics"
    | "Legal & Risk"
    | "Disaster Response"
    | "ML Platform";
  title: string;
  problemSummary: string;
  query: string;
  modality: Modality;
  highlights: string[];
}

export const REAL_WORLD_SCENARIOS: RealWorldScenario[] = [
  {
    id: "hipaa-triage",
    domain: "Healthcare",
    title: "HIPAA Clinical Triage + PII Masking",
    problemSummary:
      "Patient intake with email & SSN leaks; masks PII first, retrieves FDA SaMD protocol, and enforces Challenger + Verifier.",
    query:
      "Patient john.doe@hospital.org (SSN 123-45-6789) takes warfarin and aspirin; evaluate clinical bleeding risk under FDA SaMD guidelines",
    modality: "text",
    highlights: ["PII + SSN Redaction", "Clinical RAG", "Multi-Model Verifier"],
  },
  {
    id: "finops-fx",
    domain: "FinOps",
    title: "Multi-Currency Invoice FX Check",
    problemSummary:
      "Fetches live ECB/OpenER exchange rates with zero API keys on a moderate path without paying 70B inference cost.",
    query: "Convert 2500 USD to INR and EUR using live exchange rate today",
    modality: "text",
    highlights: ["Live FX API", "Zero API Keys", "Moderate 8B Path"],
  },
  {
    id: "devsecops-audit",
    domain: "DevSecOps",
    title: "Code Vulnerability & SQLi Audit",
    problemSummary:
      "Detects code patterns, runs static AST/security rules for eval() and SQL concatenation, and explains zero-trust fixes.",
    query:
      'Audit this Python handler for security vulnerabilities:\n```python\ndef lookup(user_id, expr):\n    q = "SELECT * FROM orders WHERE id = " + user_id\n    return eval(expr)\n```',
    modality: "text",
    highlights: ["Static Code Rules", "SQLi + eval() Detection", "High-Risk Verification"],
  },
  {
    id: "supply-aqi",
    domain: "Logistics",
    title: "Live Air Quality & Dispatch Safety",
    problemSummary:
      "Routes outdoor field dispatch questions straight to Open-Meteo real-time AQI & PM2.5 telemetry.",
    query: "What is the current air quality and PM2.5 in New Delhi?",
    modality: "text",
    highlights: ["Open-Meteo AQ API", "Real-Time PM2.5", "Zero-Key Lookup"],
  },
  {
    id: "crypto-treasury",
    domain: "FinOps",
    title: "Crypto Treasury Spot Check",
    problemSummary:
      "Pulls live Bitcoin, Ethereum, and Solana spot prices and 24h deltas from CoinGecko without LLM hallucination.",
    query: "What is the current Bitcoin and Ethereum crypto price today?",
    modality: "text",
    highlights: ["CoinGecko Live API", "24h Delta", "Grounded Data"],
  },
  {
    id: "gdpr-credit",
    domain: "Legal & Risk",
    title: "GDPR Article 22 Credit Audit",
    problemSummary:
      "High-risk regulatory assessment combining RAG policy retrieval, Challenger 8B, Pro 70B, and Policy Checker.",
    query:
      "Audit an automated credit scoring model for GDPR compliance, legal liability, and Basel III stress test audit controls",
    modality: "text",
    highlights: ["Legal/Finance Risk", "Challenger + Pro", "Domain Policy Gate"],
  },
  {
    id: "quake-response",
    domain: "Disaster Response",
    title: "Earthquake Field Team Briefing",
    problemSummary:
      "Answers from the live USGS feed of recent significant earthquakes instead of a model's memory, so the briefing is current.",
    query: "List the latest earthquakes worldwide today for our field response teams",
    modality: "text",
    highlights: ["USGS Live Feed", "Grounded Data", "Zero-Key Lookup"],
  },
  {
    id: "model-scouting",
    domain: "ML Platform",
    title: "Open Model Scouting",
    problemSummary:
      "Looks up the most downloaded open models on Hugging Face so a platform team picks from real usage, not a guess.",
    query: "Which are the most downloaded AI models on Hugging Face right now?",
    modality: "text",
    highlights: ["Hugging Face API", "Live Rankings", "Zero-Key Lookup"],
  },
];
