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
  if (phase === 'direction') return -Math.PI * 4 / 3 + progress * Math.PI * 2 / 3;
  if (phase === 'heat-storage') return Math.PI * 2 / 3 + TAU;
  if (phase === 'sunset') return Math.PI / 3 + progress * Math.PI / 3;
  if (phase === 'night') return Math.PI * 2 / 3;
  if (phase === 'sunrise') return -Math.PI * 2 / 3 + progress * Math.PI / 3;
  if (phase === 'day') return -Math.PI / 3 + progress * Math.PI * 2 / 3;
  return 0;
}

const smooth = value => { const p = clamp(value, 0, 1); return p * p * (3 - 2 * p); };

// These are viewing tasks, not extra astronomical forces or independent clocks.
// A fixed Sun keeps its inertial direction while continents rotate underneath
// the terminator. All reveals and travelling light samples use the audio time.
function introductionAngle(mode, phase, progress) {
  if (mode === 'illumination' && phase === 'terminator') return progress * Math.PI * .75;
  if (mode !== 'axis') return 0;
  if (phase === 'axis') return Math.PI * .75;
  if (phase === 'axis-rotation') return Math.PI * (.75 + progress * .25);
  if (phase === 'equator' || phase === 'view-invariance') return Math.PI;
  return 0;
}

function latitudeFor(solar, phase, progress) {
  if (phase === 'latitude-china') return 35;
  if (phase === 'latitude-borneo') return 2;
  if (phase === 'equator-circle' || phase === 'equator-trace' || phase === 'latitude-limits') return 0;
  if (phase === 'latitude-angle') {
    return progress < .45 ? smooth(progress / .45) * 30 : 30 - smooth((progress - .45) / .55) * 60;
  }
  if (phase === 'latitude-bands') {
    return progress < .45 ? smooth(progress / .45) * 30 : 30 + smooth((progress - .45) / .55) * 40;
  }
  return clamp(finite(solar.latitude, 30), -90, 90);
}

function presentationFor(solar, mode, phase, progress, latitude, longitude, playback) {
  let focus = solar.focus || 'sun-earth';
  let focusLabel = '先找太阳，再找地球';
  let focusHint = '光从太阳一侧到达地球';
  let hemisphere = 'both';
  let trackPoint = false;
  let showLatitudeAngle = false;
  let pointLabel = Math.abs(latitude) < .05 ? '赤道 · 0°' : (latitude >= 0 ? '北纬' : '南纬') + Number(Math.abs(latitude).toFixed(1)) + '° · 示意点';
  let axisReveal = mode === 'axis' || mode === 'rotation' || mode === 'seasons' || mode === 'climate' ? 1 : 0;
  let equatorReveal = axisReveal;
  let equatorPlaneOpacity = 0;
  let equatorTraceAngle = 0;
  let teachingYaw = 0;
  if (mode === 'illumination') {
    if (phase === 'energy') { focus = 'rays'; focusLabel = '能量沿光线到达地球'; focusHint = '跟着光线上的移动亮点看能量传递'; }
    if (phase === 'scale-rays') { focus = progress < .55 ? 'sun-earth' : 'rays'; focusLabel = progress < .55 ? '大小和距离已经压缩' : '沿光线找到受光的一侧'; focusHint = progress < .55 ? '太阳与地球并非按同一比例显示' : '平行箭头表示到达地球的阳光方向'; }
    if (phase === 'half-lit') { focus = 'terminator'; focusLabel = '同一时刻，约一半受光'; focusHint = '先沿昼夜分界分清亮面和暗面'; }
    if (phase === 'day-night') { focus = progress < .5 ? 'day' : 'night'; focusLabel = progress < .5 ? '朝向太阳的一面：白昼' : '背向太阳的一面：夜晚'; focusHint = progress < .5 ? '看太阳这一侧的受光半球' : '把视线移到背向太阳的暗面'; }
    if (phase === 'terminator') { focus = 'terminator'; focusLabel = '地面地点随自转跨过昼夜分界'; focusHint = '太阳方向保持不变，追踪地表标记由昼入夜'; trackPoint = true; }
  } else if (mode === 'axis') {
    focus = solar.focus || 'axis';
    focusLabel = '地轴连接南北极'; focusHint = '沿贯穿地心的轴线看南北方向';
    if (phase === 'axis') { axisReveal = smooth(progress / .6); equatorReveal = 0; }
    if (phase === 'axis-rotation') { focusLabel = '地球绕地轴自转'; focusHint = '轴线保持原方向，地面绕轴转动'; equatorReveal = 0; trackPoint = true; }
    if (phase === 'equator' || phase === 'view-invariance' || phase === 'equator-circle' || phase === 'equator-trace' || phase === 'latitude-limits') {
      focus = 'equator'; focusLabel = '赤道：与地轴垂直的一圈'; focusHint = '穿过地心的赤道平面与球面相交形成赤道';
      equatorReveal = phase === 'equator' || phase === 'equator-circle' ? smooth(progress / .8) : 1;
      equatorPlaneOpacity = phase === 'equator' ? .18 * smooth(progress / .5) : phase === 'view-invariance' ? .18 : 0;
    }
    if (phase === 'view-invariance') { teachingYaw = Math.sin(progress * TAU) * .20; focusLabel = '换个方向看，垂直关系仍不变'; focusHint = '观察角度在变化，赤道和地轴的关系保持不变'; }
    if (phase === 'hemispheres') { focus = progress < .5 ? 'north' : 'south'; hemisphere = progress < .5 ? 'north' : 'south'; focusLabel = progress < .5 ? '赤道以北：北半球' : '赤道以南：南半球'; focusHint = '先找赤道，再看它的哪一侧'; }
    if (phase === 'latitude-china' || phase === 'latitude-borneo') { focus = 'latitude'; trackPoint = true; showLatitudeAngle = true; pointLabel = phase === 'latitude-china' ? '中国中部 · 北纬35°附近示例' : '婆罗洲 · 北纬2°附近示例'; focusLabel = phase === 'latitude-china' ? '中国位于赤道以北' : '婆罗洲靠近赤道'; focusHint = '地点是地理参照，不表示整个地区都在同一纬度'; }
    if (phase === 'latitude-angle') { focus = 'latitude'; trackPoint = true; showLatitudeAngle = true; focusLabel = latitude >= 0 ? '纬度角：从赤道平面向北量' : '纬度角：从赤道平面向南量'; focusHint = '从地心看，地点方向与赤道平面的夹角'; }
    if (phase === 'latitude-bands') { focus = 'latitude'; trackPoint = true; showLatitudeAngle = true; focusLabel = latitude < 15 ? '先认靠近赤道的位置' : latitude < 50 ? '纬度增大：远离赤道' : '继续向高纬度与两极看'; focusHint = '纬度描述位置，暂时不用背数字'; }
    if (phase === 'equator-trace') { focusLabel = '沿赤道绕一圈，海洋与陆地都会经过'; focusHint = '沿逐步描出的圆线看位置，地球保持稳定便于辨认'; equatorReveal = smooth(progress); equatorTraceAngle = progress * TAU; }
    if (phase === 'latitude-limits') { focusLabel = '纬度是位置线索，不是植物边界'; focusHint = '接下来比较阳光、水分与季节，不能只凭赤道判断雨林'; }
  } else if (mode === 'rotation') {
    focus = 'point'; trackPoint = true; focusLabel = '只跟着同一个地面标记'; focusHint = '地理位置不变，受光状态随自转变化';
    if (phase === 'sunrise') { focusLabel = '追踪标记：从夜面进入亮面'; focusHint = '在昼夜分界处观察日出附近的变化'; }
    if (phase === 'sunset') { focusLabel = '追踪标记：从亮面进入夜面'; focusHint = '地球继续自转，标记正在进入夜晚'; }
    if (phase === 'heat-storage') { focusLabel = '日照变化，不等于气温立刻变化'; focusHint = '亮暗表示有无直接日照；地面、海洋和大气还能储存与释放热量'; }
  } else if (mode === 'seasons' || mode === 'climate' && phase === 'season') {
    focus = phase === 'orbit' || phase === 'season' ? 'orbit' : phase === 'tilt' ? solar.focus || 'tilt' : phase === 'equinox' ? 'equator' : phase === 'december' ? 'south' : 'north';
    focusLabel = focus === 'orbit' ? '沿轨道追踪一年里的位置' : focus === 'tilt' || focus === 'tilt-angle' ? '先比较地轴与公转面的垂线' : focus === 'equator' ? '分日附近，直射位置回到赤道' : focus === 'north' ? '六月：北半球偏向太阳' : '十二月：南半球偏向太阳';
    focusHint = focus === 'orbit' ? '小图看全年位置，大地球看受光关系' : focus === 'tilt' || focus === 'tilt-angle' ? '23.4°量在地轴与公转面法线之间' : '对照直射位置和两半球白昼长短';
    if (phase === 'june' && progress > .57) { focus = 'south'; focusLabel = '同一个六月：南半球进入冬季'; focusHint = '比较南半球较低的正午太阳和较短白昼'; }
    hemisphere = focus === 'north' ? 'north' : focus === 'south' ? 'south' : 'both';
    trackPoint = true;
  } else if (mode === 'climate') {
    focus = 'latitude'; trackPoint = true; showLatitudeAngle = true; focusLabel = '先看纬度，再比较受光角度'; focusHint = '日照几何提供背景，实际气候还需要当地资料';
  }
  const time = Math.max(0, finite(playback.currentTime, 0));
  return {
    focus, focusLabel, focusHint, focusProgress:smooth(progress), hemisphere, trackPoint,
    focusPoint:{lon:longitude,lat:latitude,label:pointLabel},
    lightTravel:wrap(time / 1.8, 1), highlightPulse:.88 + .12 * (.5 - .5 * Math.cos(time * TAU / 3.2)),
    axisReveal, equatorReveal, equatorPlaneOpacity, equatorTraceAngle, teachingYaw,
    showLatitudeAngle, latitudeArcDegrees:latitude, latitudeArcLongitude:longitude
  };
}

export function resolveSolarScene(descriptor = {}, playback = {}) {
  const solar = descriptor.solar || descriptor;
  const mode = solar.mode || 'illumination';
  const phase = solar.phase || 'source';
  const progress = solarSceneProgress(playback);
  const latitude = latitudeFor(solar, phase, progress);
  const longitude = phase === 'latitude-borneo' ? 114 : wrap(finite(solar.lon, 105) + 180, 360) - 180;
  const seasonal = mode === 'seasons' || mode === 'climate' && phase === 'season';
  const orbitAngle = seasonal ? seasonAngle(phase, progress) : Math.PI * 1.194;
  const tilt = seasonal ? EARTH_OBLIQUITY * RAD : 0;
  const sunDirection = [Math.cos(orbitAngle), 0, -Math.sin(orbitAngle)];
  const earthOrbitPosition = [-sunDirection[0], 0, -sunDirection[2]];
  const axisDirection = [Math.sin(tilt), Math.cos(tilt), 0];
  const declination = Math.asin(clamp(axisDirection[0] * sunDirection[0], -1, 1)) / RAD;
  const sunLongitude = Math.atan2(-sunDirection[2], Math.cos(tilt) * sunDirection[0]);
  const hourAngle = mode === 'rotation' ? dailyAngle(phase, progress) : introductionAngle(mode, phase, progress);
  const spinAngle = sunLongitude - longitude * RAD + hourAngle;
  const altitude = solarAltitude(latitude, declination, hourAngle);
  const quarter = Math.round(wrap(orbitAngle, TAU) / (Math.PI / 2)) % 4;
  const season = ['六月附近','九月分点附近','十二月附近','三月分点附近'][quarter];
  return {
    mode, phase, progress, latitude, longitude, seasonal,
    ...presentationFor(solar,mode,phase,progress,latitude,longitude,playback),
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
