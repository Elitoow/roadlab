import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRoad, RoadGeometryError } from '../src/core/road-geometry.js';
const p=(x,z,elevation=0,width=8,crossfallPercent=0)=>({x,z,elevation,width,crossfallPercent});

test('distance sampling keeps both endpoints and limits horizontal station gaps',()=>{
 const road=generateRoad({controlPoints:[p(0,0),p(0,25)],sampleSpacingMeters:4});
 assert.deepEqual(road.centerline[0].position,{x:0,y:0,z:0});
 assert.deepEqual(road.centerline.at(-1).position,{x:0,y:0,z:25});
 const gaps=road.centerline.slice(1).map((q,i)=>q.stationMeters-road.centerline[i].stationMeters);
 assert.ok(gaps.every(x=>x>0&&x<=4.0001));
 assert.equal(road.diagnostics.segments.length,road.centerline.length-1);
 assert.ok(Math.abs(road.diagnostics.segments[0].lengthMeters-4)<1e-4);
});

test('segment diagnostics expose length, width, radius, grade and crossfall separately from configurable warnings',()=>{
 const input={controlPoints:[p(0,0,0,8,0),p(0,20,8,12,4)],sampleSpacingMeters:2,diagnosticLimits:{minRadiusWidthRatio:1,maxGradePercent:20,minSegmentLengthMeters:.1}};
 const road=generateRoad(input),segment=road.diagnostics.segments[0];
 assert.ok(segment.lengthMeters>0);
 assert.ok(segment.averageWidthMeters>=8&&segment.averageWidthMeters<=12);
 assert.ok(Math.abs(segment.gradePercent-40)<1);
 assert.ok(segment.crossfallPercent>=0&&segment.crossfallPercent<=4);
 assert.ok(road.validation.issues.some(i=>i.code==='grade-limit'&&i.severity==='warning'));
 const relaxed=generateRoad({...input,diagnosticLimits:{...input.diagnosticLimits,maxGradePercent:50}});
 assert.ok(!relaxed.validation.warnings.some(i=>i.code==='grade-limit'));
});

test('self-crossing geometry is identified as an objective topological error and cannot be exported',()=>{
 const road=generateRoad({controlPoints:[p(-12,-12),p(12,12),p(-12,12),p(12,-12)],samplesPerSpan:12});
 assert.equal(road.validation.isValid,false);
 assert.ok(road.validation.issues.some(i=>i.code==='centerline-self-intersection'&&i.severity==='error'));
 assert.ok(road.validation.warnings.some(i=>i.code==='centerline-self-intersection'));
});

test('extreme coordinate magnitudes and unbounded sampling requests are rejected explicitly',()=>{
 assert.throws(()=>generateRoad({controlPoints:[p(0,0),p(1_000_001,0)]}),e=>e instanceof RoadGeometryError&&e.code==='coordinate-out-of-range');
 assert.throws(()=>generateRoad({controlPoints:[p(0,0),p(100_000,0)],sampleSpacingMeters:.5}),e=>e instanceof RoadGeometryError&&e.code==='sample-budget-exceeded');
});
