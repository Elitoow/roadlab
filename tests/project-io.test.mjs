import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRoad } from '../src/core/road-geometry.js';
import { serializeRoadProject, importRoadProject } from '../src/io/road-project.js';

const project={schemaVersion:1,name:'Hill & curve',units:'meters',settings:{lanes:2,samplesPerSpan:12},controlPoints:[{x:0,z:0,elevation:0,width:8,crossfallPercent:0},{x:5,z:20,elevation:3,width:10,crossfallPercent:2},{x:0,z:40,elevation:0,width:8,crossfallPercent:0}]};

test('editor state serializes with explicit schema and meter units, then regenerates identical geometry',()=>{
 const editorState={name:project.name,settings:project.settings,controlPoints:project.controlPoints};
 const encoded=serializeRoadProject(editorState),loaded=importRoadProject(encoded);const before=generateRoad({...project.settings,controlPoints:project.controlPoints}),after=generateRoad({...loaded.project.settings,controlPoints:loaded.project.controlPoints});
 assert.equal(loaded.project.name,project.name);assert.equal(loaded.project.units,'meters');assert.equal(loaded.project.schemaVersion,1);assert.deepEqual(after.positions,before.positions);assert.deepEqual(after.normals,before.normals);assert.deepEqual(after.uvs,before.uvs);assert.deepEqual(after.indices,before.indices);
});
test('JSON import rejects unsupported schema and invalid geometry explicitly',()=>{
 assert.throws(()=>importRoadProject('{"schemaVersion":99}'),/schema/i);
 assert.throws(()=>importRoadProject(JSON.stringify({...project,controlPoints:project.controlPoints.slice(0,1)})),/control point|geometry|at least/i);
});

