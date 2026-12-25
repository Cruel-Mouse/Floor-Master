import test from "node:test";
import assert from "node:assert/strict";
import { doorwayBridgePolygons, polygonUnionRectangleIntersectionArea } from "./doorway.js";

const roomA = {
  id: "a",
  points: [{x:0,y:0},{x:1000,y:0},{x:1000,y:1000},{x:0,y:1000}],
  doors: [{wall:1,offset:400,width:200}]
};
const roomB = {
  id: "b",
  points: [{x:1100,y:0},{x:2000,y:0},{x:2000,y:1000},{x:1100,y:1000}],
  doors: []
};

test("bridges only the declared doorway across a real wall gap", () => {
  const bridges = doorwayBridgePolygons([roomA, roomB]);
  assert.equal(bridges.length, 1);
  const xs = bridges[0].map(p => p.x);
  const ys = bridges[0].map(p => p.y);
  assert.equal(Math.min(...xs), 1000);
  assert.equal(Math.max(...xs), 1100);
  assert.equal(Math.min(...ys), 400);
  assert.equal(Math.max(...ys), 600);
});

test("does not bridge when the opposite room has no overlapping door", () => {
  const other = {...roomB, doors:[{wall:3,offset:50,width:100}]};
  assert.deepEqual(doorwayBridgePolygons([roomA, other]), []);
});

test("does not create a zero-area bridge when room boundaries already meet", () => {
  const touching = {...roomB, points:roomB.points.map(p=>({...p,x:p.x-100}))};
  assert.deepEqual(doorwayBridgePolygons([roomA, touching]), []);
});

test("clips a doorway to the overlapping part of the opposite room boundary", () => {
  const narrow = {...roomB, doors:[{wall:3,offset:450,width:100}]};
  const bridges = doorwayBridgePolygons([roomA, narrow]);
  assert.equal(bridges.length, 1);
  const ys = bridges[0].map(p=>p.y);
  assert.equal(Math.min(...ys),450);
  assert.equal(Math.max(...ys),550);
});


import { doorwayBridgeArea } from "./doorway.js";

test("counts only the actual doorway bridge area inside a board", () => {
  const board = [{x:950,y:350},{x:1050,y:350},{x:1050,y:650},{x:950,y:650}];
  assert.equal(doorwayBridgeArea([roomA,roomB],board),10000);
});

test("does not grant a clean board for a plank crossing a solid wall beside the doorway", () => {
  const besideDoor = [{x:950,y:50},{x:1050,y:50},{x:1050,y:350},{x:950,y:350}];
  assert.equal(doorwayBridgeArea([roomA,roomB],besideDoor),0);
});

const rotateRoom = (room, degrees) => {
  const angle=degrees*Math.PI/180, c=Math.cos(angle), s=Math.sin(angle);
  return {...room,points:room.points.map(p=>({x:p.x*c-p.y*s,y:p.x*s+p.y*c}))};
};

test("doorway bridge area remains correct after rotating the complete plan", () => {
  const a=rotateRoom(roomA,45), b=rotateRoom(roomB,45);
  const bridge=doorwayBridgePolygons([a,b])[0];
  const xs=bridge.map(p=>p.x), ys=bridge.map(p=>p.y);
  const board=[
    {x:Math.min(...xs)-1,y:Math.min(...ys)-1},
    {x:Math.max(...xs)+1,y:Math.min(...ys)-1},
    {x:Math.max(...xs)+1,y:Math.max(...ys)+1},
    {x:Math.min(...xs)-1,y:Math.max(...ys)+1}
  ];
  assert.ok(Math.abs(doorwayBridgeArea([a,b],board)-20000)<1e-5);
});


test("wall thickness remains closed outside the doorway while bridge reaches inner floor faces", () => {
  const thickA={...roomA,wallThicknesses:[160,160,160,160]};
  const thickB={...roomB,wallThicknesses:[160,160,160,160]};
  const bridges=doorwayBridgePolygons([thickA,thickB]);
  assert.equal(bridges.length,1);
  const xs=bridges[0].map(p=>p.x), ys=bridges[0].map(p=>p.y);
  assert.equal(Math.min(...xs),840);
  assert.equal(Math.max(...xs),1260);
  assert.equal(Math.min(...ys),400);
  assert.equal(Math.max(...ys),600);
});

test("does not extend the bridge along the solid part of a thick shared wall", () => {
  const thickA={...roomA,wallThicknesses:[160,160,160,160]};
  const thickB={...roomB,wallThicknesses:[160,160,160,160]};
  const bridge=doorwayBridgePolygons([thickA,thickB])[0];
  const ys=bridge.map(p=>p.y);
  assert.ok(Math.min(...ys)>=400-1e-6);
  assert.ok(Math.max(...ys)<=600+1e-6);
});


test("union coverage does not double-count overlapping room fragments", () => {
  const rect=[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}];
  const left=[{x:0,y:0},{x:60,y:0},{x:60,y:100},{x:0,y:100}];
  const right=[{x:40,y:0},{x:100,y:0},{x:100,y:100},{x:40,y:100}];
  assert.equal(polygonUnionRectangleIntersectionArea([left,right],rect),10000);
});

test("union coverage includes a doorway bridge without counting its overlap twice", () => {
  const rect=[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}];
  const roomA=[{x:0,y:0},{x:45,y:0},{x:45,y:100},{x:0,y:100}];
  const roomB=[{x:55,y:0},{x:100,y:0},{x:100,y:100},{x:55,y:100}];
  const bridge=[{x:40,y:0},{x:60,y:0},{x:60,y:100},{x:40,y:100}];
  assert.equal(polygonUnionRectangleIntersectionArea([roomA,roomB,bridge],rect),10000);
});

test("union coverage respects uncovered solid-wall gaps", () => {
  const rect=[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}];
  const roomA=[{x:0,y:0},{x:45,y:0},{x:45,y:100},{x:0,y:100}];
  const roomB=[{x:55,y:0},{x:100,y:0},{x:100,y:100},{x:55,y:100}];
  const shortBridge=[{x:45,y:20},{x:55,y:20},{x:55,y:80},{x:45,y:80}];
  assert.equal(polygonUnionRectangleIntersectionArea([roomA,roomB,shortBridge],rect),9600);
});

test("union coverage is invariant to duplicate polygons", () => {
  const rect=[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}];
  const room=[{x:10,y:10},{x:90,y:10},{x:90,y:90},{x:10,y:90}];
  assert.equal(polygonUnionRectangleIntersectionArea([room,room],rect),6400);
});


test("union coverage handles rotated polygons without changing their area", () => {
  const rect=[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}];
  const angle=Math.PI/4,c=Math.cos(angle),s=Math.sin(angle);
  const square=[[-10,-10],[10,-10],[10,10],[-10,10]].map(([x,y])=>({
    x:50+x*c-y*s,y:50+x*s+y*c
  }));
  assert.ok(Math.abs(polygonUnionRectangleIntersectionArea([square,square],rect)-400)<1e-6);
});

test("union coverage adds disjoint floor regions and clips to board bounds", () => {
  const rect=[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}];
  const left=[{x:-20,y:10},{x:30,y:10},{x:30,y:90},{x:-20,y:90}];
  const right=[{x:70,y:20},{x:120,y:20},{x:120,y:80},{x:70,y:80}];
  assert.equal(polygonUnionRectangleIntersectionArea([left,right],rect),4200);
});

test("union coverage handles concave polygons and overlapping fragments", () => {
  const rect=[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}];
  const concave=[{x:0,y:0},{x:60,y:0},{x:60,y:30},{x:30,y:30},{x:30,y:100},{x:0,y:100}];
  const overlap=[{x:20,y:20},{x:80,y:20},{x:80,y:80},{x:20,y:80}];
  // Concave area 3900; overlap contributes only the part outside it (2700).
  assert.equal(polygonUnionRectangleIntersectionArea([concave,overlap],rect),6600);
});

test("union coverage never exceeds the clipped board area", () => {
  const rect=[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}];
  const full=[{x:-100,y:-100},{x:200,y:-100},{x:200,y:200},{x:-100,y:200}];
  assert.equal(polygonUnionRectangleIntersectionArea([full,full,full],rect),10000);
});

import { validateDoorwayGeometry } from "./doorway.js";

test("door validator reports invalid wall indices and out-of-wall openings", () => {
  const invalid = {...roomA, name:"Комната A", doors:[
    {wall:8,offset:0,width:500},
    {wall:1,offset:900,width:300}
  ]};
  const issues = validateDoorwayGeometry([invalid]);
  assert.equal(issues.length, 2);
  assert.ok(issues.some(issue => issue.includes("несуществующую стену")));
  assert.ok(issues.some(issue => issue.includes("выходит за пределы стены")));
});

test("door validator reports overlapping openings on the same wall", () => {
  const overlapping = {...roomA, name:"Комната A", doors:[
    {wall:1,offset:100,width:300},
    {wall:1,offset:350,width:250}
  ]};
  assert.ok(validateDoorwayGeometry([overlapping]).some(issue => issue.includes("перекрываются")));
});

test("door validator accepts separated valid openings", () => {
  const valid = {...roomA, doors:[
    {wall:1,offset:100,width:150},
    {wall:1,offset:500,width:150}
  ]};
  assert.deepEqual(validateDoorwayGeometry([valid]), []);
});

test("bridges correctly when one room contour has reversed winding", () => {
  const reversedA = {...roomA, points:[...roomA.points].reverse()};
  // The door's physical segment is unchanged, but its offset is measured in
  // the reversed wall direction.
  const bridges = doorwayBridgePolygons([reversedA, roomB]);
  assert.equal(bridges.length, 1);
  const xs = bridges[0].map(p => p.x);
  const ys = bridges[0].map(p => p.y);
  assert.equal(Math.min(...xs), 1000);
  assert.equal(Math.max(...xs), 1100);
  assert.equal(Math.min(...ys), 400);
  assert.equal(Math.max(...ys), 600);
});
