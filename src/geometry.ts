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
