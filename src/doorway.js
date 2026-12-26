/**
 * Returns floor-bridge polygons across gaps between adjacent room boundaries
 * where a door opening is defined. Coordinates are millimetres.
 */
export function doorwayBridgePolygons(rooms) {
  const EPS = 1e-6;
  const bridges = [];
  const signedArea = points => points.reduce((sum,p,i) => {
    const q=points[(i+1)%points.length];
    return sum+p.x*q.y-q.x*p.y;
  },0)/2;
  const pointAt = (origin, unit, distance, inward, inset) => ({
    x: origin.x + unit.x * distance + inward.x * inset,
    y: origin.y + unit.y * distance + inward.y * inset
  });
  const keyOf = poly => poly.map(p =>
    `${Math.round(p.x*1000)},${Math.round(p.y*1000)}`
  ).sort().join("|");

  for (const room of rooms) {
    for (const door of room.doors ?? []) {
      const a=room.points[door.wall], b=room.points[(door.wall+1)%room.points.length];
      if(!a||!b) continue;
      const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
      if(length<=EPS||door.width<=0) continue;
      const unit={x:dx/length,y:dy/length};
      const orientation=signedArea(room.points)>=0?1:-1;
      const insetA=Math.max(0,room.wallThicknesses?.[door.wall]??0);
      const inwardA={x:orientation*-dy/length,y:orientation*dx/length};
      const start=Math.max(0,Math.min(length,door.offset));
      const end=Math.max(start,Math.min(length,door.offset+door.width));
      if(end-start<=EPS) continue;

      for(const other of rooms) {
        if(other.id===room.id) continue;
        const otherOrientation=signedArea(other.points)>=0?1:-1;
        const parallelEdges=[];let coincidentBoundary=false;
        for(let edge=0;edge<other.points.length;edge++){
          const c=other.points[edge],d=other.points[(edge+1)%other.points.length],ex=d.x-c.x,ey=d.y-c.y,edgeLength=Math.hypot(ex,ey);
          if(edgeLength<=EPS)continue;
          const otherUnit={x:ex/edgeLength,y:ey/edgeLength},alignment=unit.x*otherUnit.x+unit.y*otherUnit.y;
          if(Math.abs(alignment)<0.999999)continue;
          const distance=Math.abs(dx*(c.y-a.y)-dy*(c.x-a.x))/length;
          const cp=(c.x-a.x)*unit.x+(c.y-a.y)*unit.y,dp=(d.x-a.x)*unit.x+(d.y-a.y)*unit.y;
          if(distance<EPS&&Math.min(end,Math.max(cp,dp))-Math.max(start,Math.min(cp,dp))>EPS){coincidentBoundary=true;break;}
          if(distance<EPS)continue;
          parallelEdges.push({edge,distance});
        }
        // Only the nearest parallel boundary of the other room can be the
        // opposing side of this doorway. Without this, a rectangular room's
        // far wall is also mistaken for an adjacent wall and creates a
        // second, fictitious bridge across the whole room.
        if(coincidentBoundary||!parallelEdges.length)continue;
        const nearestDistance=Math.min(...parallelEdges.map(item=>item.distance));
        for(const {edge,distance} of parallelEdges) {
          if(distance>nearestDistance+EPS)continue;
          const c=other.points[edge],d=other.points[(edge+1)%other.points.length];
          const ex=d.x-c.x,ey=d.y-c.y,edgeLength=Math.hypot(ex,ey);
          const otherUnit={x:ex/edgeLength,y:ey/edgeLength};
          const alignment=unit.x*otherUnit.x+unit.y*otherUnit.y;

          const cProjection=(c.x-a.x)*unit.x+(c.y-a.y)*unit.y;
          const dProjection=(d.x-a.x)*unit.x+(d.y-a.y)*unit.y;
          const lo=Math.max(start,Math.min(cProjection,dProjection));
          const hi=Math.min(end,Math.max(cProjection,dProjection));
          if(hi-lo<=EPS) continue;

          const oppositeDoors=(other.doors??[]).filter(item=>item.wall===edge);
          let intervals=[[lo,hi]];
          if(oppositeDoors.length) {
            intervals=oppositeDoors.map(item=>{
              const edgeStart=(c.x-a.x)*unit.x+(c.y-a.y)*unit.y;
              return alignment<0
                ? [Math.max(lo,edgeStart-item.offset-item.width),Math.min(hi,edgeStart-item.offset)]
                : [Math.max(lo,edgeStart+item.offset),Math.min(hi,edgeStart+item.offset+item.width)];
            }).filter(([s,e])=>e-s>EPS);
          }

          const insetB=Math.max(0,other.wallThicknesses?.[edge]??0);
          const inwardB={x:otherOrientation*-ey/edgeLength,y:otherOrientation*ex/edgeLength};
          for(const [s,e] of intervals) {
            // Keep the full wall thickness everywhere. Only this doorway
            // strip bridges the two inward floor faces.
            const a0=pointAt(a,unit,s,inwardA,insetA);
            const a1=pointAt(a,unit,e,inwardA,insetA);
            const b0=pointAt(c,unit,s-cProjection,inwardB,insetB);
            const b1=pointAt(c,unit,e-cProjection,inwardB,insetB);
            const polygon=[a0,a1,b1,b0];
            const area=Math.abs(polygon.reduce((sum,p,i)=>{
              const q=polygon[(i+1)%polygon.length];
              return sum+p.x*q.y-q.x*p.y;
            },0))/2;
            if(area<=EPS) continue;
            const key=keyOf(polygon);
            if(!bridges.some(existing=>keyOf(existing)===key)) bridges.push(polygon);
          }
        }
      }
    }
  }
  return bridges;
}

/**
 * Reports malformed or overlapping doorway definitions before they can
 * silently affect floor clipping or the optimizer.
 */
export function validateDoorwayGeometry(rooms) {
  const issues = [];
  for (const room of rooms ?? []) {
    const points = room.points ?? [];
    const doors = room.doors ?? [];
    const byWall = new Map();
    for (const door of doors) {
      if (!Number.isInteger(door.wall) || door.wall < 0 || door.wall >= points.length) {
        issues.push(`${room.name ?? room.id ?? "Помещение"}: дверной проём ссылается на несуществующую стену`);
        continue;
      }
      const a = points[door.wall], b = points[(door.wall + 1) % points.length];
      const wallLength = Math.hypot(b.x - a.x, b.y - a.y);
      if (!Number.isFinite(door.offset) || !Number.isFinite(door.width) || door.offset < 0 || door.width <= 0) {
        issues.push(`${room.name ?? room.id ?? "Помещение"}: некорректные координаты или ширина дверного проёма`);
        continue;
      }
      if (door.offset + door.width > wallLength + 1e-6) {
        issues.push(`${room.name ?? room.id ?? "Помещение"}: дверной проём выходит за пределы стены`);
      }
      const list = byWall.get(door.wall) ?? [];
      list.push({ start: door.offset, end: door.offset + door.width });
      byWall.set(door.wall, list);
    }
    for (const [wall, intervals] of byWall) {
      intervals.sort((a, b) => a.start - b.start);
      for (let i = 1; i < intervals.length; i++) {
        if (intervals[i].start < intervals[i - 1].end - 1e-6) {
          issues.push(`${room.name ?? room.id ?? "Помещение"}: дверные проёмы перекрываются на стене ${wall + 1}`);
          break;
        }
      }
    }
  }
  return [...new Set(issues)];
}

/** Exact intersection area of a polygon and an axis-aligned rectangle. */
export function polygonRectangleIntersectionArea(polygon, rectangle) {
  if (!Array.isArray(polygon) || polygon.length < 3 || !Array.isArray(rectangle) || rectangle.length !== 4) return 0;
  const xs = rectangle.map(p => p.x), ys = rectangle.map(p => p.y);
  const bounds = { minX:Math.min(...xs), maxX:Math.max(...xs), minY:Math.min(...ys), maxY:Math.max(...ys) };
  let clipped = polygon;
  const clip = (points, inside, intersect) => {
    if (!points.length) return [];
    const output = [];
    let previous = points[points.length - 1], previousInside = inside(previous);
    for (const current of points) {
      const currentInside = inside(current);
      if (currentInside) {
        if (!previousInside) output.push(intersect(previous, current));
        output.push(current);
      } else if (previousInside) output.push(intersect(previous, current));
      previous = current;
      previousInside = currentInside;
    }
    return output;
  };
  const vertical = x => (a,b) => ({x,y:a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x)});
  const horizontal = y => (a,b) => ({x:a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y),y});
  clipped = clip(clipped, p => p.x >= bounds.minX-1e-8, vertical(bounds.minX));
  clipped = clip(clipped, p => p.x <= bounds.maxX+1e-8, vertical(bounds.maxX));
  clipped = clip(clipped, p => p.y >= bounds.minY-1e-8, horizontal(bounds.minY));
  clipped = clip(clipped, p => p.y <= bounds.maxY+1e-8, horizontal(bounds.maxY));
  if (clipped.length < 3) return 0;
  let twiceArea = 0;
  for (let i=0;i<clipped.length;i++) {
    const a=clipped[i], b=clipped[(i+1)%clipped.length];
    twiceArea += a.x*b.y-b.x*a.y;
  }
  return Math.abs(twiceArea)/2;
}

/**
 * Exact union area of simple polygons clipped to an axis-aligned rectangle.
 * A vertical-sweep integration avoids double-counting overlapping room and
 * doorway fragments. All polygon edges are split at their mutual crossings,
 * so the covered vertical length is linear inside each integration slab.
 */
export function polygonUnionRectangleIntersectionArea(polygons, rectangle) {
  if (!Array.isArray(polygons) || !Array.isArray(rectangle) || rectangle.length !== 4) return 0;
  const xs=rectangle.map(p=>p.x), ys=rectangle.map(p=>p.y);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  if(maxX-minX<=1e-9||maxY-minY<=1e-9)return 0;
  const clipEdge=(points,inside,intersect)=>{
    if(!points.length)return [];
    const out=[];let prev=points[points.length-1],prevIn=inside(prev);
    for(const cur of points){const curIn=inside(cur);if(curIn){if(!prevIn)out.push(intersect(prev,cur));out.push(cur)}else if(prevIn)out.push(intersect(prev,cur));prev=cur;prevIn=curIn}
    return out;
  };
  const clipped=polygons.map(poly=>{
    let p=poly;
    p=clipEdge(p,v=>v.x>=minX-1e-9,(a,b)=>({x:minX,y:a.y+(b.y-a.y)*(minX-a.x)/(b.x-a.x)}));
    p=clipEdge(p,v=>v.x<=maxX+1e-9,(a,b)=>({x:maxX,y:a.y+(b.y-a.y)*(maxX-a.x)/(b.x-a.x)}));
    p=clipEdge(p,v=>v.y>=minY-1e-9,(a,b)=>({x:a.x+(b.x-a.x)*(minY-a.y)/(b.y-a.y),y:minY}));
    p=clipEdge(p,v=>v.y<=maxY+1e-9,(a,b)=>({x:a.x+(b.x-a.x)*(maxY-a.y)/(b.y-a.y),y:maxY}));
    return p.length>=3?p:[];
  }).filter(p=>p.length>=3);
  if(!clipped.length)return 0;
  const edges=[];
  const breaks=[minX,maxX];
  for(const p of clipped)for(let i=0;i<p.length;i++){
    const a=p[i],b=p[(i+1)%p.length];edges.push([a,b]);
    if(a.x>minX&&a.x<maxX)breaks.push(a.x);
  }
  const crossX=(a,b,c,d)=>{
    const rx=b.x-a.x,ry=b.y-a.y,sx=d.x-c.x,sy=d.y-c.y,den=rx*sy-ry*sx;
    if(Math.abs(den)<1e-10)return null;
    const t=((c.x-a.x)*sy-(c.y-a.y)*sx)/den,u=((c.x-a.x)*ry-(c.y-a.y)*rx)/den;
    if(t<=1e-9||t>=1-1e-9||u<=1e-9||u>=1-1e-9)return null;
    const x=a.x+t*rx;return x>minX+1e-9&&x<maxX-1e-9?x:null;
  };
  for(let i=0;i<edges.length;i++)for(let j=i+1;j<edges.length;j++){
    const x=crossX(...edges[i],...edges[j]);if(x!==null)breaks.push(x);
  }
  breaks.sort((a,b)=>a-b);
  const unique=breaks.filter((x,i)=>i===0||x-breaks[i-1]>1e-8);
  const coveredLength=x=>{
    const intervals=[];
    for(const p of clipped){
      const ysAt=[];
      for(let i=0;i<p.length;i++){
        const a=p[i],b=p[(i+1)%p.length];
        if((a.x<=x&&b.x>x)||(b.x<=x&&a.x>x))ysAt.push(a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x));
      }
      ysAt.sort((a,b)=>a-b);
      for(let i=0;i+1<ysAt.length;i+=2)intervals.push([Math.max(minY,ysAt[i]),Math.min(maxY,ysAt[i+1])]);
    }
    intervals.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    let total=0,start=0,end=0,active=false;
    for(const [lo,hi] of intervals){if(hi<=lo)continue;if(!active){start=lo;end=hi;active=true}else if(lo<=end){end=Math.max(end,hi)}else{total+=end-start;start=lo;end=hi}}
    return total+(active?end-start:0);
  };
  let area=0;
  for(let i=0;i+1<unique.length;i++){
    const left=unique[i],right=unique[i+1],width=right-left;
    if(width<=1e-9)continue;
    const q1=left+width*0.25,q3=left+width*0.75;
    area+=(coveredLength(q1)+coveredLength(q3))*0.5*width;
  }
  return area;
}

/** Area of a board rectangle actually supported by declared doorway bridges. */
export function doorwayBridgeArea(rooms, rectangle) {
  return doorwayBridgePolygons(rooms).reduce(
    (sum, polygon) => sum + polygonRectangleIntersectionArea(polygon, rectangle), 0
  );
}
