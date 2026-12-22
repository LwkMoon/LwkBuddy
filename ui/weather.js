// The weather outside, from open-meteo.com. Off until you tell him your city, and only that
// city's rounded position is ever sent.

const GEO = 'https://geocoding-api.open-meteo.com/v1/search', SKY = 'https://api.open-meteo.com/v1/forecast';

export async function findCity(name, get = fetch) {
  const r = await get(`${GEO}?name=${encodeURIComponent(name.slice(0, 80))}&count=1&language=en`);
  const hit = (await r.json()).results?.[0];
  return hit ? { name: String(hit.name).toLowerCase(), lat: Math.round(hit.latitude * 10) / 10, lon: Math.round(hit.longitude * 10) / 10 } : null;
}

export async function lookOutside(city, get = fetch) {
  const r = await get(`${SKY}?latitude=${Number(city.lat)}&longitude=${Number(city.lon)}&current=temperature_2m,weather_code,is_day&hourly=precipitation_probability&daily=temperature_2m_max,temperature_2m_min&forecast_days=2&timezone=auto`);
  if (!r.ok) throw new Error(`weather ${r.status}`);
  return understand(await r.json());
}

const WORDS = [[0, 'clear'], [2, 'a few clouds'], [3, 'cloudy'], [48, 'foggy'], [57, 'drizzling'], [67, 'raining'], [77, 'snowing'], [82, 'raining'], [86, 'snowing'], [99, 'a thunderstorm']];

export function understand(j) {
  const c = j?.current;
  if (!Number.isFinite(c?.temperature_2m)) return null;
  const code = c.weather_code ?? 0, temp = Math.round(c.temperature_2m);
  const kind = code >= 95 ? 'storm' : (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow' : code >= 51 ? 'rain' : code >= 45 ? 'fog' : code >= 3 ? 'cloud' : 'clear';
  const from = j.hourly?.time?.findIndex((t) => t > c.time) ?? -1;
  let wet = null;
  if (from >= 0 && kind !== 'rain' && kind !== 'storm') {
    for (let i = from; i < Math.min(from + 12, j.hourly.time.length); i++) {
      if (j.hourly.precipitation_probability[i] >= 60) { wet = Number(j.hourly.time[i].slice(11, 13)); break; }
    }
  }
  return {
    kind, temp, day: c.is_day === 1, words: WORDS.find(([n]) => code <= n)?.[1] ?? 'weather',
    high: Math.round(j.daily?.temperature_2m_max?.[0] ?? temp), low: Math.round(j.daily?.temperature_2m_min?.[0] ?? temp), wet,
  };
}

const hour = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

/** "it's 12 and raining in lahore. high of 17. rain around 4 pm." */
export function report(w, city) {
  return `${w.temp}\u00b0 in ${city}, ${w.words}. ${w.high}\u00b0 at most today.${w.wet !== null ? ` rain around ${hour(w.wet)}, probably.` : ''}`;
}

/** What he puts on for it. */
export function dress(w) {
  if (!w) return {};
  return { umbrella: w.kind === 'rain' || w.kind === 'storm', scarf: w.kind === 'snow' || w.temp <= 7, shades: w.kind === 'clear' && w.day && w.temp >= 29 };
}

/** Weather questions he can answer by himself. */
export function ask(text) {
  const t = text.trim().replace(/[?.!]+$/, '');
  let m;
  if (/^(?:forget my city|weather off|stop (?:the )?weather)$/i.test(t)) return { off: true };
  if ((m = t.match(/^(?:my city is|set (?:my )?city to|(?:what(?:'?s| is) the )?weather (?:in|for))\s+([\p{L}][\p{L}\s.,'-]{1,60})$/iu))) return { city: m[1].trim() };
  if (/^(?:(?:what(?:'?s| is)|how(?:'?s| is)) (?:the|it) )?(?:weather|outside)(?: like)?(?: (?:today|outside|now|right now))*$/i.test(t)) return { now: true };
  return null;
}
