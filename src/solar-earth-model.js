// A circular-orbit, geometric teaching model. Hours describe the centre of an
// ideal Sun above a level horizon, without refraction or weather calculations.
export const EARTH_OBLIQUITY = 23.4;
export const SOLAR_MODEL_SOURCES = Object.freeze([
  {title:'USNO · 地轴倾角、公转与季节',url:'https://aa.usno.navy.mil/faq/seasons_orbit'},
  {title:'NASA · 地球的自转与公转',url:'https://science.nasa.gov/earth/facts/'},
  {title:'NOAA · 太阳位置的几何关系',url:'https://gml.noaa.gov/grad/solcalc/solareqns.PDF'}
]);

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
const wrap = (value, period) => ((value % period) + period) % period;

export function geometricDayLength(latitude, declination) {
  const phi = clamp(finite(latitude, 0), -90, 90) * RAD;
  const delta = clamp(finite(declination, 0), -EARTH_OBLIQUITY, EARTH_OBLIQUITY) * RAD;
  const denominator = Math.cos(phi) * Math.cos(delta);
  const offset = Math.sin(phi) * Math.sin(delta);
  if (Math.abs(denominator) < 1e-12) return offset > 1e-12 ? 24 : offset < -1e-12 ? 0 : 12;
  const horizon = -offset / denominator;
  if (horizon <= -1) return 24;
  if (horizon >= 1) return 0;
  return 24 * Math.acos(horizon) / Math.PI;
}

export function solarAltitude(latitude, declination, hourAngle = 0) {
  const phi = clamp(finite(latitude, 0), -90, 90) * RAD;
  const delta = finite(declination, 0) * RAD;
  const cosine = Math.sin(phi) * Math.sin(delta)
    + Math.cos(phi) * Math.cos(delta) * Math.cos(finite(hourAngle, 0));
  return Math.asin(clamp(cosine, -1, 1)) / RAD;
}

export function solarSceneProgress(playback = {}) {
  const start = finite(playback.sceneStartTime, 0);
  const end = finite(playback.sceneEndTime, start);
  if (end <= start) return 0;
  return clamp((finite(playback.currentTime, start) - start) / (end - start), 0, 1);
}

function seasonAngle(phase, progress) {
  if (phase === 'orbit' || phase === 'season') return progress * TAU;
  if (phase === 'december' || phase === 'winter') return Math.PI;
  if (phase === 'equinox' || phase === 'tilt') return Math.PI * 1.5;
  if (phase === 'march') return Math.PI * 1.5;
  return 0;
}

function dailyAngle(phase, progress) {
  if (phase === 'cycle') return Math.PI * 2 / 3 + progress * TAU;
  if (phase === 'direction') return progress * Math.PI / 3;
  if (phase === 'sunset') return Math.PI / 3 + progress * Math.PI / 3;
  if (phase === 'night') return Math.PI * 2 / 3;
  if (phase === 'sunrise') return -Math.PI * 2 / 3 + progress * Math.PI / 3;
  if (phase === 'day') return -Math.PI / 3 + progress * Math.PI * 2 / 3;
  return 0;
}

export function resolveSolarScene(descriptor = {}, playback = {}) {
  const solar = descriptor.solar || descriptor;
  const mode = solar.mode || 'illumination';
  const phase = solar.phase || 'source';
  const progress = solarSceneProgress(playback);
  const latitude = clamp(finite(solar.latitude, 30), -90, 90);
  const longitude = wrap(finite(solar.lon, 105) + 180, 360) - 180;
  const seasonal = mode === 'seasons' || mode === 'climate' && phase === 'season';
  const orbitAngle = seasonal ? seasonAngle(phase, progress) : Math.PI * 1.194;
  const tilt = seasonal ? EARTH_OBLIQUITY * RAD : 0;
  const sunDirection = [Math.cos(orbitAngle), 0, -Math.sin(orbitAngle)];
  const earthOrbitPosition = [-sunDirection[0], 0, -sunDirection[2]];
  const axisDirection = [Math.sin(tilt), Math.cos(tilt), 0];
  const declination = Math.asin(clamp(axisDirection[0] * sunDirection[0], -1, 1)) / RAD;
  const sunLongitude = Math.atan2(-sunDirection[2], Math.cos(tilt) * sunDirection[0]);
  const hourAngle = mode === 'rotation' ? dailyAngle(phase, progress) : 0;
  const spinAngle = sunLongitude - longitude * RAD + hourAngle;
  const altitude = solarAltitude(latitude, declination, hourAngle);
  const quarter = Math.round(wrap(orbitAngle, TAU) / (Math.PI / 2)) % 4;
  const season = ['六月附近','九月分点附近','十二月附近','三月分点附近'][quarter];
  return {
    mode, phase, progress, latitude, longitude, seasonal,
    orbitAngle, tilt, sunDirection, earthOrbitPosition, axisDirection, declination, hourAngle, sunLongitude,
    spinAngle, altitude,
    localSolarHour:wrap(12 + hourAngle / TAU * 24, 24),
    daylight:geometricDayLength(latitude, declination),
    oppositeDaylight:geometricDayLength(-latitude, declination),
    noonAltitude:solarAltitude(latitude, declination, 0),
    daylightNow:altitude >= -1e-9,
    season,
    northSeason:declination > 1 ? '夏季一侧' : declination < -1 ? '冬季一侧' : '分点附近',
    southSeason:declination > 1 ? '冬季一侧' : declination < -1 ? '夏季一侧' : '分点附近'
  };
}
