import test from "node:test";
import assert from "node:assert/strict";
import { doorwayBridgePolygons } from "./doorway.js";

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


import { doorWallInsets, doorwayBridgeArea } from "./doorway.js";

const rotateRoom = (room, degrees) => {
  const angle = degrees * Math.PI / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  return {
    ...room,
    points: room.points.map(p => ({x:p.x*c-p.y*s,y:p.x*s+p.y*c})),
    wallThicknesses: [100,100,100,100]
  };
};

test("removes doorway wall inset in a rotated coordinate space", () => {
  const a = rotateRoom(roomA, 45);
  const b = rotateRoom(roomB, 45);
  assert.equal(doorWallInsets([a,b], a)[1], 0);
});

test("does not remove inset for a parallel but displaced wall", () => {
  const a = rotateRoom(roomA, 45);
  const displaced = rotateRoom({...roomB, points:roomB.points.map(p=>({...p,x:p.x+5}))}, 45);
  assert.equal(doorWallInsets([a,displaced], a)[1], 100);
});

test("removes inset when adjacent wall segments partially overlap", () => {
  const a = rotateRoom(roomA, 45);
  const partial = rotateRoom({...roomB, points:roomB.points.map((p,i)=>i===0?{...p,y:450}:i===3?{...p,y:450}:p)}, 45);
  assert.equal(doorWallInsets([a,partial], a)[1], 0);
});


test("counts only the actual doorway bridge area inside a board", () => {
  const board = [{x:950,y:350},{x:1050,y:350},{x:1050,y:650},{x:950,y:650}];
  assert.equal(doorwayBridgeArea([roomA,roomB],board),10000);
});

test("does not grant a clean board for a plank crossing a solid wall beside the doorway", () => {
  const besideDoor = [{x:950,y:50},{x:1050,y:50},{x:1050,y:350},{x:950,y:350}];
  assert.equal(doorwayBridgeArea([roomA,roomB],besideDoor),0);
});

test("doorway bridge area remains correct after rotating the complete plan", () => {
  const a=rotateRoom(roomA,45), b=rotateRoom(roomB,45);
  const angle=45*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  const rotate=p=>({x:p.x*c-p.y*s,y:p.x*s+p.y*c});
  const board=[{x:950,y:350},{x:1050,y:350},{x:1050,y:650},{x:950,y:650}].map(rotate);
  assert.ok(Math.abs(doorwayBridgeArea([a,b],board)-10000)<1e-5);
});
