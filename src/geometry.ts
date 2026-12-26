import { doorwayBridgePolygons, polygonUnionRectangleIntersectionArea } from './doorway.js';
export type GeometryPoint = { x: number; y: number };

const EPS = 1e-7;

export function polygonArea(points: GeometryPoint[]): number {
  if (points.length < 3) return 0;
  let twice = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    twice += a.x * b.y - b.x * a.y;
  }
  return Math.abs(twice) / 2;
}

function signedArea(points: GeometryPoint[]): number {
  let twice = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    twice += a.x * b.y - b.x * a.y;
  }
  return twice / 2;
}

function cross(a: GeometryPoint, b: GeometryPoint, c: GeometryPoint): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function pointInTriangle(p: GeometryPoint, a: GeometryPoint, b: GeometryPoint, c: GeometryPoint): boolean {
  const x = cross(a, b, p), y = cross(b, c, p), z = cross(c, a, p);
  return (x >= -EPS && y >= -EPS && z >= -EPS) || (x <= EPS && y <= EPS && z <= EPS);
}

function clipToWallInset(poly: GeometryPoint[], a: GeometryPoint, b: GeometryPoint, inset: number, orientation: number): GeometryPoint[] {
  const dx=b.x-a.x, dy=b.y-a.y, len=Math.hypot(dx,dy);
  if(len<EPS||inset<=0)return poly;
  const signed=(p:GeometryPoint)=>orientation*(dx*(p.y-a.y)-dy*(p.x-a.x))/len-inset;
  const out:GeometryPoint[]=[];
  for(let i=0;i<poly.length;i++){
    const current=poly[i],previous=poly[(i+poly.length-1)%poly.length];
    const dc=signed(current),dp=signed(previous),ci=dc>=-EPS,pi=dp>=-EPS;
    if(ci!==pi){const t=dp/(dp-dc);out.push({x:previous.x+(current.x-previous.x)*t,y:previous.y+(current.y-previous.y)*t});}
    if(ci)out.push(current);
  }
  return out;
}

/** Triangulates the room floor after moving only thickness-marked walls inward.
 * Thickness is applied to this room only; adjacent rooms remain independent.
 */
function triangulateFloor(points: GeometryPoint[], wallThicknesses: number[] = []): GeometryPoint[][] {
  const base=triangulate(points);
  if(!wallThicknesses.some(v=>v>0))return base;
  const result:GeometryPoint[][]=[],orientation=signedArea(points)>=0?1:-1;
  for(const triangle of base){
    let clipped=triangle;
    for(let i=0;i<points.length&&clipped.length>=3;i++){
      const inset=Math.max(0,wallThicknesses[i]??0);
      if(inset>0)clipped=clipToWallInset(clipped,points[i],points[(i+1)%points.length],inset,orientation);
    }
    if(clipped.length>=3&&polygonArea(clipped)>EPS)result.push(clipped);
  }
  return result;
}

/** Ear-clips a simple polygon into non-overlapping triangles. */
function triangulate(input: GeometryPoint[]): GeometryPoint[][] {
  const points = input.filter((p, i) => {
    const prev = input[(i + input.length - 1) % input.length];
    return Math.hypot(p.x - prev.x, p.y - prev.y) > EPS;
  });
  if (points.length < 3) return [];
  const order = points.map((_, i) => i);
  if (signedArea(points) < 0) order.reverse();
  const triangles: GeometryPoint[][] = [];
  let guard = points.length * points.length;
  while (order.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let k = 0; k < order.length; k++) {
      const ia = order[(k + order.length - 1) % order.length];
      const ib = order[k];
      const ic = order[(k + 1) % order.length];
      const a = points[ia], b = points[ib], c = points[ic];
      if (cross(a, b, c) <= EPS) continue;
      let contains = false;
      for (const index of order) {
        if (index === ia || index === ib || index === ic) continue;
        if (pointInTriangle(points[index], a, b, c)) { contains = true; break; }
      }
      if (contains) continue;
      triangles.push([a, b, c]);
      order.splice(k, 1);
      clipped = true;
      break;
    }
    if (!clipped) return [];
  }
  if (order.length === 3) triangles.push(order.map(i => points[i]));
  return triangles;
}

function clipAgainstEdge(
  polygon: GeometryPoint[],
  inside: (p: GeometryPoint) => boolean,
  intersect: (a: GeometryPoint, b: GeometryPoint) => GeometryPoint
): GeometryPoint[] {
  const out: GeometryPoint[] = [];
  if (!polygon.length) return out;
  let previous = polygon[polygon.length - 1];
  let previousInside = inside(previous);
  for (const current of polygon) {
    const currentInside = inside(current);
    if (currentInside) {
      if (!previousInside) out.push(intersect(previous, current));
      out.push(current);
    } else if (previousInside) {
      out.push(intersect(previous, current));
    }
    previous = current;
    previousInside = currentInside;
  }
  return out;
}

function clipTriangleToRect(triangle: GeometryPoint[], rect: GeometryPoint[]): GeometryPoint[] {
  const xs = rect.map(p => p.x), ys = rect.map(p => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  let p = triangle;
  p = clipAgainstEdge(p, v => v.x >= minX - EPS, (a,b) => ({x:minX,y:a.y+(b.y-a.y)*(minX-a.x)/(b.x-a.x)}));
  p = clipAgainstEdge(p, v => v.x <= maxX + EPS, (a,b) => ({x:maxX,y:a.y+(b.y-a.y)*(maxX-a.x)/(b.x-a.x)}));
  p = clipAgainstEdge(p, v => v.y >= minY - EPS, (a,b) => ({x:a.x+(b.x-a.x)*(minY-a.y)/(b.y-a.y),y:minY}));
  p = clipAgainstEdge(p, v => v.y <= maxY + EPS, (a,b) => ({x:a.x+(b.x-a.x)*(maxY-a.y)/(b.y-a.y),y:maxY}));
  return p;
}

/**
 * Exact area of intersection between a simple (possibly concave) room polygon
 * and an axis-aligned board rectangle. Room coordinates and board dimensions are mm.
 */
export function intersectionAreaWithRectangle(room: GeometryPoint[], rectangle: GeometryPoint[]): number {
  if (room.length < 3 || rectangle.length !== 4) return 0;
  return triangulate(room).reduce((sum, triangle) => sum + polygonArea(clipTriangleToRect(triangle, rectangle)), 0);
}


export type Point = GeometryPoint;

export type OriginCandidate = { x:number; y:number; score:number; smallCuts:number; sourceBoards:number; pieces:number; cutPieces:number; wastePercent:number; shiftX:number; shiftY:number };

type OptimizerRoom = { id?:string; points:Point[]; wallThicknesses?:number[]; doors?:{wall:number;offset:number;width:number}[] };

/**
 * Two-stage optimizer:
 * 1) samples the complete repeating phase cell of the A/B herringbone lattice;
 * 2) refines the best coarse phases, then performs a final local refinement.
 * Rooms must be supplied in the same rotated coordinate system used by the
 * renderer. Doorway bridges are included in physical-board coverage.
 */
export function optimizeOriginCandidates(input:{
 rooms:OptimizerRoom[];
 length:number;width:number;angle:number;origin:Point;minimumCut:number;
}):OriginCandidate[]{
 const {rooms,length:L,width:W,origin,minimumCut}=input;
 if(!rooms.length||!Number.isFinite(L)||!Number.isFinite(W)||L<=0||W<=0)return [];
 if(rooms.some(r=>r.points.length<3||r.points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y))))return [];
 const normalizedRooms=rooms.map((room,index)=>({...room,id:room.id??String(index)}));
 const floorTriangles=normalizedRooms.map(room=>triangulateFloor(room.points,room.wallThicknesses));
 const bridgeTriangles=doorwayBridgePolygons(normalizedRooms).flatMap(poly=>triangulate(poly));
 const all=rooms.flatMap(r=>r.points);
 if(!all.length)return [];
 const minX=Math.min(...all.map(p=>p.x)),maxX=Math.max(...all.map(p=>p.x));
 const minY=Math.min(...all.map(p=>p.y)),maxY=Math.max(...all.map(p=>p.y));
 const roomBounds=rooms.map(r=>({minX:Math.min(...r.points.map(p=>p.x)),maxX:Math.max(...r.points.map(p=>p.x)),minY:Math.min(...r.points.map(p=>p.y)),maxY:Math.max(...r.points.map(p=>p.y))}));
 const boardArea=L*W, areaEps=Math.max(1,boardArea*1e-8);
 const evaluate=(ox:number,oy:number):OriginCandidate=>{
  let sourceBoards=0,cutPieces=0,smallCuts=0,tiny=0,waste=0,pieces=0;
  const i0=Math.floor((minX+minY-ox-oy-2*L-W)/(2*W))-2;
  const i1=Math.ceil((maxX+maxY-ox-oy)/(2*W))+2;
  const j0=Math.floor((minX-maxY-ox+oy-L)/(2*L))-2;
  const j1=Math.ceil((maxX-minY-ox+oy+L+W)/(2*L))+2;
  for(let i=Math.max(-120,i0);i<=Math.min(120,i1);i++)for(let j=Math.max(-100,j0);j<=Math.min(100,j1);j++){
   const x=ox+i*W+j*L,y=oy+i*W-j*L;
   const rects:Point[][]=[
    [{x,y},{x:x+L,y},{x:x+L,y:y+W},{x,y:y+W}],
    [{x,y:y+W},{x:x+W,y:y+W},{x:x+W,y:y+W+L},{x,y:y+W+L}]
   ];
   for(const rect of rects){
    const rx0=x,rx1=x+(rect===undefined?L:Math.max(...rect.map(p=>p.x))-x);
    const ry0=Math.min(...rect.map(p=>p.y)),ry1=Math.max(...rect.map(p=>p.y));
    const fragments:Point[][]=[];
    const roomFragments:{area:number;minX:number;maxX:number;minY:number;maxY:number}[]=[];
    for(let ri=0;ri<floorTriangles.length;ri++){
     const bounds=roomBounds[ri];
     if(bounds.maxX<rx0-EPS||bounds.minX>rx1+EPS||bounds.maxY<ry0-EPS||bounds.minY>ry1+EPS)continue;
     let roomArea=0,minPX=Infinity,maxPX=-Infinity,minPY=Infinity,maxPY=-Infinity;
     for(const triangle of floorTriangles[ri]){
      const tx0=Math.min(...triangle.map(p=>p.x)),tx1=Math.max(...triangle.map(p=>p.x));
      const ty0=Math.min(...triangle.map(p=>p.y)),ty1=Math.max(...triangle.map(p=>p.y));
      if(tx1<rx0-EPS||tx0>rx1+EPS||ty1<ry0-EPS||ty0>ry1+EPS)continue;
      const clipped=clipTriangleToRect(triangle,rect);
      if(clipped.length<3)continue;
      const a=polygonArea(clipped);if(a<=EPS)continue;
      fragments.push(clipped);roomArea+=a;
      for(const p of clipped){minPX=Math.min(minPX,p.x);maxPX=Math.max(maxPX,p.x);minPY=Math.min(minPY,p.y);maxPY=Math.max(maxPY,p.y)}
     }
     if(roomArea>areaEps)roomFragments.push({area:roomArea,minX:minPX,maxX:maxPX,minY:minPY,maxY:maxPY});
    }
    if(!roomFragments.length)continue;
    for(const triangle of bridgeTriangles){
     const clipped=clipTriangleToRect(triangle,rect);
     if(clipped.length>=3&&polygonArea(clipped)>EPS)fragments.push(clipped);
    }
    const covered=Math.min(boardArea,polygonUnionRectangleIntersectionArea(fragments,rect));
    if(covered<=areaEps)continue;
    sourceBoards++;
    pieces+=roomFragments.length;
    waste+=Math.max(0,boardArea-covered)/boardArea;
    const physicallyWhole=covered>=boardArea-Math.max(1,boardArea*1e-6);
    if(!physicallyWhole){
     cutPieces++;
     for(const part of roomFragments){
      const minDimension=Math.min(part.maxX-part.minX,part.maxY-part.minY);
      if(minDimension+1e-6<minimumCut)smallCuts++;
      if(part.area/boardArea<.15)tiny++;
     }
    }
   }
  }
  const wastePercent=sourceBoards?100*waste/sourceBoards:0;
  const shiftX=ox-origin.x,shiftY=oy-origin.y;
  const shiftPenalty=Math.hypot(shiftX,shiftY)/Math.max(L,W)*.002;
  const score=sourceBoards+cutPieces*.35+smallCuts*18+tiny*7+wastePercent*.12+shiftPenalty;
  return {x:ox,y:oy,score,smallCuts,sourceBoards,pieces,cutPieces,wastePercent,shiftX,shiftY};
 };
 const candidates=new Map<string,OriginCandidate>();
 const add=(x:number,y:number)=>{
  const key=Math.round(x*1000)+":"+Math.round(y*1000);
  if(!candidates.has(key))candidates.set(key,evaluate(x,y));
 };
 // Fundamental repeat cell is spanned by (W,W) and (L,-L).
 for(let ix=0;ix<=6;ix++)for(let iy=0;iy<=6;iy++){
  const u=ix/6,v=iy/6;
  add(origin.x+u*W+v*L,origin.y+u*W-v*L);
 }
 const ranked=()=>[...candidates.values()].sort((a,b)=>a.score-b.score||a.smallCuts-b.smallCuts||a.sourceBoards-b.sourceBoards||a.wastePercent-b.wastePercent);
 const coarse=ranked().slice(0,3);
 // Refine each of the best coarse phases in both lattice directions.
 for(const seed of coarse)for(let ix=-2;ix<=2;ix++)for(let iy=-2;iy<=2;iy++){
  const u=ix/36,v=iy/36;
  add(seed.x+u*W+v*L,seed.y+u*W-v*L);
 }
 const best=ranked()[0];
 // Final micro-search around the current best, preserving determinism.
 for(let ix=-2;ix<=2;ix++)for(let iy=-2;iy<=2;iy++){
  const u=ix/216,v=iy/216;
  add(best.x+u*W+v*L,best.y+u*W-v*L);
 }
 return ranked().slice(0,5);
}

export function optimizeOrigin(input:{rooms:OptimizerRoom[];length:number;width:number;angle:number;origin:Point;minimumCut:number}):OriginCandidate{
 return optimizeOriginCandidates(input)[0]??{x:input.origin.x,y:input.origin.y,score:0,smallCuts:0,sourceBoards:0,pieces:0,cutPieces:0,wastePercent:0,shiftX:0,shiftY:0};
}

export function roomFloorPolygons(points: GeometryPoint[], wallThicknesses: number[] = []): GeometryPoint[][] {
  return triangulateFloor(points, wallThicknesses);
}

export function roomFloorArea(points: GeometryPoint[], wallThicknesses: number[] = []): number {
  return triangulateFloor(points, wallThicknesses).reduce((sum, poly) => sum + polygonArea(poly), 0);
}

export type IntersectionMetrics = { area: number; minX: number; maxX: number; minY: number; maxY: number };

/** Returns the exact non-overlapping polygon fragments formed by clipping a room to a board rectangle. */
export function intersectionPolygonsWithRectangle(room: GeometryPoint[], rectangle: GeometryPoint[], wallThicknesses: number[] = []): GeometryPoint[][] {
  if (room.length < 3 || rectangle.length !== 4) return [];
  return triangulateFloor(room, wallThicknesses).map(triangle => clipTriangleToRect(triangle, rectangle)).filter(poly => poly.length >= 3 && polygonArea(poly) > EPS);
}

/** Intersection area and axis-aligned bounds in the board's rotated coordinate system. */
export function intersectionMetricsWithRectangle(room: GeometryPoint[], rectangle: GeometryPoint[], wallThicknesses: number[] = []): IntersectionMetrics {
  const triangles = triangulateFloor(room, wallThicknesses);
  let area = 0, minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const triangle of triangles) {
    const clipped = clipTriangleToRect(triangle, rectangle);
    if (clipped.length < 3) continue;
    const a = polygonArea(clipped);
    if (a <= EPS) continue;
    area += a;
    for (const p of clipped) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
  }
  if (!Number.isFinite(minX)) return { area: 0, minX: 0, maxX: 0, minY: 0, maxY: 0 };
  return { area, minX, maxX, minY, maxY };
}
