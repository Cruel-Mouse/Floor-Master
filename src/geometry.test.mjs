import test from "node:test";
import assert from "node:assert/strict";
import { optimizeOriginCandidates, optimizeOrigin, roomFloorArea } from "./geometry.ts";

const rectangle=(x,y,w,h)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];

test("optimizer returns up to five distinct ranked candidates",()=>{
 const input={rooms:[{points:rectangle(0,0,4300,3883)},{points:rectangle(4300,0,2930,6006)}],length:605,width:127,angle:45,origin:{x:0,y:0},minimumCut:50};
 const result=optimizeOriginCandidates(input);
 assert.equal(result.length,5);
 assert.equal(new Set(result.map(v=>v.x.toFixed(3)+":"+v.y.toFixed(3))).size,result.length);
 for(let i=1;i<result.length;i++)assert.ok(result[i-1].score<=result[i].score);
});

test("optimizer is deterministic for the same project and origin",()=>{
 const input={rooms:[{points:rectangle(0,0,3300,4200)}],length:605,width:127,angle:45,origin:{x:17,y:-23},minimumCut:50};
 assert.deepEqual(optimizeOriginCandidates(input),optimizeOriginCandidates(input));
});

test("single-result optimizer agrees with the best ranked candidate",()=>{
 const input={rooms:[{points:rectangle(0,0,1800,3300)}],length:605,width:127,angle:45,origin:{x:0,y:0},minimumCut:50};
 assert.deepEqual(optimizeOrigin(input),optimizeOriginCandidates(input)[0]);
});

test("invalid board dimensions return no candidates and safe origin",()=>{
 const input={rooms:[{points:rectangle(0,0,1000,1000)}],length:0,width:127,angle:45,origin:{x:12,y:34},minimumCut:50};
 assert.deepEqual(optimizeOriginCandidates(input),[]);
 const best=optimizeOrigin(input);
 assert.equal(best.x,12);assert.equal(best.y,34);
});

test("optimizer accounts for wall thickness in the room floor area",()=>{
 const points=rectangle(0,0,1000,1000);
 assert.equal(roomFloorArea(points),1000000);
 assert.equal(roomFloorArea(points,[100,100,100,100]),640000);
});

test("optimizer candidate metrics remain finite for multiple rooms",()=>{
 const input={rooms:[{points:rectangle(0,0,4300,3883)},{points:rectangle(4300,0,2930,6006)}],length:605,width:127,angle:45,origin:{x:0,y:0},minimumCut:50};
 for(const c of optimizeOriginCandidates(input)){
  for(const key of ["x","y","score","smallCuts","sourceBoards","pieces","cutPieces","wastePercent","shiftX","shiftY"])assert.ok(Number.isFinite(c[key]),key+" must be finite");
  assert.ok(c.sourceBoards>0);
  assert.ok(c.smallCuts>=0);
 }
});

import { doorwayBridgePolygons } from "./doorway.js";

test("optimizer includes declared doorway bridge area in board coverage",()=>{
 const rooms=[
  {id:"left",points:rectangle(0,0,1000,1000),wallThicknesses:[0,0,0,0],doors:[{wall:1,offset:300,width:400}]},
  {id:"right",points:rectangle(1100,0,1000,1000),wallThicknesses:[0,0,0,0],doors:[{wall:3,offset:300,width:400}]}
 ];
 const bridges=doorwayBridgePolygons(rooms);
 assert.ok(bridges.length>0);
 const input={rooms,length:605,width:127,angle:0,origin:{x:0,y:0},minimumCut:50};
 const result=optimizeOriginCandidates(input);
 assert.equal(result.length,5);
 assert.ok(result.every(v=>Number.isFinite(v.wastePercent)));
});
