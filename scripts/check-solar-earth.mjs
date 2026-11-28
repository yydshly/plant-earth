import assert from 'node:assert/strict';
import {EARTH_OBLIQUITY, geometricDayLength, solarAltitude, resolveSolarScene} from '../src/solar-earth-model.js';

const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const close = (actual, expected, message) => assert(Math.abs(actual - expected) < 1e-8, message || `${actual} != ${expected}`);
const at = (mode, phase, progress, extra = {}) => resolveSolarScene({solar:{mode, phase, ...extra}}, {currentTime:10 + progress * 20, sceneStartTime:10, sceneEndTime:30});

for (const declination of [-EARTH_OBLIQUITY, 0, EARTH_OBLIQUITY]) {
  close(geometricDayLength(0, declination), 12);
  for (const latitude of [15, 30, 60, 66.6, 70, 89, 90]) {
    const north = geometricDayLength(latitude, declination);
    const south = geometricDayLength(-latitude, declination);
    assert(north >= 0 && north <= 24 && south >= 0 && south <= 24);
    close(north + south, 24);
  }
}
assert.equal(geometricDayLength(90, EARTH_OBLIQUITY), 24);
assert.equal(geometricDayLength(90, -EARTH_OBLIQUITY), 0);
assert.equal(geometricDayLength(-90, EARTH_OBLIQUITY), 0);
assert.equal(geometricDayLength(-90, -EARTH_OBLIQUITY), 24);
close(solarAltitude(30, EARTH_OBLIQUITY), 83.4);
close(solarAltitude(30, -EARTH_OBLIQUITY), 36.6);

const june = at('seasons', 'june', .3);
const december = at('seasons', 'december', .3);
const equinox = at('seasons', 'equinox', .3);
close(june.declination, EARTH_OBLIQUITY);
close(december.declination, -EARTH_OBLIQUITY);
close(equinox.declination, 0);
assert(june.daylight > 12 && june.oppositeDaylight < 12);
assert(december.daylight < 12 && december.oppositeDaylight > 12);
close(equinox.daylight, 12);
close(at('seasons', 'orbit', 0).declination, EARTH_OBLIQUITY);
close(at('seasons', 'orbit', .5).declination, -EARTH_OBLIQUITY);
close(at('climate', 'season', 0).declination, EARTH_OBLIQUITY);
close(at('climate', 'season', .5).declination, -EARTH_OBLIQUITY);

assert(at('rotation', 'sunrise', 0).altitude < 0);
assert(at('rotation', 'sunrise', 1).altitude > 0);
assert(at('rotation', 'sunset', 0).altitude > 0);
assert(at('rotation', 'sunset', 1).altitude < 0);
for (const progress of [0, .25, .5, .75, 1]) assert(at('rotation', 'day', progress).daylightNow);
close(at('rotation', 'sunrise', 1).spinAngle, at('rotation', 'day', 0).spinAngle);
close(at('rotation', 'day', 1).spinAngle, at('rotation', 'sunset', 0).spinAngle);
close(at('rotation', 'sunset', 1).spinAngle, at('rotation', 'cycle', 0).spinAngle);
close(at('rotation', 'cycle', 1).spinAngle - at('rotation', 'cycle', 0).spinAngle, TAU);
close(at('rotation','direction',0).localSolarHour,20);
close(at('rotation','direction',1).localSolarHour,4);
close(at('rotation','direction',1).spinAngle,at('rotation','sunrise',0).spinAngle);
close(at('rotation','cycle',1).spinAngle,at('rotation','heat-storage',0).spinAngle);
close(at('rotation','heat-storage',0).spinAngle,at('rotation','heat-storage',1).spinAngle);

const boundaryStart=at('illumination','terminator',0);
const boundaryEnd=at('illumination','terminator',1);
assert.deepEqual(boundaryStart.sunDirection,boundaryEnd.sunDirection,'The Sun must not orbit Earth during the introductory day/night demonstration');
assert(boundaryEnd.spinAngle-boundaryStart.spinAngle>Math.PI/2,'Land must visibly rotate under the fixed Sun when narration says the boundary crosses places');
assert(boundaryStart.daylightNow&&!boundaryEnd.daylightNow,'The same tracked ground point must cross from direct sunlight into night');
close(boundaryEnd.spinAngle,at('axis','axis',0).spinAngle);
close(at('axis','axis',1).spinAngle,at('axis','axis-rotation',0).spinAngle);
close(at('axis','axis-rotation',1).spinAngle,at('axis','equator',0).spinAngle);
assert.equal(at('illumination','day-night',.1).focus,'day');
assert.equal(at('illumination','day-night',.9).focus,'night');
assert.equal(at('axis','axis',0).axisReveal,0);
assert.equal(at('axis','axis',1).axisReveal,1);
assert.equal(at('axis','equator',0).equatorReveal,0);
assert.equal(at('axis','equator',1).equatorReveal,1);
close(at('axis','view-invariance',0).teachingYaw,0);
close(at('axis','view-invariance',1).teachingYaw,0);
assert(Math.abs(at('axis','view-invariance',.25).teachingYaw)>.1);

close(at('axis','latitude-angle',0).latitude,0);
close(at('axis','latitude-angle',.45).latitude,30);
close(at('axis','latitude-angle',1).latitude,-30);
close(at('axis','latitude-bands',0).latitude,0);
close(at('axis','latitude-bands',1).latitude,70);
assert.equal(at('axis','hemispheres',.25).hemisphere,'north');
assert.equal(at('axis','hemispheres',.75).hemisphere,'south');
close(at('axis','equator-trace',0).spinAngle,at('axis','equator-trace',1).spinAngle);
close(at('axis','equator-trace',1).equatorTraceAngle,TAU);
assert.equal(at('seasons','june',.2).focus,'north');
assert.equal(at('seasons','june',.9).focus,'south');
for(const phase of ['latitude-angle','latitude-china','latitude-borneo','latitude-bands']){
  const model=at('axis',phase,.5);
  assert(model.showLatitudeAngle&&model.trackPoint);
  close(model.latitudeArcDegrees,model.latitude);
  close(model.focusPoint.lat,model.latitude);
  close(model.focusPoint.lon,model.longitude);
}

function spinAndTilt(point, angle, tilt) {
  const x = Math.cos(angle) * point[0] + Math.sin(angle) * point[2];
  const z = -Math.sin(angle) * point[0] + Math.cos(angle) * point[2];
  return [Math.cos(tilt) * x + Math.sin(tilt) * point[1], -Math.sin(tilt) * x + Math.cos(tilt) * point[1], z];
}
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
let geometryChecks = 0;
for (const [mode,phases] of [
  ['seasons',['june','december','equinox','orbit']],
  ['rotation',['sunrise','day','sunset','cycle']],
  ['illumination',['terminator']],
  ['axis',['axis-rotation','latitude-angle','latitude-china','latitude-borneo']]
]) {
  for (const phase of phases) {
    for (const progress of [0, .37, .8, 1]) {
      const model = at(mode, phase, progress, {latitude:30, lon:105});
      const phi = model.latitude * RAD;
      const lambda = model.longitude * RAD;
      const point = [Math.cos(phi) * Math.cos(lambda), Math.sin(phi), -Math.cos(phi) * Math.sin(lambda)];
      const moved = spinAndTilt(point, model.spinAngle, model.tilt);
      close(dot(moved, model.sunDirection), Math.sin(model.altitude * RAD), 'Surface illumination and altitude must describe the same point');
      close(dot(model.earthOrbitPosition, model.sunDirection), -1, 'Sunlight must point from the orbital Earth to the Sun');
      geometryChecks++;
    }
  }
}
const orbitFirst = at('seasons', 'orbit', 0).earthOrbitPosition;
const orbitLater = at('seasons', 'orbit', .01).earthOrbitPosition;
assert(orbitFirst[2] * orbitLater[0] - orbitFirst[0] * orbitLater[2] > 0, 'Revolution is counterclockwise viewed from the north side of the orbital plane');

const descriptor = {solar:{mode:'rotation', phase:'cycle'}};
const playback = {currentTime:17.45, sceneStartTime:10, sceneEndTime:30, playing:true};
const original = resolveSolarScene(descriptor, playback);
resolveSolarScene(descriptor, {...playback, currentTime:29});
assert.deepEqual(resolveSolarScene(descriptor, {...playback, playing:false}), original, 'Pause and backwards seek must reconstruct the same physical state');
assert.equal(at('rotation', 'cycle', -1).progress, 0);
assert.equal(at('rotation', 'cycle', 2).progress, 1);
console.log(JSON.stringify({solarModelPassed:true,geometryChecks,polarDayNight:true,northSouthSeasons:true,sunriseSunsetContinuous:true,introductionGroundCrossesTerminator:true,latitudeAngleFromEquator:true,climateSeasonAnimated:true,pauseSeekDeterministic:true}));
