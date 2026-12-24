/**
 * Returns floor-bridge polygons across gaps between adjacent room boundaries
 * where a door opening is defined. Coordinates are millimetres.
 */
export function doorwayBridgePolygons(rooms) {
  const EPS = 1e-6;
  const bridges = [];
  const keyOf = (poly) => poly.map(p => `${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}`).sort().join("|");
  const pointAt = (origin, unit, distance) => ({ x: origin.x + unit.x * distance, y: origin.y + unit.y * distance });

  for (const room of rooms) {
    for (const door of room.doors ?? []) {
      const a = room.points[door.wall];
      const b = room.points[(door.wall + 1) % room.points.length];
      if (!a || !b) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      if (length <= EPS) continue;
      const unit = { x: dx / length, y: dy / length };
      const start = Math.max(0, Math.min(length, door.offset));
      const end = Math.max(start, Math.min(length, door.offset + door.width));
      if (end - start <= EPS) continue;

      for (const other of rooms) {
        if (other.id === room.id) continue;
        for (let edge = 0; edge < other.points.length; edge++) {
          const c = other.points[edge], d = other.points[(edge + 1) % other.points.length];
          const ex = d.x - c.x, ey = d.y - c.y, edgeLength = Math.hypot(ex, ey);
          if (edgeLength <= EPS) continue;
          const otherUnit = { x: ex / edgeLength, y: ey / edgeLength };
          // Shared wall faces must be parallel and oppositely directed.
          if (unit.x * otherUnit.x + unit.y * otherUnit.y > -0.999999) continue;
          if (Math.abs(dx * (c.y - a.y) - dy * (c.x - a.x)) / length < EPS) continue;

          const cProjection = (c.x - a.x) * unit.x + (c.y - a.y) * unit.y;
          const dProjection = (d.x - a.x) * unit.x + (d.y - a.y) * unit.y;
          const lo = Math.max(start, Math.min(cProjection, dProjection));
          const hi = Math.min(end, Math.max(cProjection, dProjection));
          if (hi - lo <= EPS) continue;

          // If the opposite room also declares a door on this edge, require
          // the two openings to overlap; otherwise the first room's door is authoritative.
          const oppositeDoors = (other.doors ?? []).filter(item => item.wall === edge);
          let intervals = [[lo, hi]];
          if (oppositeDoors.length) {
            intervals = oppositeDoors.map(item => {
              const edgeStart = (c.x - a.x) * unit.x + (c.y - a.y) * unit.y;
              // Opposite room edge runs in the reverse direction.
              const doorEnd = edgeStart - item.offset;
              const doorStart = doorEnd - item.width;
              return [Math.max(lo, doorStart), Math.min(hi, doorEnd)];
            }).filter(([s, e]) => e - s > EPS);
          }

          for (const [s, e] of intervals) {
            const onA0 = pointAt(a, unit, s), onA1 = pointAt(a, unit, e);
            const onB0 = pointAt(c, unit, s - cProjection), onB1 = pointAt(c, unit, e - cProjection);
            const polygon = [onA0, onA1, onB1, onB0];
            const twiceArea = polygon.reduce((sum, p, i) => {
              const q = polygon[(i + 1) % polygon.length];
              return sum + p.x * q.y - q.x * p.y;
            }, 0);
            if (Math.abs(twiceArea) <= EPS) continue;
            const key = keyOf(polygon);
            if (!bridges.some(existing => keyOf(existing) === key)) bridges.push(polygon);
          }
        }
      }
    }
  }
  return bridges;
}


/**
 * Returns per-wall floor insets with the inset removed wherever a declared
 * doorway lies on that wall. All room geometry must use the same coordinate
 * space (e.g. all rooms rotated by the layout transform before this call).
 */
export function doorWallInsets(rooms, room, tolerance = 0.5) {
  const values = [...(room.wallThicknesses ?? Array(room.points.length).fill(0))];
  const overlapsOnSameLine = (a, b, c, d) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length <= 1e-9) return false;
    const distance = (p) => Math.abs(dx * (p.y - a.y) - dy * (p.x - a.x)) / length;
    if (distance(c) > tolerance || distance(d) > tolerance) return false;
    const project = (p) => ((p.x - a.x) * dx + (p.y - a.y) * dy) / length;
    const lo = Math.max(0, Math.min(project(c), project(d)));
    const hi = Math.min(length, Math.max(project(c), project(d)));
    return hi - lo > tolerance;
  };

  for (let i = 0; i < room.points.length; i++) {
    const a = room.points[i], b = room.points[(i + 1) % room.points.length];
    const isDoorWall = rooms.some(owner => (owner.doors ?? []).some(door => {
      const p = owner.points[door.wall];
      const q = owner.points[(door.wall + 1) % owner.points.length];
      return !!p && !!q && overlapsOnSameLine(a, b, p, q);
    }));
    if (isDoorWall) values[i] = 0;
  }
  return values;
}
