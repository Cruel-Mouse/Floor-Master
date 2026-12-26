import test from 'node:test';
import assert from 'node:assert/strict';
import { nestConvexPolygons, nestConvexPolygonGroups } from './polygon-nesting.js';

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
  {id:'a',type:'A',points:rect(96,96)}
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

test('keeps every contour of a logical part together on one stock',()=>{
 const result=nestConvexPolygonGroups({stockWidth:100,stockHeight:100,parts:[
  {id:'multi',type:'A',contours:[rect(20,20),rect(10,10).map(p=>({x:p.x+40,y:p.y+40}))]},
  {id:'next',type:'A',contours:[rect(30,30)]}
 ]});
 const multi=result.assignments.find(a=>a.partId==='multi');
 assert.ok(multi);
 assert.equal(multi.contours.length,2);
 assert.ok(multi.contours.every(poly=>poly.every(p=>p.x>=-1e-6&&p.y>=-1e-6&&p.x<=100+1e-6&&p.y<=100+1e-6)));
 assert.equal(result.stocks.find(s=>s.id===multi.stockId)?.partIds.includes('multi'),true);
});
test('does not split a rigid multipolygon across stock sheets',()=>{
 assert.throws(()=>nestConvexPolygonGroups({stockWidth:50,stockHeight:50,parts:[{id:'too-wide-as-group',type:'A',contours:[rect(30,30),rect(30,30).map(p=>({x:p.x+30,y:p.y}))]}]}),/не помещается целиком/);
});

test('handles adjacent triangulation contours with kerf without treating their shared seam as waste',()=>{
 const tri1=[{x:0,y:0},{x:40,y:0},{x:40,y:40}];
 const tri2=[{x:0,y:0},{x:40,y:40},{x:0,y:40}];
 const result=nestConvexPolygonGroups({stockWidth:100,stockHeight:100,kerf:2,parts:[
  {id:'square-cut-as-two-triangles',type:'A',contours:[tri1,tri2]}
 ]});
 assert.equal(result.assignments.length,1);
 assert.equal(result.assignments[0].contours.length,2);
 assert.ok(result.assignments[0].contours.flat().every(p=>p.x>=0&&p.y>=0&&p.x<=100&&p.y<=100));
});

test('reuses a polygonal free-space cell once and records each part exactly once',()=>{
 const result=nestConvexPolygonGroups({stockWidth:100,stockHeight:100,kerf:0,parts:[
  {id:'first',type:'A',contours:[rect(70,70)]},
  {id:'second',type:'A',contours:[rect(30,30)]}
 ]});
 assert.equal(result.stocks.length,1);
 assert.equal(result.assignments.length,2);
 assert.equal(new Set(result.assignments.map(a=>a.partId)).size,2);
 assert.equal(result.assignments.find(a=>a.partId==='second')?.fromRemnant,true);
 assert.equal(result.stocks[0].partIds.length,2);
});
