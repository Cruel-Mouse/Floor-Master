export type DoorwayPoint = { x: number; y: number };
export type DoorwayRoom = {
  id: string;
  points: DoorwayPoint[];
  wallThicknesses?: number[];
  doors?: { wall: number; offset: number; width: number }[];
};
export function doorwayBridgePolygons(rooms: DoorwayRoom[]): DoorwayPoint[][];

export function polygonRectangleIntersectionArea(
  polygon: DoorwayPoint[],
  rectangle: DoorwayPoint[]
): number;
export function doorwayBridgeArea(
  rooms: DoorwayRoom[],
  rectangle: DoorwayPoint[]
): number;

export function polygonUnionRectangleIntersectionArea(
  polygons: DoorwayPoint[][],
  rectangle: DoorwayPoint[]
): number;

export function validateDoorwayGeometry(
  rooms: DoorwayRoom[]
): string[];
