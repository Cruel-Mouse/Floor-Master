/**
 * Convex polygon nesting engine.
 *
 * The free-space representation is a set of non-overlapping convex cells.
 * Each placed polygon is subtracted from those cells by a half-plane split,
 * so later parts can use irregular polygonal remnants (not just rectangles).
 * Inputs are convex simple polygons; callers should decompose concave parts.
 */
const EPS = 1e-7;
const area = p => Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a.x*b.y-b.x*a.y},0))/2;
const signed = p => p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a.x*b.y-b.x*a.y},0)/2;
const cross = (a,b,p)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
const clean = p => p.filter((v,i)=>Math.hypot(v.x-p[(i+p.length-1)%p.length].x,v.y-p[(i+p.length-1)%p.length].y)>EPS);
function clipHalfPlane(poly,a,b,keepInside){
  const out=[]; if(!poly.length)return out;
  const orient=signed([a,b,{x:b.x-(b.y-a.y),y:b.y+(b.x-a.x)}])>=0?1:-1;
  const value=p=>cross(a,b,p)*orient;
  let prev=poly[poly.length-1],pv=value(prev),pin=keepInside?pv>=-EPS:pv<=EPS;
  for(const cur of poly){const cv=value(cur),cin=keepInside?cv>=-EPS:cv<=EPS;
    if(cin!==pin){const t=pv/(pv-cv);out.push({x:prev.x+(cur.x-prev.x)*t,y:prev.y+(cur.y-prev.y)*t});}
    if(cin)out.push(cur);prev=cur;pv=cv;pin=cin;
  }
  return clean(out);
}
function normalize(poly){const p=clean(poly);return signed(p)<0?p.reverse():p;}
function convex(poly){
  if(poly.length<3||area(poly)<EPS)return false;
  const p=normalize(poly);let sign=0;
  for(let i=0;i<p.length;i++){const c=cross(p[i],p[(i+1)%p.length],p[(i+2)%p.length]);if(Math.abs(c)<EPS)continue;const s=Math.sign(c);if(sign&&s!==sign)return false;sign=s;}
  return !!sign;
}
function containsConvex(container,poly){
  const c=normalize(container),p=normalize(poly);
  return p.every(v=>c.every((a,i)=>cross(a,c[(i+1)%c.length],v)>=-EPS));
}
function offsetConvex(poly,distance){
  if(Math.abs(distance)<=EPS)return normalize(poly);
  const p=normalize(poly),lines=[];
  for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(len<EPS)continue;
    // For CCW polygons, the outward normal is the right-hand normal.
    const nx=dy/len,ny=-dx/len;lines.push({a:{x:a.x+nx*distance,y:a.y+ny*distance},dx,dy});
  }
  const out=[];
  for(let i=0;i<lines.length;i++){const prev=lines[(i+lines.length-1)%lines.length],cur=lines[i],den=prev.dx*cur.dy-prev.dy*cur.dx;
    if(Math.abs(den)<EPS)return [];
    const qx=cur.a.x-prev.a.x,qy=cur.a.y-prev.a.y,t=(qx*cur.dy-qy*cur.dx)/den;
    out.push({x:prev.a.x+t*prev.dx,y:prev.a.y+t*prev.dy});
  }
  return out.length>=3&&convex(out)?normalize(out):[];
}
function subtractConvex(cell,cutter){
  let remaining=normalize(cell);const outside=[];
  const cut=normalize(cutter);
  for(let i=0;i<cut.length&&remaining.length>=3;i++){
    const a=cut[i],b=cut[(i+1)%cut.length];
    const part=clipHalfPlane(remaining,a,b,false);
    if(part.length>=3&&area(part)>EPS)outside.push(normalize(part));
    remaining=clipHalfPlane(remaining,a,b,true);
  }
  return outside;
}
function rotate(poly,angle){const c=Math.cos(angle),s=Math.sin(angle);return poly.map(p=>({x:p.x*c-p.y*s,y:p.x*s+p.y*c}));}
function translate(poly,dx,dy){return poly.map(p=>({x:p.x+dx,y:p.y+dy}));}
function candidatePlacements(cell,part){
  const candidates=[],seen=new Set(),c=normalize(cell);
  for(const angle of [0,Math.PI]){
    const rotated=rotate(part,angle);
    for(const a of c)for(const b of rotated){
      const dx=a.x-b.x,dy=a.y-b.y,key=[angle,Math.round(dx*1e5),Math.round(dy*1e5)].join(':');
      if(seen.has(key))continue;seen.add(key);
      const placed=translate(rotated,dx,dy);
      if(containsConvex(c,placed))candidates.push({angle,x:dx,y:dy,points:placed});
    }
  }
  return candidates;
}
/**
 * Packs convex polygon parts into stock planks and then reuses every convex
 * polygonal free-space cell. Rotation is restricted to 0/180 degrees to keep
 * the plank's longitudinal grain/tongue orientation consistent.
 */
export function nestConvexPolygons({parts,stockWidth,stockHeight,kerf=0,minimumRemnantArea=0}){
  if(!Array.isArray(parts)||stockWidth<=0||stockHeight<=0||kerf<0)throw new Error('Некорректные параметры полигонального раскроя');
  const valid=parts.map((part,index)=>({...part,index,points:normalize(part.points??[])}));
  for(const p of valid)if(!convex(p.points))throw new Error('Деталь '+(p.id??p.index)+' должна быть выпуклым полигоном');
  const queue=[...valid].sort((a,b)=>area(b.points)-area(a.points)||String(a.id).localeCompare(String(b.id)));
  const stocks=[],assignments=[],remnants=[];let stockId=0;
  const stockPoly=[{x:0,y:0},{x:stockWidth,y:0},{x:stockWidth,y:stockHeight},{x:0,y:stockHeight}];
  const safeStockPoly=kerf>0?offsetConvex(stockPoly,-kerf/2):stockPoly;
  const freeByType=new Map();
  for(const part of queue){
    const type=part.type??'A';let placed=null,selectedCell=-1,selectedFree=null;
    const free=freeByType.get(type)??[];
    const tryCells=(cells,fromRemnant)=>{
      for(let ci=0;ci<cells.length;ci++)for(const candidate of candidatePlacements(cells[ci].poly,part.points)){
        const occupied=candidate.points;
        if(!containsConvex(cells[ci].poly,occupied))continue;
        const bounds=occupied.reduce((v,p)=>({minX:Math.min(v.minX,p.x),minY:Math.min(v.minY,p.y),maxX:Math.max(v.maxX,p.x),maxY:Math.max(v.maxY,p.y)}),{minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity});
        const score=bounds.minY*1e6+bounds.minX*1e3-area(cells[ci].poly)*1e-6;
        if(!placed||score<placed.score)placed={...candidate,occupied,score,fromRemnant,stockId:cells[ci].stockId};
        if(placed&&placed.stockId===cells[ci].stockId)selectedCell=ci;
      }
    };
    tryCells(free,true);
    if(!placed){
      const id=++stockId;stocks.push({id,type,width:stockWidth,height:stockHeight,partIds:[]});
      const cells=[{stockId:id,poly:safeStockPoly}];tryCells(cells,false);
      if(!placed)throw new Error('Деталь '+(part.id??part.index)+' не помещается в исходную заготовку');
      selectedCell=-1;
    }
    const stock=stocks.find(s=>s.id===placed.stockId);if(!stock)throw new Error('Потеряна исходная заготовка');
    stock.partIds.push(part.id??part.index);
    const assignment={partId:part.id??part.index,type,stockId:placed.stockId,fromRemnant:placed.fromRemnant,rotation:placed.angle*180/Math.PI,x:placed.x,y:placed.y,points:placed.points,area:area(part.points)};
    assignments.push(assignment);
    let cells=freeByType.get(type)??[];
    if(!placed.fromRemnant)cells=[...cells,{stockId:placed.stockId,poly:safeStockPoly}];
    const next=[];
    for(const cell of cells){
      if(cell.stockId!==placed.stockId){next.push(cell);continue;}
      next.push(...subtractConvex(cell.poly,placed.occupied).map(poly=>({stockId:cell.stockId,poly})));
    }
    freeByType.set(type,next);
  }
  for(const [type,cells] of freeByType)for(const cell of cells){const a=area(cell.poly);if(a+EPS<minimumRemnantArea)continue;remnants.push({id:remnants.length+1,stockId:cell.stockId,type,points:cell.poly,area:a});}
  const stockArea=stocks.length*stockWidth*stockHeight,usedArea=assignments.reduce((s,a)=>s+a.area,0);
  return validateNestingResult({stocks,assignments,remnants,stockArea,usedArea,reusableArea:remnants.reduce((s,r)=>s+r.area,0),scrapArea:Math.max(0,stockArea-usedArea-remnants.reduce((s,r)=>s+r.area,0))});
}


/**
 * Rigid multipolygon nesting. A logical floor piece may be represented by
 * several non-overlapping convex contours (for example triangles produced
 * by clipping a concave room). All contours receive one common translation
 * and rotation and are assigned to one stock; none can be split between
 * stocks. Placement is conservative: all contours must fit in one free cell.
 */
export function nestConvexPolygonGroups({parts,stockWidth,stockHeight,kerf=0,minimumRemnantArea=0}){
  if(!Array.isArray(parts)||stockWidth<=0||stockHeight<=0||kerf<0)throw new Error('Некорректные параметры полигонального раскроя');
  const valid=parts.map((part,index)=>({...part,index,contours:(part.contours??[]).map(normalize)}));
  for(const p of valid)if(!p.contours.length||p.contours.some(poly=>!convex(poly)))throw new Error('Контуры детали '+(p.id??p.index)+' должны быть выпуклыми полигонами');
  const groupArea=p=>p.contours.reduce((s,poly)=>s+area(poly),0);
  const queue=[...valid].sort((a,b)=>groupArea(b)-groupArea(a)||String(a.id).localeCompare(String(b.id)));
  const stocks=[],assignments=[],remnants=[];let stockId=0;
  const stockPoly=[{x:0,y:0},{x:stockWidth,y:0},{x:stockWidth,y:stockHeight},{x:0,y:stockHeight}];
  const safeStockPoly=kerf>0?offsetConvex(stockPoly,-kerf/2):stockPoly;
  const freeByType=new Map();
  for(const part of queue){
    const type=part.type??'A',free=freeByType.get(type)??[];
    let placed=null;
    const search=(cells,fromRemnant)=>{
      for(const cell of cells){
        for(const angle of [0,Math.PI]){
          const rotated=part.contours.map(poly=>rotate(poly,angle));
          const anchors=rotated[0];
          for(const a of cell.poly)for(const b of anchors){
            const dx=a.x-b.x,dy=a.y-b.y;
            const contours=rotated.map(poly=>translate(poly,dx,dy));
            const occupied=contours;
            if(occupied.some(poly=>!containsConvex(cell.poly,poly)))continue;
            // Components may not overlap each other (touching edges is allowed).
            let overlap=false;
            for(let i=0;i<occupied.length;i++)for(let j=i+1;j<occupied.length;j++){
              if(polygonOverlapArea(occupied[i],occupied[j])>1e-5)overlap=true;
            }
            if(overlap)continue;
            const minY=Math.min(...occupied.flat().map(p=>p.y)),minX=Math.min(...occupied.flat().map(p=>p.x));
            const score=minY*1e6+minX*1e3-area(cell.poly)*1e-6;
            if(!placed||score<placed.score)placed={angle,x:dx,y:dy,contours,occupied,score,fromRemnant,stockId:cell.stockId};
          }
        }
      }
    };
    search(free,true);
    if(!placed){
      const id=++stockId;stocks.push({id,type,width:stockWidth,height:stockHeight,partIds:[]});
      search([{stockId:id,poly:safeStockPoly}],false);
      if(!placed)throw new Error('Деталь '+(part.id??part.index)+' не помещается целиком в исходную заготовку');
    }
    const stock=stocks.find(s=>s.id===placed.stockId);if(!stock)throw new Error('Потеряна исходная заготовка');
    stock.partIds.push(part.id??part.index);
    assignments.push({partId:part.id??part.index,type,stockId:placed.stockId,fromRemnant:placed.fromRemnant,rotation:placed.angle*180/Math.PI,x:placed.x,y:placed.y,contours:placed.contours,area:groupArea(part)});
    let cells=freeByType.get(type)??[];
    if(!placed.fromRemnant)cells=[...cells,{stockId:placed.stockId,poly:safeStockPoly}];
    let active=cells;
    for(const cutter of placed.occupied){
      const next=[];
      for(const cell of active){
        if(cell.stockId!==placed.stockId){next.push(cell);continue;}
        next.push(...subtractConvex(cell.poly,cutter).map(poly=>({stockId:cell.stockId,poly})));
      }
      active=next;
    }
    if(kerf>0)active=active.map(cell=>({stockId:cell.stockId,poly:offsetConvex(cell.poly,-kerf/2)})).filter(cell=>cell.poly.length>=3&&area(cell.poly)>EPS);
    freeByType.set(type,active);
  }
  for(const [type,cells] of freeByType)for(const cell of cells){const a=area(cell.poly);if(a+EPS>=minimumRemnantArea)remnants.push({id:remnants.length+1,stockId:cell.stockId,type,points:cell.poly,area:a});}
  const stockArea=stocks.length*stockWidth*stockHeight,usedArea=assignments.reduce((s,a)=>s+a.area,0);
  return validateNestingResult({stocks,assignments,remnants,stockArea,usedArea,reusableArea:remnants.reduce((s,r)=>s+r.area,0),scrapArea:Math.max(0,stockArea-usedArea-remnants.reduce((s,r)=>s+r.area,0))});
}
function validateNestingResult(result){
 const assigned=new Set();
 const geometry=[];
 for(const item of result.assignments){
  if(assigned.has(item.partId))throw new Error('Деталь '+item.partId+' назначена более одного раза');
  assigned.add(item.partId);
  const contours=item.contours??[item.points];
  for(const poly of contours){
   if(!poly||poly.length<3||poly.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))throw new Error('Некорректный контур детали '+item.partId);
   if(poly.some(p=>p.x<-EPS||p.y<-EPS||p.x>result.stocks.find(s=>s.id===item.stockId)?.width+EPS||p.y>result.stocks.find(s=>s.id===item.stockId)?.height+EPS))throw new Error('Деталь '+item.partId+' выходит за границы заготовки');
   geometry.push({stockId:item.stockId,partId:item.partId,poly});
  }
 }
 for(let i=0;i<geometry.length;i++)for(let j=i+1;j<geometry.length;j++){
  const a=geometry[i],b=geometry[j];if(a.stockId===b.stockId&&a.partId!==b.partId&&polygonOverlapArea(a.poly,b.poly)>1e-5)throw new Error('Детали '+a.partId+' и '+b.partId+' пересекаются на заготовке '+a.stockId);
 }
 const remnantIds=new Set();
 for(const remnant of result.remnants){
  if(remnantIds.has(remnant.id))throw new Error('Повторный ID остатка '+remnant.id);remnantIds.add(remnant.id);
  if(!result.stocks.some(s=>s.id===remnant.stockId&&s.type===remnant.type))throw new Error('Остаток привязан к неверной заготовке');
  for(const item of geometry)if(item.stockId===remnant.stockId&&polygonOverlapArea(item.poly,remnant.points)>1e-5)throw new Error('Остаток '+remnant.id+' повторно использует площадь детали '+item.partId);
 }
 for(let i=0;i<result.remnants.length;i++)for(let j=i+1;j<result.remnants.length;j++){
  const a=result.remnants[i],b=result.remnants[j];if(a.stockId===b.stockId&&polygonOverlapArea(a.points,b.points)>1e-5)throw new Error('Остатки '+a.id+' и '+b.id+' используют одну площадь дважды');
 }
 return result;
}
function polygonOverlapArea(a,b){
  // Convex intersection via repeated half-plane clipping.
  let clipped=normalize(a),clip=normalize(b);
  for(let i=0;i<clip.length&&clipped.length>=3;i++)clipped=clipHalfPlane(clipped,clip[i],clip[(i+1)%clip.length],true);
  return clipped.length>=3?area(clipped):0;
}
