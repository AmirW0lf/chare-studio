"use strict";
const paperPlan = (() => {
  function threshold(gray) {
    const hist = new Uint32Array(256);
    let total = 0;
    for (const value of gray) { hist[value]++; total += value; }
    let count = 0, sum = 0, best = -1, cutoff = 120;
    for (let t = 0; t < 255; t++) {
      count += hist[t]; sum += t * hist[t];
      if (!count || count === gray.length) continue;
      const separation = sum / count - (total - sum) / (gray.length - count);
      const score = count * (gray.length - count) * separation ** 2;
      if (score > best) { best = score; cutoff = t; }
    }
    return Math.max(35, Math.min(190, cutoff + 12));
  }

  function readLines(gray, w, h, geometry={}) {
    const cutoff = threshold(gray);
    const ink = [];
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      if (gray[y * w + x] <= cutoff) ink.push([x - w / 2, y - h / 2]);
    }
    if (ink.length < 35 || ink.length > w * h * .42) return [];
    const extent = Math.ceil(Math.hypot(w,h));
    const mid = Math.floor(extent/2);
    Object.assign(geometry,{mid,angle:0});
    let bestAngle = 0, bestScore = -Infinity;
    const stride = Math.max(1, Math.ceil(ink.length / 26000));
    for (let step = -24; step <= 24; step++) {
      const angle = step * Math.PI / 360;
      const c = Math.cos(angle), s = Math.sin(angle);
      const rows = new Uint32Array(extent), cols = new Uint32Array(extent);
      for (let i = 0; i < ink.length; i += stride) {
        const [x,y] = ink[i];
        cols[Math.round(x*c+y*s)+mid]++;
        rows[Math.round(-x*s+y*c)+mid]++;
      }
      const score = rows.reduce((a,v)=>a+v*v,0) + cols.reduce((a,v)=>a+v*v,0);
      if (score > bestScore) { bestAngle = angle; bestScore = score; }
    }
    geometry.angle=bestAngle;
    const raster = new Uint8Array(extent * extent);
    const c = Math.cos(bestAngle), s = Math.sin(bestAngle);
    for (const [x,y] of ink) {
      raster[(Math.round(-x*s+y*c)+mid)*extent+Math.round(x*c+y*s)+mid] = 1;
    }
    const minimum = Math.max(18, Math.round(Math.min(w,h)*.11));
    const gap = Math.max(4, Math.round(Math.min(w,h)*.019));
    const tolerance = Math.max(5, Math.round(Math.min(w,h)*.015));
    function trace(horizontal) {
      const candidates=[];
      for (let fixed=0; fixed<extent; fixed++) {
        let start=-1, end=-1, marks=0;
        const close=()=>{
          if (end-start>=minimum && marks/(end-start+1)>.60) {
            candidates.push({horizontal,fixed,lo:start,hi:end});
          }
          start=end=-1; marks=0;
        };
        for (let at=0;at<extent;at++) {
          if(!raster[horizontal?fixed*extent+at:at*extent+fixed]) continue;
          if(end>=0 && at-end>gap) close();
          if(start<0) start=at;
          end=at; marks++;
        }
        close();
      }
      const clusters=[];
      for(const line of candidates) {
        const cluster=clusters.find(g=>line.fixed-g.last<=tolerance && line.fixed-g.first<=tolerance*2 &&
          Math.min(line.hi,g.hi)-Math.max(line.lo,g.lo)>=minimum*.35);
        if(!cluster) {
          clusters.push({...line,first:line.fixed,last:line.fixed,values:[line.fixed]});
        } else {
          cluster.last=line.fixed;
          cluster.values.push(line.fixed);
          cluster.lo=Math.min(cluster.lo,line.lo);
          cluster.hi=Math.max(cluster.hi,line.hi);
        }
      }
      return clusters.map(g=>({horizontal,fixed:Math.round(g.values.reduce((a,v)=>a+v,0)/g.values.length),lo:g.lo,hi:g.hi}));
    }
    const horizontal=trace(true), vertical=trace(false);
    const join=Math.max(8,Math.round(Math.min(w,h)*.032));
    function snapEnds(line, others) {
      function endpoint(at) {
        const nearest=others.filter(o=>o.lo-join<=line.fixed && o.hi+join>=line.fixed && Math.abs(o.fixed-at)<=join)
          .sort((a,b)=>Math.abs(a.fixed-at)-Math.abs(b.fixed-at))[0];
        return nearest?.fixed ?? at;
      }
      return {...line,lo:endpoint(line.lo),hi:endpoint(line.hi)};
    }
    return [...horizontal.map(l=>snapEnds(l,vertical)),...vertical.map(l=>snapEnds(l,horizontal))]
      .filter(l=>l.hi-l.lo>=minimum*.70)
      .sort((a,b)=>(b.hi-b.lo)-(a.hi-a.lo)).slice(0,80);
  }

  function roomsFromLines(lines) {
    const xs=[...new Set(lines.flatMap(l=>l.horizontal?[l.lo,l.hi]:[l.fixed]))].sort((a,b)=>a-b);
    const zs=[...new Set(lines.flatMap(l=>l.horizontal?[l.fixed]:[l.lo,l.hi]))].sort((a,b)=>a-b);
    if(xs.length<2 || zs.length<2) return [];
    xs.unshift(xs[0]-1); xs.push(xs.at(-1)+1);
    zs.unshift(zs[0]-1); zs.push(zs.at(-1)+1);
    const cols=xs.length-1, rows=zs.length-1;
    const visited=new Uint8Array(cols*rows);
    const blocked=(horizontal,fixed,mid)=>lines.some(l=>l.horizontal===horizontal && l.fixed===fixed && mid>=l.lo && mid<=l.hi);
    function visit(seed) {
      const queue=[seed];visited[seed]=1;
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity,area=0;
      for(let i=0;i<queue.length;i++) {
        const cell=queue[i], x=cell%cols,z=Math.floor(cell/cols);
        left=Math.min(left,xs[x]);right=Math.max(right,xs[x+1]);top=Math.min(top,zs[z]);bottom=Math.max(bottom,zs[z+1]);
        area+=(xs[x+1]-xs[x])*(zs[z+1]-zs[z]);
        const mx=(xs[x]+xs[x+1])/2,mz=(zs[z]+zs[z+1])/2;
        for(const [nx,nz,horizontal,fixed,mid] of [[x-1,z,false,xs[x],mz],[x+1,z,false,xs[x+1],mz],
          [x,z-1,true,zs[z],mx],[x,z+1,true,zs[z+1],mx]]) {
          const index=nz*cols+nx;
          if(nx<0 || nx>=cols || nz<0 || nz>=rows || visited[index] || blocked(horizontal,fixed,mid)) continue;
          visited[index]=1;queue.push(index);
        }
      }
      const width=right-left,depth=bottom-top;
      return area===width*depth?{left,top,width,depth}:null;
    }
    visit(0);
    const found=[];
    for(let i=0;i<visited.length;i++) if(!visited[i]) {
      const room=visit(i);
      if(room && room.width>8 && room.depth>8) found.push(room);
    }
    return found;
  }

  async function scan(file) {
    const bitmap=await createImageBitmap(file);
    try {
      const scale=Math.min(1,640/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const ctx=canvas.getContext("2d",{willReadFrequently:true});
      ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      const gray=Uint8Array.from({length:rgba.length/4},(_,i)=>.299*rgba[i*4]+.587*rgba[i*4+1]+.114*rgba[i*4+2]);
      const geometry={mid:Math.floor(Math.hypot(canvas.width,canvas.height)/2),angle:0};
      const lines=readLines(gray,canvas.width,canvas.height,geometry);
      return {lines,photo:canvas,...geometry};
    } finally {bitmap.close();}
  }
  return {scan,readLines,roomsFromLines};
})();
