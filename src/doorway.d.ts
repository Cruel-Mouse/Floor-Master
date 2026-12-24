export type DoorwayPoint = { x: number; y: number };
export type DoorwayRoom = {
  id: string;
  points: DoorwayPoint[];
  doors?: { wall: number; offset: number; width: number }[];
};
export function doorwayBridgePolygons(rooms: DoorwayRoom[]): DoorwayPoint[][];

export declare function doorWallInsets(rooms: any[], room: any, tolerance?: number): number[];
