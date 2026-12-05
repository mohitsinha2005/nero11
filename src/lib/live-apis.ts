import type { LiveTool } from "./neuroroute/engine";

/** Free, keyless public APIs called from the browser (all CORS-enabled). */
async function getJson<T>(url: string, ms = 8000): Promise<T> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { accept: "application/json" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return (await r.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

export interface Weather {
  place: string;
  country: string;
  tempC: number;
  windKmh: number;
  code: number;
  humidity: number;
}
const WMO: Record<number, string> = {
  0: "Clear",
  1: "Mostly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Fog",
  51: "Drizzle",
  53: "Drizzle",
  55: "Drizzle",
  61: "Rain",
  63: "Rain",
  65: "Heavy rain",
  71: "Snow",
  73: "Snow",
  75: "Heavy snow",
  80: "Showers",
  81: "Showers",
  82: "Heavy showers",
  95: "Thunderstorm",
  96: "Thunderstorm",
  99: "Thunderstorm",
};
export const weatherLabel = (c: number) => WMO[c] ?? "Mixed";

export async function getWeather(city: string): Promise<Weather> {
  const g = await getJson<{
    results?: { name: string; country: string; latitude: number; longitude: number }[];
  }>(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(city)}`);
  const p = g.results?.[0];
  if (!p) throw new Error(`City "${city}" not found`);
  const w = await getJson<{
    current: {
      temperature_2m: number;
      wind_speed_10m: number;
      weather_code: number;
      relative_humidity_2m: number;
    };
  }>(
    `https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,wind_speed_10m,weather_code,relative_humidity_2m`,
  );
  return {
    place: p.name,
    country: p.country,
    tempC: w.current.temperature_2m,
    windKmh: w.current.wind_speed_10m,
    code: w.current.weather_code,
    humidity: w.current.relative_humidity_2m,
  };
}

export interface Fx {
  base: string;
  date: string;
  rates: Record<string, number>;
}
export async function getFx(base: string, symbols: string[]): Promise<Fx> {
  const d = await getJson<{
    result: string;
    base_code: string;
    time_last_update_utc: string;
    rates: Record<string, number>;
  }>(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`);
  if (d.result !== "success") throw new Error(`Unknown currency "${base}"`);
  const rates: Record<string, number> = {};
  for (const sym of symbols) {
    const v = d.rates[sym];
    if (v !== undefined) rates[sym] = Math.round(v * 10000) / 10000;
  }
  return { base: d.base_code, date: d.time_last_update_utc.slice(5, 16), rates };
}

export interface WikiSummary {
  title: string;
  extract: string;
  url: string;
  thumb?: string;
}
export async function getWiki(topic: string): Promise<WikiSummary> {
  const s = await getJson<{ results?: unknown } & [string, string[]]>(
    `https://en.wikipedia.org/w/api.php?action=opensearch&limit=1&format=json&origin=*&search=${encodeURIComponent(topic)}`,
  );
  const title = s[1]?.[0];
  if (!title) throw new Error(`No article for "${topic}"`);
  const d = await getJson<{
    title: string;
    extract: string;
    content_urls?: { desktop?: { page?: string } };
    thumbnail?: { source: string };
  }>(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
  const out: WikiSummary = {
    title: d.title,
    extract: d.extract,
    url: d.content_urls?.desktop?.page ?? "https://en.wikipedia.org",
  };
  if (d.thumbnail?.source) out.thumb = d.thumbnail.source;
  return out;
}

export interface Coin {
  id: string;
  usd: number;
  change24h: number;
}
export async function getCrypto(ids = ["bitcoin", "ethereum", "solana"]): Promise<Coin[]> {
  const d = await getJson<Record<string, { usd: number; usd_24h_change: number }>>(
    `https://api.coingecko.com/api/v3/simple/price?vs_currencies=usd&include_24hr_change=true&ids=${ids.join(",")}`,
  );
  return ids.flatMap((id) => {
    const c = d[id];
    return c ? [{ id, usd: c.usd, change24h: c.usd_24h_change }] : [];
  });
}

export interface Story {
  id: number;
  title: string;
  url: string;
  score: number;
  by: string;
}
export async function getHackerNews(n = 6): Promise<Story[]> {
  const ids = await getJson<number[]>("https://hacker-news.firebaseio.com/v0/topstories.json");
  const items = await Promise.all(
    ids
      .slice(0, n)
      .map((id) =>
        getJson<{ id: number; title: string; url?: string; score: number; by: string }>(
          `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
        ),
      ),
  );
  return items.map((i) => ({
    id: i.id,
    title: i.title,
    url: i.url ?? `https://news.ycombinator.com/item?id=${i.id}`,
    score: i.score,
    by: i.by,
  }));
}

export interface AirQuality {
  place: string;
  aqi: number;
  pm25: number;
  pm10: number;
}
export async function getAirQuality(city: string): Promise<AirQuality> {
  const g = await getJson<{ results?: { name: string; latitude: number; longitude: number }[] }>(
    `https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(city)}`,
  );
  const p = g.results?.[0];
  if (!p) throw new Error(`City "${city}" not found`);
  const d = await getJson<{ current: { us_aqi: number; pm2_5: number; pm10: number } }>(
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${p.latitude}&longitude=${p.longitude}&current=us_aqi,pm2_5,pm10`,
  );
  return { place: p.name, aqi: d.current.us_aqi, pm25: d.current.pm2_5, pm10: d.current.pm10 };
}
export const aqiLabel = (a: number) =>
  a <= 50
    ? "Good"
    : a <= 100
      ? "Moderate"
      : a <= 150
        ? "Unhealthy for sensitive groups"
        : a <= 200
          ? "Unhealthy"
          : "Very unhealthy";

export interface ResearchPaper {
  id: string;
  title: string;
  year: number | null;
  citedBy: number;
  url: string;
}
export async function getResearch(topic: string, n = 4): Promise<ResearchPaper[]> {
  const d = await getJson<{
    results?: {
      id: string;
      title?: string;
      publication_year?: number;
      cited_by_count?: number;
      doi?: string;
    }[];
  }>(
    `https://api.openalex.org/works?search=${encodeURIComponent(topic)}&per-page=${n}&select=id,title,publication_year,cited_by_count,doi`,
  );
  const items = d.results ?? [];
  if (!items.length) throw new Error(`No papers found for "${topic}"`);
  return items.map((p) => ({
    id: p.id,
    title: p.title ?? "Untitled work",
    year: p.publication_year ?? null,
    citedBy: p.cited_by_count ?? 0,
    url: p.doi ?? p.id,
  }));
}

export interface DictEntry {
  word: string;
  phonetic?: string;
  partOfSpeech: string;
  definition: string;
  example?: string;
}
export async function getDictionary(word: string): Promise<DictEntry> {
  const cleaned = word.trim().split(/\s+/)[0] ?? word;
  const d = await getJson<
    {
      word: string;
      phonetic?: string;
      meanings?: {
        partOfSpeech?: string;
        definitions?: { definition?: string; example?: string }[];
      }[];
    }[]
  >(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleaned)}`);
  const entry = d[0];
  const m = entry?.meanings?.[0];
  const def = m?.definitions?.[0];
  if (!entry || !def?.definition) throw new Error(`No definition found for "${cleaned}"`);
  const out: DictEntry = {
    word: entry.word,
    partOfSpeech: m?.partOfSpeech ?? "term",
    definition: def.definition,
  };
  if (entry.phonetic) out.phonetic = entry.phonetic;
  if (def.example) out.example = def.example;
  return out;
}

export interface Quake {
  id: string;
  mag: number;
  place: string;
  time: number;
  url: string;
}
export async function getEarthquakes(n = 4, minMagnitude = 4.5): Promise<Quake[]> {
  const d = await getJson<{
    features?: {
      id: string;
      properties: { mag: number | null; place: string | null; time: number; url: string };
    }[];
  }>(
    `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&orderby=time&limit=${n}&minmagnitude=${minMagnitude}`,
  );
  const items = d.features ?? [];
  if (!items.length) throw new Error("No recent earthquakes reported");
  return items.map((f) => ({
    id: f.id,
    mag: f.properties.mag ?? 0,
    place: f.properties.place ?? "Unknown location",
    time: f.properties.time,
    url: f.properties.url,
  }));
}

export interface IssPosition {
  latitude: number;
  longitude: number;
  altitudeKm: number;
  velocityKmh: number;
  visibility: string;
}
export async function getIss(): Promise<IssPosition> {
  const d = await getJson<{
    latitude: number;
    longitude: number;
    altitude: number;
    velocity: number;
    visibility: string;
  }>("https://api.wheretheiss.at/v1/satellites/25544");
  return {
    latitude: d.latitude,
    longitude: d.longitude,
    altitudeKm: d.altitude,
    velocityKmh: d.velocity,
    visibility: d.visibility,
  };
}

export interface AiModel {
  id: string;
  downloads: number;
  likes: number;
  task: string;
}
export async function getAiModels(search: string, n = 4): Promise<AiModel[]> {
  const d = await getJson<
    { id: string; downloads?: number; likes?: number; pipeline_tag?: string }[]
  >(
    `https://huggingface.co/api/models?sort=downloads&direction=-1&limit=${n}&search=${encodeURIComponent(search)}`,
  );
  if (!d.length) throw new Error(`No models found for "${search}"`);
  return d.map((m) => ({
    id: m.id,
    downloads: m.downloads ?? 0,
    likes: m.likes ?? 0,
    task: m.pipeline_tag ?? "model",
  }));
}

export interface Book {
  key: string;
  title: string;
  author: string;
  year: number | null;
  url: string;
}
export async function getBooks(topic: string, n = 4): Promise<Book[]> {
  const d = await getJson<{
    docs?: { key: string; title?: string; author_name?: string[]; first_publish_year?: number }[];
  }>(
    `https://openlibrary.org/search.json?limit=${n}&fields=key,title,author_name,first_publish_year&q=${encodeURIComponent(topic)}`,
  );
  const items = d.docs ?? [];
  if (!items.length) throw new Error(`No books found for "${topic}"`);
  return items.map((b) => ({
    key: b.key,
    title: b.title ?? "Untitled",
    author: b.author_name?.[0] ?? "Unknown author",
    year: b.first_publish_year ?? null,
    url: `https://openlibrary.org${b.key}`,
  }));
}

export const compactNumber = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n);

/** Strips request filler so only the search topic is sent to a lookup API. */
const topicOf = (query: string, filler: RegExp, fallback: string) =>
  query
    .replace(filler, " ")
    .replace(/[?.!]+/g, " ")
    .replace(/\s+/g, " ")
    .trim() || fallback;

/** Pull a live answer for a playground query when the engine flagged a live tool. */
export async function liveAnswer(query: string, tool: LiveTool): Promise<string> {
  if (tool === "earthquakes") {
    const quakes = await getEarthquakes(3);
    return (
      "Live (USGS): latest M4.5+ earthquakes — " +
      quakes
        .map(
          (q) =>
            `M${q.mag.toFixed(1)} ${q.place} (${new Date(q.time).toUTCString().slice(5, 22)} UTC)`,
        )
        .join(" · ")
    );
  }
  if (tool === "iss") {
    const iss = await getIss();
    return `Live (Where the ISS at?): the station is over ${iss.latitude.toFixed(2)}°, ${iss.longitude.toFixed(2)}° at ${Math.round(iss.altitudeKm)} km, moving ${Math.round(iss.velocityKmh).toLocaleString()} km/h (${iss.visibility}).`;
  }
  if (tool === "ai_models") {
    const topic = topicOf(
      query,
      /\b(hugging ?face|open[- ]source|most|downloaded|popular|top|best|models?|ai|llm|which|what|are|is|the|on|for|show|me|list|find)\b/gi,
      "llama",
    );
    const models = await getAiModels(topic, 3);
    return (
      `Live (Hugging Face, most downloaded for "${topic}"): ` +
      models.map((m) => `${m.id} — ${compactNumber(m.downloads)} downloads`).join(" · ")
    );
  }
  if (tool === "books") {
    const topic = topicOf(
      query,
      /\b(open library|books?|about|on|by|find|recommend|show|me|some|good|the|what|are|is|list)\b/gi,
      "artificial intelligence",
    );
    const books = await getBooks(topic, 3);
    return (
      `Live (Open Library, "${topic}"): ` +
      books.map((b) => `"${b.title}" by ${b.author}${b.year ? ` (${b.year})` : ""}`).join(" · ")
    );
  }
  if (tool === "weather") {
    const m = query.match(/\b(?:in|at|for)\s+([A-Za-z][A-Za-z .'-]{1,40})/i);
    const city =
      (m?.[1] ?? "London")
        .replace(/\b(today|now|tomorrow|right)\b.*$/i, "")
        .replace(/[?.!]+$/, "")
        .trim() || "London";
    const w = await getWeather(city);
    return `Live (Open-Meteo): ${w.place}, ${w.country} — ${w.tempC}°C, ${weatherLabel(w.code)}, wind ${w.windKmh} km/h, humidity ${w.humidity}%.`;
  }
  if (tool === "air_quality") {
    const m = query.match(/\b(?:in|at|for)\s+([A-Za-z][A-Za-z .'-]{1,40})/i);
    const city =
      (m?.[1] ?? "New Delhi")
        .replace(/\b(today|now|tomorrow|right)\b.*$/i, "")
        .replace(/[?.!]+$/, "")
        .trim() || "New Delhi";
    const aq = await getAirQuality(city);
    return `Live (Open-Meteo AQ): ${aq.place} — US AQI ${aq.aqi} (${aqiLabel(aq.aqi)}), PM2.5 ${aq.pm25} µg/m³, PM10 ${aq.pm10} µg/m³.`;
  }
  if (tool === "crypto") {
    const coins = await getCrypto(["bitcoin", "ethereum", "solana"]);
    return (
      "Live (CoinGecko): " +
      coins
        .map(
          (c) =>
            `${c.id} $${c.usd.toLocaleString()} (${c.change24h >= 0 ? "+" : ""}${c.change24h.toFixed(2)}%)`,
        )
        .join(" · ")
    );
  }
  if (tool === "fx") {
    const codes = [
      ...new Set(query.toUpperCase().match(/\b(USD|EUR|GBP|INR|JPY|CAD|AUD|CHF|CNY|SGD)\b/g) ?? []),
    ];
    const base = codes[0] ?? "USD";
    const to = codes.slice(1).length ? codes.slice(1) : ["EUR", "INR"];
    const fx = await getFx(base, to);
    return (
      `Live (ExchangeRate-API, ${fx.date}): ` +
      Object.entries(fx.rates)
        .map(([k, v]) => `1 ${fx.base} = ${v} ${k}`)
        .join(" · ")
    );
  }
  if (tool === "research") {
    const papers = await getResearch(
      topicOf(
        query,
        /\b(research|scientific|papers?|openalex|find|show|me|on|about|the|latest)\b/gi,
        query,
      ),
      2,
    );
    return (
      "Live (OpenAlex Research): " +
      papers.map((p) => `"${p.title}" (${p.year ?? "n.d."}, ${p.citedBy} citations)`).join(" · ")
    );
  }
  if (tool === "dictionary") {
    const word =
      query
        .replace(/\b(define|definition|meaning|of|what|is|the)\b/gi, " ")
        .trim()
        .split(/\s+/)[0] || query;
    const entry = await getDictionary(word);
    return `Live (Free Dictionary — ${entry.word}, ${entry.partOfSpeech}): ${entry.definition}`;
  }
  const topic =
    query
      .replace(/\b(wikipedia|latest|look ?up|about|on|the|what|is|who|tell me)\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim() || query;
  const w = await getWiki(topic);
  return `Live (Wikipedia — ${w.title}): ${w.extract}`;
}
