export type NestingPoint = { x:number; y:number };
export type NestingPart = { id:string|number; type?:'A'|'B'; points:NestingPoint[] };
export type PolygonNestingResult = {
 stocks:{id:number;type:string;width:number;height:number;partIds:(string|number)[]}[];
 assignments:{partId:string|number;type:string;stockId:number;fromRemnant:boolean;rotation:number;x:number;y:number;points:NestingPoint[];area:number}[];
 remnants:{id:number;stockId:number;type:string;points:NestingPoint[];area:number}[];
 stockArea:number;usedArea:number;reusableArea:number;scrapArea:number;
};
export function nestConvexPolygons(input:{parts:NestingPart[];stockWidth:number;stockHeight:number;kerf?:number;minimumRemnantArea?:number}):PolygonNestingResult;

export type PolygonGroupPart = { id:string|number; type?:'A'|'B'; contours:NestingPoint[][] };
export function nestConvexPolygonGroups(input:{parts:PolygonGroupPart[];stockWidth:number;stockHeight:number;kerf?:number;minimumRemnantArea?:number}):PolygonNestingResult & {
 assignments:{partId:string|number;type:string;stockId:number;fromRemnant:boolean;rotation:number;x:number;y:number;contours:NestingPoint[][];area:number}[];
 remnants:{id:number;stockId:number;type:string;points:NestingPoint[];area:number}[];
};
