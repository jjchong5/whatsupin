#!/usr/bin/env node
// What's Up In on the command line: a thin client for the MCP server at whatsupin.ai/mcp and /cities.json.
// No dependencies, nothing stored. Built into /cli/ by hub/cli_files.py; docs: docs/CLI.md; test: hub/test_cli.mjs.
import { parseArgs } from "node:util";

const VERSION = "0.1.2"; // keep in step with package.json (hub/test_cli.mjs checks)
const BASE = (process.env.WHATSUPIN_URL || "https://whatsupin.ai").replace(/\/+$/, "");
// Not "whatsupin-cli": the server files any whatsupin-* agent under our own checks (site/functions/_lib/agent_usage.js).
const UA = `wui-cli/${VERSION}`;
const TIMEOUT_MS = 45000;

const HELP = `whatsupin ${VERSION}: what's on in your city (https://whatsupin.ai)

Usage
  whatsupin <city> [words]          events in one city
  whatsupin find <name or words>    an artist, team or festival in every city
  whatsupin event <city> <id>       one event in full
  whatsupin info <city>             a city's topics and neighborhoods, with counts
  whatsupin cities [words]          the cities covered

When
  --today, --tomorrow, --weekend    in the city's own time zone (weekend = Friday to Sunday)
  --from, --to YYYY-MM-DD           a date range (either end is optional)

Narrow a city search
  --free                            free events only
  --topic <topic>                   comedy, music, family, tech, outdoors ... (see: whatsupin info <city>)
  --near <place or "lat,lon">       around a place; --km <n> sets how far
  --neighborhood <name>, --town <name>

Narrow a find
  --city <city>                     only this city (repeat for more)
  --kind <kind>                     act, festival, conference, big_show, game, race
  --all                             search every local listing, not just major events (slower); allows --free, --topic

Output
  -n, --limit <n>                   how many to show (default 10, most 100)
  --json                            the full answer as JSON, for scripts and AI agents
  -h, --help    -v, --version

Examples
  whatsupin boston --weekend --free
  whatsupin sf comedy --near "Dolores Park" --tomorrow
  whatsupin find "Josh Johnson"`;

class Usage extends Error {}

const OPTIONS = {
  today: { type: "boolean" }, tomorrow: { type: "boolean" }, weekend: { type: "boolean" },
  from: { type: "string" }, to: { type: "string" },
  free: { type: "boolean" }, topic: { type: "string" }, near: { type: "string" }, km: { type: "string" },
  neighborhood: { type: "string" }, town: { type: "string" },
  city: { type: "string", multiple: true }, kind: { type: "string", multiple: true }, all: { type: "boolean" },
  limit: { type: "string", short: "n" }, json: { type: "boolean" },
  help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" },
};
const WHEN = ["today", "tomorrow", "weekend", "from", "to"];
// Which options each command reads; any other one is an error, so a filter is never silently ignored.
const ALLOWED = {
  search: [...WHEN, "free", "topic", "near", "km", "neighborhood", "town", "limit"],
  find: [...WHEN, "free", "topic", "city", "kind", "all", "limit"],
  event: [], info: [], cities: [],
};

// --- text -----------------------------------------------------------------------------------------------------------
// Listings are other people's text: drop control characters, so a title can't send escape codes to the terminal.
// Text from listings is third-party: strip what a terminal could act on (control characters, C1, direction marks,
// zero-width characters, line and paragraph separators) before printing it.
const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]+/g;
// Invisible characters that carry hidden text are deleted outright (no space): Unicode tag characters, which can
// spell out an instruction a reader never sees, and variation selectors (FE00-FE0F, E0100-E01EF), which can
// smuggle bytes the same way.
const INVISIBLE = /[\u{E0000}-\u{E007F}\uFE00-\uFE0F\u{E0100}-\u{E01EF}]+/gu;
const clean = (s) => String(s ?? "").replace(INVISIBLE, "").replace(UNSAFE, " ").replace(/ {2,}/g, " ").trim();
// Only web links are printed as links.
const webLink = (u) => (/^https?:\/\/[^\s]+$/i.test(clean(u)) ? clean(u) : "");
// --json: the same JSON, with every character outside printable ASCII written as a \u escape, so no listing text
// reaches the terminal raw. JSON.parse reads it back unchanged.
const safeJson = (data) => JSON.stringify(data, null, 2).replace(/[^\x20-\x7e\n]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
const color = process.stdout.isTTY && !process.env.NO_COLOR;
const bold = (s) => (color ? `\x1b[1m${s}\x1b[0m` : s);
const dim = (s) => (color ? `\x1b[2m${s}\x1b[0m` : s);
const key = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "");
const num = (n) => Number(n || 0).toLocaleString("en-US");
const one = (n, word, many = `${word}s`) => `${num(n)} ${n === 1 ? word : many}`;

// --- dates ----------------------------------------------------------------------------------------------------------
const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const weekday = (day) => new Date(`${day}T12:00:00Z`).getUTCDay();
const isDay = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`)) && addDays(s, 0) === s;
function todayIn(tz) {
  const now = process.env.WHATSUPIN_NOW ? new Date(process.env.WHATSUPIN_NOW) : new Date();
  const fmt = (timeZone) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  try { return fmt(tz || undefined); } catch { return fmt(undefined); }
}
const dayName = (day) => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
const clock = (start) => {
  const m = /T(\d\d):(\d\d)/.exec(start || "");
  if (!m || (m[1] === "00" && m[2] === "00")) return ""; // midnight is how a date with no time arrives
  return `${+m[1] % 12 || 12}:${m[2]}${+m[1] < 12 ? "am" : "pm"}`;
};

function dates(o, tz) {
  const named = ["today", "tomorrow", "weekend"].filter((k) => o[k]);
  if (named.length + (o.from || o.to ? 1 : 0) > 1) throw new Usage("Pick one of --today, --tomorrow, --weekend or --from/--to.");
  for (const k of ["from", "to"]) if (o[k] !== undefined && !isDay(o[k])) throw new Usage(`--${k} needs a date like 2027-01-31.`);
  if (o.from && o.to && o.to < o.from) throw new Usage("--to is before --from.");
  const today = todayIn(tz);
  if (o.today) return { from: today, to: today };
  if (o.tomorrow) return { from: addDays(today, 1), to: addDays(today, 1) };
  if (o.weekend) { // the same weekend the server's own "this weekend" means (hub/functions/_lib/a2a.js)
    const d = weekday(today);
    if (d === 0) return { from: today, to: today };
    if (d === 6) return { from: today, to: addDays(today, 1) };
    return { from: addDays(today, 5 - d), to: addDays(today, 7 - d) };
  }
  return { ...(o.from && { from: o.from }), ...(o.to && { to: o.to }) };
}

// --- server ---------------------------------------------------------------------------------------------------------
async function request(path, init = {}) {
  let res;
  try {
    res = await fetch(BASE + path, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "user-agent": UA, ...init.headers } });
  } catch (e) {
    throw new Error(e.name === "TimeoutError" ? "whatsupin.ai took too long to answer. Try again shortly."
      : `Couldn't reach ${BASE} (${(e.cause && e.cause.code) || e.message}). Check your connection.`);
  }
  if (res.status === 429) throw new Error(`Too many searches. Try again in ${parseInt(res.headers.get("retry-after"), 10) || 60} seconds.`);
  try { return await res.json(); } catch { throw new Error(`whatsupin.ai answered HTTP ${res.status}. Try again shortly.`); }
}

async function call(name, args) {
  const body = await request("/mcp", { method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
  const r = body.result || {};
  const text = r.content && r.content[0] && r.content[0].text;
  if (body.error || r.isError) {
    throw new Error(clean((body.error && body.error.message) || text || "Unknown error").replace(/^Error: /, "").replace(/arguments\.(\w+)/g, "--$1"));
  }
  return r.structuredContent || JSON.parse(text);
}

// --- cities ---------------------------------------------------------------------------------------------------------
const ALIASES = { philly: "philadelphia", newyorkcity: "nyc", sanfran: "sf", washingtondc: "dc", twincities: "msp", neworleans: "nola" };
const loadCities = async () => (await request("/cities.json")).filter((c) => c.url && c.public !== false);
const label = (c) => clean(c.city) + (c.metro && key(c.metro) !== key(c.city) ? ` (${clean(c.metro)})` : "");

function matchCity(cities, name) {
  const k = ALIASES[key(name)] || key(name);
  if (!k) return null;
  const parts = (c) => String(c.city).split(/\s*(?:-|&|,|\/)\s*/).map(key);
  return cities.find((c) => [c.slug, c.city, c.metro].some((n) => key(n) === k)) || cities.find((c) => parts(c).includes(k)) || null;
}
// "new york jazz" -> New York + ["jazz"]: the longest run of leading words that names a city.
function splitCity(cities, words) {
  const all = words.flatMap((w, i) => (i ? [w] : w.trim().split(/\s+/)));
  for (let n = Math.min(all.length, 6); n > 0; n--) {
    const c = matchCity(cities, all.slice(0, n).join(" "));
    if (c) return { city: c, rest: all.slice(n) };
  }
  throw unknownCity(cities, words[0]);
}
function distance(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
function unknownCity(cities, name) {
  const k = key(name);
  const near = k.length < 3 ? [] : cities.filter((c) => [c.slug, c.city, c.metro].map(key).some((n) => n.includes(k) || distance(k, n) <= 2)).slice(0, 4);
  return new Usage(`No city called "${clean(name)}".${near.length ? ` Did you mean ${near.map((c) => c.city).join(", ")}?` : ""} See them all: whatsupin cities`);
}
function cityOrFail(cities, name) {
  const c = matchCity(cities, name);
  if (!c) throw unknownCity(cities, name);
  return c;
}

// --- output ---------------------------------------------------------------------------------------------------------
const out = [];
const say = (s = "") => out.push(s);

// By day, then by start time (the server sorts a day by distance or relevance); ongoing events come first in their day.
const byTime = (a, b) => String(a.date).localeCompare(String(b.date)) || String(a.start || "").localeCompare(String(b.start || ""));
function sayEvents(events, { withCity = false, ids = true, from = "" } = {}) {
  let day = null;
  // A run that began before the dates asked for is listed under the first of them, as ongoing.
  const rows = events.map((e) => (from && isDay(e.date) && e.date < from ? { ...e, date: from, start: e.start || e.date } : e));
  for (const e of rows.sort(byTime)) {
    if (e.date !== day) { day = e.date; say(); say(bold(isDay(day) ? dayName(day) : "Date not listed")); }
    const ongoing = e.start && String(e.start).slice(0, 10) < e.date;
    say(`  ${(ongoing ? "ongoing" : clock(e.start)).padEnd(8)} ${bold(clean(e.title))}`);
    const place = clean(e.venue || e.location);
    const bits = [place, e.neighborhood, withCity ? e.city : place ? "" : e.city].map(clean);
    const where = bits.filter((b, i) => b && bits.indexOf(b) === i).join(", ");
    const price = e.free ? "Free" : clean(e.price);
    const status = e.status && !/scheduled|confirmed/i.test(e.status) ? clean(e.status).toUpperCase() : "";
    const line = [status, where, price, e.recurring && clean(e.recurring), e.distance_km != null && `${e.distance_km} km`].filter(Boolean).join(" · ");
    if (line) say(`           ${line}`);
    if (webLink(e.link)) say(`           ${dim(webLink(e.link))}`);
    if (ids && e.id) say(`           ${dim(`id ${clean(e.id)}`)}`);
  }
}
const range = (d) => (d.from && d.to ? (d.from === d.to ? dayName(d.from) : `${dayName(d.from)} to ${dayName(d.to)}`) : d.from ? `from ${dayName(d.from)}` : d.to ? `until ${dayName(d.to)}` : "upcoming");
const footer = (site) => { say(); say(dim(`From What's Up In: ${site}. Check the original listing before you go.`)); };

// --- commands -------------------------------------------------------------------------------------------------------
async function search(words, o, limit) {
  const { city, rest } = splitCity(await loadCities(), words);
  const when = dates(o, city.timezone);
  if (o.km !== undefined && !o.near) throw new Usage("--km needs --near.");
  const km = o.km === undefined ? undefined : Number(o.km);
  if (km !== undefined && !(km > 0)) throw new Usage("--km needs a number above 0.");
  const args = { city: city.slug, compact: true, limit, ...when, ...(rest.length && { query: rest.join(" ") }), ...(o.free && { free: true }),
    ...(o.topic && { topic: o.topic }), ...(o.near && { near: o.near }), ...(km && { radius_km: km }),
    ...(o.neighborhood && { neighborhood: o.neighborhood }), ...(o.town && { town: o.town }) };
  const r = await call("search_events", args);
  if (o.json) return r;
  const events = r.events || [];
  say(`${bold(label(city))} · ${range(when)} · ${one(r.count, "match", "matches")}`);
  sayEvents(events, { from: when.from });
  if (!events.length) { say(); say("Nothing found. Try fewer words or filters, or more days. We may not have every event."); }
  else if (r.count > events.length) { say(); say(`Showing ${events.length} of ${num(r.count)}. Add words, dates or a topic to narrow it, or -n ${Math.min(100, Math.max(25, limit * 2))} for more.`); }
  footer(city.url);
}

async function find(words, o, limit) {
  const query = words.join(" ").trim();
  if (!query && !o.kind && !o.topic) throw new Usage("Find what? For example: whatsupin find \"Josh Johnson\"");
  if (!o.all && (o.free || o.topic)) throw new Usage("With find, --free and --topic need --all.");
  if (o.all && o.kind) throw new Usage("--kind doesn't work with --all.");
  const when = dates(o);
  const cities = o.city ? await loadCities() : [];
  const args = { limit, ...when, ...(query && { query }), ...(o.all && { scope: "everything" }), ...(o.free && { free: true }), ...(o.topic && { topic: o.topic }),
    ...(o.kind && { kinds: o.kind.flatMap((k) => k.split(",")) }), ...(o.city && { cities: o.city.map((c) => cityOrFail(cities, c).slug) }) };
  const r = await call("search_across_cities", args);
  if (o.json) return r;
  const online = ((r.online && r.online.events) || []).slice(0, limit);
  const events = r.events || [];
  say(`${bold(query || "Events")} · ${range(when)} · ${one(r.count, "match", "matches")}${r.in_cities ? ` in ${one(r.in_cities, "city", "cities")}` : ""}`);
  sayEvents(events, { withCity: true, from: when.from });
  if (online.length) { say(); say(bold("Online")); sayEvents(online, { ids: false, from: when.from }); }
  if (!events.length && !online.length) { say(); say(o.all ? "Nothing found. We may not have every event." : "Nothing found among major events. Add --all to search every local listing."); }
  else if (r.count > events.length) { say(); say(`Showing ${events.length} of ${num(r.count)}. Add --city or dates to narrow it.`); }
  footer(BASE);
}

async function event(words, o) {
  const id = words.length > 1 ? words[words.length - 1] : "";
  if (!/^[0-9a-f]{12}$/.test(id)) throw new Usage("Give a city and an event id from a search: whatsupin event <city> <id>");
  const city = cityOrFail(await loadCities(), words.slice(0, -1).join(" "));
  const r = await call("get_event", { city: city.slug, id });
  if (o.json) return r;
  const e = r.event || {};
  sayEvents([e]);
  if (e.topics && e.topics.length) say(`           Topics: ${e.topics.map(clean).join(", ")}`);
  if (e.description) { say(); say(`  ${clean(e.description)}`); }
  footer(city.url);
}

async function info(words, o) {
  if (!words.length) throw new Usage("Which city? For example: whatsupin info boston");
  const city = cityOrFail(await loadCities(), words.join(" "));
  const r = await call("get_city", { city: city.slug });
  if (o.json) return r;
  say(`${bold(label(city))}${r.upcoming_events != null ? ` · ${one(r.upcoming_events, "upcoming event")}` : ""}`);
  for (const [name, title, flag] of [["topics", "Topics", "--topic"], ["neighborhoods", "Neighborhoods", "--neighborhood"], ["towns", "Towns", "--town"]]) {
    const rows = (Array.isArray(r[name]) ? r[name].map((x) => [x.name ?? x.value ?? x.id ?? x.slug ?? x.topic, x.count ?? x.events ?? x.n]) : Object.entries(r[name] || {}))
      .filter(([n]) => n).sort((a, b) => b[1] - a[1]);
    if (!rows.length) continue;
    say(); say(`${bold(title)} ${dim(`(${flag})`)}`);
    say(`  ${rows.slice(0, 30).map(([n, c]) => `${clean(n)} ${num(c)}`).join(" · ")}${rows.length > 30 ? ` · and ${rows.length - 30} more (--json)` : ""}`);
  }
  footer(city.url);
}

async function cities(words, o) {
  const k = key(words.join(" "));
  const rows = (await loadCities()).filter((c) => !k || [c.slug, c.city, c.metro].map(key).some((n) => n.includes(k)) || key(c.state) === k)
    .sort((a, b) => a.city.localeCompare(b.city));
  if (o.json) return rows;
  for (const c of rows) say(`${c.slug.padEnd(22)} ${label(c)}${c.status === "beta" ? dim(" beta") : ""}`);
  say(); say(rows.length ? `${one(rows.length, "city", "cities")}. Use either name: whatsupin ${rows[0].slug}` : "No city matches that.");
}

async function main() {
  let values, positionals;
  try { ({ values, positionals } = parseArgs({ options: OPTIONS, allowPositionals: true })); }
  catch (e) { throw new Usage(e.message.split(/\. (?:To specify|Did you)/)[0]); }
  if (values.version) return say(VERSION);
  if (values.help || !positionals.length) return say(HELP);
  const commands = { find, event, info, cities };
  const named = Object.hasOwn(commands, positionals[0]);
  const name = named ? positionals[0] : "search";
  const words = named ? positionals.slice(1) : positionals;
  for (const k of Object.keys(values)) if (k !== "json" && !ALLOWED[name].includes(k)) throw new Usage(`--${k} doesn't work with ${named ? `"${name}"` : "a city search"}.`);
  const limit = values.limit === undefined ? 10 : Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Usage("--limit needs a whole number from 1 to 100.");
  const data = await (commands[name] || search)(words, values, limit);
  if (data !== undefined) say(safeJson(data));
}

process.stdout.on("error", (e) => { if (e.code !== "EPIPE") throw e; }); // `whatsupin sf | head`
main().then(() => { if (out.length) process.stdout.write(`${out.join("\n").replace(/^\n/, "")}\n`); }).catch((e) => {
  process.stderr.write(`${e.message}${e instanceof Usage ? "\nHelp: whatsupin --help" : ""}\n`);
  process.exitCode = e instanceof Usage ? 2 : 1;
});
