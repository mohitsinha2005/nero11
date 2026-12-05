import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { SiteHeader } from "@/components/neuro/SiteHeader";
import { AmbientBackground } from "@/components/neuro/AmbientBackground";
import { Reveal } from "@/components/neuro/Reveal";
import {
  getAirQuality,
  aqiLabel,
  compactNumber,
  getAiModels,
  getBooks,
  getCrypto,
  getEarthquakes,
  getIss,
  getDictionary,
  getFx,
  getHackerNews,
  getResearch,
  getWeather,
  getWiki,
  weatherLabel,
  type AiModel,
  type Book,
  type Coin,
  type IssPosition,
  type Quake,
  type AirQuality,
  type DictEntry,
  type Fx,
  type ResearchPaper,
  type Story,
  type Weather,
  type WikiSummary,
} from "@/lib/live-apis";
import { scanInput } from "@/lib/neuroroute/security";

export const Route = createFileRoute("/live")({
  head: () => ({
    meta: [
      { title: "Live APIs — NeuroRoute" },
      {
        name: "description",
        content:
          "Real-world data tools NeuroRoute routes to: weather, exchange rates, Wikipedia, crypto, Hacker News, air quality, research papers, dictionary, earthquakes, the space station, AI models and books — all free public APIs.",
      },
      { property: "og:title", content: "NeuroRoute Live API tools" },
      {
        property: "og:description",
        content: "Twelve free real-world data tools wired into the router.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LivePage,
});

type Async<T> = { s: "idle" | "loading" | "ok" | "error"; data?: T; err?: string };
function useAsync<T>() {
  const [st, set] = useState<Async<T>>({ s: "idle" });
  const go = (p: Promise<T>) => {
    set({ s: "loading" });
    p.then(
      (data) => set({ s: "ok", data }),
      (e: unknown) => set({ s: "error", err: e instanceof Error ? e.message : "Network error" }),
    );
  };
  return [st, go] as const;
}

function Card({
  title,
  source,
  children,
  state,
}: {
  title: string;
  source: string;
  children: ReactNode;
  state: Async<unknown>;
}) {
  return (
    <div className="group relative h-full overflow-hidden rounded-2xl border border-border bg-card/80 p-5 backdrop-blur-md transition-all duration-500 hover:-translate-y-1 hover:border-primary/60 hover:shadow-glow">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          <span
            className={
              state.s === "ok"
                ? "h-1.5 w-1.5 rounded-full bg-success"
                : state.s === "error"
                  ? "h-1.5 w-1.5 rounded-full bg-destructive"
                  : "h-1.5 w-1.5 animate-pulse rounded-full bg-warning"
            }
          />
          {source}
        </span>
      </div>
      <div className="mt-4 text-sm">
        {state.s === "loading" && (
          <div className="space-y-2">
            <div className="h-4 w-2/3 animate-pulse rounded bg-secondary" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-secondary" />
          </div>
        )}
        {state.s === "error" && <p className="text-destructive">{state.err}</p>}
        {state.s === "ok" && children}
      </div>
    </div>
  );
}

function SearchBox({
  label,
  initial,
  onGo,
}: {
  label: string;
  initial: string;
  onGo: (v: string) => void;
}) {
  const [v, setV] = useState(initial);
  return (
    <form
      className="mt-3 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const c = scanInput(v).clean.slice(0, 60).trim();
        if (c) onGo(c);
      }}
    >
      <input
        aria-label={label}
        value={v}
        onChange={(e) => setV(e.target.value)}
        maxLength={60}
        className="min-w-0 flex-1 rounded-full border border-border bg-background px-3 py-1.5 text-sm outline-hidden focus:border-primary"
      />
      <button
        type="submit"
        className="shrink-0 rounded-full bg-secondary px-3 py-1.5 font-mono text-xs hover:bg-primary hover:text-primary-foreground"
      >
        Go
      </button>
    </form>
  );
}

function LivePage() {
  const [w, goW] = useAsync<Weather>();
  const [fx, goFx] = useAsync<Fx>();
  const [wiki, goWiki] = useAsync<WikiSummary>();
  const [coins, goCoins] = useAsync<Coin[]>();
  const [hn, goHn] = useAsync<Story[]>();
  const [ct, goCt] = useAsync<AirQuality>();
  const [papers, goPapers] = useAsync<ResearchPaper[]>();
  const [dict, goDict] = useAsync<DictEntry>();
  const [quakes, goQuakes] = useAsync<Quake[]>();
  const [iss, goIss] = useAsync<IssPosition>();
  const [models, goModels] = useAsync<AiModel[]>();
  const [books, goBooks] = useAsync<Book[]>();

  useEffect(() => {
    goW(getWeather("New Delhi"));
    goFx(getFx("USD", ["INR", "EUR", "GBP", "JPY"]));
    goWiki(getWiki("Large language model"));
    goCoins(getCrypto());
    goHn(getHackerNews());
    goCt(getAirQuality("New Delhi"));
    goPapers(getResearch("adaptive LLM inference routing"));
    goDict(getDictionary("inference"));
    goQuakes(getEarthquakes());
    goIss(getIss());
    goModels(getAiModels("llama"));
    goBooks(getBooks("neural networks"));
    const id = window.setInterval(() => goCoins(getCrypto()), 60000);
    const issId = window.setInterval(() => goIss(getIss()), 15000);
    return () => {
      clearInterval(id);
      clearInterval(issId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <AmbientBackground />
      <div className="relative z-10">
        <SiteHeader />
        <main className="mx-auto max-w-7xl px-5 py-12">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent">Live tools</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
            Real-world data, <span className="text-gradient">zero API keys</span>
          </h1>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            These are the live tools the router can call. Every one is a free public API, fetched
            straight from your browser with a timeout and sanitised input.
          </p>

          <div className="mt-10 grid gap-x-5 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
            <Reveal className="flex h-full flex-col">
              <Card title="Weather" source="Open-Meteo" state={w}>
                {w.data && (
                  <div>
                    <div className="text-4xl font-semibold">{Math.round(w.data.tempC)}°C</div>
                    <p className="mt-1 text-muted-foreground">
                      {w.data.place}, {w.data.country} · {weatherLabel(w.data.code)}
                    </p>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">
                      wind {w.data.windKmh} km/h · humidity {w.data.humidity}%
                    </p>
                  </div>
                )}
              </Card>
              <SearchBox label="City" initial="New Delhi" onGo={(v) => goW(getWeather(v))} />
            </Reveal>

            <Reveal className="flex h-full flex-col">
              <Card title="Exchange rates" source="ExchangeRate-API" state={fx}>
                {fx.data && (
                  <ul className="space-y-1.5 font-mono text-xs">
                    {Object.entries(fx.data.rates).map(([k, v]) => (
                      <li key={k} className="flex justify-between">
                        <span className="text-muted-foreground">1 {fx.data!.base} →</span>
                        <span>
                          {v} {k}
                        </span>
                      </li>
                    ))}
                    <li className="pt-1 text-muted-foreground">as of {fx.data.date}</li>
                  </ul>
                )}
              </Card>
              <SearchBox
                label="Base currency"
                initial="USD"
                onGo={(v) =>
                  goFx(
                    getFx(
                      v.toUpperCase().slice(0, 3),
                      ["INR", "EUR", "GBP", "JPY", "USD"].filter(
                        (c) => c !== v.toUpperCase().slice(0, 3),
                      ),
                    ),
                  )
                }
              />
            </Reveal>

            <Reveal className="flex h-full flex-col">
              <Card title="Crypto prices" source="CoinGecko" state={coins}>
                {coins.data && (
                  <ul className="space-y-2 font-mono text-xs">
                    {coins.data.map((c) => (
                      <li key={c.id} className="flex justify-between capitalize">
                        <span>{c.id}</span>
                        <span>
                          ${c.usd.toLocaleString()}{" "}
                          <span className={c.change24h >= 0 ? "text-success" : "text-destructive"}>
                            {c.change24h >= 0 ? "▲" : "▼"}
                            {Math.abs(c.change24h).toFixed(2)}%
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <p className="mt-3 font-mono text-[11px] text-muted-foreground">
                Refreshes every 60 s
              </p>
            </Reveal>

            <Reveal className="flex h-full flex-col">
              <Card title="Knowledge" source="Wikipedia" state={wiki}>
                {wiki.data && (
                  <div>
                    <a
                      href={wiki.data.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-primary hover:underline"
                    >
                      {wiki.data.title}
                    </a>
                    <p className="mt-2 line-clamp-5 text-muted-foreground">{wiki.data.extract}</p>
                  </div>
                )}
              </Card>
              <SearchBox
                label="Topic"
                initial="Large language model"
                onGo={(v) => goWiki(getWiki(v))}
              />
            </Reveal>

            <Reveal className="flex h-full flex-col">
              <Card title="Tech news" source="Hacker News" state={hn}>
                {hn.data && (
                  <ol className="space-y-2">
                    {hn.data.map((s) => (
                      <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate hover:text-primary"
                        >
                          {s.title}
                        </a>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {s.score}▲
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
            </Reveal>

            <Reveal className="flex h-full flex-col">
              <Card title="Air quality" source="Open-Meteo AQ" state={ct}>
                {ct.data && (
                  <div>
                    <div className="text-4xl font-semibold">
                      {ct.data.aqi}
                      <span className="ml-2 text-sm font-normal text-muted-foreground">US AQI</span>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {ct.data.place} · {aqiLabel(ct.data.aqi)}
                    </p>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">
                      PM2.5 {ct.data.pm25} · PM10 {ct.data.pm10} µg/m³
                    </p>
                  </div>
                )}
              </Card>
              <SearchBox
                label="City for air quality"
                initial="New Delhi"
                onGo={(v) => goCt(getAirQuality(v))}
              />
            </Reveal>

            <Reveal className="flex h-full flex-col">
              <Card title="Scientific papers" source="OpenAlex" state={papers}>
                {papers.data && (
                  <ol className="space-y-2 text-xs">
                    {papers.data.map((p) => (
                      <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                        <a
                          href={p.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate hover:text-primary"
                        >
                          {p.title}
                        </a>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {p.year ?? "—"} · {p.citedBy}c
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
              <SearchBox
                label="Research topic"
                initial="adaptive LLM inference routing"
                onGo={(v) => goPapers(getResearch(v))}
              />
            </Reveal>

            <Reveal className="flex h-full flex-col">
              <Card title="Dictionary & phonetics" source="DictionaryAPI" state={dict}>
                {dict.data && (
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-xl font-semibold capitalize">{dict.data.word}</span>
                      {dict.data.phonetic && (
                        <span className="font-mono text-xs text-primary">{dict.data.phonetic}</span>
                      )}
                      <span className="font-mono text-[11px] text-muted-foreground">
                        ({dict.data.partOfSpeech})
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-3 text-muted-foreground">
                      {dict.data.definition}
                    </p>
                    {dict.data.example && (
                      <p className="mt-1.5 line-clamp-2 text-xs italic text-muted-foreground/80">
                        “{dict.data.example}”
                      </p>
                    )}
                  </div>
                )}
              </Card>
              <SearchBox
                label="English word"
                initial="inference"
                onGo={(v) => goDict(getDictionary(v))}
              />
            </Reveal>

            <Reveal className="flex h-full flex-col">
              <Card title="Earthquakes" source="USGS" state={quakes}>
                {quakes.data && (
                  <ul className="space-y-2 text-xs">
                    {quakes.data.map((q) => (
                      <li key={q.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                        <span
                          className={
                            q.mag >= 6 ? "font-mono text-destructive" : "font-mono text-warning"
                          }
                        >
                          M{q.mag.toFixed(1)}
                        </span>
                        <a
                          href={q.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate hover:text-primary"
                        >
                          {q.place}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <p className="mt-3 font-mono text-[11px] text-muted-foreground">
                Latest magnitude 4.5+ worldwide
              </p>
            </Reveal>

            <Reveal className="flex h-full flex-col">
              <Card title="Space station" source="Where the ISS at?" state={iss}>
                {iss.data && (
                  <div>
                    <div className="text-2xl font-semibold">
                      {iss.data.latitude.toFixed(2)}°, {iss.data.longitude.toFixed(2)}°
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {Math.round(iss.data.altitudeKm)} km up · {iss.data.visibility}
                    </p>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">
                      {Math.round(iss.data.velocityKmh).toLocaleString()} km/h
                    </p>
                  </div>
                )}
              </Card>
              <p className="mt-3 font-mono text-[11px] text-muted-foreground">
                Refreshes every 15 s
              </p>
            </Reveal>

            <Reveal className="flex h-full flex-col">
              <Card title="AI models" source="Hugging Face" state={models}>
                {models.data && (
                  <ol className="space-y-2 text-xs">
                    {models.data.map((m) => (
                      <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                        <a
                          href={`https://huggingface.co/${m.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate hover:text-primary"
                        >
                          {m.id}
                        </a>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {compactNumber(m.downloads)} ↓
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
              <SearchBox
                label="Model search"
                initial="llama"
                onGo={(v) => goModels(getAiModels(v))}
              />
            </Reveal>

            <Reveal className="flex h-full flex-col">
              <Card title="Books" source="Open Library" state={books}>
                {books.data && (
                  <ol className="space-y-2 text-xs">
                    {books.data.map((b) => (
                      <li key={b.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                        <a
                          href={b.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate hover:text-primary"
                        >
                          {b.title}
                          <span className="text-muted-foreground"> · {b.author}</span>
                        </a>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {b.year ?? "—"}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
              <SearchBox
                label="Book topic"
                initial="neural networks"
                onGo={(v) => goBooks(getBooks(v))}
              />
            </Reveal>
          </div>
        </main>
      </div>
    </div>
  );
}
