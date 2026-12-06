import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRoad } from '../src/core/road-geometry.js';
import { exportGlb } from '../src/io/glb-export.js';
import validator from 'gltf-validator';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const input={lanes:2,samplesPerSpan:12,controlPoints:[{x:0,z:0,elevation:0,width:8,crossfallPercent:0},{x:5,z:20,elevation:3,width:10,crossfallPercent:2},{x:0,z:40,elevation:0,width:8,crossfallPercent:0}]};
test('GLB passes Khronos validation and an independent Python reader',async()=>{
 const road=generateRoad(input),bytes=exportGlb(road),dir=mkdtempSync(join(tmpdir(),'roadlab-glb-')),path=join(dir,'road.glb');
 try{writeFileSync(path,bytes);const report=await validator.validateBytes(new Uint8Array(bytes),{uri:'road.glb'});assert.equal(report.issues.numErrors,0,JSON.stringify(report.issues.messages));
 const result=spawnSync('python',['tests/glb_reader.py',path],{encoding:'utf8'});assert.equal(result.status,0,result.stderr||result.stdout);const parsed=JSON.parse(result.stdout);assert.equal(parsed.vertexCount,road.positions.length/3);assert.equal(parsed.triangleCount,road.indices.length/3);assert.equal(parsed.indexCount,road.indices.length);assert.equal(parsed.uvCount,road.uvs.length/2);assert.deepEqual(parsed.positionBounds,bounds(road.positions));assert.equal(parsed.units,'meters');}
 finally{rmSync(dir,{recursive:true,force:true});}
});
function bounds(p){const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<p.length;i+=3)for(let a=0;a<3;a++){min[a]=Math.min(min[a],p[i+a]);max[a]=Math.max(max[a],p[i+a]);}return{min,max};}
