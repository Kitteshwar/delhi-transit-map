// Offline tests for web/weather.js. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POINTS, weatherUrl, serviceDate, readWeather, weatherAt, describe, strength } from '../web/weather.js';

// The shape Open-Meteo returns for two locations (hours cut to a few).
const hours = ['2026-11-30T23:00', '2026-12-01T00:00', '2026-12-01T08:00', '2026-12-01T09:00', '2026-12-02T00:00'];
const place = (lon, lat, temp, rain, vis, code) => ({ latitude: lat, longitude: lon, utc_offset_seconds: 19800,
  hourly: { time: hours, temperature_2m: temp, precipitation: rain, weather_code: code, visibility: vis },
  daily: { time: ['2026-11-30', '2026-12-01', '2026-12-02'], sunrise: ['2026-11-30T06:54', '2026-12-01T06:55', '2026-12-02T06:56'],
           sunset: ['2026-11-30T17:25', '2026-12-01T17:24', '2026-12-02T17:24'] } });
const JSON2 = [place(77.0, 28.6, [12, 11, 14, 16, 10], [0, 0, 0, 2, 0], [900, 800, 3000, 9000, 20000], [45, 45, 3, 61, 0]),
               place(77.3, 28.6, [14, 13, 16, 18, 12], [0, 0, 0, 0, 0], [24000, 24000, 24000, 24000, 24000], [0, 0, 1, 2, 0])];

test('the request asks for every point and the hours and sun times the map uses', () => {
  const q = new URL(weatherUrl()).searchParams;
  assert.equal(q.get('latitude').split(',').length, POINTS.length);
  assert.equal(q.get('timezone'), 'Asia/Kolkata');
  assert.deepEqual(q.get('daily').split(','), ['sunrise', 'sunset']);
});

test('the service day runs to 04:00 IST', () => {
  assert.equal(serviceDate(Date.UTC(2026, 11, 1, 5, 50)), '2026-12-01');   // 11:20 IST
  assert.equal(serviceDate(Date.UTC(2026, 11, 1, 21, 0)), '2026-12-01');   // 02:30 IST the next morning
  assert.equal(serviceDate(Date.UTC(2026, 11, 1, 23, 0)), '2026-12-02');   // 04:30 IST
});

test('times count from the start of the day, before and after it too; sunrise and sunset are that day\'s', () => {
  const w = readWeather(JSON2, '2026-12-01');
  assert.deepEqual(w.points[0].t, [-3600, 0, 8 * 3600, 9 * 3600, 86400]);
  assert.deepEqual(w.points[1].at, [77.3, 28.6]);
  assert.deepEqual(w.sun, [6 * 3600 + 55 * 60, 17 * 3600 + 24 * 60]);
  assert.equal(readWeather(JSON2[0], '2026-12-05').sun, null);  // one location; a day it has no sun times for
});

test('weatherAt interpolates the hours, blends the points by distance and holds past the last hour', () => {
  const w = readWeather(JSON2, '2026-12-01');
  const west = weatherAt(w, [77.0, 28.6], 8.5 * 3600), mid = weatherAt(w, [77.15, 28.6], 8.5 * 3600);
  assert.ok(Math.abs(west.temp - 15) < 0.05, west.temp);  // at the west point, half way from 14 to 16
  assert.ok(Math.abs(west.rain - 1) < 0.01);
  assert.equal(west.code, 61);                            // nearer 09:00
  assert.ok(Math.abs(mid.temp - 16) < 1e-9, mid.temp);   // half way between the points
  assert.equal(weatherAt(w, [77.0, 28.6], 30 * 3600).temp, weatherAt(w, [77.0, 28.6], 86400).temp);
  assert.equal(weatherAt(w, [77.0, 28.6], -9e5).temp, weatherAt(w, [77.0, 28.6], -3600).temp);
});

test('conditions in words and how strongly to draw them', () => {
  assert.equal(describe({ rain: 0, vis: 700, code: 3 }), 'fog');
  assert.equal(describe({ rain: 0, vis: 3000, code: 3 }), 'haze');
  assert.equal(describe({ rain: 0, vis: 24000, code: 45 }), 'fog');
  assert.equal(describe({ rain: 1.2, vis: 5000, code: 61 }), 'rain');
  assert.equal(describe({ rain: 0.1, vis: 9000, code: 51 }), 'light rain');
  assert.equal(describe({ rain: 0, vis: 24000, code: 2 }), 'partly cloudy');
  assert.equal(describe({ rain: 3, vis: 2000, code: 96 }), 'thunderstorm');
  assert.deepEqual(strength({ rain: 0, vis: 24000 }), { haze: 0, rain: 0 });
  assert.deepEqual(strength({ rain: 0.1, vis: 1000 }), { haze: 1, rain: 0.15 });
  assert.deepEqual(strength({ rain: 12, vis: 5500 }), { haze: 0.5, rain: 1 });
});
