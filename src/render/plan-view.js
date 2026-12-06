function bounds(road) {
  const p=road.positions;let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(let i=0;i<p.length;i+=3){minX=Math.min(minX,p[i]);maxX=Math.max(maxX,p[i]);minZ=Math.min(minZ,p[i+2]);maxZ=Math.max(maxZ,p[i+2]);}
  return{minX,maxX,minZ,maxZ};
}
function setup(canvas){const dpr=window.devicePixelRatio||1,w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);return{ctx,w,h};}
function segmentDistance(point,a,b){const dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy,t=length?Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/length)):0;return Math.hypot(point.x-(a.x+t*dx),point.y-(a.y+t*dy));}
export function drawPlanView(canvas,road,project,selectedControlPoint=-1,selectedSegment=-1,options={}){
 const{ctx,w,h}=setup(canvas),box=bounds(road),pad=34,spanX=Math.max(20,box.maxX-box.minX),spanZ=Math.max(20,box.maxZ-box.minZ),scale=Math.min((w-pad*2)/spanX,(h-pad*2)/spanZ),cx=(box.minX+box.maxX)/2,cz=(box.minZ+box.maxZ)/2;
 const worldToScreen=(x,z)=>({x:w/2+(x-cx)*scale,y:h/2-(z-cz)*scale}),screenToWorld=(x,y)=>({x:cx+(x-w/2)/scale,z:cz-(y-h/2)/scale});
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#10161d';ctx.fillRect(0,0,w,h);ctx.strokeStyle='rgba(151,170,187,.12)';ctx.lineWidth=1;
 const step=10,startX=Math.floor(box.minX/step)*step,startZ=Math.floor(box.minZ/step)*step;
 for(let x=startX;x<=box.maxX;x+=step){const a=worldToScreen(x,box.minZ),b=worldToScreen(x,box.maxZ);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
 for(let z=startZ;z<=box.maxZ;z+=step){const a=worldToScreen(box.minX,z),b=worldToScreen(box.maxX,z);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
 const p=road.positions,indices=road.indices;
 for(let segment=0;segment<road.centerline.length-1;segment++){
   const severity=road.diagnostics.segments[segment]?.severity;
   const color=severity==='error'?'rgba(255,104,91,.55)':severity==='warning'?'rgba(241,184,91,.48)':'rgba(58,70,80,.92)';
   ctx.fillStyle=color;ctx.strokeStyle=options.wireframe?'rgba(197,213,220,.72)':'rgba(110,128,139,.42)';ctx.lineWidth=options.wireframe?1:.45;
   const base=segment*6;for(const tri of [[indices[base],indices[base+1],indices[base+2]],[indices[base+3],indices[base+4],indices[base+5]]]){ctx.beginPath();tri.forEach((idx,j)=>{const at=idx*3,s=worldToScreen(p[at],p[at+2]);j?ctx.lineTo(s.x,s.y):ctx.moveTo(s.x,s.y);});ctx.closePath();ctx.fill();ctx.stroke();}
 }
 for(let lane=1;lane<road.laneGuides.length-1;lane++){ctx.beginPath();road.laneGuides[lane].points.forEach((point,i)=>{const s=worldToScreen(point.x,point.z);i?ctx.lineTo(s.x,s.y):ctx.moveTo(s.x,s.y);});ctx.strokeStyle='rgba(240,238,219,.84)';ctx.lineWidth=1.3;ctx.setLineDash([7,6]);ctx.stroke();ctx.setLineDash([]);}
 for(const edge of ['left','right']){ctx.beginPath();road.centerline.forEach((sample,i)=>{const s=worldToScreen(sample[edge].x,sample[edge].z);i?ctx.lineTo(s.x,s.y):ctx.moveTo(s.x,s.y);});ctx.strokeStyle='#d0d5cf';ctx.lineWidth=1.4;ctx.stroke();}
 if(selectedSegment>=0&&selectedSegment<road.centerline.length-1){const a=road.centerline[selectedSegment].position,b=road.centerline[selectedSegment+1].position,A=worldToScreen(a.x,a.z),B=worldToScreen(b.x,b.z);ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.strokeStyle='#ff765e';ctx.lineWidth=4;ctx.stroke();}
 project.controlPoints.forEach((point,index)=>{const s=worldToScreen(point.x,point.z);ctx.beginPath();ctx.arc(s.x,s.y,index===selectedControlPoint?7:5,0,Math.PI*2);ctx.fillStyle=index===selectedControlPoint?'#70e1b0':'#f0bc70';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#10161d';ctx.stroke();});
 ctx.fillStyle='#9daab5';ctx.font='11px system-ui';ctx.fillText('PLAN · meters · amber = advisory · red = geometry error',14,20);
 return{worldToScreen,screenToWorld,nearestSegment(clientX,clientY,threshold=24){const point={x:clientX,y:clientY};let nearest=-1,distance=threshold;for(let i=0;i<road.centerline.length-1;i++){const a=road.centerline[i].position,b=road.centerline[i+1].position,sa=worldToScreen(a.x,a.z),sb=worldToScreen(b.x,b.z),d=segmentDistance(point,sa,sb);if(d<distance){distance=d;nearest=i;}}return nearest;}};
}
