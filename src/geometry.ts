import { doorwayBridgePolygons } from './doorway.js';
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

/** Scores a candidate pattern origin against all room-floor fragments.
 * Search first on a coarse grid, then refine around the best result.
 */
export function optimizeOriginCandidates(input:{
 rooms:{points:Point[];wallThicknesses?:number[]}[];
 length:number;width:number;angle:number;origin:Point;minimumCut:number;
}):OriginCandidate[]{
 const {rooms,length:L,width:W,origin,minimumCut}=input;
 if(!rooms.length||L<=0||W<=0)return [];
 // Cache triangulation once per room. The previous implementation repeated
 // ear-clipping for every board in every candidate, dominating runtime.
 const floorTriangles=rooms.map(room=>triangulateFloor(room.points,room.wallThicknesses));
 const bridgeTriangles=triangulate(doorwayBridgePolygons(rooms).flatMap(poly=>triangulate(poly)).flat());
 const all=rooms.flatMap(r=>r.points);if(!all.length)return [];
 const minX=Math.min(...all.map(p=>p.x)),maxX=Math.max(...all.map(p=>p.x));
 const minY=Math.min(...all.map(p=>p.y)),maxY=Math.max(...all.map(p=>p.y));
 const evaluate=(ox:number,oy:number):OriginCandidate=>{
  let sourceBoards=0,cutPieces=0,smallCuts=0,tiny=0,waste=0,pieces=0;
  const i0=Math.floor((minX+minY-ox-oy-2*L-W)/(2*W))-1;
  const i1=Math.ceil((maxX+maxY-ox-oy)/(2*W))+1;
  const j0=Math.floor((minX-maxY-ox+oy-L)/(2*L))-1;
  const j1=Math.ceil((maxX-minY-ox+oy+L+W)/(2*L))+1;
  for(let i=Math.max(-80,i0);i<=Math.min(80,i1);i++)for(let j=Math.max(-80,j0);j<=Math.min(80,j1);j++){
   const x=ox+i*W+j*L,y=oy+i*W-j*L;
   const rects:Point[][]=[
    [{x,y},{x:x+L,y},{x:x+L,y:y+W},{x,y:y+W}],
    [{x,y:y+W},{x:x+W,y:y+W},{x:x+W,y:y+W+L},{x,y:y+W+L}]
   ];
   for(const rect of rects){
    const metrics=floorTriangles.map(triangles=>{
     let area=0,minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
     for(const triangle of triangles){
      const clipped=clipTriangleToRect(triangle,rect);
      if(clipped.length<3)continue;
      const a=polygonArea(clipped);if(a<=EPS)continue;
      area+=a;
      for(const p of clipped){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
     }
     return Number.isFinite(minX)?{area,minX,maxX,minY,maxY}:{area:0,minX:0,maxX:0,minY:0,maxY:0};
    }).filter(v=>v.area>1);
    let bridgeArea=0;
    for(const triangle of bridgeTriangles){const clipped=clipTriangleToRect(triangle,rect);if(clipped.length>=3)bridgeArea+=polygonArea(clipped);}
    if(bridgeArea>1){metrics.push({area:bridgeArea,minX:Math.min(...rect.map(p=>p.x)),maxX:Math.max(...rect.map(p=>p.x)),minY:Math.min(...rect.map(p=>p.y)),maxY:Math.max(...rect.map(p=>p.y))});}
    if(!metrics.length)continue;
    sourceBoards++;pieces+=metrics.length;
    const covered=Math.min(L*W,metrics.reduce((sum,v)=>sum+v.area,0));
    waste+=Math.max(0,L*W-covered)/(L*W);
    for(const metric of metrics){
     if(metric.area>=L*W-1)continue;
     cutPieces++;
     const minDimension=Math.min(metric.maxX-metric.minX,metric.maxY-metric.minY);
     if(minDimension+1e-6<minimumCut)smallCuts++;
     if(metric.area/(L*W)<.15)tiny++;
    }
   }
  }
  const wastePercent=sourceBoards?100*waste/sourceBoards:0;
  const shiftX=ox-origin.x,shiftY=oy-origin.y;
  const shiftPenalty=Math.hypot(shiftX,shiftY)/Math.max(L,W)*.02;
  const score=sourceBoards+cutPieces*.45+smallCuts*14+tiny*9+wastePercent*.08+shiftPenalty;
  return {x:ox,y:oy,score,smallCuts,sourceBoards,pieces,cutPieces,wastePercent,shiftX,shiftY};
 };
 const candidates=new Map<string,OriginCandidate>();
 const add=(x:number,y:number)=>{const key=Math.round(x*1000)+":"+Math.round(y*1000);if(!candidates.has(key))candidates.set(key,evaluate(x,y));};
 const coarseX=L/4,coarseY=W/2;
 for(let ix=-2;ix<=2;ix++)for(let iy=-2;iy<=2;iy++)add(origin.x+ix*coarseX,origin.y+iy*coarseY);
 const coarseBest=[...candidates.values()].sort((a,b)=>a.score-b.score)[0];
 const fineX=Math.max(2,L/16),fineY=Math.max(2,W/8);
 for(let ix=-2;ix<=2;ix++)for(let iy=-2;iy<=2;iy++)add(coarseBest.x+ix*fineX,coarseBest.y+iy*fineY);
 return [...candidates.values()].sort((a,b)=>a.score-b.score||a.smallCuts-b.smallCuts||a.sourceBoards-b.sourceBoards).slice(0,5);
}

export function optimizeOrigin(input:{rooms:{points:Point[];wallThicknesses?:number[]}[];length:number;width:number;angle:number;origin:Point;minimumCut:number}):OriginCandidate{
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
