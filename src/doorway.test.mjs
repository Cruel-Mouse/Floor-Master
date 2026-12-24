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
