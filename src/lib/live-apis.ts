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

export interface Place {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
}
/** Open-Meteo geocoding: city name to coordinates and IANA time zone. */
export async function geocode(city: string): Promise<Place> {
  const g = await getJson<{
    results?: {
      name: string;
      country?: string;
      latitude: number;
      longitude: number;
      timezone?: string;
    }[];
  }>(`https://geocoding-api.open-meteo.com/v1/search?count=5&name=${encodeURIComponent(city)}`);
  // The top hit can be a differently named place (an alias); prefer one that carries the asked name.
  const wanted = city.trim().toLowerCase();
  const p = g.results?.find((r) => r.name.toLowerCase() === wanted) ?? g.results?.[0];
  if (!p) throw new Error(`City "${city}" not found`);
  return {
    name: p.name,
    country: p.country ?? "",
    latitude: p.latitude,
    longitude: p.longitude,
    timezone: p.timezone ?? "UTC",
  };
}

export async function getWeather(city: string): Promise<Weather> {
  const p = await geocode(city);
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
  const p = await geocode(city);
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

export interface ForecastDay {
  date: string;
  maxC: number;
  minC: number;
  code: number;
  rainChance: number;
}
export interface Forecast {
  place: string;
  country: string;
  days: ForecastDay[];
}
export async function getForecast(city: string, days = 3): Promise<Forecast> {
  const p = await geocode(city);
  const d = await getJson<{
    daily: {
      time: string[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      weather_code: number[];
      precipitation_probability_max: (number | null)[];
    };
  }>(
    `https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max&timezone=auto&forecast_days=${days}`,
  );
  return {
    place: p.name,
    country: p.country,
    days: d.daily.time.map((date, i) => ({
      date,
      maxC: d.daily.temperature_2m_max[i] ?? 0,
      minC: d.daily.temperature_2m_min[i] ?? 0,
      code: d.daily.weather_code[i] ?? 0,
      rainChance: d.daily.precipitation_probability_max[i] ?? 0,
    })),
  };
}

export interface SunTimes {
  place: string;
  country: string;
  timezone: string;
  sunrise: string;
  sunset: string;
  daylight: string;
}
export async function getSun(city: string): Promise<SunTimes> {
  const p = await geocode(city);
  const d = await getJson<{
    timezone: string;
    daily: { sunrise: string[]; sunset: string[]; daylight_duration: number[] };
  }>(
    `https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&daily=sunrise,sunset,daylight_duration&timezone=auto&forecast_days=1`,
  );
  const secs = d.daily.daylight_duration[0] ?? 0;
  return {
    place: p.name,
    country: p.country,
    timezone: d.timezone,
    sunrise: (d.daily.sunrise[0] ?? "").slice(11, 16),
    sunset: (d.daily.sunset[0] ?? "").slice(11, 16),
    daylight: `${Math.floor(secs / 3600)} h ${Math.round((secs % 3600) / 60)} min`,
  };
}

export interface LocalTime {
  place: string;
  country: string;
  timezone: string;
  time: string;
  date: string;
  offset: string;
}
/** Time zone comes from Open-Meteo geocoding; the clock itself is this device's, formatted for that zone. */
export async function getLocalTime(city: string, now = new Date()): Promise<LocalTime> {
  const p = await geocode(city);
  const fmt = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: p.timezone, ...o }).format(now);
  const offset =
    new Intl.DateTimeFormat("en-US", { timeZone: p.timezone, timeZoneName: "shortOffset" })
      .formatToParts(now)
      .find((x) => x.type === "timeZoneName")?.value ?? "";
  return {
    place: p.name,
    country: p.country,
    timezone: p.timezone,
    time: fmt({ hour: "2-digit", minute: "2-digit", hour12: false }),
    date: fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    offset,
  };
}

export interface Repo {
  name: string;
  description: string;
  stars: number;
  language: string;
  url: string;
}
export async function getRepos(topic: string, n = 4): Promise<Repo[]> {
  const d = await getJson<{
    items?: {
      full_name: string;
      description: string | null;
      stargazers_count: number;
      language: string | null;
      html_url: string;
    }[];
  }>(
    `https://api.github.com/search/repositories?sort=stars&order=desc&per_page=${n}&q=${encodeURIComponent(topic)}`,
  );
  const items = d.items ?? [];
  if (!items.length) throw new Error(`No repositories found for "${topic}"`);
  return items.map((r) => ({
    name: r.full_name,
    description: r.description ?? "",
    stars: r.stargazers_count,
    language: r.language ?? "—",
    url: r.html_url,
  }));
}

export interface NpmPackage {
  name: string;
  version: string;
  description: string;
  license: string;
  url: string;
}
export async function getNpmPackage(name: string): Promise<NpmPackage> {
  const clean = name.trim().toLowerCase();
  if (!/^(@[a-z0-9._~-]+\/)?[a-z0-9._~-]+$/.test(clean))
    throw new Error(`"${name}" is not a valid npm package name`);
  const d = await getJson<{
    name: string;
    version: string;
    description?: string;
    license?: string;
  }>(`https://registry.npmjs.org/${clean.replace("/", "%2F")}/latest`);
  return {
    name: d.name,
    version: d.version,
    description: d.description ?? "",
    license: d.license ?? "unspecified",
    url: `https://www.npmjs.com/package/${d.name}`,
  };
}

export interface PinInfo {
  pincode: string;
  district: string;
  state: string;
  offices: string[];
}
export async function getPincode(pin: string): Promise<PinInfo> {
  if (!/^[1-9]\d{5}$/.test(pin)) throw new Error(`"${pin}" is not a 6-digit Indian PIN code`);
  const d = await getJson<
    {
      Status: string;
      PostOffice: { Name: string; District: string; State: string }[] | null;
    }[]
  >(`https://api.postalpincode.in/pincode/${pin}`);
  const offices = d[0]?.PostOffice ?? [];
  const first = offices[0];
  if (d[0]?.Status !== "Success" || !first) throw new Error(`No post office found for ${pin}`);
  return {
    pincode: pin,
    district: first.District,
    state: first.State,
    offices: offices.map((o) => o.Name.trim()),
  };
}

export interface Recipe {
  name: string;
  category: string;
  area: string;
  ingredients: string[];
  instructions: string;
  thumb: string;
  url: string;
}
export async function getRecipe(dish: string): Promise<Recipe> {
  const d = await getJson<{ meals: Record<string, string | null>[] | null }>(
    `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(dish)}`,
  );
  const m = d.meals?.[0];
  if (!m) throw new Error(`No recipe found for "${dish}"`);
  const ingredients: string[] = [];
  for (let i = 1; i <= 20; i++) {
    const ing = m[`strIngredient${i}`]?.trim();
    const qty = m[`strMeasure${i}`]?.trim();
    if (ing) ingredients.push(qty ? `${qty} ${ing}` : ing);
  }
  return {
    name: m["strMeal"] ?? dish,
    category: m["strCategory"] ?? "",
    area: m["strArea"] ?? "",
    ingredients,
    instructions: (m["strInstructions"] ?? "").replace(/\s+/g, " ").trim(),
    thumb: m["strMealThumb"] ?? "",
    url: m["strSource"] || m["strYoutube"] || `https://www.themealdb.com/meal/${m["idMeal"] ?? ""}`,
  };
}

export interface SpaceArticle {
  id: number;
  title: string;
  site: string;
  url: string;
  published: string;
}
export async function getSpaceNews(n = 4): Promise<SpaceArticle[]> {
  const d = await getJson<{
    results?: { id: number; title: string; news_site: string; url: string; published_at: string }[];
  }>(`https://api.spaceflightnewsapi.net/v4/articles/?limit=${n}`);
  const items = d.results ?? [];
  if (!items.length) throw new Error("No spaceflight news right now");
  return items.map((a) => ({
    id: a.id,
    title: a.title,
    site: a.news_site,
    url: a.url,
    published: a.published_at,
  }));
}

export async function getJoke(): Promise<string> {
  const d = await getJson<{ joke: string }>("https://icanhazdadjoke.com/");
  return d.joke.trim();
}

export interface Quote {
  text: string;
  author: string;
}
export async function getQuote(): Promise<Quote> {
  const d = await getJson<{ quote: string; author: string }>("https://dummyjson.com/quotes/random");
  return { text: d.quote, author: d.author };
}

export interface HistoryEvent {
  year: number;
  text: string;
}
/** Wikipedia's curated "On this day" events for a UTC calendar date. */
export async function getOnThisDay(date = new Date(), n = 3): Promise<HistoryEvent[]> {
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const d = await getJson<{ selected?: { year: number; text: string }[] }>(
    `https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/${mm}/${dd}`,
  );
  const items = (d.selected ?? []).slice(0, n);
  if (!items.length) throw new Error("No events found for today");
  return items.map((e) => ({ year: e.year, text: e.text }));
}

export interface WordList {
  word: string;
  kind: "synonyms" | "antonyms";
  words: string[];
}
export async function getWords(
  word: string,
  kind: WordList["kind"] = "synonyms",
): Promise<WordList> {
  const w = (word.trim().split(/\s+/)[0] ?? word).toLowerCase();
  const d = await getJson<{ word: string }[]>(
    `https://api.datamuse.com/words?max=8&${kind === "antonyms" ? "rel_ant" : "rel_syn"}=${encodeURIComponent(w)}`,
  );
  if (!d.length) throw new Error(`No ${kind} found for "${w}"`);
  return { word: w, kind, words: d.map((x) => x.word) };
}

/** Display info for every routable live tool; `Record<LiveTool, …>` keeps it in sync with the router. */
export const LIVE_TOOL_INFO: Record<
  LiveTool,
  { label: string; source: string; example: string; group: "World" | "Knowledge" | "Tech" | "Fun" }
> = {
  weather: {
    label: "Weather now",
    source: "Open-Meteo",
    example: "What is the weather in Mumbai?",
    group: "World",
  },
  forecast: {
    label: "3-day forecast",
    source: "Open-Meteo",
    example: "3-day forecast for Bengaluru",
    group: "World",
  },
  air_quality: {
    label: "Air quality",
    source: "Open-Meteo AQ",
    example: "Air quality in New Delhi",
    group: "World",
  },
  sun: {
    label: "Sunrise & sunset",
    source: "Open-Meteo",
    example: "When is sunset in Mumbai?",
    group: "World",
  },
  time: {
    label: "World clock",
    source: "Open-Meteo + device clock",
    example: "What time is it in Tokyo?",
    group: "World",
  },
  pincode: {
    label: "India PIN code",
    source: "India Post",
    example: "Which area is pincode 560001?",
    group: "World",
  },
  earthquakes: {
    label: "Earthquakes",
    source: "USGS",
    example: "Any earthquakes today?",
    group: "World",
  },
  iss: {
    label: "Space station",
    source: "Where the ISS at?",
    example: "Where is the ISS right now?",
    group: "World",
  },
  fx: {
    label: "Exchange rates",
    source: "ExchangeRate-API",
    example: "USD to INR exchange rate",
    group: "World",
  },
  crypto: {
    label: "Crypto prices",
    source: "CoinGecko",
    example: "Bitcoin crypto price today",
    group: "World",
  },
  web_fact: {
    label: "Wikipedia",
    source: "Wikipedia",
    example: "Look up Chandrayaan-3 on Wikipedia",
    group: "Knowledge",
  },
  dictionary: {
    label: "Dictionary",
    source: "Free Dictionary",
    example: "Definition of serendipity",
    group: "Knowledge",
  },
  synonyms: {
    label: "Synonyms",
    source: "Datamuse",
    example: "Synonyms for happy",
    group: "Knowledge",
  },
  research: {
    label: "Research papers",
    source: "OpenAlex",
    example: "Research papers on mixture of experts",
    group: "Knowledge",
  },
  books: {
    label: "Books",
    source: "Open Library",
    example: "Books about machine learning",
    group: "Knowledge",
  },
  space_news: {
    label: "Space news",
    source: "Spaceflight News",
    example: "Latest space news",
    group: "Knowledge",
  },
  github: {
    label: "GitHub repos",
    source: "GitHub",
    example: "GitHub repos for vector database",
    group: "Tech",
  },
  npm: {
    label: "npm packages",
    source: "npm registry",
    example: "npm package react",
    group: "Tech",
  },
  ai_models: {
    label: "AI models",
    source: "Hugging Face",
    example: "Most downloaded Hugging Face models for llama",
    group: "Tech",
  },
  recipe: { label: "Recipes", source: "TheMealDB", example: "Recipe for paneer", group: "Fun" },
  joke: { label: "Joke", source: "icanhazdadjoke", example: "Tell me a joke", group: "Fun" },
  quote: {
    label: "Quote",
    source: "DummyJSON",
    example: "Give me a motivational quote",
    group: "Fun",
  },
  on_this_day: {
    label: "On this day",
    source: "Wikipedia",
    example: "What happened on this day in history?",
    group: "Knowledge",
  },
};

/** Pulls the city a query names ("… in Paris", "… for Goa"), else the fallback. */
export function cityOf(query: string, fallback: string): string {
  const m = query.match(/\b(?:in|at|for)\s+([A-Za-z][A-Za-z .'-]{1,40})/i);
  return (
    (m?.[1] ?? fallback)
      .replace(/\b(today|tonight|now|tomorrow|right|this|next|over)\b.*$/i, "")
      .replace(/[?.!]+$/, "")
      .trim() || fallback
  );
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
  if (tool === "forecast") {
    const f = await getForecast(cityOf(query, "New Delhi"));
    return (
      `Live (Open-Meteo, ${f.place}${f.country ? `, ${f.country}` : ""} 3-day forecast): ` +
      f.days
        .map(
          (d) =>
            `${new Date(`${d.date}T12:00:00Z`).toUTCString().slice(0, 11)} ${Math.round(d.minC)}–${Math.round(d.maxC)}°C ${weatherLabel(d.code)}, rain ${d.rainChance}%`,
        )
        .join(" · ")
    );
  }
  if (tool === "sun") {
    const s = await getSun(cityOf(query, "New Delhi"));
    return `Live (Open-Meteo): ${s.place}${s.country ? `, ${s.country}` : ""} — sunrise ${s.sunrise}, sunset ${s.sunset} local time (${s.timezone}), ${s.daylight} of daylight today.`;
  }
  if (tool === "time") {
    const t = await getLocalTime(cityOf(query, "London"));
    return `${t.place}${t.country ? `, ${t.country}` : ""}: it is ${t.time} on ${t.date} (${t.timezone}, ${t.offset}). Time zone from Open-Meteo, clock from this device.`;
  }
  if (tool === "pincode") {
    const pin = query.match(/\b[1-9]\d{5}\b/)?.[0];
    if (!pin) throw new Error("No 6-digit PIN code in the question");
    const p = await getPincode(pin);
    const more = p.offices.length > 4 ? ` and ${p.offices.length - 4} more` : "";
    return `Live (India Post): PIN ${p.pincode} is in ${p.district}, ${p.state}. Post offices: ${p.offices.slice(0, 4).join(", ")}${more}.`;
  }
  if (tool === "github") {
    const topic = topicOf(
      query,
      /\b(github|open[- ]source|top|best|popular|starred|most|repos?|repositories|projects?|about|for|on|show|me|find|list|the|what|are|is)\b/gi,
      "llm",
    );
    const repos = await getRepos(topic, 3);
    return (
      `Live (GitHub, most starred for "${topic}"): ` +
      repos.map((r) => `${r.name} — ${compactNumber(r.stars)}★ ${r.language} ${r.url}`).join(" · ")
    );
  }
  if (tool === "npm") {
    const name =
      query.match(/@[a-z0-9._~-]+\/[a-z0-9._~-]+/i)?.[0] ??
      topicOf(
        query,
        /\b(npm|package|module|library|latest|current|version|of|on|the|what|is|info|about|for|show|me)\b/gi,
        "react",
      ).split(" ")[0] ??
      "react";
    const p = await getNpmPackage(name);
    return `Live (npm registry): ${p.name}@${p.version} — ${p.description || "no description"} (license ${p.license}). ${p.url}`;
  }
  if (tool === "recipe") {
    const dish = topicOf(
      query,
      /\b(recipes?|how|do|i|to|cook|make|prepare|for|of|a|an|the|me|give|show|find|some|good|easy)\b/gi,
      "paneer",
    );
    const r = await getRecipe(dish);
    const steps = r.instructions.length > 420 ? `${r.instructions.slice(0, 420)}…` : r.instructions;
    return `Live (TheMealDB — ${r.name}${r.area ? `, ${r.area}` : ""}): Ingredients: ${r.ingredients.slice(0, 10).join(", ")}${r.ingredients.length > 10 ? ", …" : ""}. Method: ${steps} ${r.url}`;
  }
  if (tool === "space_news") {
    const news = await getSpaceNews(3);
    return (
      "Live (Spaceflight News): " + news.map((a) => `${a.title} (${a.site}) ${a.url}`).join(" · ")
    );
  }
  if (tool === "joke") return `Live (icanhazdadjoke): ${await getJoke()}`;
  if (tool === "quote") {
    const q = await getQuote();
    return `Live (DummyJSON quotes): “${q.text}” — ${q.author}`;
  }
  if (tool === "on_this_day") {
    const events = await getOnThisDay();
    return (
      `Live (Wikipedia, on this day — ${new Date().toUTCString().slice(5, 11)}): ` +
      events.map((e) => `${e.year}: ${e.text}`).join(" · ")
    );
  }
  if (tool === "synonyms") {
    const antonyms = /\b(antonyms?|opposite)\b/i.test(query);
    const word = topicOf(
      query,
      /\b(synonyms?|antonyms?|opposite|another|other|words?|for|of|to|the|what|is|are|a|give|me|some|list)\b/gi,
      "happy",
    );
    const w = await getWords(word, antonyms ? "antonyms" : "synonyms");
    return `Live (Datamuse ${w.kind} for "${w.word}"): ${w.words.join(", ")}.`;
  }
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
    const w = await getWeather(cityOf(query, "London"));
    return `Live (Open-Meteo): ${w.place}, ${w.country} — ${w.tempC}°C, ${weatherLabel(w.code)}, wind ${w.windKmh} km/h, humidity ${w.humidity}%.`;
  }
  if (tool === "air_quality") {
    const aq = await getAirQuality(cityOf(query, "New Delhi"));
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
