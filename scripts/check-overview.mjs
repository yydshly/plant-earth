import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createProjectSummary} from '../src/project-overview-model.js';
import {createCourseDirectoryGroups} from '../src/course-directory-model.js';
import {splitAtlas} from '../src/atlas-hydration.js';
const root=new URL('../',import.meta.url);
const text=await readFile(new URL('data.js',root),'utf8'),data=JSON.parse(text.replace(/^window\.ATLAS_DATA=/,'').replace(/;\s*$/,''));
const summary=createProjectSummary(data),groups=createCourseDirectoryGroups(data),html=await readFile(new URL('about.html',root),'utf8');
assert.deepEqual(createProjectSummary(splitAtlas(data).core),summary,'Pending map details must not change published scope counts');
assert.equal(summary.entries,data.catalogue.entryCount);assert.equal(summary.agriculture,data.catalogue.agricultureCount);assert.equal(summary.biodiversity,data.catalogue.biodiversityCount);
assert.equal(summary.soilNumeric+summary.soilNotApplicable+summary.soilDocumented,summary.regions);
const spec=JSON.parse(await readFile(new URL('site-files.json',root),'utf8'));
assert.equal(summary.recordings,spec.audioCount);
// Globe teaching images are not additional plant-photo coverage.
const solarProvenanceFile='sources/solar-image-provenance.json';
const solarProvenance=JSON.parse(await readFile(new URL(solarProvenanceFile,root),'utf8'));
const sunImage=solarProvenance.image;
const nonPlantImages=['images/earth/blue-marble-2004-04-4096.jpg','images/solar/sun-sdo-171.jpg'];
for(const file of [...nonPlantImages,solarProvenanceFile])assert(spec.files.includes(file),'Teaching image and provenance must be deployed: '+file);
const deployedImages=spec.files.filter(file=>/\.(?:jpe?g|png|webp)$/i.test(file));
assert.equal(deployedImages.length,spec.imageCount);
const plantImageFiles=[...new Set((data.plantPhotos?.photos||[]).map(photo=>photo.file))];
assert.deepEqual(deployedImages.filter(file=>!nonPlantImages.includes(file)).sort(),plantImageFiles.sort(),'Only catalogued plant images may count toward plant-photo coverage');
assert.equal(summary.photos,spec.imageCount-nonPlantImages.length);
assert.equal(sunImage.file,nonPlantImages[1]);
const sunBytes=await readFile(new URL(sunImage.file,root));
assert(sunBytes.length>10000&&sunBytes.length<1000000,'The fixed Sun photograph must remain a modest separate asset');
assert.equal(sunBytes.readUInt16BE(0),0xffd8,'The Sun asset must be the recorded JPEG');
assert.equal(sunBytes.length,sunImage.bytes);
assert.equal(createHash('sha256').update(sunBytes).digest('hex'),sunImage.sha256,'Sun source bytes must match their public provenance');
assert.equal(sunImage.observedAtUtc,'2014-10-08T15:11:12Z');
assert.equal(sunImage.wavelengthAngstrom,171);
assert(sunImage.displayCaptionZh.includes('极紫外伪彩色')&&sunImage.displayCaptionZh.includes('并非肉眼所见'),'The Sun photograph must not be presented as visible-light appearance');
for(const url of [sunImage.sourcePage,sunImage.downloadUrl,sunImage.usage.sdoPermissions,sunImage.usage.nasaMediaGuidelines]){
  const parsed=new URL(url);assert.equal(parsed.protocol,'https:');assert(parsed.hostname.endsWith('.nasa.gov'),'Solar imagery and permissions must retain official primary sources');
}
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length,'Section anchors must be unique');
const links=[...html.matchAll(/\bhref="([^"]+)"/g)].map(m=>m[1].replaceAll('&amp;','&'));
for(const link of links){
  if(link.startsWith('#')){assert(ids.includes(link.slice(1)),link);continue;}
  if(link.startsWith('https:'))continue;
  const url=new URL(link,'https://example.test/plant-earth/about.html');assert(url.pathname.startsWith('/plant-earth/'));
  const path=url.pathname.slice('/plant-earth/'.length);assert(spec.files.includes(path),'Local link must be part of the deployed artifact: '+path);
  await readFile(new URL(path,root));
  if(url.searchParams.get('mode')==='directory'){const id=url.searchParams.get('module');if(id)assert(groups.some(g=>g.id===id),id);}
}
for(const group of groups)assert(links.includes('index.html?mode=directory&module='+group.id));
for(const file of ['learning-feedback.yml','data-correction.yml']){assert(links.includes('https://github.com/yydshly/plant-earth/issues/new?template='+file));await readFile(new URL('.github/ISSUE_TEMPLATE/'+file,root));}
assert(!/<script\b|<audio\b|<video\b/i.test(html),'The overview must work without initializing players or the globe');
assert(html.includes('尚未达成验收')&&html.includes('仅有文献根区解释'),'Planned acceptance and missing numeric data must remain explicit');
console.log(JSON.stringify({overviewPassed:true,summary,moduleLinks:groups.length,anchors:ids.length,staticBytes:Buffer.byteLength(html),worksWithoutJavaScript:true,projectSubpathLinks:true}));
