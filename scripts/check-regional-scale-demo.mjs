import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolveRegionalScaleDemo,createRegionalScaleDemo} from '../src/regional-scale-demo.js';
import {resolveRegionalObservation} from '../src/regional-observation-model.js';
import {buildRegionalWorkedExample,resolveWorkedExampleReadout} from '../src/regional-worked-example.js';
import {regionalCourseObservation} from '../src/regional-course-clock.js';
import {characterAtTime} from '../src/narration-clock.js';

const source=await readFile(new URL('../data.js',import.meta.url),'utf8');
const data=JSON.parse(source.replace(/^window\.ATLAS_DATA=/,'').replace(/;\s*$/,'')),hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex'),original=hash(data);
const chapter=buildRegionalWorkedExample(data),region=data.regionalEnvironment.regions.find(row=>row.id===chapter.regionId),recording=data.regionalWorkedExample.manifest.chapters.find(row=>row.id===chapter.id);
function selected(step,phase){
  const beat=chapter.beats[step],cue=chapter.workedCues[step].find(row=>row.phase===phase);assert(cue);
  const scene={view:'lesson',step,evidence:beat.action.evidence,observation:{text:beat.text,characterOffset:cue.anchorOffset+1,caption:beat.text,currentTime:54.25,playing:false}};
  const observation=resolveWorkedExampleReadout({scene,region,chapter});return {scene,region,observation};
}
const positions=resolveRegionalScaleDemo(selected(1,'soil-location'));
assert.equal(positions.kind,'soil-grid');assert.deepEqual(positions.climatePoint,{lon:75.8,lat:30.9});assert.deepEqual(positions.soilPoint,{lon:75.75,lat:30.85});assert.equal(positions.soilMetres,250);assert(positions.distanceKm>7&&positions.distanceKm<8);
const depth=resolveRegionalScaleDemo(selected(1,'soil-depth'));assert.equal(depth.kind,'soil-depth');assert.deepEqual([depth.topCm,depth.bottomCm],[0,5]);assert.equal(depth.referenceDepthCm,50);assert(depth.scope.includes('不是本地根深'));
const neutral=resolveRegionalScaleDemo(selected(1,'ph-definition'));assert.equal(neutral.kind,'ph');assert.equal(neutral.neutral,7);assert.equal(neutral.local,null);assert(neutral.scope.includes('不是新增当地测量'));
const ph=resolveRegionalScaleDemo(selected(1,'ph-local'));assert.equal(ph.local,7.8);assert.equal(resolveRegionalScaleDemo(selected(1,'ph-limits')).local,null);
assert.equal(resolveRegionalScaleDemo(selected(1,'texture-definition')).values.length,0);assert.deepEqual(resolveRegionalScaleDemo(selected(1,'sand-local')).values,[{field:'sandPct',value:39.2}]);
const water=resolveRegionalScaleDemo(selected(2,'water-pixel'));assert.equal(water.kind,'water-pixel');assert.equal(water.waterMetres,30);assert.equal(water.soilMetres,250);assert.equal(water.local,null);assert(water.scope.includes('位置互不重叠'));
const zero=resolveRegionalScaleDemo(selected(2,'water-zero'));assert.equal(zero.local,0);assert.notDeepEqual(zero.waterPoint,zero.soilPoint);
const missing=structuredClone(selected(2,'water-zero'));missing.region.water.surfaceWaterSample.occurrencePct=255;assert.equal(resolveRegionalScaleDemo(missing).local,null,'A missing pixel is never zero');
const noSize=structuredClone(selected(2,'water-zero'));delete noSize.region.water.surfaceWaterSample.resolution;assert.equal(resolveRegionalScaleDemo(noSize),null,'Never manufacture a pixel size absent from its record');
assert.equal(resolveRegionalScaleDemo({...selected(1,'ph-local'),scene:{view:'home'}}),null);assert.equal(resolveRegionalScaleDemo({...selected(1,'ph-local'),scene:{view:'lesson',comparison:true}}),null);
assert.equal(resolveRegionalScaleDemo({...selected(1,'ph-local'),scene:{teachingContext:'marine'}}),null);assert.equal(resolveRegionalScaleDemo({region,scene:{},observation:null}),null);

let clockChecks=0,regionChecks=0;const kinds=new Set();
for(let currentTime=0;currentTime<recording.duration;currentTime+=.25){
  const characterOffset=characterAtTime(chapter,recording,currentTime),starts=[0,chapter.beats[0].text.length,chapter.beats[0].text.length+chapter.beats[1].text.length],step=starts.findLastIndex(start=>start<=characterOffset),beat=chapter.beats[step];
  const clock=regionalCourseObservation({chapter,step,currentTime,characterOffset,playing:true},recording,{region}),scene={view:'lesson',step,evidence:beat.action.evidence,observation:clock},observation=resolveWorkedExampleReadout({scene,region,chapter});
  const frame=resolveRegionalScaleDemo({scene,region,observation}),paused=resolveRegionalScaleDemo({scene,region,observation:{...observation,playing:false}});
  if(frame){kinds.add(frame.kind);assert.equal(frame.currentTime,currentTime);assert.equal(frame.playing,true);assert.deepEqual(paused,{...frame,playing:false});if(frame.kind==='ph'&&observation.field==='location')assert.equal(frame.local,null);}
  assert.deepEqual(resolveRegionalScaleDemo({scene,region,observation}),frame,'Later phases cannot leak into a backwards seek');clockChecks++;
}
for(const kind of ['soil-grid','soil-depth','ph','texture','water-pixel'])assert(kinds.has(kind),kind);
for(const row of data.regionalEnvironment.regions){
  const soilScene={view:'lesson',step:1,evidence:'soil',observation:{text:'看零到五厘米的表土模型。',caption:'看零到五厘米的表土模型。',characterOffset:8,currentTime:8,playing:false}},observation=resolveRegionalObservation({scene:soilScene,region:row}),model=resolveRegionalScaleDemo({scene:soilScene,region:row,observation});
  if(row.soil?.status!=='available')assert.equal(model,null,'A missing or inapplicable model cannot become a measured soil profile');
  else if(model){assert.deepEqual([model.topCm,model.bottomCm],row.soil.depthCm);assert.equal(model.currentTime,8);}
  regionChecks++;
}

// A small DOM fixture verifies the actual inset lifecycle and geometry without
// starting another browser, server, animation loop, or independent audio clock.
class Node{
  constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.dataset={};this.hidden=false;this.textContent='';}
  append(...nodes){this.children.push(...nodes);for(const node of nodes)node.parent=this;}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  setAttribute(key,value){this.attributes[key]=String(value);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(node=>node!==this);}
  querySelectorAll(selector){const all=[];for(const node of this.children){if(selector==='[data-reveal]'&&'data-reveal' in node.attributes)all.push(node);all.push(...node.querySelectorAll(selector));}return all;}
}
const previousDocument=globalThis.document;globalThis.document={createElement:tag=>new Node(tag),createElementNS:(_,tag)=>new Node(tag)};
const parent=new Node('section');let layouts=0;const inset=createRegionalScaleDemo(parent,{onLayout:()=>layouts++});
inset.update(selected(1,'ph-definition'));assert.equal(inset.element.hidden,false);assert.equal(inset.element.dataset.time,'54.25');assert.equal(inset.getState().local,null);const firstLayouts=layouts;
inset.update({...selected(1,'ph-definition'),observation:{...selected(1,'ph-definition').observation,currentTime:55,progress:.8}});assert.equal(layouts,firstLayouts,'Updating the shared clock must not remount or relayout the SVG');assert.equal(inset.element.dataset.time,'55');
inset.update(selected(2,'water-pixel'));
const image=inset.element.children[1].children[0],rects=image.children.filter(node=>node.tagName==='rect');assert.equal(Number(rects[1].attributes.width)/Number(rects[0].attributes.width),30/250);assert(Number(rects[0].attributes.x)+Number(rects[0].attributes.width)<Number(rects[1].attributes.x),'Nominal grid squares must not imply co-location');
inset.update(selected(1,'soil-depth'));inset.clear();assert.equal(inset.element.hidden,true);assert.equal(inset.getState(),null);inset.destroy();assert.equal(parent.children.length,0);globalThis.document=previousDocument;
const implementation=await readFile(new URL('../src/regional-scale-demo.js',import.meta.url),'utf8');assert(!/setTimeout|setInterval|requestAnimationFrame|Date\.now|performance\.now/.test(implementation),'Inset has no independent clock');
assert.equal(hash(data),original,'Scale explanation must not alter frozen region records or narration');
console.log(JSON.stringify({regionalScaleDemoPassed:true,clockChecks,regionChecks,kinds:[...kinds],sharedClockOnly:true,independentCoordinatesPreserved:true,neutralIsNotLocalMeasurement:true,zeroAndMissingSeparated:true,measuredDockLifecyclePassed:true}));
