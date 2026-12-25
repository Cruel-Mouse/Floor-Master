import test from 'node:test';
import assert from 'node:assert/strict';
import { nestConvexPolygons } from './polygon-nesting.js';

const rect=(w,h)=>[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}];

test('nests multiple polygon parts into one stock plank',()=>{
 const result=nestConvexPolygons({stockWidth:100,stockHeight:100,parts:[
  {id:'a',type:'A',points:rect(60,60)},
  {id:'b',type:'A',points:rect(40,40)}
 ]});
 assert.equal(result.stocks.length,1);
 assert.equal(result.assignments.length,2);
 assert.ok(result.assignments.every(a=>a.stockId===1));
});

test('reuses an irregular polygonal remnant instead of requiring a new plank',()=>{
 const result=nestConvexPolygons({stockWidth:100,stockHeight:100,parts:[
  {id:'large',type:'A',points:rect(70,70)},
  {id:'small',type:'A',points:rect(30,30)}
 ]});
 assert.equal(result.stocks.length,1);
 assert.equal(result.assignments.length,2);
 assert.equal(result.assignments.find(a=>a.partId==='small')?.fromRemnant,true);
 assert.ok(result.remnants.some(r=>r.points.length>=3));
});

test('keeps A and B stock remnants separate',()=>{
 const result=nestConvexPolygons({stockWidth:100,stockHeight:100,parts:[
  {id:'a',type:'A',points:rect(70,70)},
  {id:'b',type:'B',points:rect(70,70)}
 ]});
 assert.equal(result.stocks.length,2);
 assert.equal(result.assignments.every(a=>!a.fromRemnant),true);
});

test('accounts for kerf and rejects parts that cannot fit',()=>{
 const result=nestConvexPolygons({stockWidth:100,stockHeight:100,kerf:4,parts:[
  {id:'a',type:'A',points:rect(98,98)}
 ]});
 assert.equal(result.stocks.length,1);
 assert.ok(result.remnants.reduce((s,r)=>s+r.area,0)<400);
 assert.throws(()=>nestConvexPolygons({stockWidth:50,stockHeight:50,parts:[
  {id:'oversize',points:rect(60,60)}
 ]}),/не помещается/);
});

test('rejects concave input until caller decomposes it',()=>{
 const concave=[{x:0,y:0},{x:40,y:0},{x:40,y:10},{x:10,y:10},{x:10,y:40},{x:0,y:40}];
 assert.throws(()=>nestConvexPolygons({stockWidth:100,stockHeight:100,parts:[{id:'L',points:concave}]}),/выпуклым полигоном/);
});
