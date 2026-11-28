import * as THREE from 'three';
import {EARTH_OBLIQUITY, resolveSolarScene} from './solar-earth-model.js';

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const SVG = 'http://www.w3.org/2000/svg';
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function svgElement(tag, attributes = {}) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

function latitudeName(latitude) {
  if (Math.abs(latitude) < .05) return '赤道';
  const magnitude = Number(Math.abs(latitude).toFixed(1));
  return (latitude > 0 ? '北纬' : '南纬') + magnitude + '°';
}

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function readoutFor(model) {
  const point = latitudeName(model.latitude);
  if (model.showLatitudeAngle || model.phase?.startsWith('latitude')) {
    const place=model.focusPoint?.label||'';
    return [model.focusLabel || '沿赤道认识纬度',
      place.includes(point)?place:place?place+' · '+point:point,
      '纬度从地心量起：地点方向与赤道平面的夹角。纬线是位置参照。'];
  }
  if (model.mode === 'axis' || model.phase === 'axis-equator') {
    return ['地轴连接南北极', '赤道平面与地轴垂直 · 纬度0°', '地球的南北以地轴为参照，赤道随地球一起定位。'];
  }
  if (model.mode === 'rotation') {
    const hour = Math.round(model.localSolarHour) % 24;
    return [
      point + '的固定观察点 · 示意' + hour + '时',
      model.daylightNow ? '此刻面向太阳，是白天' : '此刻背向太阳，是夜晚',
      '西向东自转 · 虚线点帮助追踪地球背面的观察点'
    ];
  }
  if (model.mode === 'seasons' || model.mode === 'climate' && model.phase === 'season') {
    if (model.phase === 'tilt') return ['先找倾角的参照', '粉色地轴与灰色公转面法线相差23.4°', '赤道始终垂直于地轴；小轨道图中的四根粉色轴线近似平行。'];
    const title = model.phase === 'orbit' ? '一年公转中的位置'
      : model.phase === 'season' ? '同一地点的年内日照变化'
      : model.phase === 'june' ? '六月附近 · 北夏南冬'
      : model.phase === 'december' ? '十二月附近 · 北冬南夏'
      : model.phase === 'equinox' ? '三月／九月的分点附近' : model.season;
    return [
      title + ' · 太阳直射' + latitudeName(model.declination),
      point + '昼长' + model.daylight.toFixed(1) + '小时 · '
        + latitudeName(-model.latitude) + '昼长' + model.oppositeDaylight.toFixed(1) + '小时',
      '地轴偏离公转面法线约23.4° · 昼长按简化几何计算'
    ];
  }
  if (model.mode === 'climate') {
    if (model.phase === 'water' || model.phase === 'plant') {
      return ['把日照接到地区环境', '还要看海陆、水汽、地形和根区', '接下来沿水循环，观察生态环境和植物的生长条件。'];
    }
    return ['同一分点的正午，比较纬度', '纬度0°／30°／60° · 太阳高度90°／60°／30°', '图上比较照射几何，实际气温还受大气、海洋和地形影响。'];
  }
  return ['太阳把能量送到地球', '受光的一半是昼面，背向太阳的一半是夜面', '阳光方向用平行箭头表示 · 大小与距离已缩放'];
}

// Shares the host globe, texture, camera and renderer. The source recording is
// the only animation clock. Observation rotates the entire physical reference
// frame, so changing the view cannot change a location's day/night state.
export function createSolarEarth({scene, globe, earth, camera, globeRoot, vector, requestDraw, onLayout} = {}) {
  const physical = new THREE.Group();
  physical.name = 'solar-physical-reference';
  physical.visible = false;
  scene.add(physical);
  const surface = new THREE.Group();
  surface.name = 'solar-earth-surface-reference';
  surface.visible = false;
  globe.add(surface);
  const geometries = new Set();
  const materials = new Set();
  const ownGeometry = geometry => { geometries.add(geometry); return geometry; };
  const ownMaterial = material => { materials.add(material); return material; };
  const colorLine = (color, opacity = 1, depthTest = true) => ownMaterial(new THREE.LineBasicMaterial({color, transparent:opacity < 1, opacity, depthTest, depthWrite:false}));
  function line(points, material, parent = physical, loop = false) {
    const geometry = ownGeometry(new THREE.BufferGeometry().setFromPoints(points));
    const object = loop ? new THREE.LineLoop(geometry, material) : new THREE.Line(geometry, material);
    object.renderOrder = 5;
    parent.add(object);
    return object;
  }
  function ring(latitude, radius, color, opacity = .9) {
    const points = Array.from({length:145}, (_, i) => vector(i * 360 / 144, latitude, radius));
    return line(points, colorLine(color, opacity), surface);
  }

  const originalMaterial = earth.material;
  const sunUniform = new THREE.Vector3(-.82, 0, .572).normalize();
  const solarMaterial = ownMaterial(new THREE.ShaderMaterial({
    uniforms:{sourceMap:{value:originalMaterial.map}, sunDirection:{value:sunUniform},focusKind:{value:0},focusLatitude:{value:0},focusPulse:{value:0},geographyMode:{value:0}},
    vertexShader:`
      varying vec2 earthUv;
      varying vec3 physicalNormal;
      varying float latitudeY;
      void main() {
        earthUv = uv;
        physicalNormal = normalize(mat3(modelMatrix) * normal);
        latitudeY = normal.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader:`
      uniform sampler2D sourceMap;
      uniform vec3 sunDirection;
      varying vec2 earthUv;
      varying vec3 physicalNormal;
      varying float latitudeY;
      uniform float focusKind;
      uniform float focusLatitude;
      uniform float focusPulse;
      uniform float geographyMode;
      void main() {
        float incidence = dot(normalize(physicalNormal), normalize(sunDirection));
        float daylight = smoothstep(-0.018, 0.018, incidence);
        float brightness = mix(0.065, 0.78 + 0.22 * max(incidence, 0.0), daylight);
        vec3 surfaceColor = texture2D(sourceMap, earthUv).rgb;
        float region = 0.0;
        if (focusKind == 1.0) region = smoothstep(0.0, 0.20, incidence);
        if (focusKind == 2.0) region = 1.0 - smoothstep(-0.20, 0.0, incidence);
        if (focusKind == 3.0) region = 1.0 - smoothstep(0.025, 0.15, abs(incidence));
        if (focusKind == 4.0) region = 1.0 - smoothstep(0.012, 0.065, abs(latitudeY));
        if (focusKind == 5.0) region = 1.0 - smoothstep(0.014, 0.075, abs(latitudeY-focusLatitude));
        if (focusKind == 6.0) region = smoothstep(0.0, 0.15, latitudeY);
        if (focusKind == 7.0) region = 1.0 - smoothstep(-0.15, 0.0, latitudeY);
        vec3 tint = focusKind == 2.0 ? vec3(0.20,0.46,0.68) : vec3(1.0,0.72,0.27);
        vec3 base = surfaceColor * mix(brightness,0.77,geographyMode);
        base += tint * region * (0.065 + focusPulse * 0.045);
        gl_FragColor = vec4(base, 1.0);
        #include <colorspace_fragment>
      }`,
    toneMapped:false
  }));

  const equator = ring(0, 1.012, '#f5d788');
  const equatorialPlane = new THREE.Mesh(ownGeometry(new THREE.CircleGeometry(1.16,96)),ownMaterial(new THREE.MeshBasicMaterial({color:'#eac971',transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false})));
  equatorialPlane.rotation.x = -Math.PI/2;
  surface.add(equatorialPlane);
  const latitudeCircle = ring(30,1.018,'#ffdd88');
  const angleMaterial = colorLine('#ffe29a',.95,false);
  const latitudeArc = line(Array.from({length:48},()=>new THREE.Vector3()),angleMaterial,surface);
  const latitudeRadius = line([new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()],angleMaterial,surface);
  const angleFillGeometry=ownGeometry(new THREE.BufferGeometry());
  angleFillGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(47*9),3));
  const angleFill=new THREE.Mesh(angleFillGeometry,ownMaterial(new THREE.MeshBasicMaterial({color:'#f4ca70',transparent:true,opacity:.14,side:THREE.DoubleSide,depthTest:false,depthWrite:false})));
  angleFill.renderOrder=4;surface.add(angleFill);
  const angleCenter=new THREE.Mesh(ownGeometry(new THREE.SphereGeometry(.018,10,8)),ownMaterial(new THREE.MeshBasicMaterial({color:'#ffe6b0',depthTest:false})));
  angleCenter.renderOrder=8;surface.add(angleCenter);
  let latitudeGeometryKey='';
  const latitudes = [30, -30, 60, -60].map(lat => ring(lat, 1.009, '#a6ccd8', .52));
  const axis = line([new THREE.Vector3(0, -1.31, 0), new THREE.Vector3(0, 1.36, 0)], colorLine('#ecb7cf', .9, false), surface);
  const axisHead = new THREE.Mesh(ownGeometry(new THREE.ConeGeometry(.028, .10, 12)), ownMaterial(new THREE.MeshBasicMaterial({color:'#ecb7cf', depthTest:false})));
  axisHead.position.y = 1.38;
  axisHead.renderOrder = 8;
  surface.add(axisHead);
  const orbitPlane = line(Array.from({length:144}, (_, i) => new THREE.Vector3(1.18 * Math.cos(i * TAU / 144), 0, 1.18 * Math.sin(i * TAU / 144))), colorLine('#a5b8c9', .62), physical, true);
  const planeNormal = line([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1.34, 0)], colorLine('#a5b8c9', .65, false));
  const tiltArc = line(Array.from({length:32}, (_, i) => {
    const angle = i / 31 * EARTH_OBLIQUITY * RAD;
    return new THREE.Vector3(Math.sin(angle) * 1.21, Math.cos(angle) * 1.21, 0);
  }), colorLine('#f1d794', .95, false));
  const terminator = line(Array.from({length:144}, () => new THREE.Vector3()), colorLine('#b9dcec', .8), physical, true);
  const rayMaterial = colorLine('#f4d48c', .85);
  const rayHeights=[-.65,-.32,0,.32,.65];
  const rays = rayHeights.map(() => line([new THREE.Vector3(), new THREE.Vector3()], rayMaterial));
  const sunMaterial=ownMaterial(new THREE.SpriteMaterial({color:'#ffffff',transparent:true,opacity:1,depthWrite:false,blending:THREE.AdditiveBlending}));
  sunMaterial.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
      #ifdef USE_MAP
        vec3 solarPixel=texture2D(map,vMapUv).rgb;
        float solarInk=max(solarPixel.r,max(solarPixel.g,solarPixel.b));
        float photoEdge=length(vMapUv-vec2(0.5));
        diffuseColor.a*=smoothstep(0.005,0.045,solarInk)*(1.0-smoothstep(0.44,0.475,photoEdge))*smoothstep(0.05,0.09,vMapUv.y);
      #endif`);
  };
  sunMaterial.customProgramCacheKey=()=> 'solar-photo-cutout-v1';
  const sun = new THREE.Sprite(sunMaterial);
  sun.name = 'distant-sun-cropped-reference';
  sun.visible=false;
  let sunTexture=null;
  new THREE.TextureLoader().load('images/solar/sun-sdo-171.jpg',texture=>{
    if(destroyed){texture.dispose();return;}
    texture.colorSpace=THREE.SRGBColorSpace;sunTexture=texture;sunMaterial.map=texture;sunMaterial.needsUpdate=true;requestDraw?.();
  },undefined,()=>{host.dataset.solarImage='unavailable';});
  physical.add(sun);
  const arrowMaterial = ownMaterial(new THREE.MeshBasicMaterial({color:'#f4d48c', depthTest:true}));
  const rayHeads = rays.map(() => {
    const cone = new THREE.Mesh(ownGeometry(new THREE.ConeGeometry(.021, .065, 10)), arrowMaterial);
    physical.add(cone);
    return cone;
  });
  const lightPackets=rayHeights.map(()=>{
    const object=new THREE.Mesh(ownGeometry(new THREE.SphereGeometry(.018,10,8)),ownMaterial(new THREE.MeshBasicMaterial({color:'#ffe9ad',transparent:true,opacity:.95,depthWrite:false})));
    physical.add(object);return object;
  });
  const rotationArrow = new THREE.Group();
  rotationArrow.name = 'earth-eastward-rotation-arrow';
  physical.add(rotationArrow);
  const rotationEnd = -.22;
  line(Array.from({length:48}, (_, i) => {
    const angle = -1.4 + i / 47 * (rotationEnd + 1.4);
    return new THREE.Vector3(1.13 * Math.cos(angle), -.07, -1.13 * Math.sin(angle));
  }), colorLine('#f0e6b2', .95, false), rotationArrow);
  const rotationHead = new THREE.Mesh(ownGeometry(new THREE.ConeGeometry(.032, .10, 12)), ownMaterial(new THREE.MeshBasicMaterial({color:'#f0e6b2', depthTest:false})));
  rotationHead.position.set(1.13 * Math.cos(rotationEnd), -.07, -1.13 * Math.sin(rotationEnd));
  rotationHead.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.sin(rotationEnd), 0, -Math.cos(rotationEnd)));
  rotationHead.renderOrder = 8;
  rotationArrow.add(rotationHead);
  const marker = new THREE.Mesh(ownGeometry(new THREE.SphereGeometry(.025, 16, 12)), ownMaterial(new THREE.MeshBasicMaterial({color:'#fff5cd'})));
  const directPoint = new THREE.Mesh(ownGeometry(new THREE.SphereGeometry(.019, 16, 12)), ownMaterial(new THREE.MeshBasicMaterial({color:'#f7ba6b'})));
  surface.add(marker, directPoint);

  const host = element('section', 'solar-earth-overlay');
  host.id = 'solar-earth-overlay';
  host.hidden = true;
  host.setAttribute('aria-label', '太阳、地球与季节的同步演示');
  globeRoot.append(host);
  const readout = element('div', 'solar-earth-readout');
  const readoutTitle = element('strong');
  const readoutValue = element('span');
  const readoutNote = element('small');
  readout.append(readoutTitle, readoutValue, readoutNote);
  host.append(readout);
  const focusLeader=svgElement('svg',{'aria-hidden':'true',class:'solar-focus-leader'});
  const focusPath=svgElement('path',{fill:'none',stroke:'#ffe3a0','stroke-width':1.4});
  focusLeader.append(focusPath);host.append(focusLeader);
  const focusTarget=element('span','solar-focus-target');
  focusTarget.setAttribute('aria-hidden','true');host.append(focusTarget);
  const sourceCredit=element('small','solar-source-credit','远处太阳 · 局部\n地球放大，间距压缩\nNASA/SDO · 紫外伪彩影像');
  host.append(sourceCredit);
  const readingContext = element('section', 'solar-reading-context');
  readingContext.setAttribute('aria-label', '当前日地演示的读数与公转位置');
  const labels = new Map();
  for (const kind of ['north', 'south', 'equator', 'light', 'point', 'direct', 'tilt', 'normal', 'plane', 'latitude0', 'latitude30', 'latitude60','focus','center','angle']) {
    const node = element('div', 'solar-earth-label');
    node.dataset.solarLabel = kind;
    node.hidden = true;
    const title = element('strong');
    node.append(title);
    host.append(node);
    labels.set(kind, {node, title});
  }
  const ghostPoint = element('span', 'solar-earth-ghost');
  ghostPoint.hidden = true;
  ghostPoint.setAttribute('aria-hidden', 'true');
  host.append(ghostPoint);
  const orbit = element('figure', 'solar-earth-orbit');
  orbit.hidden = true;
  const orbitSvg = svgElement('svg', {viewBox:'0 0 180 104', role:'img', 'aria-label':'太阳在中间，地球按六月、九月、十二月、三月经过四个公转位置'});
  orbitSvg.append(svgElement('ellipse', {cx:90, cy:50, rx:57, ry:31, fill:'none', stroke:'#8fa9af', 'stroke-width':1.3}));
  orbitSvg.append(svgElement('circle', {cx:90, cy:50, r:7, fill:'#f4d284'}));
  const sunText = svgElement('text', {x:90, y:69, 'text-anchor':'middle'});
  sunText.textContent = '太阳';
  orbitSvg.append(sunText);
  for (const [x, y, label, tx, ty] of [[33,50,'六月',12,54],[90,81,'九月',90,101],[147,50,'十二月',168,54],[90,19,'三月',90,10]]) {
    orbitSvg.append(svgElement('circle', {cx:x, cy:y, r:2.5, fill:'#a6bbb9'}));
    orbitSvg.append(svgElement('line', {x1:x - 4, y1:y + 6, x2:x + 4, y2:y - 6, stroke:'#ecb7cf', 'stroke-width':1.5}));
    const text = svgElement('text', {x:tx, y:ty, 'text-anchor':'middle'});
    text.textContent = label;
    orbitSvg.append(text);
  }
  const orbitDot = svgElement('circle', {r:5, fill:'#a6d5d6', stroke:'#f2eac6', 'stroke-width':1.2});
  orbitSvg.append(orbitDot);
  orbit.append(orbitSvg, element('figcaption', '', '公转位置总览 · 中央地球放大展示'));
  host.append(orbit);

  let enabled = false;
  let descriptor = null;
  let playback = {};
  let model = null;
  let observation = {yaw:0, pitch:.12};
  let lastRayKey = '';
  let displayedSunDistance=4;
  let destroyed = false;
  let stacked = globeRoot.clientWidth < 1000;
  let readingMode = false;
  let baseInsets = {top:0, bottom:0, left:0, right:0};
  let layoutSettleQueued = false;
  let layoutSettleFrame = 0;
  const observer = new THREE.Quaternion();
  const inclination = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  const scratch = new THREE.Vector3();
  const localSun = new THREE.Vector3();
  const surfaceQuaternion = new THREE.Quaternion();

  function queueLayoutSettle() {
    if (layoutSettleQueued || destroyed) return;
    layoutSettleQueued = true;
    // The host queues its compact-header layout later in the same resize.
    // Register our single follow-up after that stack has finished.
    queueMicrotask(() => {
      if (destroyed) { layoutSettleQueued = false; return; }
      layoutSettleFrame = requestAnimationFrame(() => {
        layoutSettleFrame = 0;
        layoutSettleQueued = false;
        if (enabled && !destroyed) onLayout?.();
      });
    });
  }

  function syncReadingContext(active) {
    const reading = active ? document.querySelector('#learning-journey:not(.learn-collapsed) #learn-view') : null;
    const wasReading = readingMode;
    readingMode = !!reading;
    host.dataset.solarReading = String(readingMode);
    if (reading) {
      if (readingContext.parentElement !== reading) reading.prepend(readingContext);
      if (orbit.parentElement !== readingContext) readingContext.append(orbit);
      if (readout.parentElement !== readingContext) readingContext.append(readout);
    } else {
      if (orbit.parentElement !== host) host.append(orbit);
      if (readout.parentElement !== host) host.append(readout);
      readingContext.remove();
    }
    if (wasReading !== readingMode) queueLayoutSettle();
  }

  function updateLighting() {
    const key = model.sunDirection.join(',')+','+displayedSunDistance.toFixed(3);
    localSun.fromArray(model.sunDirection);
    sunUniform.copy(localSun).applyQuaternion(observer);
    if (lastRayKey === key) return;
    lastRayKey = key;
    const tangent = new THREE.Vector3(-localSun.z, 0, localSun.x);
    terminator.geometry.setFromPoints(Array.from({length:144}, (_, i) => {
      const angle = i * TAU / 144;
      return tangent.clone().multiplyScalar(Math.sin(angle) * 1.006).addScaledVector(Y, Math.cos(angle) * 1.006);
    }));
    rayHeights.forEach((height, index) => {
      const start = localSun.clone().multiplyScalar(Math.max(2.3,displayedSunDistance-1.3)).addScaledVector(Y, height);
      const end = localSun.clone().multiplyScalar(Math.sqrt(1 - height * height) + .045).addScaledVector(Y, height);
      rays[index].geometry.setFromPoints([start, end]);
      rayHeads[index].position.copy(end);
      rayHeads[index].quaternion.setFromUnitVectors(Y, localSun.clone().negate());
    });
  }

  function focusPosition(){
    const focus=model.focus;
    if(focus==='sun-earth'){
      const radius=globeRoot.clientWidth/(camera.right-camera.left);
      const edge=Math.max(globeRoot.clientWidth<=760?85:35,projected(new THREE.Vector3(),false).x-radius-130);
      return {screen:{x:edge-25,y:projected(new THREE.Vector3(),false).y},body:false};
    }
    if(focus==='rays')return {point:localSun.clone().multiplyScalar(1.55).addScaledVector(Y,.32),body:false};
    if(focus==='axis'||focus==='tilt'||focus==='tilt-angle')return {point:new THREE.Vector3(0,1.13,0),body:true};
    if(focus==='orbit')return {orbit:true};
    if(focus==='latitude'||focus==='point'||model.trackPoint)return {point:marker.position,body:true};
    if(focus==='equator')return {point:vector(model.longitude,0,1.025),body:true};
    if(focus==='north'||focus==='south')return {point:vector(model.longitude,focus==='north'?35:-35,1.025),body:true};
    if(focus==='terminator'){
      const tangent=new THREE.Vector3(-localSun.z,0,localSun.x);
      if(tangent.clone().applyQuaternion(observer).z<0)tangent.negate();
      return {point:tangent.multiplyScalar(.92).addScaledVector(Y,.35).normalize().multiplyScalar(1.026),body:false};
    }
    if(focus==='day')return {point:localSun.clone().multiplyScalar(.83).addScaledVector(Y,.30),body:false};
    if(focus==='night'){
      const tangent=new THREE.Vector3(-localSun.z,0,localSun.x);
      if(tangent.clone().applyQuaternion(observer).z<0)tangent.negate();
      return {point:localSun.clone().multiplyScalar(-.45).addScaledVector(tangent,.84).addScaledVector(Y,.25).normalize().multiplyScalar(1.025),body:false};
    }
    return {point:marker.position,body:true};
  }

  function updateLatitudeGeometry(){
    const latitude=Number(model.latitudeArcDegrees??model.latitude)||0;
    const longitude=Number(model.latitudeArcLongitude??model.longitude)||0;
    const key=latitude.toFixed(2)+','+longitude.toFixed(2);
    if(latitudeGeometryKey!==key){
      latitudeGeometryKey=key;
      latitudeCircle.geometry.setFromPoints(Array.from({length:145},(_,i)=>vector(i*360/144,latitude,1.02)));
      latitudeArc.geometry.setFromPoints(Array.from({length:48},(_,i)=>vector(longitude,latitude*i/47,.60)));
      latitudeRadius.geometry.setFromPoints([vector(longitude,0,1.09),new THREE.Vector3(),vector(longitude,latitude,1.09)]);
      const positions=angleFillGeometry.attributes.position;
      for(let i=0;i<47;i++){
        const first=vector(longitude,latitude*i/47,.60),second=vector(longitude,latitude*(i+1)/47,.60);
        positions.setXYZ(i*3,0,0,0);positions.setXYZ(i*3+1,first.x,first.y,first.z);positions.setXYZ(i*3+2,second.x,second.y,second.z);
      }
      positions.needsUpdate=true;angleFillGeometry.computeBoundingSphere();
    }
    latitudeCircle.visible=!!model.showLatitudeAngle||model.focus==='latitude';
    latitudeArc.visible=latitudeRadius.visible=angleFill.visible=angleCenter.visible=!!model.showLatitudeAngle;
    latitudeCircle.geometry.setDrawRange(0,Math.max(4,Math.floor(145*(model.focusProgress??model.progress))));
  }

  function projected(point, body = true) {
    scratch.copy(point);
    if (body) scratch.applyMatrix4(globe.matrixWorld);
    else scratch.applyQuaternion(observer);
    scratch.project(camera);
    return {x:(scratch.x + 1) * globeRoot.clientWidth / 2, y:(1 - scratch.y) * globeRoot.clientHeight / 2};
  }

  function layout() {
    const width = globeRoot.clientWidth;
    const height = globeRoot.clientHeight;
    const mobile = stacked;
    syncReadingContext(width <= 760);
    const center = projected(new THREE.Vector3(), false);
    const radius = width / (camera.right - camera.left);
    const box = globeRoot.getBoundingClientRect();
    const headerRows = [document.querySelector('.learn-header'), document.querySelector('.learn-collapsed .learn-panel')];
    const headerBottom = Math.max(0, ...headerRows.filter(node => node?.getClientRects().length).map(node => node.getBoundingClientRect().bottom - box.top));
    const player = document.getElementById('imm-player');
    const playerTop = player?.getClientRects().length ? player.getBoundingClientRect().top - box.top : height;
    const safeTop = Math.max(8, headerBottom + 8, baseInsets.top);
    const safeBottom = Math.min(height - 8, playerTop - 7, height - baseInsets.bottom - 7);
    const laneLeft = baseInsets.left;
    const laneRight = width - baseInsets.right;
    const rightSpace = laneRight - center.x - radius;
    const panelWidth = mobile ? Math.min(laneRight - laneLeft - 24, 390) : Math.min(260, Math.max(160, rightSpace - 28));
    if (!readingMode) {
      readout.style.width = panelWidth + 'px';
      readout.style.left = mobile ? clamp(center.x - panelWidth / 2, laneLeft + 8, laneRight - panelWidth - 8) + 'px' : Math.min(laneRight - panelWidth - 14, center.x + radius + 16) + 'px';
      const readoutHeight = readout.offsetHeight;
      if (mobile) {
        readout.style.top = clamp(center.y + radius + 7, safeTop, Math.max(safeTop, safeBottom - readoutHeight)) + 'px';
        if (!orbit.hidden) {
          orbit.style.left = clamp(center.x - orbit.offsetWidth / 2, laneLeft + 8, laneRight - orbit.offsetWidth - 8) + 'px';
          orbit.style.top = safeTop + 'px';
        }
      } else {
        const orbitHeight = orbit.hidden ? 0 : orbit.offsetHeight;
        const gap = orbit.hidden ? 0 : 14;
        const columnHeight = orbitHeight + gap + readoutHeight;
        const columnTop = clamp(center.y - columnHeight / 2, safeTop, Math.max(safeTop, safeBottom - columnHeight));
        readout.style.top = columnTop + orbitHeight + gap + 'px';
        if (!orbit.hidden) {
          orbit.style.left = readout.style.left;
          orbit.style.top = columnTop + 'px';
        }
      }
    }

    sourceCredit.hidden=!sun.visible;
    sourceCredit.style.left=Math.max(8,laneLeft)+'px';
    sourceCredit.style.top=safeTop+6+'px';
    const focus=focusPosition();
    const orbitBox=orbit.getBoundingClientRect();
    const target=focus.screen || (focus.orbit?{x:orbitBox.left+orbitBox.width/2-box.left,y:orbitBox.top+orbitBox.height/2-box.top}:projected(focus.point,focus.body));
    const targetSafe=target.x>=8&&target.x<=width-8&&target.y>=safeTop&&target.y<=safeBottom;
    focusTarget.hidden=!targetSafe||!!focus.orbit||model.focus==='sun-earth';
    focusTarget.style.left=target.x+'px';focusTarget.style.top=target.y+'px';
    focusTarget.style.setProperty('--focus-size',(24+(model.highlightPulse||1)*8)+'px');
    focusTarget.dataset.behind=String(!!focus.body&&focus.point.clone().applyMatrix4(globe.matrixWorld).z<-.04);
    const hideLeader=readingMode||mobile||!targetSafe||model.focus==='sun-earth';
    focusLeader.style.display=hideLeader?'none':'';
    if(!hideLeader){
      const rect=readout.getBoundingClientRect();
      const startX=target.x<rect.left-box.left?rect.left-box.left:rect.right-box.left;
      const startY=clamp(target.y,rect.top-box.top+16,rect.bottom-box.top-16);
      focusLeader.setAttribute('viewBox','0 0 '+width+' '+height);
      focusPath.setAttribute('d','M '+startX+' '+startY+' H '+(startX+(target.x-startX)*.36)+' L '+target.x+' '+target.y);
    }

    const axisMode = model.mode === 'axis' || model.phase === 'axis-equator';
    const seasonal = model.seasonal;
    const requests = [];
    const focusNames={'sun-earth':'太阳 → 地球',rays:'沿光线看方向',day:'昼面 · 得到直接日照',night:'夜面 · 背向太阳',terminator:'昼夜分界',axis:'地轴 · 穿过南北极',equator:'赤道 · 纬度0°',latitude:latitudeName(model.latitude),point:'同一个地面地点',north:'北半球',south:'南半球',tilt:'地轴与公转面法线'};
    if(model.trackPoint&&model.focus==='terminator')focusNames.terminator='固定地点 · 随自转移动';
    if(!focus.screen&&!focus.orbit)requests.push(['focus',focusNames[model.focus]||'当前观察位置',focus.point,focus.body]);
    if(model.showLatitudeAngle){
      requests.push(['center','地心 · 量角起点',new THREE.Vector3(),true]);
      if(Math.abs(model.latitude)>8)requests.push(['angle',Math.abs(model.latitude).toFixed(0)+'°夹角',vector(model.longitude,model.latitude/2,.63),true]);
    }
    if ((axisMode || model.mode === 'rotation' || seasonal) && model.focus!=='axis') {
      requests.push(['north', '北极 · 地轴', new THREE.Vector3(0, 1.30, 0), true]);
    }
    if (axisMode&&model.focus!=='equator'&&model.equatorReveal>0) requests.push(['equator', '赤道 · 0°参照', vector(model.longitude + 26, 0, 1.015), true]);
    if (model.mode === 'climate' && model.phase === 'latitude' || model.mode === 'axis' && model.phase === 'latitude') {
      for (const latitude of [0, 30, 60]) requests.push(['latitude' + latitude, latitudeName(latitude), vector(model.longitude, latitude, 1.015), true]);
    }
    const pointWorld = marker.position.clone().applyMatrix4(globe.matrixWorld);
    const behind = pointWorld.z < -.04;
    ghostPoint.hidden = !marker.visible || !behind;
    if (!ghostPoint.hidden) {
      const position = projected(marker.position);
      ghostPoint.style.left = position.x + 'px';
      ghostPoint.style.top = position.y + 'px';
      ghostPoint.dataset.lit = String(model.daylightNow);
    }
    if (marker.visible&&model.focus!=='latitude'&&model.focus!=='point') requests.push(['point', (behind ? '背面观察点 · ' : '观察点 · ') + latitudeName(model.latitude), marker.position, true]);
    const directWorld = directPoint.position.clone().applyMatrix4(globe.matrixWorld);
    if (directPoint.visible && directWorld.z > -.06) requests.push(['direct', '直射点 · ' + latitudeName(model.declination), directPoint.position, true]);
    if (seasonal && model.phase === 'tilt') {
      requests.push(['normal', '公转面法线', new THREE.Vector3(0, 1.38, 0), false]);
      requests.push(['plane', '公转面方向参照', new THREE.Vector3(-1.20, 0, 0), false]);
      requests.push(['tilt', '23.4°', new THREE.Vector3(.30, 1.18, 0), false]);
    }
    for (const entry of labels.values()) entry.node.hidden = true;
    const placed = [];
    const blocked=[readout,orbit,document.querySelector('#learning-journey:not(.learn-collapsed) .learn-panel')].filter(node=>node&&!node.hidden&&node.getClientRects().length).map(node=>{const r=node.getBoundingClientRect();return {left:r.left-box.left,right:r.right-box.left,top:r.top-box.top,bottom:r.bottom-box.top};});
    for (const [kind, title, point, body] of requests) {
      const entry = labels.get(kind);
      setText(entry.title, title);
      entry.node.hidden = false;
      const target = projected(point, body);
      const labelWidth = entry.node.offsetWidth;
      const labelHeight = entry.node.offsetHeight;
      const left = clamp(target.x - labelWidth / 2, 8, Math.max(8, width - labelWidth - 8));
      const candidates=[target.y-labelHeight-21,target.y+22,target.y-labelHeight/2];
      let top=candidates.map(y=>clamp(y,safeTop,Math.max(safeTop,safeBottom-labelHeight))).find(y=>![...placed,...blocked].some(other=>left<other.right+4&&left+labelWidth>other.left-4&&y<other.bottom+3&&y+labelHeight>other.top-3));
      if(top===undefined){entry.node.hidden=true;continue;}
      entry.node.dataset.active=String(kind==='focus');
      entry.node.style.left = left + 'px';
      entry.node.style.top = top + 'px';
      placed.push({left, top, right:left + labelWidth, bottom:top + labelHeight});
    }
  }

  function beforeRender() {
    if (!enabled || destroyed) return;
    model = resolveSolarScene(descriptor, playback);
    const lessonYaw = model.mode === 'rotation' ? -Math.PI / 2 - model.sunLongitude : 0;
    observer.setFromEuler(new THREE.Euler(observation.pitch, observation.yaw + lessonYaw+(model.teachingYaw||0), 0, 'YXZ'));
    inclination.setFromAxisAngle(Z, -model.tilt);
    spin.setFromAxisAngle(Y, model.spinAngle);
    surfaceQuaternion.copy(observer).multiply(inclination).multiply(spin);
    globe.quaternion.copy(surfaceQuaternion);
    physical.quaternion.copy(observer);
    globe.updateWorldMatrix(true, false);
    physical.updateWorldMatrix(true, false);
    solarMaterial.uniforms.sourceMap.value = originalMaterial.map;
    localSun.fromArray(model.sunDirection);
    const radiusPixels=globeRoot.clientWidth/(camera.right-camera.left);
    const earthCenter=projected(new THREE.Vector3(),false);
    const sourceEdge=Math.max(globeRoot.clientWidth<=760?85:35,earthCenter.x-radiusPixels-130);
    const sunRadius=1.4;
    const projectedSun=localSun.clone().applyQuaternion(observer);
    displayedSunDistance=projectedSun.x<-.12?Math.max(3,(earthCenter.x-sourceEdge+sunRadius*radiusPixels)/(-projectedSun.x*radiusPixels)):4;
    updateLighting();
    sun.position.copy(localSun).multiplyScalar(displayedSunDistance);
    sun.scale.setScalar(sunRadius*2);
    sun.visible = model.mode === 'illumination'&&!!sunTexture;
    sunMaterial.opacity=['sun-earth','rays'].includes(model.focus)?1:.17;
    rayMaterial.opacity=model.focus==='rays'? .85 : model.mode==='illumination'?.36:.14;
    rayMaterial.transparent=true;
    const showRays=model.mode==='illumination'||model.mode==='rotation'||model.seasonal;
    rays.forEach(object=>{object.visible=showRays;});rayHeads.forEach(object=>{object.visible=showRays;});
    lightPackets.forEach((packet,i)=>{
      const positions=rays[i].geometry.attributes.position;
      const t=((model.lightTravel||0)+i*.17)%1;
      packet.position.set(positions.getX(0)+(positions.getX(1)-positions.getX(0))*t,positions.getY(0)+(positions.getY(1)-positions.getY(0))*t,positions.getZ(0)+(positions.getZ(1)-positions.getZ(0))*t);
      packet.visible=['sun-earth','rays'].includes(model.focus);
    });
    marker.position.copy(vector(model.longitude, model.latitude, 1.034));
    marker.visible = model.mode === 'rotation' || model.seasonal || !!model.trackPoint;
    directPoint.position.copy(vector(model.longitude, model.declination, 1.027));
    directPoint.visible = model.seasonal;
    const axisMode = model.mode === 'axis' || model.phase === 'axis-equator';
    const hasAxis = axisMode || model.mode === 'rotation' || model.seasonal || model.mode === 'climate';
    axis.visible = axisHead.visible = hasAxis&&model.axisReveal>.015;
    axis.geometry.setDrawRange(0,model.axisReveal>.5?2:0);
    axis.material.opacity=model.focus==='axis'||model.focus==='tilt'?1:.45;
    axis.material.transparent=true;
    equator.visible = hasAxis&&model.equatorReveal>.01;
    equator.geometry.setDrawRange(0,Math.max(2,Math.floor(145*(model.equatorReveal??1))));
    equator.material.opacity=model.focus==='equator'?1:.45;
    const planeOpacity=model.equatorPlaneOpacity||(model.showLatitudeAngle ? .065 : 0);
    equatorialPlane.visible=planeOpacity>0;
    equatorialPlane.material.opacity=planeOpacity;
    updateLatitudeGeometry();
    latitudes.forEach(object => { object.visible = model.mode === 'climate' || model.mode === 'axis' && model.phase === 'latitude'; });
    orbitPlane.visible = planeNormal.visible = tiltArc.visible = model.seasonal && model.phase === 'tilt';
    rotationArrow.visible = model.mode === 'rotation'||model.phase==='axis-rotation';
    orbit.hidden = !(model.mode === 'seasons'||model.mode==='climate'&&model.phase==='season');
    orbitDot.setAttribute('cx', String(90 + model.earthOrbitPosition[0] * 57));
    orbitDot.setAttribute('cy', String(50 + model.earthOrbitPosition[2] * 31));
    const text = readoutFor(model);
    text[0]=model.focusLabel||text[0];
    if(model.mode==='illumination'||model.mode==='axis'&&!model.showLatitudeAngle)text[1]=model.focusHint||text[1];
    if(model.mode==='illumination')text[2]='地球放大、间距压缩 · 光束流动是方向提示，非真实光速';
    if(model.mode==='rotation'||model.seasonal)text[2]=model.focusHint+' · 理论日照几何';
    setText(readoutTitle, text[0]);
    setText(readoutValue, text[1]);
    setText(readoutNote, text[2]);
    solarMaterial.uniforms.focusKind.value=({day:1,night:2,terminator:3,equator:4,latitude:5,north:6,south:7})[model.focus]||0;
    solarMaterial.uniforms.focusLatitude.value=Math.sin(model.latitude*RAD);
    solarMaterial.uniforms.focusPulse.value=model.highlightPulse||0;
    solarMaterial.uniforms.geographyMode.value=model.mode==='axis'&&model.phase!=='axis'&&model.phase!=='axis-rotation'&&model.phase!=='equator'&&model.phase!=='view-invariance'?1:0;
    host.dataset.solarMode = model.mode;
    host.dataset.solarPhase = model.phase;
    host.dataset.solarTime = Number(playback.currentTime || 0).toFixed(3);
    host.dataset.solarDeclination = model.declination.toFixed(4);
    host.dataset.solarDaylight = model.daylight.toFixed(4);
    host.dataset.solarMarkerLit = String(model.daylightNow);
    host.dataset.solarSpin = model.spinAngle.toFixed(6);
    host.dataset.solarOrbit = model.orbitAngle.toFixed(6);
    host.dataset.solarObservation = JSON.stringify(observation);
    host.dataset.solarStacked = String(stacked);
    host.dataset.solarFocus=model.focus||'';
    host.dataset.solarLatitude=model.latitude.toFixed(2);
    host.dataset.solarLatitudeArc=String(!!model.showLatitudeAngle);
    host.dataset.solarLightTravel=Number(model.lightTravel||0).toFixed(5);
    layout();
  }

  function setScene(next) {
    if (destroyed) return;
    const previousMode = descriptor?.solar?.mode;
    const wasEnabled = enabled;
    descriptor = next?.solar ? next : null;
    enabled = !!descriptor;
    host.hidden = !enabled;
    physical.visible = surface.visible = enabled;
    if (enabled) earth.material = solarMaterial;
    else {
      if (earth.material === solarMaterial) earth.material = originalMaterial;
      syncReadingContext(false);
    }
    if (!wasEnabled && enabled) observation = {yaw:0, pitch:.12};
    if (wasEnabled !== enabled || previousMode !== descriptor?.solar?.mode) onLayout?.();
    requestDraw?.();
  }

  return {
    setScene,
    setPlayback(next = {}) { playback = {...next}; requestDraw?.(); },
    setObservation(next = {}) {
      if (Number.isFinite(next.yaw)) observation.yaw = next.yaw;
      if (Number.isFinite(next.pitch)) observation.pitch = clamp(next.pitch, -1.2, 1.2);
      requestDraw?.();
    },
    resetObservation() { observation = {yaw:0, pitch:.12}; requestDraw?.(); },
    beforeRender,
    getFocusScale:() => enabled ? .82 : 1,
    getInsets(insets) {
      if (!enabled || !insets) return insets;
      baseInsets = {top:insets.top || 0, bottom:insets.bottom || 0, left:insets.left || 0, right:insets.right || 0};
      const width = globeRoot.clientWidth;
      const height = globeRoot.clientHeight;
      syncReadingContext(width <= 760);
      const availableWidth = width - (insets.left || 0) - (insets.right || 0);
      const availableHeight = height - insets.top - insets.bottom;
      const diameter = Math.min(availableWidth, availableHeight) * .9 * .82;
      const rightSpace = (availableWidth - diameter) / 2;
      stacked = width <= 760 || rightSpace < 220;
      const extraTop = !readingMode && stacked && (descriptor.solar.mode === 'seasons'||descriptor.solar.mode==='climate'&&descriptor.solar.phase==='season') ? 100 : 0;
      const extraBottom = !readingMode && stacked ? Math.max(72,Math.min(105,readout.offsetHeight+10)) : 0;
      return {...insets, top:insets.top + extraTop, bottom:insets.bottom + extraBottom, focusScale:(insets.focusScale || 1) * .82};
    },
    getState:() => ({enabled, ...model, observation:{...observation}, playing:playback.playing === true, following:playback.following !== false, currentTime:Number(playback.currentTime || 0), scaleFactor:enabled ? .82 : 1}),
    destroy() {
      if (destroyed) return;
      setScene(null);
      destroyed = true;
      if (layoutSettleFrame) cancelAnimationFrame(layoutSettleFrame);
      physical.removeFromParent();
      surface.removeFromParent();
      host.remove();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      sunTexture?.dispose();
    }
  };
}
