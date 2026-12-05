/** Clean 2D diagram of the routing pathway shown in the home page's first section. Pure SVG, safe to server-render. */

type Tier = { y: number; name: string; note: string; color: string };

const TIERS: Tier[] = [
  { y: 66, name: "Mini · 1.5B", note: "Easy requests", color: "var(--accent)" },
  { y: 190, name: "Mid · 8B", note: "Moderate requests", color: "var(--primary)" },
  { y: 314, name: "Pro · 70B", note: "Hard requests", color: "var(--highlight)" },
];

const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const mid = (x1 + x2) / 2;
  return `M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
};

function Path({ d, color, delay = 0 }: { d: string; color: string; delay?: number }) {
  return (
    <>
      <path d={d} fill="none" stroke="var(--border)" strokeWidth={1.5} />
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        className="diagram-flow"
        style={{ animationDelay: `${delay}s` }}
      />
    </>
  );
}

function Node({
  x,
  y,
  w,
  h,
  title,
  note,
  color = "var(--border)",
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  note?: string;
  color?: string;
}) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={10} fill="var(--card)" stroke={color} />
      <text
        x={cx}
        y={note ? cy - 3 : cy + 4.5}
        textAnchor="middle"
        fill="var(--foreground)"
        fontSize={13}
        fontWeight={600}
      >
        {title}
      </text>
      {note && (
        <text x={cx} y={cy + 14} textAnchor="middle" fill="var(--muted-foreground)" fontSize={10.5}>
          {note}
        </text>
      )}
    </g>
  );
}

export function PipelineDiagram() {
  return (
    <figure className="glass-panel w-full rounded-2xl p-5 sm:p-6">
      <figcaption className="flex items-center justify-between gap-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.25em] text-muted-foreground">
          Request pathway
        </span>
        <span className="rounded-full border border-border px-2.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          3 model tiers
        </span>
      </figcaption>
      <svg
        viewBox="0 0 640 404"
        role="img"
        aria-label="A request enters, the complexity estimator picks the Mini, Mid or Pro model, the confidence check accepts the answer or escalates to a larger model."
        className="mt-4 h-auto w-full font-sans"
      >
        <Path d="M96 190 H140" color="var(--muted-foreground)" />
        {TIERS.map((tier, i) => (
          <g key={tier.name}>
            <Path d={curve(260, 190, 310, tier.y)} color={tier.color} delay={-i * 0.4} />
            <Path d={curve(442, tier.y, 492, 190)} color={tier.color} delay={-i * 0.4 - 0.2} />
          </g>
        ))}
        <path
          d="M560 218 V350 Q560 372 538 372 H398 Q376 372 376 350 V340"
          fill="none"
          stroke="var(--rose)"
          strokeWidth={1.5}
          strokeDasharray="3 6"
          strokeLinecap="round"
        />
        <text x={468} y={392} textAnchor="middle" fill="var(--muted-foreground)" fontSize={10.5}>
          Escalate when confidence is low
        </text>

        <Node x={16} y={164} w={80} h={52} title="Input" />
        <Node x={140} y={160} w={120} h={60} title="Estimator" note="Complexity & risk" />
        {TIERS.map((tier) => (
          <Node
            key={tier.name}
            x={310}
            y={tier.y - 26}
            w={132}
            h={52}
            title={tier.name}
            note={tier.note}
            color={tier.color}
          />
        ))}
        <Node x={492} y={160} w={136} h={60} title="Confidence check" note="Accept or escalate" />
      </svg>
      <ul className="mt-4 grid grid-cols-3 gap-3 border-t border-border/60 pt-4 text-xs text-muted-foreground">
        {["Retrieval when needed", "Tools when needed", "Verifier on risk"].map((item) => (
          <li key={item} className="flex min-w-0 items-center gap-2">
            <span className="size-1.5 shrink-0 rounded-full bg-accent" />
            <span className="min-w-0">{item}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
