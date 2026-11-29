import assert from 'node:assert/strict';
import {readFile,writeFile,copyFile,stat} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {createHash} from 'node:crypto';
import {buildWorkedExamplePack} from '../src/regional-worked-example.js';
const root=resolve(import.meta.dirname,'..'),file=process.argv[2];
if(!file)throw Error('Usage: node scripts/install-worked-example.mjs RECORDING_JSON');
const recorded=resolve(file),metadata=JSON.parse(await readFile(recorded,'utf8'));
assert.equal(metadata.status,'ready');
const source=await readFile(join(root,'data.js'),'utf8'),data=JSON.parse(source.replace(/^window\.ATLAS_DATA=/,'').replace(/;\s*$/,''));
const fields=['id','classId','regionId','cropId','file','duration','cues','textHash'];
const recording=Object.fromEntries(fields.map(key=>[key,metadata[key]]));
Object.assign(recording,{provider:'MiniMax',model:metadata.model,voiceId:metadata.voice,speed:metadata.speed,normalization:metadata.textNormalization});
const pack=buildWorkedExamplePack(data,recording),chapter=pack.chapters[0];
assert.equal(recording.textHash,createHash('sha256').update(chapter.text).digest('hex'));
let end=0,offset=0;for(const cue of recording.cues){assert.equal(cue.textStart,offset);assert.equal(cue.textEnd,offset+cue.text.length);assert.equal(chapter.text.slice(offset,cue.textEnd),cue.text);assert(cue.start>=end-.01&&cue.start<cue.end&&cue.end<=recording.duration+.1);end=cue.end;offset=cue.textEnd;}
assert.equal(offset,chapter.text.length);assert(Math.abs(end-recording.duration)<.5);
const mp3=await readFile(join(dirname(recorded),chapter.id+'.mp3')),target=join(root,recording.file),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert(mp3.length>10000&&mp3.length<10*1024*1024);
try{await stat(target);assert.equal(sha(await readFile(target)),sha(mp3),'Existing recording must not be replaced');}catch(error){if(error.code!=='ENOENT')throw error;await copyFile(join(dirname(recorded),chapter.id+'.mp3'),target);}
if(data.regionalWorkedExample)assert.deepEqual(data.regionalWorkedExample,pack,'An installed reviewed example must not silently change');
data.regionalWorkedExample=pack;
await writeFile(join(root,'data.js'),'window.ATLAS_DATA='+JSON.stringify(data)+';\n');
const path=join(root,'site-files.json'),spec=JSON.parse(await readFile(path,'utf8'));
const old=spec.files.includes(recording.file);spec.files=[...new Set([...spec.files,recording.file,'sources/regional-worked-example.json'])].sort();
if(!old){spec.audioCount++;spec.audioReferenceCount++;}
await writeFile(path,JSON.stringify(spec,null,2)+'\n');
console.log(JSON.stringify({installed:chapter.id,duration:recording.duration,cues:recording.cues.length,audioBytes:mp3.length,audioSha256:sha(mp3),characters:chapter.text.length,oldRecordingsUnchanged:true}));
