export type StablePoint = { x: number; y: number };
export type StableRoom = { id: string; points: StablePoint[] };
export type StableBoard = { type: "A" | "B"; pts: StablePoint[]; roomId?: string };
const round = (n: number) => Math.round(n * 10) / 10;
const hash = (value: string) => { let h = 2166136261; for (let i=0;i<value.length;i++){ h ^= value.charCodeAt(i); h = Math.imul(h,16777619); } return (h>>>0).toString(36); };
/** Stable across sorting and renumbering; tied to physical board position and type. */
export function stableBoardKey(board: StableBoard): string {
  const vertices = board.pts.map(p => `${round(p.x)},${round(p.y)}`).sort();
  return `${board.type}-${board.roomId ?? "room"}-${hash(vertices.join("|"))}`;
}
/** Geometry changes invalidate old progress instead of silently assigning it to another piece. */
export function layoutFingerprint(input: { rooms: StableRoom[]; length: number; width: number; angle: number; origin: StablePoint }): string {
  const rooms = input.rooms.map(room => ({ id: room.id, points: room.points.map(p => [round(p.x),round(p.y)]) })).sort((a,b)=>a.id.localeCompare(b.id));
  return hash(JSON.stringify({ rooms, length:round(input.length), width:round(input.width), angle:round(input.angle), origin:[round(input.origin.x),round(input.origin.y)] }));
}
const esc = (v: unknown) => String(v ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/\x27/g,"&apos;");
export type Sheet = { name: string; rows: unknown[][] };
/** Excel-readable SpreadsheetML workbook, no third-party dependency. */
export function spreadsheetXml(sheets: Sheet[]): string {
  const worksheets = sheets.map(sheet => {
    const rows = sheet.rows.map(row => `<Row>${row.map(cell => `<Cell><Data ss:Type="${typeof cell === "number" && Number.isFinite(cell) ? "Number" : "String"}">${esc(cell)}</Data></Cell>`).join("")}</Row>`).join("");
    return `<Worksheet ss:Name="${esc(sheet.name.slice(0,31))}"><Table>${rows}</Table></Worksheet>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${worksheets}</Workbook>`;
}