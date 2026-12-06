const EPSILON = 1e-8;
const finiteArray = array => { for (const value of array) if (!Number.isFinite(value)) return false; return true; };
function orientation(a, b, c) { return (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x); }
function onSegment(a, b, p) { return p.x >= Math.min(a.x,b.x)-EPSILON && p.x <= Math.max(a.x,b.x)+EPSILON && p.z >= Math.min(a.z,b.z)-EPSILON && p.z <= Math.max(a.z,b.z)+EPSILON; }
function intersects(a,b,c,d) {
  const o1=orientation(a,b,c),o2=orientation(a,b,d),o3=orientation(c,d,a),o4=orientation(c,d,b);
  if (((o1>EPSILON&&o2< -EPSILON)||(o1< -EPSILON&&o2>EPSILON)) && ((o3>EPSILON&&o4< -EPSILON)||(o3< -EPSILON&&o4>EPSILON))) return true;
  return (Math.abs(o1)<=EPSILON&&onSegment(a,b,c))||(Math.abs(o2)<=EPSILON&&onSegment(a,b,d))||(Math.abs(o3)<=EPSILON&&onSegment(c,d,a))||(Math.abs(o4)<=EPSILON&&onSegment(c,d,b));
}
function intersectionPairs(points, skipAdjacent = 1) {
  const pairs=[];
  for(let i=0;i<points.length-1;i++) for(let j=i+skipAdjacent+1;j<points.length-1;j++) {
    const a=points[i],b=points[i+1],c=points[j],d=points[j+1];
    if(Math.max(a.x,b.x)<Math.min(c.x,d.x)-EPSILON||Math.max(c.x,d.x)<Math.min(a.x,b.x)-EPSILON||Math.max(a.z,b.z)<Math.min(c.z,d.z)-EPSILON||Math.max(c.z,d.z)<Math.min(a.z,b.z)-EPSILON) continue;
    if(intersects(a,b,c,d)) pairs.push([i,j]);
  }
  return pairs;
}
function crossBoundarySet(a,b,skip=2) { const pairs=[];for(let i=0;i<a.length-1;i++)for(let j=0;j<b.length-1;j++){if(Math.abs(i-j)<=skip)continue;if(intersects(a[i],a[i+1],b[j],b[j+1]))pairs.push([i,j]);}return pairs; }
function faceNormal(p,a,b,c) { const i=a*3,j=b*3,k=c*3,abx=p[j]-p[i],aby=p[j+1]-p[i+1],abz=p[j+2]-p[i+2],acx=p[k]-p[i],acy=p[k+1]-p[i+1],acz=p[k+2]-p[i+2];return[aby*acz-abz*acy,abz*acx-abx*acz,abx*acy-aby*acx]; }

export function validateRoadGeometry(road, limits = {}) {
  const errors=[],warnings=[],issues=[];
  const addError=(code,message,segments=[])=>{const issue={code,message,severity:'error',segments};errors.push(issue);issues.push(issue);};
  const addWarning=(code,message,segments=[])=>{if(!warnings.some(issue=>issue.code===code))warnings.push({code,message});if(!issues.some(issue=>issue.code===code))issues.push({code,message,severity:'warning',segments});};
  if(!road||!Array.isArray(road.centerline)||road.centerline.length<2){addError('missing-centerline','The generated road needs at least two centerline samples.');return{isValid:false,errors,warnings,issues,segments:[]};}
  const{positions,normals,uvs,indices,centerline}=road;
  if(!(positions instanceof Float32Array)||!(normals instanceof Float32Array)||!(uvs instanceof Float32Array)||!(indices instanceof Uint32Array)){addError('invalid-buffer-types','Mesh buffers have unsupported types.');return{isValid:false,errors,warnings,issues,segments:[]};}
  if(!finiteArray(positions)||!finiteArray(normals)||!finiteArray(uvs))addError('non-finite-mesh','Mesh contains a non-finite vertex, normal, or UV.');
  const vertexCount=positions.length/3;
  if(!Number.isInteger(vertexCount)||positions.length!==normals.length||uvs.length!==vertexCount*2||vertexCount!==centerline.length*2){addError('buffer-count-mismatch','Vertex, normal, UV, and centerline counts do not agree.');return{isValid:false,errors,warnings,issues,segments:[]};}
  if(indices.length!==(centerline.length-1)*6)addError('disconnected-strip','The road surface is not one continuous strip.');
  for(let i=0;i<indices.length;i+=3){const a=indices[i],b=indices[i+1],c=indices[i+2];if(a>=vertexCount||b>=vertexCount||c>=vertexCount){addError('index-out-of-range','A triangle references a vertex outside the mesh.');break;}const n=faceNormal(positions,a,b,c),m=Math.hypot(...n);if(m<=1e-8)addError('degenerate-face','A generated face has zero area.',[Math.floor(a/2)]);else if(n[1]<=1e-8)addError('inverted-face','A generated face is not oriented toward positive Y.',[Math.floor(a/2)]);}
  for(let i=0;i<normals.length;i+=3){const length=Math.hypot(normals[i],normals[i+1],normals[i+2]);if(!Number.isFinite(length)||Math.abs(length-1)>1e-3){addError('invalid-normal','Every vertex normal must be finite and unit length.');break;}}
  const minRadiusWidthRatio=limits.minRadiusWidthRatio??2,maxGradePercent=limits.maxGradePercent??12,minSegmentLengthMeters=limits.minSegmentLengthMeters??.5;
  for(let i=0;i<centerline.length;i++){
    const sample=centerline[i];if(!sample.position||!Number.isFinite(sample.stationMeters)||!Number.isFinite(sample.widthMeters)){addError('invalid-centerline-sample','A centerline sample is invalid.');break;}
    if(i>0&&sample.stationMeters<=centerline[i-1].stationMeters){addError('non-monotonic-station','Station distances must increase strictly.',[i-1]);break;}
    const left=i*6,right=left+3,width=Math.hypot(positions[right]-positions[left],positions[right+2]-positions[left+2]);
    if(Math.abs(width-sample.widthMeters)>Math.max(1e-4,sample.widthMeters*1e-4)){addError('width-mismatch','Generated surface width differs from requested width.',[Math.max(0,i-1)]);break;}
    if(Math.abs((positions[right+1]-positions[left+1])-width*sample.crossfallPercent/100)>1e-4){addError('crossfall-mismatch','Generated edge elevations differ from requested crossfall.',[Math.max(0,i-1)]);break;}
    if(Math.abs(uvs[i*4])>1e-6||Math.abs(uvs[i*4+2]-1)>1e-6){addError('invalid-u-coordinate','UV U must span 0 on the left to 1 on the right.');break;}
    if(i>0&&uvs[i*4+1]<=uvs[(i-1)*4+1]){addError('non-monotonic-v-coordinate','UV V must increase with station distance.',[i-1]);break;}
  }
  const points=centerline.map(s=>({x:s.position.x,z:s.position.z}));
  const centerPairs=intersectionPairs(points,1);
  for(const [a,b] of centerPairs.slice(0,20))addError('centerline-self-intersection','Non-adjacent centerline segments cross in plan view.',[a,b]);
  if(centerPairs.length)addWarning('centerline-self-intersection','Non-adjacent centerline segments cross in plan view.',centerPairs.flat());
  const left=centerline.map(s=>({x:s.left.x,z:s.left.z})),right=centerline.map(s=>({x:s.right.x,z:s.right.z}));
  const edgePairs=[...intersectionPairs(left,1),...intersectionPairs(right,1),...crossBoundarySet(left,right)];
  for(const [a,b] of edgePairs.slice(0,20))addError('road-edge-overlap','Road boundary segments intersect in plan view.',[a,b]);
  if(edgePairs.length)addWarning('road-edge-overlap','Road boundary segments intersect in plan view.',edgePairs.flat());
  const segments=[];
  for(let i=0;i<centerline.length-1;i++){
    const a=centerline[i],b=centerline[i+1],horizontal=b.stationMeters-a.stationMeters,vertical=b.position.y-a.position.y,grade=horizontal>1e-9?vertical/horizontal*100:Infinity;
    const averageWidth=(a.widthMeters+b.widthMeters)/2, radii=[a.curvatureRadiusMeters,b.curvatureRadiusMeters].filter(Number.isFinite),curveRadius=radii.length?Math.min(...radii):Infinity;
    const codes=[],segmentIssues=issues.filter(issue=>issue.segments?.includes(i));
    if(horizontal<minSegmentLengthMeters){const issue={code:'short-segment',message:`Segment ${i+1} is shorter than the configured diagnostic limit.`,severity:'warning',segments:[i]};addWarning(issue.code,issue.message,[i]);codes.push(issue.code);}
    if(Math.abs(grade)>maxGradePercent){addWarning('grade-limit',`Segment ${i+1} exceeds the configured longitudinal grade warning threshold.`,[i]);codes.push('grade-limit');}
    if(Number.isFinite(curveRadius)&&curveRadius/averageWidth<=.5){addWarning('fold-risk',`Segment ${i+1} sampled radius is at or below half the road width; inspect the inner edge.`,[i]);codes.push('fold-risk');}else if(Number.isFinite(curveRadius)&&curveRadius/averageWidth<2){addWarning('tight-curvature',`Segment ${i+1} has a tight sampled curve relative to road width.`,[i]);codes.push('tight-curvature');}
    if(Number.isFinite(curveRadius)&&curveRadius/averageWidth<minRadiusWidthRatio&&!codes.includes('radius-limit')){addWarning('radius-limit',`Segment ${i+1} radius-to-width ratio is below the configured advisory threshold.`,[i]);codes.push('radius-limit');}
    for(const issue of issues)if(issue.segments?.includes(i)&&!codes.includes(issue.code))codes.push(issue.code);
    segments.push({index:i,startStationMeters:a.stationMeters,endStationMeters:b.stationMeters,lengthMeters:horizontal,threeDimensionalLengthMeters:Math.hypot(horizontal,vertical),averageWidthMeters:averageWidth,gradePercent:grade,crossfallPercent:(a.crossfallPercent+b.crossfallPercent)/2,curvatureRadiusMeters:curveRadius,severity:segmentIssues.some(x=>x.severity==='error')?'error':codes.length?'warning':'ok',codes});
  }
  return{isValid:errors.length===0,errors,warnings,issues,segments};
}

