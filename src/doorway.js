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
        for(let edge=0;edge<other.points.length;edge++) {
          const c=other.points[edge],d=other.points[(edge+1)%other.points.length];
          const ex=d.x-c.x,ey=d.y-c.y,edgeLength=Math.hypot(ex,ey);
          if(edgeLength<=EPS) continue;
          const otherUnit={x:ex/edgeLength,y:ey/edgeLength};
          if(unit.x*otherUnit.x+unit.y*otherUnit.y>-0.999999) continue;
          if(Math.abs(dx*(c.y-a.y)-dy*(c.x-a.x))/length<EPS) continue;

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
              return [Math.max(lo,edgeStart-item.offset-item.width),Math.min(hi,edgeStart-item.offset)];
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

/** Area of a board rectangle actually supported by declared doorway bridges. */
export function doorwayBridgeArea(rooms, rectangle) {
  return doorwayBridgePolygons(rooms).reduce(
    (sum, polygon) => sum + polygonRectangleIntersectionArea(polygon, rectangle), 0
  );
}
