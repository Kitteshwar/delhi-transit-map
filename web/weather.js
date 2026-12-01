// Weather for the map from Open-Meteo (free, no key, open to browsers): hourly conditions at a few
// points across the network, blended for the middle of the view, and the day's sunrise and sunset.
// Pure, for the tests; the page fetches and draws.

// Open-Meteo's grid is about 10 km, so a handful of points spans the network.
export const POINTS = [[77.046, 28.592], [77.219, 28.633], [77.321, 28.570], [77.072, 28.459], [77.17, 28.73]];  // Dwarka, Rajiv Chowk, Noida, Gurugram, Rohini

export const weatherUrl = (points = POINTS) => 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
  latitude: points.map(p => p[1]).join(','), longitude: points.map(p => p[0]).join(','),
  hourly: 'temperature_2m,precipitation,weather_code,visibility', daily: 'sunrise,sunset',
  timezone: 'Asia/Kolkata', past_days: 1, forecast_days: 2,
});

// The service day's date in IST, YYYY-MM-DD: before 04:00 it is still the day before, as the clock is.
export const serviceDate = (now = Date.now()) => new Date(now + 5.5 * 3600e3 - (new Date(now + 5.5 * 3600e3).getUTCHours() < 4 ? 86400e3 : 0)).toISOString().slice(0, 10);

// Seconds from the start of day `day` (YYYY-MM-DD) to local time "YYYY-MM-DDTHH:MM".
const secsFrom = (day, stamp) => (Date.UTC(...stamp.slice(0, 10).split('-').map((v, i) => +v - (i === 1))) -
  Date.UTC(...day.split('-').map((v, i) => +v - (i === 1)))) / 1000 + +stamp.slice(11, 13) * 3600 + +stamp.slice(14, 16) * 60;

// Open-Meteo's answer (one location or a list) as {points: [{at, t, temp, rain, code, vis}], sun:
// [rise, set]}, times in seconds from the start of `day`, sunrise and sunset that day's.
export function readWeather(json, day) {
  const list = Array.isArray(json) ? json : [json];
  const points = list.map(x => ({ at: [x.longitude, x.latitude], t: x.hourly.time.map(s => secsFrom(day, s)),
    temp: x.hourly.temperature_2m, rain: x.hourly.precipitation, code: x.hourly.weather_code, vis: x.hourly.visibility }));
  const d = list[0].daily, i = d.time.indexOf(day);
  return { points, sun: i < 0 ? null : [secsFrom(day, d.sunrise[i]), secsFrom(day, d.sunset[i])] };
}

// The weather at [lon, lat] at t: each point's hours interpolated (held at the first or last hour
// outside them), blended by inverse square distance; the conditions code of the nearest point.
export function weatherAt(w, at, t) {
  let sum = 0, nearest = null, bestD = Infinity;
  const out = { temp: 0, rain: 0, vis: 0 };
  for (const p of w.points) {
    const n = p.t.length, x = Math.min(Math.max(t, p.t[0]), p.t[n - 1]);
    let i = 0;
    while (i < n - 2 && p.t[i + 1] <= x) i++;
    const f = n > 1 ? (x - p.t[i]) / (p.t[i + 1] - p.t[i]) : 0, val = a => a[i] + (a[Math.min(i + 1, n - 1)] - a[i]) * f;
    const d = Math.hypot((p.at[0] - at[0]) * Math.cos(at[1] * Math.PI / 180), p.at[1] - at[1]) * 111.2, k = 1 / (d * d + 0.25);
    for (const key of ['temp', 'rain', 'vis']) out[key] += k * val(p[key]);
    sum += k;
    if (d < bestD) { bestD = d; nearest = p.code[f < 0.5 ? i : Math.min(i + 1, n - 1)]; }
  }
  for (const key of ['temp', 'rain', 'vis']) out[key] /= sum;
  return { ...out, code: nearest };
}

// In words, for the panel (WMO weather codes; haze is low visibility with no fog code).
export function describe({ rain, vis, code }) {
  if (code >= 95) return 'thunderstorm';
  if (rain >= 4) return 'heavy rain';
  if (rain >= 0.5) return 'rain';
  if (rain > 0.05) return 'light rain';
  if (code === 45 || code === 48 || vis < 1000) return 'fog';
  if (vis < 5000) return 'haze';
  return ['clear', 'mostly clear', 'partly cloudy', 'cloudy'][code] || 'cloudy';
}

// How strongly to draw it: haze 0 (10 km or more visibility) to 1 (fog), rain 0 to 1 (6 mm/h and up).
export const strength = ({ rain, vis }) => ({
  haze: Math.min(Math.max((10000 - vis) / 9000, 0), 1),
  rain: rain > 0.05 ? Math.min(Math.max(rain / 6, 0.15), 1) : 0,
});
