"use strict";
/* =====================================================
   چاره — استودیو چیدمان
   پلان دوبعدی (canvas)، صحنهٔ سه‌بعدی (Babylon.js)،
   ابزارهای ساخت دیوار/اتاق/بازشو و وارد کردن عکس پلان
   ===================================================== */
const el = id => document.getElementById(id);
const status = message => { el("status").textContent = message; };
/* یکسان‌سازی متن فارسی برای جست‌وجو (ی/ک عربی و نیم‌فاصله) */
const normalizeText = text => text.replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/‌/g, " ").trim();
function start() {
  const B = window.BABYLON;
  const has3D = Boolean(B && B.Engine.isSupported());
  let redraw = () => {};
  const catalog = homeCatalog;
  const storageKey = "room-design-studio-v1";
  const defaults = {width:6,depth:5,items:[
    {id:1,kind:"sofa",x:0,z:1.4,angle:0},
    {id:2,kind:"rug",x:0,z:0,angle:0},
    {id:3,kind:"table",x:0,z:0,angle:0}
  ]};
  const roomTemplate = (id, data) => ({
    id, name: id === 1 ? "نشیمن" : "اتاق " + id,
    width: 4, depth: 4, items: [], door: false, window: false, doorPosition: 50, windowPosition: 50, ...data
  });
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  const rooms = saved?.rooms?.length ? saved.rooms.map(room=>roomTemplate(room.id,room)) : [roomTemplate(1, saved || defaults)];
  let state = rooms.find(room => room.id === saved?.activeRoom) || rooms[0];
  let nextRoom = Math.max(...rooms.map(room => room.id)) + 1;
  let nextId = Math.max(0, ...rooms.flatMap(room => room.items.map(item => item.id))) + 1;
  let drawScene = () => {};
  let display3D = () => {};
  let mode = "plan";
  let showRoofs = false;
  const walls = saved?.walls ?? [];
  const openings = saved?.openings ?? [];
  const historyStack = [];
  let buildTool = "select";
  let planZoom = 1;
  let startPoint, endPoint, selectedOpening;
  const wallFinish=saved?.wallFinish ?? "plaster";
  const surfaceOptions={
    wall:{plaster:"گچ روشن",sage:"گچ سبز مریم‌گلی",sand:"گچ ماسه‌ای",clay:"گچ آجری‌رنگ",
      plasterCream:"گچ کرم",plasterGray:"گچ خاکستری دودی",plasterBlush:"گچ صورتی‌پودری",
      plasterMist:"گچ آبی مه‌آلود",plasterOlive:"گچ زیتونی روشن",
      stuccoWhite:"استاکوی ونیزی",plasteredWall:"گچ دستی صاف",
      plasterYellow:"گچ کهنهٔ خرمایی",plasterRed:"گچ کهنهٔ آجری",plasterBlue:"گچ کهنهٔ آبی",
      wallpaperStripes:"کاغذ دیواری راه‌راه",wallpaperBotanic:"کاغذ دیواری گل‌دار",
      subwayTile:"کاشی مترویی",marble:"سنگ مرمر"},
    floor:{default:"پیش‌فرض",oak:"چوب بلوط",walnut:"چوب گردو",stone:"سنگ روشن",tile:"سرامیک",
      parquet:"پارکت لمینت",herringbone:"پارکت آجری ماهی",patternTile:"سرامیک طرح‌دار",concrete:"بتن اکسپوز"},
    textile:{default:"پارچهٔ اصلی",linen:"کتانی روشن",olive:"بافت زیتونی",velvet:"مخمل آبی",rust:"پارچهٔ آجری"},
    object:{default:"متریال اصلی",natural:"رنگ چوب طبیعی",dark:"گردویی تیره",chalk:"روشن مات"},
    rug:{default:"طرح اصلی",rug:"ترنج سرمه‌ای",modernRug:"هندسی روشن",oliveRug:"گلیم زیتونی",wineRug:"ترنج عنابی"}
  };
  const finishes={
    linen:["#eee4d5","#dfd1bd",.93],olive:["#788565","#738164",.88],
    velvet:["#536f83","#52728b",.65],rust:["#b77860","#a9634c",.86],
    natural:["#bd9874","#a67b50",.76],dark:["#74513d","#60412e",.8],chalk:["#e6ded0","#d7cec0",.92]
  };
  const planColors={bed:"#ece2cd",kidsBed:"#ece2cd",wardrobe:"#a67b50",lamp:"#d9c07a",
    tvStand:"#7a5c40",tv:"#3a3f45",diningTable:"#a67b50",diningChair:"#b98d5f",
    kitchenUnit:"#e4ddcb",vanity:"#c9b18a",toilet:"#f4f5f2",bathtub:"#f4f5f2"};
  const planDarkText=new Set(["bed","kidsBed","lamp","kitchenUnit","toilet","bathtub","diningChair"]);
  const group=new Set();
  let marquee, projectSceneItems=()=>[];
  let selection=null, wallDrag=null, lastWallDelta=0, objectTravel=0;
  const near=(a,b)=>Math.abs(a-b)<.001;
  const floorKey=floor=>[floor.x,floor.z,floor.width,floor.depth].map(value=>value.toFixed(3)).join(",");
  const floorFinishes=saved?.floorFinishes ?? {};
  function wallSegments() {
    const list=walls.map(wall=>({wall,a:wall.a,b:wall.b}));
    for(const room of rooms) {
      const l=room.x-room.width/2,r=room.x+room.width/2,t=room.z-room.depth/2,b=room.z+room.depth/2;
      list.push({room,side:"north",a:{x:l,z:t},b:{x:r,z:t}},{room,side:"south",a:{x:l,z:b},b:{x:r,z:b}},
        {room,side:"west",a:{x:l,z:t},b:{x:l,z:b}},{room,side:"east",a:{x:r,z:t},b:{x:r,z:b}});
    }
    return list.map(segment=>{
      const {a,b}=segment,horizontal=near(a.z,b.z);
      const start=horizontal?a.x:a.z,end=horizontal?b.x:b.z;
      return {...segment,horizontal,fixed:horizontal?a.z:a.x,lo:Math.min(start,end),hi:Math.max(start,end)};
    });
  }
  function ownerFor(edge,at) {
    return wallSegments().find(s=>s.horizontal===edge.horizontal && near(s.fixed,edge.fixed) && at>=s.lo-.001 && at<=s.hi+.001);
  }
  function wallSelection() {
    return selection?.type==="wall" && wallSegments().find(s=>selection.wall?s.wall===selection.wall:
      s.room===selection.room && s.side===selection.side);
  }
  function wallMaterialKey(segment) {
    return segment?.wall?.finish ?? segment?.room?.wallFinishes?.[segment.side] ?? wallFinish;
  }
  function pairedWalls(segment) {
    return wallSegments().filter(s=>s.horizontal===segment.horizontal && near(s.fixed,segment.fixed) &&
      s.hi>segment.lo+.001 && s.lo<segment.hi-.001);
  }
  const isOpeningTool=()=>buildTool==="door" || buildTool==="window";
  let setCamera = () => {};
  let setFly = () => {};
  let renderShot = () => {};
  let lightAngle = saved?.lightAngle ?? 45;
  let lightTone = saved?.lightTone ?? "day";
  let lightLevel = saved?.lightLevel ?? 80;
  let setLight = () => {};
  function worldRooms() {
    let left = 0;
    return rooms.map(room => {
      const x = room.x ?? left + room.width / 2;
      const z = room.z ?? room.depth / 2;
      left = Math.max(left,x + room.width / 2);
      return {room,x,z};
    });
  }
  for (const {room,x,z} of worldRooms()) {room.x=x;room.z=z;}
  function layout() {
    const positioned=worldRooms();
    const points=positioned.flatMap(({room,x,z})=>[
      {x:x-room.width/2,z:z-room.depth/2},{x:x+room.width/2,z:z+room.depth/2}
    ]).concat(walls.flatMap(wall=>[wall.a,wall.b]));
    const left=Math.min(...points.map(p=>p.x)), right=Math.max(...points.map(p=>p.x));
    const top=Math.min(...points.map(p=>p.z)), bottom=Math.max(...points.map(p=>p.z));
    const cx=(left+right)/2, cz=(top+bottom)/2;
    return {width:right-left,depth:bottom-top,cx,cz,placed:positioned.map(({room,x,z})=>
      ({room,x:x-cx,z:z-cz}))};
  }
  function edges() {
    const segments = wallSegments().map(({a,b})=>[a,b]);
    const lines = new Map();
    for(const [a,b] of segments) {
      const horizontal=Math.abs(a.z-b.z)<.001;
      const fixed=horizontal?a.z:a.x;
      const first=horizontal?a.x:a.z, last=horizontal?b.x:b.z;
      const key=(horizontal?"h":"v")+fixed.toFixed(3);
      if(!lines.has(key)) lines.set(key,{horizontal,fixed,ranges:[]});
      lines.get(key).ranges.push([Math.min(first,last),Math.max(first,last)]);
    }
    return [...lines.values()].flatMap(({horizontal,fixed,ranges})=>{
      const merged=[];
      for(const [lo,hi] of ranges.sort((a,b)=>a[0]-b[0])) {
        const prev=merged.at(-1);
        if(prev && lo<=prev[1]+.001) prev[1]=Math.max(hi,prev[1]);
        else merged.push([lo,hi]);
      }
      return merged.map(([lo,hi])=>({horizontal,fixed,lo,hi}));
    });
  }
  let floorCache={key:null,cells:[]};
  function automaticFloors() {
    if(!walls.length) return [];
    const boundaries=edges();
    const existing=worldRooms();
    const key=JSON.stringify([boundaries,existing.map(({room,x,z})=>[x,z,room.width,room.depth])]);
    if(key===floorCache.key) return floorCache.cells;
    const coordinates=horizontal=>[...new Set(boundaries.flatMap(edge=>
      edge.horizontal===horizontal?[edge.lo,edge.hi]:[edge.fixed]))].sort((a,b)=>a-b);
    const xs=coordinates(true),zs=coordinates(false);
    xs.unshift(xs[0]-1); xs.push(xs.at(-1)+1);
    zs.unshift(zs[0]-1); zs.push(zs.at(-1)+1);
    const rows=zs.length-1, columns=xs.length-1;
    const exterior=new Uint8Array(rows*columns);
    const queue=[0];
    exterior[0]=1;
    const blocked=(horizontal,fixed,mid)=>boundaries.some(edge=>
      edge.horizontal===horizontal && Math.abs(edge.fixed-fixed)<.001 && edge.lo<=mid && edge.hi>=mid);
    for(let cursor=0;cursor<queue.length;cursor++) {
      const cell=queue[cursor], x=cell%columns, z=Math.floor(cell/columns);
      const mx=(xs[x]+xs[x+1])/2, mz=(zs[z]+zs[z+1])/2;
      const neighbors=[
        [x-1,z,false,xs[x],mz],[x+1,z,false,xs[x+1],mz],
        [x,z-1,true,zs[z],mx],[x,z+1,true,zs[z+1],mx]
      ];
      for(const [nx,nz,horizontal,fixed,mid] of neighbors) {
        const index=nz*columns+nx;
        if(nx<0 || nz<0 || nx>=columns || nz>=rows || exterior[index] || blocked(horizontal,fixed,mid)) continue;
        exterior[index]=1;
        queue.push(index);
      }
    }
    const cells=[];
    for(let z=0;z<rows;z++) for(let x=0;x<columns;x++) {
      if(exterior[z*columns+x]) continue;
      const wx=(xs[x]+xs[x+1])/2,wz=(zs[z]+zs[z+1])/2;
      if(existing.some(({room,x,z})=>Math.abs(wx-x)<room.width/2 && Math.abs(wz-z)<room.depth/2)) continue;
      cells.push({x:wx,z:wz,width:xs[x+1]-xs[x],depth:zs[z+1]-zs[z]});
    }
    floorCache={key,cells};
    return cells;
  }
  function legacyOpenings() {
    const cuts=[];
    for(const {room,x,z} of worldRooms()) {
      if(room.door) cuts.push({horizontal:false,fixed:x-room.width/2,at:z+offset(room.depth,.9,room.doorPosition),width:.9,bottom:0,top:2.1});
      if(room.window) cuts.push({horizontal:true,fixed:z+room.depth/2,at:x+offset(room.width,1.5,room.windowPosition),width:1.5,bottom:.88,top:2.22});
    }
    return cuts;
  }
  function wallParts() {
    const cuts=[...openings,...legacyOpenings()];
    const owners=wallSegments();
    return edges().flatMap(edge=>{
      const {horizontal,fixed,lo,hi}=edge;
      const matches=cuts.filter(c=>c.horizontal===horizontal && Math.abs(c.fixed-fixed)<.001 && c.at>lo && c.at<hi);
      const seams=owners.filter(s=>s.horizontal===horizontal && near(s.fixed,fixed)).flatMap(s=>[s.lo,s.hi]).filter(at=>at>lo && at<hi);
      const points=[lo,hi,...seams,...matches.flatMap(c=>[Math.max(lo,c.at-c.width/2),Math.min(hi,c.at+c.width/2)])].sort((a,b)=>a-b);
      return points.slice(1).flatMap((end,i)=>{
        const begin=points[i];
        if(end-begin<.001) return [];
        const cut=matches.find(c=>Math.abs(c.at-(begin+end)/2)<c.width/2);
        return [{...edge,lo:begin,hi:end,cut,owner:ownerFor(edge,(begin+end)/2)}];
      });
    });
  }
  function overlaps(room,x,z,w,d) {
    return worldRooms().some(other=>other.room!==room &&
      Math.abs(other.x-x)<(other.room.width+w)/2-.0001 &&
      Math.abs(other.z-z)<(other.room.depth+d)/2-.0001);
  }
  const offset = (length,opening,position) => (length-opening)*(position/100-.5);
  function clamp(item,room=state) {
    const {width,depth}=catalog[item.kind];
    const c=Math.abs(Math.cos(item.angle)), s=Math.abs(Math.sin(item.angle));
    const xLimit=Math.max(0,(room.width-width*c-depth*s)/2);
    const zLimit=Math.max(0,(room.depth-width*s-depth*c)/2);
    item.x=Math.max(-xLimit,Math.min(xLimit,item.x));
    item.z=Math.max(-zLimit,Math.min(zLimit,item.z));
  }
  const rugImages = {};
  for (const [kind, product] of Object.entries(catalog)) {
    if (!product.textile) continue;
    const image = new Image();
    image.addEventListener("load", () => redraw());
    rugImages[kind] = image;
    image.src = product.image;
  }

  if (has3D) {
    const engine = new B.Engine(el("view"),true,{stencil:true},true);
    const scene = new B.Scene(engine);
    scene.clearColor = new B.Color4(.95,.94,.91,1);
    const camera = new B.ArcRotateCamera("camera",-Math.PI/2.7,1.04,9,new B.Vector3(0,.45,0),scene);
    camera.lowerRadiusLimit=3;
    camera.upperRadiusLimit=24;
    camera.upperBetaLimit=1.48;
    camera.lowerBetaLimit=.10;
    camera.wheelDeltaPercentage=.035;
    camera.attachControl(el("view"),true);
    const ambient = new B.HemisphericLight("ambient",new B.Vector3(0,1,0),scene);
    ambient.intensity=.92;
    const sun = new B.DirectionalLight("sun",new B.Vector3(.5,-1,.55),scene);
    ambient.groundColor = B.Color3.FromHexString("#b8a591");
    scene.ambientColor = new B.Color3(.42,.42,.42);
    const fill = new B.DirectionalLight("fill",new B.Vector3(-.6,-.7,-.5),scene);
    fill.intensity=.4;
    fill.diffuse=B.Color3.FromHexString("#e8ecf2");
    /* کیفیت تصویر: تن‌مپینگ ACES، وینیت ظریف و کنتراست سینمایی */
    const ipc=scene.imageProcessingConfiguration;
    ipc.toneMappingEnabled=true;
    ipc.toneMappingType=B.ImageProcessingConfiguration.TONEMAPPING_ACES;
    ipc.exposure=1.22;
    ipc.contrast=1.16;
    ipc.vignetteEnabled=true;
    ipc.vignetteWeight=1.35;
    ipc.vignetteColor=new B.Color4(.07,.055,.045,1);
    ipc.vignetteBlendMode=B.ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;
    setLight=()=>{
      const angle=lightAngle*Math.PI/180;
      sun.direction.set(Math.cos(angle),-1.35,Math.sin(angle));
      sun.position.set(-7*Math.cos(angle),10,-7*Math.sin(angle));
      sun.diffuse=B.Color3.FromHexString({day:"#fff0d6",warm:"#ffd1a1",cool:"#e0ecff"}[lightTone]);
      ambient.intensity=.8*lightLevel/80;
      sun.intensity=1.25*lightLevel/80;
      fill.intensity=.4*lightLevel/80;
    };
    setLight();
    /* نور محیطی (IBL): آسمان گرادیانی داخلی، بدون فایل خارجی و آفلاین‌پذیر */
    try {
      const face=(top,bottom)=>{
        const cnv=document.createElement("canvas");
        cnv.width=cnv.height=64;
        const ctx=cnv.getContext("2d");
        const grad=ctx.createLinearGradient(0,0,0,64);
        grad.addColorStop(0,top);
        grad.addColorStop(1,bottom);
        ctx.fillStyle=grad;
        ctx.fillRect(0,0,64,64);
        return cnv.toDataURL("image/png");
      };
      const sky="#cfe0ee", horizon="#f5ecdd", ground="#8d7a66";
      const env=new B.CubeTexture("",scene,null,false,[
        face(horizon,ground),face(horizon,ground),face(sky,horizon),
        face(ground,ground),face(horizon,ground),face(horizon,ground)
      ]);
      env.gammaSpace=true;
      scene.environmentTexture=env;
      scene.environmentIntensity=.5;
    } catch(e) { console.warn("environment texture unavailable",e); }
    const shadows = new B.ShadowGenerator(4096,sun);
    if("useContactHardeningShadow" in shadows) {
      shadows.useContactHardeningShadow=true;
      shadows.contactHardeningLightSizeUVRatio=.06;
    } else {
      shadows.useBlurExponentialShadowMap=true;
      shadows.blurKernel=24;
    }
    shadows.bias=.00018;
    shadows.normalBias=.02;
    /* پایپ‌لاین رندر: ضد‌لرزش FXAA، شکوفایی نور و تیزی تصویر */
    let pipeline=null;
    if(B.DefaultRenderingPipeline) {
      pipeline=new B.DefaultRenderingPipeline("quality",true,scene,[camera]);
      pipeline.fxaaEnabled=true;
      pipeline.bloomEnabled=true;
      pipeline.bloomThreshold=.9;
      pipeline.bloomWeight=.12;
      pipeline.bloomScale=.5;
      pipeline.sharpenEnabled=true;
      pipeline.sharpen.edgeAmount=.22;
    }
    /* سایهٔ محیطی نرم (SSAO) برای عمق‌بخشی به گوشه‌ها و زیر مبلمان */
    let ssao=null;
    if(B.SSAO2RenderingPipeline) {
      try {
        ssao=new B.SSAO2RenderingPipeline("ssao",scene,{ssaoRatio:.5,blurRatio:.5},[camera]);
        ssao.radius=1.8;
        ssao.totalStrength=1.15;
        ssao.baseStrength=.15;
        ssao.expensiveBlur=true;
      } catch(e) { ssao=null; console.warn("SSAO unavailable",e); }
    }
    /* نور گرم چراغ‌ها؛ همراه با صحنه بازسازی و دفع می‌شوند */
    let lampLights=[];
    const lampKinds={lamp:.55,ceilingLamp:-.18,oilLamp:.32};
    function addLampLight(item,root) {
      const offset=lampKinds[item.kind];
      if(offset==null || lampLights.length>=8) return;
      const glow=new B.PointLight("glow-"+item.id,B.Vector3.Zero(),scene);
      glow.diffuse=B.Color3.FromHexString("#ffd9a0");
      glow.specular=new B.Color3(.3,.22,.14);
      glow.intensity=item.kind==="ceilingLamp"?.5:.34;
      glow.range=item.kind==="ceilingLamp"?4.5:3;
      glow.radius=.12;
      const y=item.kind==="ceilingLamp"?Math.max(.8,(item.y??1.75)+offset):offset;
      glow.position.set(0,y,0);
      glow.parent=root;
      lampLights.push(glow);
    }
    const material = (name,color) => {
      const mat = new B.StandardMaterial(name,scene);
      mat.diffuseColor = B.Color3.FromHexString(color);
      mat.specularColor = new B.Color3(.1,.1,.1);
      return mat;
    };
    function surface(name, tiling) {
      const mat = new B.PBRMaterial(name, scene);
      const texture = (suffix, linear = false) => {
        const map = new B.Texture("media/"+name+"-"+suffix+".jpg", scene);
        map.uScale = map.vScale = tiling;
        map.gammaSpace = !linear;
        map.anisotropicFilteringLevel = 8;
        return map;
      };
      mat.albedoTexture = texture("diffuse");
      mat.bumpTexture = texture("nor_gl", true);
      mat.bumpTexture.level = .35;
      mat.metallicTexture = texture("rough", true);
      mat.useRoughnessFromMetallicTextureAlpha = false;
      mat.useRoughnessFromMetallicTextureGreen = true;
      mat.metallic = 0;
      mat.roughness = 1;
      mat.ambientColor = new B.Color3(1,1,1);
      return mat;
    }
    const m = {floor:surface("wood_floor", 3),
      wall:surface("white_plaster_02", 2), trim:material("trim","#faf6eb")};
    const rugMaterials={};
    for(const kind of Object.keys(rugImages)) {
      const mat=material(kind,"#ffffff");
      mat.diffuseTexture=new B.Texture(catalog[kind].image,scene);
      mat.specularColor.set(.025,.025,.025);
      rugMaterials[kind]=mat;
    }
    let meshes=[];
    let modelInstances=[];

    const modelJobs=new Map();
    const models=new Map();
    function loadModel(kind) {
      const file=catalog[kind].model;
      if (!file || modelJobs.has(kind)) return;
      const job=(async ()=>{
        try {
          status("در حال بارگذاری مدل سه‌بعدی…");
          const container=await B.SceneLoader.LoadAssetContainerAsync(
            "models/"+file+"/",catalog[kind].file || "model.glb",scene
          );
          models.set(kind,container);
          draw();
          status("");
        } catch(error) {
          models.delete(kind);
          console.error("Could not display 3D product",file,error);
          status("مدل سه‌بعدی "+catalog[kind].label+" بارگذاری نشد. برای تلاش دوباره صفحه را تازه کنید.");
        }
      })();
      modelJobs.set(kind,job);
    }
    function projectUV(mesh,x,y,z) {
      const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind);
      const normals=mesh.getVerticesData(B.VertexBuffer.NormalKind);
      const uv=[];
      for(let i=0;i<positions.length;i+=3) {
        const px=positions[i]+x,py=positions[i+1]+y,pz=positions[i+2]+z;
        if(Math.abs(normals[i+1])>.5) uv.push(px/3,pz/3);
        else uv.push((Math.abs(normals[i])>.5?pz:px)/3,py/3);
      }
      mesh.setVerticesData(B.VertexBuffer.UVKind,uv);
    }
    function box(name,w,h,d,x,y,z,mat,angle=0,cast=false,uvOrigin) {
      const mesh=B.MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);
      mesh.position.set(x,y,z);
      mesh.rotation.y=angle;
      if(uvOrigin) projectUV(mesh,x+uvOrigin.cx,y,z+uvOrigin.cz);
      mesh.material=mat;
      mesh.receiveShadows=true;
      if(cast) shadows.addShadowCaster(mesh);
      meshes.push(mesh);
      return mesh;
    }
    const gizmos=new B.GizmoManager(scene);
    gizmos.usePointerToAttachGizmos=false;
    gizmos.positionGizmoEnabled=true;
    gizmos.rotationGizmoEnabled=true;
    const moveGizmo=gizmos.gizmos.positionGizmo, rotateGizmo=gizmos.gizmos.rotationGizmo;
    moveGizmo.yGizmo.isEnabled=true;
    moveGizmo.planarGizmoEnabled=false;
    moveGizmo.updateGizmoRotationToMatchAttachedMesh=false;
    rotateGizmo.xGizmo.isEnabled=rotateGizmo.zGizmo.isEnabled=false;
    const fabricTextures=new Map();
    function fabricTexture(finish) {
      if(fabricTextures.has(finish)) return fabricTextures.get(finish);
      const texture=new B.DynamicTexture("fabric-"+finish,128,scene,true);
      const context=texture.getContext();
      context.fillStyle="#d8d8d8";
      context.fillRect(0,0,128,128);
      const pile=finish==="velvet";
      for(let i=0;i<128;i+=pile?2:4) {
        context.fillStyle=i%8===0?"#f0f0f0":"#bbbbbb";
        context.fillRect(i,0,1,128);
        if(!pile) context.fillRect(0,i,128,1);
      }
      texture.uScale=texture.vScale=pile?6:10;
      texture.update();
      fabricTextures.set(finish,texture);
      return texture;
    }
    const furnitureRoots=new Map();
    let dragOrigin;
    let manipulating=false;
    for(const gizmo of [moveGizmo,rotateGizmo]) {
      gizmo.onDragStartObservable.add(()=>{
        manipulating=true;
        dragOrigin=furnitureRoots.get(selected()?.id)?.position.clone();
        objectTravel=0;
      });
      gizmo.onDragObservable.add(()=>{
        const root=furnitureRoots.get(selected()?.id);
        if(root && dragOrigin) {
          objectTravel=B.Vector3.Distance(root.position,dragOrigin);
          selectionFields();
        }
      });
      gizmo.onDragEndObservable.add(()=>{
        manipulating=false;
        const item=selected(), root=item && furnitureRoots.get(item.id);
        if(!root) return;
        const room=layout().placed.find(entry=>entry.room===state);
        item.x=root.position.x-room.x;
        item.z=root.position.z-room.z;
        item.y=Math.max(0,Math.min(2.7,root.position.y));
        item.angle=root.rotationQuaternion?.toEulerAngles().y ?? root.rotation.y;
        clamp(item);
        if(dragOrigin) objectTravel=B.Vector3.Distance(new B.Vector3(item.x+room.x,item.y,item.z+room.z),dragOrigin);
        fields();
        requestAnimationFrame(redraw);
      });
    }
    scene.onPointerObservable.add(info=>{
      if(info.type!==B.PointerEventTypes.POINTERPICK || manipulating) return;
      if(isOpeningTool()) {
        const pick=info.pickInfo;
        if(pick?.pickedPoint && pick.pickedMesh?.metadata?.studioWall) {
          const hit=pick.pickedMesh.metadata;
          placeOpening({x:pick.pickedPoint.x,z:pick.pickedPoint.z},hit.edge,hit.opening);
        } else status("روی سطح دیوار یا قاب بازشو بزنید.");
        return;
      }
      const hit=info.pickInfo?.pickedMesh?.metadata;
      if(hit?.studioWall && info.pickInfo.pickedPoint) {
        const {cx,cz}=layout(),point=info.pickInfo.pickedPoint;
        const at=hit.edge.horizontal?point.x+cx:point.z+cz;
        const owner=ownerFor(hit.edge,at);
        if(owner) selectWall(owner);
        return;
      }
      if(hit?.studioFloor) {selectFloor(hit.studioFloor);return;}
      let node=info.pickInfo?.pickedMesh;
      while(node && node.metadata?.studioItemId==null) node=node.parent;
      if(!node) {options();redraw();return;}
      const id=node.metadata.studioItemId;
      const room=rooms.find(room=>room.items.some(item=>item.id===id));
      if(!room) return;
      state=room;
      roomFields();
      options(id);
      gizmos.attachToNode(furnitureRoots.get(id));
      selectionFields();
    });
    function anchor(item) {
      const root=new B.TransformNode("furniture-"+item.id,scene);
      root.position.set(item.x,item.y??0,item.z);
      root.rotation.y=item.angle;
      root.metadata={studioItemId:item.id};
      furnitureRoots.set(item.id,root);
      modelInstances.push(root);
      return root;
    }
    /* ---------- سازنده‌های رویه‌ای مبلمان سه‌بعدی ---------- */
    const buildMats={
      wood:material("b-wood","#a67b50"), dark:material("b-dark","#5f4433"),
      cream:material("b-cream","#f0e9da"), sage:material("b-sage","#788565"),
      white:material("b-white","#f7f6f2"), brass:material("b-brass","#bb9351"),
      screen:material("b-screen","#23272e"), ceramic:material("b-ceramic","#eef2f0"),
      water:material("b-water","#cfe0e3")
    };
    buildMats.brass.specularColor=new B.Color3(.45,.38,.22);
    buildMats.white.specularColor=new B.Color3(.3,.3,.3);
    buildMats.water.specularColor=new B.Color3(.5,.55,.55);
    function toneMat(item) {
      const f=finishes[item.finish];
      if(!f) return buildMats.wood;
      const mat=material("b-tone-"+item.id,f[0]);
      finishMaterials.push(mat);
      return mat;
    }
    function part(root,name,w,h,d,x,y,z,mat,angle=0) {
      const mesh=box(name,w,h,d,x,y,z,mat,angle,true);
      meshes.pop();
      mesh.parent=root;
      return mesh;
    }
    function partCyl(root,name,dTop,dBot,h,x,y,z,mat) {
      const mesh=B.MeshBuilder.CreateCylinder(name,{diameterTop:dTop,diameterBottom:dBot,height:h,tessellation:28},scene);
      mesh.position.set(x,y,z);
      mesh.material=mat;
      mesh.receiveShadows=true;
      shadows.addShadowCaster(mesh);
      mesh.parent=root;
      return mesh;
    }
    const procedural={
      bed(root,item) {
        const wood=toneMat(item), W=1.8, D=2.1;
        part(root,"frame",W,.26,D,0,.15,0,wood);
        part(root,"head",W,.8,.12,0,.68,-D/2+.07,wood);
        part(root,"mattress",W-.14,.22,D-.22,0,.4,.04,buildMats.cream);
        part(root,"blanket",W-.1,.08,D*.44,0,.545,D*.27,buildMats.sage);
        part(root,"pillow-r",.62,.13,.4,-.42,.56,-D/2+.36,buildMats.white);
        part(root,"pillow-l",.62,.13,.4,.42,.56,-D/2+.36,buildMats.white);
      },
      kidsBed(root,item) {
        const wood=toneMat(item), W=1.0, D=1.7;
        part(root,"frame",W,.24,D,0,.14,0,wood);
        part(root,"head",W,.6,.1,0,.56,-D/2+.06,wood);
        part(root,"mattress",W-.1,.18,D-.18,0,.34,.03,buildMats.cream);
        part(root,"blanket",W-.07,.07,D*.42,0,.46,D*.28,buildMats.sage);
        part(root,"pillow",.5,.11,.3,0,.47,-D/2+.3,buildMats.white);
      },
      wardrobe(root,item) {
        const wood=toneMat(item), W=1.6, D=.6, H=2.02;
        part(root,"body",W,H-.14,D,0,.14+(H-.14)/2,0,wood);
        part(root,"base",W+.04,.14,D+.04,0,.07,0,buildMats.dark);
        part(root,"door-r",W/2-.035,H-.34,.03,-W/4+.01,.17+(H-.34)/2,D/2+.015,wood);
        part(root,"door-l",W/2-.035,H-.34,.03,W/4-.01,.17+(H-.34)/2,D/2+.015,wood);
        part(root,"knob-r",.025,.3,.025,-.06,1.1,D/2+.045,buildMats.brass);
        part(root,"knob-l",.025,.3,.025,.06,1.1,D/2+.045,buildMats.brass);
      },
      lamp(root) {
        partCyl(root,"base",.13,.16,.05,0,.025,0,buildMats.sage);
        partCyl(root,"stem",.025,.025,.3,0,.2,0,buildMats.brass);
        partCyl(root,"shade",.2,.25,.22,0,.47,0,buildMats.cream);
      },
      tvStand(root,item) {
        const wood=toneMat(item), W=1.6, D=.45;
        part(root,"body",W,.36,D,0,.32,0,wood);
        for(const sx of[-1,1]) for(const sz of[-1,1])
          part(root,"leg",.05,.14,.05,sx*(W/2-.08),.07,sz*(D/2-.08),buildMats.dark);
        part(root,"door-r",W/2-.05,.28,.02,-W/4,.32,D/2+.01,wood);
        part(root,"door-l",W/2-.05,.28,.02,W/4,.32,D/2+.01,wood);
        part(root,"knob-r",.03,.03,.03,-.06,.32,D/2+.03,buildMats.brass);
        part(root,"knob-l",.03,.03,.03,.06,.32,D/2+.03,buildMats.brass);
      },
      tv(root) {
        const W=1.23;
        part(root,"panel",W,.72,.05,0,.93,0,buildMats.dark);
        part(root,"screen",W-.07,.65,.012,0,.93,.026,buildMats.screen);
        part(root,"neck",.09,.3,.07,0,.4,0,buildMats.dark);
        part(root,"base",.52,.035,.24,0,.018,0,buildMats.dark);
      },
      diningTable(root,item) {
        const wood=toneMat(item);
        partCyl(root,"top",1.3,1.3,.05,0,.735,0,wood);
        partCyl(root,"pedestal",.32,.38,.71,0,.37,0,wood);
        partCyl(root,"base",.56,.6,.05,0,.025,0,buildMats.dark);
      },
      diningChair(root,item) {
        const wood=toneMat(item), W=.46, D=.5;
        for(const sx of[-1,1]) for(const sz of[-1,1])
          part(root,"leg",.045,.47,.045,sx*(W/2-.05),.235,sz*(D/2-.06),wood);
        part(root,"seat",W,.06,D-.06,0,.5,0,buildMats.cream);
        part(root,"back",W-.04,.48,.05,0,.74,-D/2+.05,wood);
        part(root,"back-pad",W-.12,.3,.05,0,.74,-D/2+.09,buildMats.cream);
      },
      kitchenUnit(root) {
        const W=2.4, D=.65;
        part(root,"toe",W-.14,.09,D-.1,0,.045,0,buildMats.dark);
        part(root,"body",W,.77,D,0,.475,0,buildMats.cream);
        part(root,"counter",W+.05,.05,D+.04,0,.885,0,buildMats.white);
        for(let i=0;i<4;i++)
          part(root,"door",W/4-.05,.62,.02,-W/2+W/8+i*W/4,.5,D/2+.01,buildMats.cream);
        for(let i=0;i<4;i++)
          part(root,"knob",.025,.025,.025,-W/2+W/8+i*W/4,.72,D/2+.035,buildMats.brass);
      },
      vanity(root,item) {
        const wood=toneMat(item), W=.9, D=.5;
        for(const sx of[-1,1]) for(const sz of[-1,1])
          part(root,"leg",.05,.14,.05,sx*(W/2-.08),.07,sz*(D/2-.08),buildMats.dark);
        part(root,"body",W,.5,D,0,.39,0,wood);
        part(root,"top",W+.03,.04,D+.03,0,.66,0,buildMats.white);
        partCyl(root,"basin",.4,.3,.14,0,.75,0,buildMats.ceramic);
        part(root,"faucet",.04,.2,.04,0,.86,-D/2+.08,buildMats.brass);
        part(root,"spout",.04,.04,.14,0,.94,-D/2+.13,buildMats.brass);
      },
      toilet(root) {
        const D=.7;
        part(root,"tank",.42,.46,.16,0,.6,-D/2+.09,buildMats.white);
        part(root,"bowl",.36,.34,.48,0,.22,.06,buildMats.ceramic);
        part(root,"seat",.42,.06,.52,0,.42,.06,buildMats.white);
        part(root,"flush",.08,.02,.05,0,.84,-D/2+.09,buildMats.brass);
      },
      bathtub(root) {
        const W=1.7, D=.78;
        part(root,"outer",W,.54,D,0,.27,0,buildMats.white);
        part(root,"inner",W-.18,.07,D-.18,0,.52,0,buildMats.water);
        partCyl(root,"faucet",.04,.05,.62,-W/2+.12,.45,-D/2+.12,buildMats.brass);
        part(root,"spout",.05,.05,.26,-W/2+.12,.74,-D/2+.22,buildMats.brass);
      }
    };
    function furniture(item) {
      const model=models.get(item.kind);
      if (model) {
        const bounds=model.meshes.filter(mesh=>mesh.getTotalVertices()>0);
        const entries=model.instantiateModelsToScene(undefined,false,{doNotInstantiate:!!finishes[item.finish]});
        const pivot=new B.TransformNode("product-"+item.id,scene);
        entries.rootNodes.forEach(node=>{node.parent=pivot;});
        const points=bounds.map(mesh=>{
          mesh.computeWorldMatrix(true);
          return mesh.getBoundingInfo().boundingBox;
        });
        const min=points.reduce((v,b)=>B.Vector3.Minimize(v,b.minimumWorld),new B.Vector3(Infinity,Infinity,Infinity));
        const max=points.reduce((v,b)=>B.Vector3.Maximize(v,b.maximumWorld),new B.Vector3(-Infinity,-Infinity,-Infinity));
        const {width,depth}=catalog[item.kind];
        const scale=Math.min(width/(max.x-min.x),depth/(max.z-min.z));
        const center=min.add(max).scale(.5);
        pivot.scaling.setAll(scale);
        pivot.parent=anchor(item);
        if(catalog[item.kind].flip) pivot.rotation.y=Math.PI;
        pivot.position.set(-center.x*scale,-min.y*scale,-center.z*scale);
        if(catalog[item.kind].flip) pivot.position.set(center.x*scale,-min.y*scale,center.z*scale);
        const overrides=new Map();
        for(const mesh of pivot.getChildMeshes()) {
          if(finishes[item.finish] && mesh.material) {
            const original=mesh.material;
            if(!overrides.has(original)) {
              const clone=original.clone("finish-"+item.id);
              const [,color,roughness]=finishes[item.finish];
              if("albedoColor" in clone) {
                clone.albedoColor=B.Color3.FromHexString(color);
                clone.roughness=roughness;
                clone.metallic=0;
                clone.metallicTexture=null;
                if(Object.hasOwn(surfaceOptions.textile,item.finish)) clone.albedoTexture=fabricTexture(item.finish);
              }
              overrides.set(original,clone);
              finishMaterials.push(clone);
            }
            mesh.material=overrides.get(original);
          }
          mesh.showBoundingBox=group.has(item.id);
          mesh.receiveShadows=true;
          if(mesh.material && "albedoColor" in mesh.material) mesh.material.ambientColor=new B.Color3(.65,.65,.65);
          shadows.addShadowCaster(mesh,false);
        }
        addLampLight(item,pivot);
        return;
      }
      if(catalog[item.kind].model) {
        loadModel(item.kind);
        return;
      }
      const builder=procedural[catalog[item.kind].build];
      if(builder) {
        const root=anchor(item);
        builder(root,item);
        addLampLight(item,root);
        for(const mesh of root.getChildMeshes()) mesh.showBoundingBox=group.has(item.id);
        return;
      }
      const {width,depth}=catalog[item.kind];
      const rug=box(item.kind,width,.016,depth,0,.009,0,(rugMaterials[item.finish] || rugMaterials[item.kind]));
      rug.parent=anchor(item);
      rug.showBoundingBox=group.has(item.id);
      meshes.pop();

    }
    const finishMaterials=[];
    function draw() {
      if(manipulating) return;
      gizmos.attachToNode(null);
      furnitureRoots.clear();
      for(const root of modelInstances) {
        for(const mesh of root.getChildMeshes()) shadows.removeShadowCaster(mesh,false);
        root.dispose();
      }
      modelInstances=[];
      for(const glow of lampLights.splice(0)) glow.dispose();
      for(const material of finishMaterials.splice(0)) material.dispose();
      for (const mesh of meshes) { shadows.removeShadowCaster(mesh); mesh.dispose(); }
      meshes=[];
      const {placed,cx,cz}=layout();
      for (const {room,x,z} of placed) {
        const {width:w,depth:d}=room;
        box("floor",w,.12,d,x,-.06,z,floorMaterialFor(room.floorFinish || (room.bath?"tile":"oak"))).metadata={studioFloor:{room}};
        if(showRoofs && room.roof!==false) box("ceiling",w+.16,.16,d+.16,x,2.78,z,m.ceiling,0,false,{cx,cz});
        if(room.bath) {
          box("vanity",.65,.84,.42,x-w/2+.46,.42,z+d/2-.36,m.vanity);
          box("basin",.55,.12,.39,x-w/2+.46,.9,z+d/2-.36,m.tile);
          const toilet=B.MeshBuilder.CreateSphere("toilet",{diameterX:.37,diameterY:.34,diameterZ:.51,segments:14},scene);
          toilet.position.set(x,.24,z+d/2-.44);
          toilet.material=m.tile;
          meshes.push(toilet);
          box("cistern",.35,.47,.15,x,.44,z+d/2-.2,m.tile);
          box("shower",.78,.08,.78,x+w/2-.49,.04,z+d/2-.49,m.tile);
          box("shower screen",.78,1.92,.025,x+w/2-.49,.98,z+d/2-.88,m.glass);
        }
        room.items.forEach(item => furniture({...item,x:item.x+x,z:item.z+z}));
      }
      for(const floor of automaticFloors()) {
        box("automatic floor",floor.width,.12,floor.depth,floor.x-cx,-.06,floor.z-cz,floorMaterialFor(floorFinishes[floorKey(floor)]),0,false,{cx,cz}).metadata={studioFloor:{key:floorKey(floor)}};
      }

      for(const part of wallParts()) {
        const {horizontal,fixed,lo,hi,cut,owner}=part;
        const wallMaterial=m[wallMaterialKey(owner)] || m.wall;
        const mid=(lo+hi)/2, len=hi-lo;
        const x=(horizontal?mid:fixed)-cx, z=(horizontal?fixed:mid)-cz;
        const slab=(bottom,top,mat=wallMaterial)=> {
          if(top-bottom<.001) return;
          const mesh=box("wall",horizontal?len:.12,top-bottom,horizontal?.12:len,x,(bottom+top)/2,z,mat,0,true,{cx,cz});
          mesh.metadata={studioWall:true,edge:part};
          const selectedWall=wallSelection();
          if(selectedWall && horizontal===selectedWall.horizontal && near(fixed,selectedWall.fixed) && lo<selectedWall.hi && hi>selectedWall.lo) {
            mesh.renderOutline=true;
            mesh.outlineColor=B.Color3.FromHexString("#087e88");
            mesh.outlineWidth=.018;
          }
        };
        if(!cut) slab(0,2.7);
        else {
          slab(0,cut.bottom);
          slab(cut.top,2.7);
          if(cut.bottom>0 && !cut.kind) slab(cut.bottom,cut.top,m.glass);
        }
        if(!cut || cut.bottom>0) {
          const base=box("baseboard",horizontal?len:.135,.09,horizontal?.135:len,x,.045,z,m.trim,0,true,{cx,cz});
          base.metadata={studioWall:true,edge:part};
        }
      }
      const sceneEdges=edges();
      for(const opening of openings) {
        const edge=sceneEdges.find(edge=>edge.horizontal===opening.horizontal &&
          Math.abs(edge.fixed-opening.fixed)<.001 && opening.at>edge.lo && opening.at<edge.hi);
        if(!edge || opening.style==="passage" || !opening.style) continue;
        const {horizontal,fixed,at,width,bottom,top}=opening;
        const angle=horizontal?0:Math.PI/2;
        const window=opening.kind==="window";
        function part(name,w,h,d,along,y,across,mat,turn=0) {
          const x=(horizontal?at+along:fixed+across)-cx;
          const z=(horizontal?fixed+across:at+along)-cz;
          box(name,w,h,d,x,y,z,mat,angle+turn).metadata={studioWall:true,edge,opening};
        }
        const frame=window?m.windowFrame:m.doorFrame;
        const height=top-bottom, center=(top+bottom)/2;
        part("header",width,.055,.14,0,top-.028,0,frame);
        for(const sign of [-1,1]) part("jamb",.05,height,.14,sign*(width/2-.025),center,0,frame);
        if(window) {
          part("sill",width,.055,.17,0,bottom+.028,0,frame);
          part("glazing",width-.09,height-.09,.025,0,center,0,m.glass);
          if(opening.style!=="fixed") part("mullion",.042,height,.065,0,center,0,frame);
          if(opening.style==="grid") part("transom",width,.042,.065,0,center,0,frame);
          continue;
        }
        const leafWidth=width-.08;
        const mat=opening.style==="sliding"?m.slidingDoor:opening.style==="glazed"?m.glass:m.door;
        const split=opening.style==="double";
        for(const sign of split?[-1,1]:[-1]) {
          const leaf=split?leafWidth/2-.01:leafWidth;
          const hinged=opening.style!=="sliding" && opening.open;
          const along=hinged?sign*leafWidth/2:split?sign*leafWidth/4:opening.open?leafWidth:0;
          part("door leaf",leaf,top-.08,.045,along,(top-.08)/2,
            hinged?leaf/2:opening.style==="sliding"?.12:0,mat,hinged?Math.PI/2:0);
        }
      }
      const item=selected();
      if(item && furnitureRoots.has(item.id)) gizmos.attachToNode(furnitureRoots.get(item.id));
    }
    m.windowFrame=material("aluminium frame","#515e57");
    for(const [name,color] of Object.entries({sage:"#a4b59a",sand:"#d3bb9c",clay:"#b67a65",
        plasterCream:"#efe3cd",plasterGray:"#cfcabf",plasterBlush:"#e3c9bd",
        plasterMist:"#c9d6d9",plasterOlive:"#ccd1bb"})) {
      m[name]=m.wall.clone(name);
      m[name].albedoColor=B.Color3.FromHexString(color);
    }
    const surfaceTexture=(name,file,tiling,roughness)=>{
      const mat=new B.PBRMaterial(name,scene);
      const map=new B.Texture("media/"+file,scene);
      map.uScale=map.vScale=tiling;
      map.anisotropicFilteringLevel=8;
      mat.albedoTexture=map;
      mat.metallic=0;
      mat.roughness=roughness;
      mat.ambientColor=new B.Color3(1,1,1);
      return mat;
    };
    m.wallpaperStripes=surfaceTexture("wallpaper stripes","tex-wallpaper-stripes.jpg",1.4,.85);
    m.wallpaperBotanic=surfaceTexture("wallpaper botanic","tex-wallpaper-botanic.jpg",1.4,.85);
    m.subwayTile=surfaceTexture("subway tile","tex-subway.jpg",2.4,.25);
    m.marble=surfaceTexture("marble","tex-marble.jpg",1.2,.2);
    /* گچ و رنگ واقعی با بافت کامل (آلبیدو + نرمال + زبری) */
    m.stuccoWhite=surface("white_stucco_02",2);
    m.plasteredWall=surface("plastered_wall_02",2);
    m.plasterYellow=surface("yellow_plaster_02",2);
    m.plasterRed=surface("red_plaster_weathered",2);
    m.plasterBlue=surface("blue_plaster_weathered",2);
    m.parquet=m.floor.clone("parquet");
    m.parquet.albedoColor=B.Color3.FromHexString("#caa06e");
    m.herringbone=surfaceTexture("herringbone","tex-herringbone.jpg",2,.55);
    m.patternTile=surfaceTexture("pattern tile","tex-pattern-tile.jpg",3,.3);
    m.concrete=m.wall.clone("concrete");
    m.concrete.albedoColor=B.Color3.FromHexString("#b7b3ac");
    const floorMaterialFor=key=>({oak:m.floor,walnut:m.walnut,stone:m.stone,tile:m.tile,
      parquet:m.parquet,herringbone:m.herringbone,patternTile:m.patternTile,concrete:m.concrete}[key] || m.floor);
    m.walnut=m.floor.clone("walnut");
    m.walnut.albedoColor=B.Color3.FromHexString("#966747");
    m.stone=material("stone","#d6cec0");
    m.door=material("wood door","#ae815b");
    m.doorFrame=material("jamb","#5d4436");
    m.slidingDoor=material("sliding door","#d7ddcf");
    m.tile=material("porcelain","#dee9e7");
    m.roof=material("roof","#9f5e42");
    /* سقف گچی روشن با UV جهانی هم‌تراز با دیوارها */
    m.ceiling=surface("white_plaster_02",1.6);
    /* پالت رنگ گچ سقف با ذخیرهٔ انتخاب کاربر */
    const ceilingColors={white:"#f5f1e8",cream:"#efe3cd",gray:"#cfcabf",
      blush:"#e3c9bd",mist:"#c9d6d9",olive:"#ccd1bb"};
    const applyCeilingColor=key=>{
      m.ceiling.albedoColor=B.Color3.FromHexString(ceilingColors[key]||ceilingColors.white);
      localStorage.setItem("chare-ceiling-color",key);
    };
    applyCeilingColor(localStorage.getItem("chare-ceiling-color")||"white");
    el("ceiling-color").value=localStorage.getItem("chare-ceiling-color")||"white";
    el("ceiling-color").onchange=event=>applyCeilingColor(event.target.value);
    m.vanity=material("vanity","#967555");
    m.glass = material("glass","#a7d7d9");
    m.glass.alpha = .43;
    drawScene = draw;
    display3D = () => {
      engine.resize();
      const {width,depth}=layout();
      camera.radius = Math.max(9,Math.hypot(width,depth)*1.1);
      camera.upperRadiusLimit = Math.max(24,camera.radius*2);
    };
    projectSceneItems=()=>{
      const canvas=el("view"),w=canvas.clientWidth,h=canvas.clientHeight;
      const viewport=new B.Viewport(0,0,w,h);
      return [...furnitureRoots].flatMap(([id,root])=>{
        const point=B.Vector3.Project(root.getAbsolutePosition().add(new B.Vector3(0,.3,0)),
          B.Matrix.Identity(),scene.getTransformMatrix(),viewport);
        return point.z>=0 && point.z<=1?[{id,x:point.x,z:point.y}]:[];
      });
    };
    setCamera=(preset,value)=>{
      setFly(false);
      const views={angle:[-Math.PI/2.7,Math.PI/3],top:[-Math.PI/2,.11],
        front:[-Math.PI/2,1.43],side:[0,1.43]};
      if(preset==="tilt") camera.beta=value*Math.PI/180;
      else [camera.alpha,camera.beta]=views[preset];
    };
    /* ---- دوربین پرواز آزاد به سبک Unreal (WASD + کلیک راست) ---- */
    const fly=new B.UniversalCamera("fly",B.Vector3.Zero(),scene);
    fly.minZ=.05;
    fly.speed=.45;
    fly.inertia=.55;
    fly.angularSensibility=3000;
    fly.keysUp=[87,38];    /* W و جهت بالا */
    fly.keysDown=[83,40];  /* S و جهت پایین */
    fly.keysLeft=[65,37];  /* A و جهت چپ */
    fly.keysRight=[68,39]; /* D و جهت راست */
    const flyPointerInput=fly.inputs.attached.mouse || fly.inputs.attached.pointers;
    if(flyPointerInput) flyPointerInput.buttons=[2]; /* چرخش با نگه‌داشتن کلیک راست */
    el("view").addEventListener("contextmenu",event=>event.preventDefault());
    const flyKeys=new Set();
    let flying=false, flyInPipeline=false;
    setFly=on=>{
      if(on===flying) return;
      flying=on;
      el("fly-mode").setAttribute("aria-pressed",String(on));
      if(on) {
        gizmos.attachToNode(null);
        fly.position.copyFrom(camera.position);
        fly.setTarget(camera.target.clone());
        fly.detachControl();
        camera.detachControl();
        scene.activeCamera=fly;
        fly.attachControl(el("view"),true);
        if(pipeline && !flyInPipeline) {pipeline.addCamera(fly);flyInPipeline=true;}
        if(ssao) scene.postProcessRenderPipelineManager.attachCamerasToRenderPipeline("ssao",[fly]);
        status("پرواز آزاد: W/A/S/D حرکت · کلیک راست + درگ: چرخش · E/Q بالا و پایین · Shift سرعت بیشتر");
      } else {
        const forward=fly.getForwardRay(8).direction.scale(8);
        camera.setTarget(fly.position.add(forward));
        fly.detachControl();
        scene.activeCamera=camera;
        camera.attachControl(el("view"),true);
        if(status) status("");
      }
    };
    window.addEventListener("keydown",event=>{
      if(!flying) return;
      if(event.target.closest?.("input, select, textarea, [contenteditable]")) return;
      if(["KeyE","KeyQ","ShiftLeft","ShiftRight"].includes(event.code)) flyKeys.add(event.code);
    });
    window.addEventListener("keyup",event=>flyKeys.delete(event.code));
    window.addEventListener("blur",()=>flyKeys.clear());
    /* ---- رندر حرفه‌ای: اسکرین‌شات باکیفیت + بهبود خودکار نور و رنگ ---- */
    function enhanceRender(src,done) {
      const img=new Image();
      img.onload=()=>{
        const w=img.width,h=img.height;
        const canvas=document.createElement("canvas");
        canvas.width=w;canvas.height=h;
        const ctx2d=canvas.getContext("2d");
        ctx2d.filter="saturate(1.1) contrast(1.05) brightness(1.02)";
        ctx2d.drawImage(img,0,0);
        /* تیزی جزئی با کانولوشن ۳×۳ */
        const srcData=ctx2d.getImageData(0,0,w,h);
        const out=ctx2d.createImageData(w,h);
        const s=srcData.data,o=out.data,strength=.3;
        o.set(s);
        for(let y=1;y<h-1;y++) {
          for(let x=1;x<w-1;x++) {
            const i=(y*w+x)*4;
            for(let c=0;c<3;c++) {
              const acc=5*s[i+c]-s[i-4+c]-s[i+4+c]-s[i-w*4+c]-s[i+w*4+c];
              o[i+c]=s[i+c]*(1-strength)+Math.max(0,Math.min(255,acc))*strength;
            }
          }
        }
        ctx2d.putImageData(out,0,0);
        /* گرادیان گرم ملایم از بالا (حس نور طبیعی) */
        const warm=ctx2d.createLinearGradient(0,0,0,h);
        warm.addColorStop(0,"rgba(255,238,210,.07)");
        warm.addColorStop(.55,"rgba(255,238,210,0)");
        warm.addColorStop(1,"rgba(24,16,10,.06)");
        ctx2d.fillStyle=warm;
        ctx2d.fillRect(0,0,w,h);
        done(canvas.toDataURL("image/png"));
      };
      img.src=src;
    }
    renderShot=()=>{
      const active=scene.activeCamera;
      gizmos.attachToNode(null);
      status("در حال رندر باکیفیت…");
      const dialog=el("render-dialog");
      el("render-result").removeAttribute("src");
      el("render-ai-stage").hidden=true;
      el("render-ai-download").hidden=true;
      el("render-caption").textContent="در حال رندر…";
      if(!dialog.open) dialog.showModal();
      scene.executeWhenReady(()=>{
        requestAnimationFrame(()=>{
          B.Tools.CreateScreenshot(engine,active,{precision:2},data=>{
            el("render-caption").textContent="در حال بهبود نور و رنگ…";
            enhanceRender(data,final=>{
              el("render-result").src=final;
              el("render-download").href=final;
              el("render-caption").textContent="رندر آماده است — بهبود خودکار نور و رنگ اعمال شد.";
              status("");
            });
          });
        });
      });
    };
    engine.runRenderLoop(()=>{
      if(mode!=="3d") return;
      /* بالا و پایین رفتن دوربین پرواز با E/Q و شتاب با Shift */
      if(flying) {
        const boost=(flyKeys.has("ShiftLeft")||flyKeys.has("ShiftRight"))?3:1;
        fly.speed=.45*boost;
        const dt=engine.getDeltaTime()/1000;
        const vy=(flyKeys.has("KeyE")?1:0)-(flyKeys.has("KeyQ")?1:0);
        if(vy) fly.position.addInPlace(new B.Vector3(0,vy*3*boost*dt,0));
      }
      el("camera-tilt").value=Math.round(camera.beta*180/Math.PI);
      /* برش خانه‌نما: دیوارهای بین دوربین و مرکز خانه پنهان می‌شوند */
      const cam=scene.activeCamera;
      const px=cam.position.x, pz=cam.position.z;
      const flat=Math.hypot(px,pz)||1;
      for(const mesh of scene.meshes) {
        if(!mesh.metadata?.studioWall) continue;
        const wx=mesh.position.x, wz=mesh.position.z;
        const ahead=(wx*px+wz*pz)/flat;
        const dist=Math.hypot(wx,wz);
        mesh.setEnabled(!(ahead>dist*.55 && dist>.5));
      }
      scene.render();
    });
    window.addEventListener("resize",()=>engine.resize());
  }

  const plan=el("plan");
  const ctx=plan.getContext("2d");
  const format=new Intl.NumberFormat("fa-IR",{maximumFractionDigits:2});
  const ordered = room => [...room.items].sort((a,b)=>
    Number(Boolean(catalog[b.kind].textile))-Number(Boolean(catalog[a.kind].textile)));
  function planScale(width,height) {
    const planLayout=layout();
    const margin=buildTool==="room" || buildTool==="bath" || buildTool==="wall"? 8 : 2.2;
    return Math.min(width/(planLayout.width+margin),height/(planLayout.depth+margin))*planZoom;
  }
  function drawPlan() {
    if (plan.hidden) return;
    const width=plan.clientWidth, height=plan.clientHeight;
    if (!width || !height) return;
    const ratio=devicePixelRatio || 1;
    plan.width=width*ratio;
    plan.height=height*ratio;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.strokeStyle="#dce5dd";
    for (let x=(width/2)%20; x<width; x+=20) {
      ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,height); ctx.stroke();
    }
    for (let y=(height/2)%20; y<height; y+=20) {
      ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(width,y); ctx.stroke();
    }
    const scale=planScale(width,height);
    ctx.translate(width/2,height/2);
    ctx.scale(scale,scale);
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    const {placed,cx,cz}=layout();
    for(const floor of automaticFloors()) {
      ctx.fillStyle=floorColors[floorFinishes[floorKey(floor)]] || "#efe1c4";
      ctx.fillRect(floor.x-cx-floor.width/2,floor.z-cz-floor.depth/2,floor.width,floor.depth);
    }
    for (const {room,x,z} of placed) {
      const {width:w,depth:d}=room;
      ctx.fillStyle=floorColors[room.floorFinish] || (room.bath?"#cfece9":room===state?"#fff1d1":"#f9f7ef");
      ctx.fillRect(x-w/2,z-d/2,w,d);
    }
    for (const {room,x,z} of placed) {
      const {width:w,depth:d}=room;
      if(room.bath) {
        ctx.fillStyle="#fafdfd"; ctx.strokeStyle="#61918e"; ctx.lineWidth=.025;
        ctx.fillRect(x+w/2-.88,z+d/2-.88,.78,.78);
        ctx.strokeRect(x+w/2-.88,z+d/2-.88,.78,.78);
        ctx.fillRect(x-w/2+.13,z+d/2-.57,.65,.42);
        ctx.strokeRect(x-w/2+.13,z+d/2-.57,.65,.42);
        ctx.beginPath(); ctx.ellipse(x,z+d/2-.45,.18,.24,0,0,Math.PI*2); ctx.fill(); ctx.stroke();
      }
      for (const item of ordered(room)) {
        const {width,depth,label,textile}=catalog[item.kind];
        ctx.save();
        ctx.translate(x+item.x,z+item.z);
        ctx.rotate(-item.angle);
        if (textile) {
          ctx.save(); ctx.translate(-width/2,-depth/2);
          const image = rugImages[item.finish] || rugImages[item.kind];
          if (image.naturalWidth) ctx.drawImage(image,0,0,width,depth);
          else { ctx.fillStyle="#aa947c"; ctx.fillRect(0,0,width,depth); }
          ctx.restore();
        } else {
          ctx.fillStyle=finishes[item.finish]?.[0] || planColors[item.kind] || (item.kind==="sofa"?"#b99f87":"#684a33");
          ctx.beginPath();
          if(ctx.roundRect) ctx.roundRect(-width/2,-depth/2,width,depth,Math.min(.09,width,depth)/2);
          else ctx.rect(-width/2,-depth/2,width,depth);
          ctx.fill();
          ctx.fillStyle=finishes[item.finish]||planDarkText.has(item.kind)?"#1c2620":item.kind==="sofa"?"#392d22":"#fff";
          ctx.font=".18px sans-serif"; ctx.fillText(label,0,0,width-.08);
        }
        if ((room===state && item===selected()) || group.has(item.id)) {
          ctx.strokeStyle="#196f59"; ctx.lineWidth=.045;
          ctx.strokeRect(-width/2,-depth/2,width,depth);
        }
        ctx.restore();
      }
      const roomTitle=room.name+(room.roof!==false?" · سقف‌دار":"");
      ctx.font=".24px sans-serif";
      const titleWidth=Math.min(ctx.measureText(roomTitle).width+.36,w+.5);
      ctx.beginPath();
      if(ctx.roundRect) ctx.roundRect(x-titleWidth/2,z-d/2-.45,titleWidth,.32,.16);
      else ctx.rect(x-titleWidth/2,z-d/2-.45,titleWidth,.32);
      ctx.fillStyle="rgba(250,249,246,.92)";
      ctx.fill();
      ctx.strokeStyle="rgba(37,77,65,.3)"; ctx.lineWidth=.015; ctx.stroke();
      ctx.fillStyle="#254d41";
      ctx.fillText(roomTitle,x,z-d/2-.28,w);
      ctx.font=".2px sans-serif";
      ctx.fillStyle="#5c6b5e";
      ctx.fillText(format.format(w)+" × "+format.format(d)+" متر",x,z+d/2+.26,w);
    }
    for(const {horizontal,fixed,lo,hi,cut,owner} of wallParts()) {
      const x1=(horizontal?lo:fixed)-cx, z1=(horizontal?fixed:lo)-cz;
      const x2=(horizontal?hi:fixed)-cx, z2=(horizontal?fixed:hi)-cz;
      if(!cut) {
        ctx.strokeStyle=wallColors[wallMaterialKey(owner)] || "#262a22";
        ctx.lineWidth=.15;
        ctx.lineCap="butt";
        ctx.beginPath();
        ctx.moveTo(x1,z1);
        ctx.lineTo(x2,z2);
        ctx.stroke();
        continue;
      }
      // بازشو: دیوار بریده می‌شود و نماد معماری رسم می‌گردد
      const len=hi-lo, isDoor=cut.bottom===0;
      ctx.save();
      ctx.translate(x1,z1);
      if(!horizontal) ctx.rotate(Math.PI/2);
      const color=cut===selectedOpening?"#0f7a5f":(isDoor?"#9a6222":"#22707f");
      ctx.strokeStyle=color;
      ctx.lineWidth=.03;
      ctx.beginPath();
      ctx.moveTo(0,-.075); ctx.lineTo(0,.075);
      ctx.moveTo(len,-.075); ctx.lineTo(len,.075);
      ctx.stroke();
      if(isDoor) {
        ctx.lineWidth=.022;
        ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0,len); ctx.stroke();
        ctx.beginPath(); ctx.arc(0,0,len,0,Math.PI/2); ctx.stroke();
      } else {
        ctx.lineWidth=.02;
        ctx.beginPath();
        ctx.moveTo(0,-.045); ctx.lineTo(len,-.045);
        ctx.moveTo(0,.045); ctx.lineTo(len,.045);
        ctx.stroke();
        ctx.lineWidth=.012;
        ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(len,0); ctx.stroke();
      }
      ctx.restore();
    }
    const activeWall=wallSelection();
    if(activeWall) {
      const {horizontal,fixed,lo,hi}=activeWall, delta=wallDrag?.delta || 0;
      const line=fixed+delta;
      const x1=(horizontal?lo:line)-cx,z1=(horizontal?line:lo)-cz;
      const x2=(horizontal?hi:line)-cx,z2=(horizontal?line:hi)-cz;
      ctx.strokeStyle="#087e88";ctx.lineWidth=4/scale;
      ctx.beginPath();ctx.moveTo(x1,z1);ctx.lineTo(x2,z2);ctx.stroke();
      ctx.fillStyle="#085760";ctx.font=14/scale+"px sans-serif";
      ctx.fillText(format.format(hi-lo)+" متر",(x1+x2)/2+(horizontal?0:35/scale),(z1+z2)/2-(horizontal?18/scale:0));
    }
    /* دستگیره‌های تغییر ابعاد اتاق فعال (حالت انتخاب) */
    const rh=roomHandles(scale);
    if(rh) {
      for(const key of Object.keys(rh.points)) {
        const p=rh.points[key];
        ctx.fillStyle="#ffffff";
        ctx.strokeStyle="#087e88"; ctx.lineWidth=2.2/scale;
        ctx.beginPath();
        if(ctx.roundRect) ctx.roundRect(p.x-7/scale,p.z-7/scale,14/scale,14/scale,3/scale);
        else ctx.rect(p.x-7/scale,p.z-7/scale,14/scale,14/scale);
        ctx.fill(); ctx.stroke();
      }
    }
    /* خط‌های راهنمای چسبیدن هوشمند */
    if(snapGuides.length) {
      ctx.strokeStyle="#e2543e"; ctx.lineWidth=2.5/scale;
      ctx.setLineDash([7/scale,5/scale]);
      for(const g of snapGuides) {
        ctx.beginPath();
        if(g.axis==="x") {ctx.moveTo(g.value-cx,-1000);ctx.lineTo(g.value-cx,1000);}
        else {ctx.moveTo(-1000,g.value-cz);ctx.lineTo(1000,g.value-cz);}
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    const handles=planHandles();
    if(handles) {
      const {origin,moveX,moveZ,rotate}=handles;
      ctx.lineWidth=2/scale;
      for(const [point,color,label] of [[moveX,"#bb4038","X"],[moveZ,"#126e78","Z"],[rotate,"#28573a","↻"]]) {
        ctx.strokeStyle=color; ctx.fillStyle=color;
        ctx.beginPath(); ctx.moveTo(origin.x,origin.z); ctx.lineTo(point.x,point.z); ctx.stroke();
        ctx.beginPath(); ctx.arc(point.x,point.z,12/scale,0,Math.PI*2); ctx.fill();
        ctx.fillStyle="#fff"; ctx.font=(13/scale)+"px sans-serif"; ctx.fillText(label,point.x,point.z);
      }
    }
    if(startPoint && endPoint) {
      ctx.strokeStyle="#137c67"; ctx.fillStyle="#45b39d38"; ctx.lineWidth=.055;
      const x=startPoint.x-cx,z=startPoint.z-cz,dx=endPoint.x-startPoint.x,dz=endPoint.z-startPoint.z;
      /* برچسب متراژ زنده با پس‌زمینهٔ خوانا */
      const dimLabel=(text,px,pz,align="center")=>{
        ctx.save();
        ctx.font="700 "+(13/scale)+"px Tahoma,sans-serif";
        const w=ctx.measureText(text).width, pad=5/scale, h=19/scale;
        const rx=align==="center"?px-w/2-pad:align==="right"?px-w-pad:px-pad;
        ctx.fillStyle="rgba(9,87,96,.92)";
        ctx.beginPath();
        if(ctx.roundRect) ctx.roundRect(rx,pz-h/2,w+pad*2,h,4/scale);
        else ctx.rect(rx,pz-h/2,w+pad*2,h);
        ctx.fill();
        ctx.fillStyle="#fff";
        ctx.textAlign=align;
        ctx.fillText(text,px,pz);
        ctx.textAlign="center";
        ctx.restore();
      };
      if(buildTool==="wall") {
        ctx.beginPath(); ctx.moveTo(x,z); ctx.lineTo(x+dx,z+dz); ctx.stroke();
        const len=Math.hypot(dx,dz);
        if(len>.05) {
          const mx=x+dx/2,mz=z+dz/2,pn=Math.hypot(dx,dz)||1;
          dimLabel(format.format(len)+" متر",mx+(-dz/pn)*.32,mz+(dx/pn)*.32);
        }
      } else {
        ctx.fillRect(x,z,dx,dz); ctx.strokeRect(x,z,dx,dz);
        const wM=Math.abs(dx),dM=Math.abs(dz);
        const left=Math.min(x,x+dx),right=Math.max(x,x+dx);
        const top=Math.min(z,z+dz),bottom=Math.max(z,z+dz);
        if(wM>.05) {
          dimLabel(format.format(wM)+" متر",(left+right)/2,top-.22);
          dimLabel(format.format(wM)+" متر",(left+right)/2,bottom+.22);
        }
        if(dM>.05) {
          dimLabel(format.format(dM)+" متر",left-.22,(top+bottom)/2,"right");
          dimLabel(format.format(dM)+" متر",right+.22,(top+bottom)/2);
        }
      }
    }
  }
  function switchMode(next) {
    if(next!=="3d") setFly(false);
    mode=next;
    plan.hidden=next!=="plan";
    el("view").hidden=next!=="3d";
    el("mode-plan").setAttribute("aria-pressed",String(next==="plan"));
    el("mode-3d").setAttribute("aria-pressed",String(next==="3d"));
    document.querySelectorAll("[data-plan-only]").forEach(button=>{button.hidden=next==="3d";});
    if(next==="3d" && !isOpeningTool() && buildTool!=="box") chooseTool("select");
    el("box-3d").hidden=next!=="3d" || buildTool!=="box";
    el("show-roofs").hidden=next!=="3d";
    el("camera-tools").hidden=next!=="3d";
    showOpeningControls();
    setHelp();
    if (next==="3d") display3D();
    redraw();
  }
  redraw=()=>{
    if(mode==="3d") drawScene();
    else drawPlan();
    selectionFields();
    el("area").textContent=format.format([...rooms,...automaticFloors()].reduce((sum,space)=>sum+space.width*space.depth,0))+" متر مربع";
  };
  /* ادغام فراخوان‌های پشت‌سرهم در مسیرهای داغ (درگ با اشاره‌گر) */
  let redrawQueued=false;
  const queueRedraw=()=>{
    if(redrawQueued) return;
    redrawQueued=true;
    requestAnimationFrame(()=>{redrawQueued=false;redraw();});
  };
  window.addEventListener("resize",drawPlan);
  el("mode-plan").onclick=()=>switchMode("plan");
  el("mode-3d").disabled=!has3D;
  el("mode-3d").onclick=()=>switchMode("3d");
  document.querySelectorAll("[data-camera]").forEach(button=>button.onclick=()=>setCamera(button.dataset.camera));
  el("camera-tilt").oninput=event=>setCamera("tilt",Number(event.target.value));
  el("show-roofs").onclick=()=>{
    showRoofs=!showRoofs;
    el("show-roofs").setAttribute("aria-pressed",String(showRoofs));
    redraw();
  };
  el("fly-mode").onclick=()=>setFly(el("fly-mode").getAttribute("aria-pressed")!=="true");
  el("render-shot").onclick=()=>renderShot();
  el("close-render").onclick=()=>el("render-dialog").close();
  el("render-again").onclick=()=>renderShot();
  /* ویرایش ابری رندر با هوش مصنوعی (img2img) */
  async function aiEnhance(src,key) {
    const caption=el("render-caption");
    const model=localStorage.getItem("chare-ai-model")||"kontext";
    try {
      caption.textContent="در حال آپلود رندر برای هوش مصنوعی…";
      const blob=await (await fetch(src)).blob();
      const form=new FormData();
      form.append("file",blob,"render.png");
      const up=await (await fetch("https://tmpfiles.org/api/v1/upload",{method:"POST",body:form})).json();
      const page=up && up.data && up.data.url;
      if(!page) throw new Error("آپلود ناموفق");
      const direct=page.replace("tmpfiles.org/","tmpfiles.org/dl/");
      caption.textContent="هوش مصنوعی در حال بازسازی نور و کیفیت تصویر… (ممکن است تا چند دقیقه طول بکشد)";
      const prompt=encodeURIComponent("professional interior design photograph, warm natural daylight, soft realistic shadows, balanced exposure, architectural magazine quality, photorealistic, keep the same furniture layout");
      const img=el("render-result");
      const w=Math.min(1280,img.naturalWidth||1280);
      const h=Math.round(w*(img.naturalHeight||900)/(img.naturalWidth||1280));
      const url="https://gen.pollinations.ai/image/"+prompt+
        "?image="+encodeURIComponent(direct)+"&model="+encodeURIComponent(model)+
        "&width="+w+"&height="+h+"&nologo=true";
      /* مهلت ۴ دقیقه‌ای تا درخواست معلق نماند */
      const ctrl=new AbortController();
      const timer=setTimeout(()=>ctrl.abort(),240000);
      let res;
      try {
        res=await fetch(url,{headers:{Authorization:"Bearer "+key},signal:ctrl.signal});
      } finally { clearTimeout(timer); }
      if(res.status===401||res.status===403) {
        localStorage.removeItem("chare-pollen-key");
        el("ai-key-row").hidden=false;
        throw new Error("کلید نامعتبر است؛ کلید باید با sk_ یا pk_ شروع شود (نه نام مدل)");
      }
      if(!res.ok) throw new Error("خطای "+res.status);
      const outUrl=URL.createObjectURL(await res.blob());
      el("render-ai-result").src=outUrl;
      el("render-ai-stage").hidden=false;
      const dl=el("render-ai-download");
      dl.href=outUrl; dl.hidden=false;
      caption.textContent="نسخهٔ هوش مصنوعی آماده است.";
    } catch(e) {
      const msg=e.name==="AbortError"?"مهلت درخواست تمام شد (بیش از ۴ دقیقه). دوباره تلاش کنید.":
        e.message==="Failed to fetch"?"اتصال به سرویس برقرار نشد؛ اینترنت یا فیلترشکن را بررسی کنید.":e.message;
      caption.textContent="ویرایش ابری ناموفق بود: "+msg;
    }
  }
  el("render-ai").onclick=()=>{
    const src=el("render-download").href;
    if(!src.startsWith("data:")) {el("render-caption").textContent="ابتدا رندر بگیرید.";return;}
    const key=localStorage.getItem("chare-pollen-key");
    if(!key) {
      el("ai-key-row").hidden=false;
      el("render-caption").textContent="برای ویرایش ابری با هوش مصنوعی یک کلید رایگان Pollinations لازم است؛ از پیوند بالا بگیرید و اینجا بچسبانید (کلید با sk_ یا pk_ شروع می‌شود).";
      el("ai-key").focus();
      return;
    }
    aiEnhance(src,key);
  };
  /* مقدار ذخیره‌شدهٔ مدل را نشان بده */
  el("ai-model").value=localStorage.getItem("chare-ai-model")||"kontext";
  el("ai-model").onchange=()=>localStorage.setItem("chare-ai-model",el("ai-model").value);
  el("ai-key-save").onclick=()=>{
    const value=el("ai-key").value.trim();
    if(!/^(sk_|pk_)/.test(value)) {
      el("render-caption").textContent="این مقدار کلید نیست؛ کلید Pollinations با sk_ یا pk_ شروع می‌شود (مثلاً sk_1a2b3c...). از enter.pollinations.ai بگیرید.";
      el("ai-key").select();
      return;
    }
    localStorage.setItem("chare-pollen-key",value);
    el("ai-key").value="";
    el("ai-key-row").hidden=true;
    el("render-ai").click();
  };
  const selected = () => state.items.find(item=>String(item.id)===el("items").value);
  function fields() {
    const item=selected();
    el("x").value=item ? item.x.toFixed(2) : "";
    el("z").value=item ? item.z.toFixed(2) : "";
    el("y").value=item ? (item.y??0).toFixed(2) : "";
    el("item-angle").value=item ? Math.round(((item.angle*180/Math.PI)%360+360)%360) : "";
    for(const id of ["x","y","z","item-angle","move","rotate","remove"]) el(id).disabled=!item;
  }
  function options(id) {
    const list=el("items");
    list.replaceChildren(new Option("انتخاب وسیله",""));
    for(const item of state.items) list.add(new Option(catalog[item.kind].label+" "+item.id,item.id));
    list.value=id==null ? "" : String(id);
    group.clear();
    el("edit-nudge").hidden=true;
    selection=id==null?null:{type:"object"};
    objectTravel=0;
    fields();
  }
  function roomFields() {
    el("rooms").replaceChildren(...rooms.map(room=>new Option(room.name,room.id)));
    el("rooms").value=String(state.id);

    el("room-name").value=state.name;
    const position=worldRooms().find(entry=>entry.room===state);
    el("room-x").value=Number(position.x.toFixed(2));
    el("room-z").value=Number(position.z.toFixed(2));
    el("width").min=el("depth").min=state.bath?1.5:2;
    el("width").value=state.width;
    el("depth").value=state.depth;
    for (const key of ["door","window"]) {
      const slider=el(key+"-position");
      slider.disabled=!state[key];
      slider.value=state[key+"Position"];
      slider.setAttribute("aria-valuetext",format.format(Number(slider.value))+" درصد");
      el(key).setAttribute("aria-pressed",String(state[key]));
      el(key).textContent=(state[key]?"حذف ":"افزودن ")+(key==="door"?"در":"پنجره");
    }
    el("delete-room").disabled=rooms.length===1 || state.items.length>0;
  }
  function activate(room) {
    state=room;
    roomFields();
    options();
    redraw();
  }
  el("rooms").onchange=()=>activate(rooms.find(room=>String(room.id)===el("rooms").value));
  el("add-room").onclick=()=>{
    const right=Math.max(...worldRooms().map(({room,x})=>x+room.width/2));
    const room=roomTemplate(nextRoom++,{door:true,x:right+2,z:2});
    rooms.push(room);
    activate(room);
    if (mode==="3d") display3D();
  };
  el("delete-room").onclick=()=>{
    if (rooms.length<=1 || state.items.length) return;
    rooms.splice(rooms.indexOf(state),1);
    activate(rooms[0]);
  };
  el("room-name").onchange=()=>{
    state.name=el("room-name").value.trim() || state.name;
    roomFields(); redraw();
  };
  for (const key of ["door","window"]) el(key).onclick=()=>{
    state[key]=!state[key];
    roomFields(); redraw();
  };
  for (const key of ["door","window"]) el(key+"-position").oninput=event=>{
    state[key+"Position"]=Number(event.target.value);
    event.target.setAttribute("aria-valuetext",format.format(Number(event.target.value))+" درصد");
    redraw();
  };
  el("light-angle").value=lightAngle;
  el("light-tone").value=lightTone;
  el("light-angle").oninput=event=>{lightAngle=Number(event.target.value);setLight();};
  el("light-tone").onchange=event=>{lightTone=event.target.value;setLight();};
  el("lighting").value=lightLevel;
  el("lighting").oninput=event=>{
    lightLevel=Number(event.target.value);
    setLight();
  };
  el("move-room").onclick=()=>{
    const x=el("room-x").valueAsNumber, z=el("room-z").valueAsNumber;
    if (!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>200||Math.abs(z)>200) {
      status("مختصات اتاق را بین منفی ۲۰۰ و مثبت ۲۰۰ متر وارد کنید.");
      return;
    }
    if (overlaps(state,x,z,state.width,state.depth)) {
      status("این موقعیت با اتاق دیگری هم‌پوشانی دارد."); return;
    }
    state.x=x;
    state.z=z;
    status("اتاق جابه‌جا شد.");
    redraw();
    if(mode==="3d") display3D();
  };
  let drag;
  function planPoint(event) {
    const bounds=plan.getBoundingClientRect();
    const scale=planScale(bounds.width,bounds.height);
    return {x:(event.clientX-bounds.left-bounds.width/2)/scale,
      z:(event.clientY-bounds.top-bounds.height/2)/scale};
  }
  const instructions={
    select:"روی کف، دیوار یا وسیله بزنید. برای جابه‌جایی دیوار، آن را در جهت عمود بکشید.",
    box:"روی صحنه کادر بکشید. با Shift کادر جدید را به انتخاب اضافه کنید.",
    room:"برای رسم اتاق، از یک گوشه تا گوشهٔ روبه‌رو بکشید.",
    bath:"محدودهٔ سرویس را روی پلان بکشید. روشویی و دوش همراه فضا اضافه می‌شوند.",
    wall:"از نقطهٔ شروع تا پایان دیوار بکشید. دیوار به راستای افقی یا عمودی می‌چسبد.",
    door:"مدل در را انتخاب کنید و روی دیوار بزنید. برای ویرایش، روی در موجود بزنید.",
    window:"ابعاد پنجره را تنظیم کنید و روی دیوار بزنید.",
    roof:"برای افزودن یا برداشتن سقف تخت، داخل اتاق بزنید."
  };
  function setHelp() {
    el("help").textContent=(mode==="plan" || isOpeningTool() || buildTool==="box")?instructions[buildTool]:"وسیله را انتخاب کنید و برای حرکت در سه محور یا چرخش، گیزمو را بکشید.";
  }
  function chooseTool(next) {
    buildTool=next; startPoint=endPoint=undefined;
    marquee=null;el("selection-rectangle").hidden=true;
    el("box-3d").hidden=mode!=="3d" || next!=="box";
    selectedOpening=undefined; syncDoorControls();
    document.querySelectorAll("[data-build]").forEach(button=>
      button.setAttribute("aria-pressed",String(button.dataset.build===next)));
    showOpeningControls();
    setHelp(); redraw();
  }
  document.querySelectorAll("[data-build]").forEach(button=>button.onclick=()=>chooseTool(button.dataset.build));
  function remember(undo) {
    historyStack.push(undo);
    el("build-undo").disabled=false;
  }
  el("build-undo").onclick=()=>{
    historyStack.pop()?.();
    el("build-undo").disabled=!historyStack.length;
    roomFields(); fields(); redraw();
    status("آخرین تغییر واگرد شد.");
  };
  const snap=value=>Math.round(value*4)/4;
  /* چسبیدن هوشمند به لبه‌های اتاق‌ها و نقاط دیوارها */
  let snapGuides=[];
  function snapCandidates() {
    const xs=[],zs=[];
    for(const {room,x,z} of layout().placed) {
      xs.push(x-room.width/2,x,x+room.width/2);
      zs.push(z-room.depth/2,z,z+room.depth/2);
    }
    for(const w of walls) { xs.push(w.a.x,w.b.x); zs.push(w.a.z,w.b.z); }
    return {xs,zs};
  }
  function smartSnap(point,threshold=.16,collect=true) {
    const {xs,zs}=snapCandidates(),guides=[];
    const pick=(list,value,axis)=>{
      let best=null,bestDist=threshold;
      for(const v of list) { const d=Math.abs(v-value); if(d<bestDist){bestDist=d;best=v;} }
      if(best!=null) { guides.push({axis,value:best}); return best; }
      return value;
    };
    const out={x:pick(xs,point.x,"x"),z:pick(zs,point.z,"z")};
    if(collect) snapGuides=guides;
    return out;
  }
  /* دستگیره‌های تغییر ابعاد اتاق فعال: چهار گوشه و چهار ضلع */
  let roomDrag=null;
  function buildPoint(point) {
    const {cx,cz}=layout();
    let result={x:snap(point.x+cx),z:snap(point.z+cz)};
    if(buildTool==="wall" && startPoint) {
      if(Math.abs(result.x-startPoint.x)>=Math.abs(result.z-startPoint.z)) result.z=startPoint.z;
      else result.x=startPoint.x;
    }
    result=smartSnap(result);
    return result;
  }
  function roomHandles(scale) {
    if(buildTool!=="select" || !state) return null;
    const entry=layout().placed.find(e=>e.room===state);
    if(!entry) return null;
    const w=state.width,d=state.depth,{x,z}=entry;
    return {x,z,w,d,radius:11/scale,points:{
      nw:{x:x-w/2,z:z-d/2},n:{x,z:z-d/2},ne:{x:x+w/2,z:z-d/2},
      e:{x:x+w/2,z},se:{x:x+w/2,z:z+d/2},s:{x,z:z+d/2},
      sw:{x:x-w/2,z:z+d/2},w:{x:x-w/2,z}}};
  }
  function applyRoomDrag(point) {
    const {room,key,orig}=roomDrag;
    const min=room.bath?1.5:2,max=12;
    const left=orig.x-orig.width/2,right=orig.x+orig.width/2;
    const top=orig.z-orig.depth/2,bottom=orig.z+orig.depth/2;
    const world={x:point.x+layout().cx,z:point.z+layout().cz};
    let edge={left,right,top,bottom};
    if(key.includes("w")) edge.left=world.x;
    if(key.includes("e")) edge.right=world.x;
    if(key.includes("n")) edge.top=world.z;
    if(key.includes("s")) edge.bottom=world.z;
    /* چسبیدن لبه‌های متحرک به شبکه و لبه‌های دیگر فضاها */
    snapGuides=[];
    for(const axis of ["x","z"]) {
      const kws=axis==="x"?["w","e"]:["n","s"];
      if(!key.includes(kws[0]) && !key.includes(kws[1])) continue;
      const value=axis==="x"?(key.includes("w")?edge.left:edge.right):(key.includes("n")?edge.top:edge.bottom);
      let best=null,bestDist=.16;
      for(const v of snapCandidates()[axis==="x"?"xs":"zs"]) {
        const d=Math.abs(v-value); if(d<bestDist){bestDist=d;best=v;}
      }
      const grid=snap(value);
      const chosen=best!=null?best:grid;
      if(best!=null) snapGuides.push({axis,value:best});
      if(axis==="x") { if(key.includes("w")) edge.left=chosen; else edge.right=chosen; }
      else { if(key.includes("n")) edge.top=chosen; else edge.bottom=chosen; }
    }
    edge.left=Math.min(edge.left,right-min); edge.right=Math.max(edge.right,left+min);
    edge.top=Math.min(edge.top,bottom-min); edge.bottom=Math.max(edge.bottom,top+min);
    if(edge.right-edge.left>max) { if(key.includes("w")) edge.left=edge.right-max; else edge.right=edge.left+max; }
    if(edge.bottom-edge.top>max) { if(key.includes("n")) edge.top=edge.bottom-max; else edge.bottom=edge.top+max; }
    room.x=(edge.left+edge.right)/2; room.width=edge.right-edge.left;
    room.z=(edge.top+edge.bottom)/2; room.depth=edge.bottom-edge.top;
    room.items.forEach(item=>clamp(item,room));
    roomFields();
  }
  /* چسبیدن آیتم در حال جابه‌جایی به دیوارها و وسایل دیگر همان اتاق */
  function snapItem(item,room) {
    const {width,depth}=catalog[item.kind];
    const c=Math.abs(Math.cos(item.angle)),s=Math.abs(Math.sin(item.angle));
    const hw=(width*c+depth*s)/2,hd=(width*s+depth*c)/2;
    const bx={lo:room.x+item.x-hw,hi:room.x+item.x+hw};
    const bz={lo:room.z+item.z-hd,hi:room.z+item.z+hd};
    const xCands=[room.x-room.width/2,room.x+room.width/2,room.x-hw,room.x+hw];
    const zCands=[room.z-room.depth/2,room.z+room.depth/2,room.z-hd,room.z+hd];
    for(const other of room.items) {
      if(other===item) continue;
      const {width:ow,depth:od}=catalog[other.kind];
      const oc=Math.abs(Math.cos(other.angle)),os=Math.abs(Math.sin(other.angle));
      const ohw=(ow*oc+od*os)/2,ohd=(ow*os+od*oc)/2;
      const cx2=room.x+other.x,cz2=room.z+other.z;
      xCands.push(cx2-ohw-hw,cx2+ohw+hw,cx2-ohw+hw,cx2+ohw-hw,cx2);
      zCands.push(cz2-ohd-hd,cz2+ohd+hd,cz2-ohd+hd,cz2+ohd-hd,cz2);
    }
    snapGuides=[];
    const seek=(cands,values)=>{
      let best=null,bestFrom=null,bestDist=.1;
      for(const value of values) for(const v of cands) {
        const d=Math.abs(v-value);
        if(d<bestDist){bestDist=d;best=v;bestFrom=value;}
      }
      return best==null?null:{delta:best-bestFrom,at:best};
    };
    const gx=seek(xCands,[bx.lo,bx.hi,(bx.lo+bx.hi)/2]);
    if(gx){item.x+=gx.delta;snapGuides.push({axis:"x",value:gx.at});}
    const gz=seek(zCands,[bz.lo,bz.hi,(bz.lo+bz.hi)/2]);
    if(gz){item.z+=gz.delta;snapGuides.push({axis:"z",value:gz.at});}
  }
  function commitBuild(a,b) {
    const width=Math.abs(a.x-b.x),depth=Math.abs(a.z-b.z);
    if(buildTool==="wall") {
      if(width+depth<.5) { status("دیوار باید دست‌کم نیم متر باشد."); return; }
      const wall={a,b}; walls.push(wall);
      remember(()=>walls.splice(walls.indexOf(wall),1));
      status("دیوار رسم شد."); return;
    }
    const bath=buildTool==="bath";
    if(Math.min(width,depth)<(bath?1.5:2) || Math.max(width,depth)>12) {
      status(bath?"ابعاد سرویس باید بین ۱٫۵ و ۱۲ متر باشد.":"ابعاد اتاق باید بین ۲ و ۱۲ متر باشد."); return;
    }
    const x=(a.x+b.x)/2,z=(a.z+b.z)/2;
    if(overlaps(null,x,z,width,depth)) { status("این محدوده با فضای دیگری هم‌پوشانی دارد."); return; }
    const room=roomTemplate(nextRoom++,{x,z,width,depth,bath});
    if(bath) room.name="سرویس بهداشتی";
    rooms.push(room); activate(room);
    remember(()=>{
      if(rooms.length<=1 || !rooms.includes(room)) return;
      rooms.splice(rooms.indexOf(room),1);
      if(state===room) state=rooms[0];
    });
    status(bath?"سرویس بهداشتی رسم شد.":"اتاق رسم شد.");
  }
  function placeOpening(point, hitEdge, hitOpening) {
    const {cx,cz}=layout(), x=point.x+cx, z=point.z+cz;
    const nearby=edges().map(edge=>({edge,at:edge.horizontal?x:z,
      distance:Math.abs((edge.horizontal?z:x)-edge.fixed)}))
      .filter(({edge,at,distance})=>at>=edge.lo-.001 && at<=edge.hi+.001 && distance<.35 &&
        (!hitEdge || (edge.horizontal===hitEdge.horizontal && Math.abs(edge.fixed-hitEdge.fixed)<.001)))
      .sort((a,b)=>a.distance-b.distance)[0];
    if(!nearby) { status("روی یک دیوار بزنید."); return; }
    const {edge,at}=nearby;
    const window=buildTool==="window";
    const existing=hitOpening || openings.find(door=>(door.kind==="window")===window && door.horizontal===edge.horizontal &&
      Math.abs(door.fixed-edge.fixed)<.001 && Math.abs(door.at-at)<door.width/2+.16);
    if(existing) {
      if((existing.kind==="window")!==window) {status("ابزار متناسب با بازشو را انتخاب کنید.");return;}
      selectedOpening=existing;
      syncDoorControls();
      status(window?"پنجره انتخاب شد. مدل و ابعاد آن را تغییر دهید.":"در انتخاب شد. مدل، عرض یا وضعیت آن را تغییر دهید.");
      redraw();
      return;
    }
    const spec=openingSpec(window);
    if(!spec) return;
    const inset=spec.width/2+.05;
    if(edge.hi-edge.lo<2*inset) {status("عرض بازشو از طول دیوار بیشتر است.");return;}
    const cut={...spec,horizontal:edge.horizontal,fixed:edge.fixed,
      at:Math.max(edge.lo+inset,Math.min(edge.hi-inset,snap(at)))};
    if(openingOverlaps(cut)) {status("این بازشو با بازشوی دیگری هم‌پوشانی دارد.");return;}
    openings.push(cut);
    selectedOpening=cut;
    remember(()=>{openings.splice(openings.indexOf(cut),1);if(selectedOpening===cut) selectedOpening=undefined;syncDoorControls();});
    syncDoorControls();
    status(window?"پنجره نصب شد.":"در نصب شد."); redraw();
  }
  function openingSpec(window) {
    if(!window) return {kind:"door",style:el("door-style").value,width:Number(el("door-width").value),
      bottom:0,top:2.1,open:el("door-open").value==="open"};
    if(["window-width","window-height","window-sill"].some(id=>!el(id).reportValidity() || !el(id).value)) return null;
    const bottom=Number(el("window-sill").value), top=bottom+Number(el("window-height").value);
    if(top>2.6) {status("بالای پنجره باید پایین‌تر از ۲٫۶ متر باشد.");return null;}
    return {kind:"window",style:el("window-style").value,width:Number(el("window-width").value),bottom,top};
  }
  function openingOverlaps(opening,except) {
    return [...openings,...legacyOpenings()].some(other=>other!==except && other.horizontal===opening.horizontal &&
      Math.abs(other.fixed-opening.fixed)<.001 && Math.abs(other.at-opening.at)<(other.width+opening.width)/2+.04);
  }
  function showOpeningControls() {
    el("door-tools").hidden=buildTool!=="door";
    el("window-tools").hidden=buildTool!=="window";
    el("view").classList.toggle("placing-opening",isOpeningTool());
  }
  function syncDoorControls() {
    const window=selectedOpening?.kind==="window";
    el("delete-opening").disabled=!selectedOpening || window;
    el("delete-window").disabled=!window;
    if(!selectedOpening) return;
    if(window) {
      el("window-style").value=selectedOpening.style;
      el("window-width").value=selectedOpening.width;
      el("window-sill").value=selectedOpening.bottom;
      el("window-height").value=(selectedOpening.top-selectedOpening.bottom).toFixed(2);
    } else {
      el("door-style").value=selectedOpening.style??"passage";
      el("door-width").value=String(selectedOpening.width);
      el("door-open").value=selectedOpening.open?"open":"closed";
    }
  }
  for(const id of ["door-style","door-width","door-open","window-style","window-width","window-height","window-sill"]) el(id).onchange=()=>{
    const opening=selectedOpening;
    if(!opening) return;
    const spec=openingSpec(opening.kind==="window");
    if(!spec) {syncDoorControls();return;}
    const inset=spec.width/2+.05;
    const fits=edges().some(edge=>edge.horizontal===opening.horizontal &&
      Math.abs(edge.fixed-opening.fixed)<.001 && opening.at-inset>=edge.lo-.001 && opening.at+inset<=edge.hi+.001);
    if(!fits || openingOverlaps({...opening,...spec},opening)) {status("این اندازه با موقعیت بازشو سازگار نیست.");syncDoorControls();return;}
    const before={...opening};
    Object.assign(opening,spec);
    remember(()=>{Object.assign(opening,before);syncDoorControls();});
    redraw();
  };
  function deleteOpening() {
    const opening=selectedOpening;
    if(!opening) return;
    const index=openings.indexOf(opening);
    openings.splice(index,1);
    selectedOpening=undefined;
    remember(()=>{openings.splice(index,0,opening);selectedOpening=opening;syncDoorControls();});
    syncDoorControls(); redraw();
  }
  el("delete-opening").onclick=deleteOpening;
  el("delete-window").onclick=deleteOpening;
  function planHandles() {
    const item=selected();
    if(buildTool!=="select" || !item) return null;
    const room=layout().placed.find(entry=>entry.room===state);
    const origin={x:room.x+item.x,z:room.z+item.z};
    const scale=planScale(plan.clientWidth,plan.clientHeight);
    const {width,depth}=catalog[item.kind];
    const c=Math.abs(Math.cos(item.angle)), s=Math.abs(Math.sin(item.angle));
    const xReach=(width*c+depth*s)/2+20/scale;
    const zReach=(width*s+depth*c)/2+20/scale;
    return {origin,moveX:{x:origin.x+xReach,z:origin.z},
      moveZ:{x:origin.x,z:origin.z+zReach},rotate:{x:origin.x,z:origin.z-zReach},radius:16/scale};
  }
  plan.addEventListener("wheel",event=>{
    event.preventDefault();
    planZoom=Math.max(.6,Math.min(2.5,planZoom*(event.deltaY<0?1.12:1/1.12)));
    redraw();
  },{passive:false});
  plan.ondblclick=event=>{
    planZoom=1;
    redraw();
  };
  plan.onpointerdown=event=>{
    if (event.button!==0) return;
    if(buildTool==="box") {beginMarquee(event);return;}
    const point=planPoint(event);
    const target=layout().placed.find(({room,x,z})=>
      Math.abs(point.x-x)<=room.width/2 && Math.abs(point.z-z)<=room.depth/2);
    if(isOpeningTool()) { placeOpening(point); return; }
    if(buildTool==="roof") {
      if(!target) { status("داخل یک اتاق بزنید."); return; }
      const room=target.room,previous=room.roof!==false;
      room.roof=!previous; remember(()=>{room.roof=previous;});
      status(room.roof?"سقف تخت اضافه شد.":"سقف برداشته شد."); redraw(); return;
    }
    if(buildTool!=="select") {
      startPoint=endPoint=buildPoint(point);
      plan.setPointerCapture(event.pointerId); redraw(); return;
    }
    /* اولویت با دستگیره‌های تغییر ابعاد اتاق فعال */
    const scaleNow=planScale(plan.clientWidth,plan.clientHeight);
    const rh=roomHandles(scaleNow);
    if(rh) {
      const rhKey=Object.keys(rh.points).find(k=>
        Math.hypot(point.x-rh.points[k].x,point.z-rh.points[k].z)<=rh.radius);
      if(rhKey) {
        roomDrag={room:state,key:rhKey,pointer:event.pointerId,
          orig:{x:state.x,z:state.z,width:state.width,depth:state.depth}};
        plan.setPointerCapture(event.pointerId);
        status("گوشه یا ضلع را بکشید؛ به لبه‌های دیگر فضاها می‌چسبد.");
        return;
      }
    }
    const handles=planHandles();
    if(handles) {
      const axis=["moveX","moveZ","rotate"].find(key=>
        Math.hypot(point.x-handles[key].x,point.z-handles[key].z)<=handles.radius);
      if(axis) {
        const item=selected(),{origin}=handles;
        drag={item,axis,origin,initialX:item.x,initialZ:item.z,angle:item.angle,pointer:event.pointerId,x:point.x-item.x,z:point.z-item.z,
          initialAngle:Math.atan2(point.z-origin.z,point.x-origin.x)};
        plan.setPointerCapture(event.pointerId);
        return;
      }
    }
    const {cx,cz}=layout(), wx=point.x+cx,wz=point.z+cz;
    const edge=wallSegments().map(segment=>({segment,dist:Math.abs((segment.horizontal?wz:wx)-segment.fixed)}))
      .filter(({segment,dist})=>dist<.16 && (segment.horizontal?wx:wz)>=segment.lo-.001 && (segment.horizontal?wx:wz)<=segment.hi+.001)
      .sort((a,b)=>a.dist-b.dist)[0]?.segment;
    if(edge) {
      selectWall(edge);
      wallDrag={pointer:event.pointerId,start:edge.horizontal?event.clientY:event.clientX,delta:0,scale:planScale(plan.clientWidth,plan.clientHeight)};
      plan.setPointerCapture(event.pointerId);
      return;
    }
    if (!target) {
      const floor=automaticFloors().find(f=>Math.abs(wx-f.x)<f.width/2 && Math.abs(wz-f.z)<f.depth/2);
      if(floor) selectFloor({key:floorKey(floor)});
      else {options();redraw();}
      return;
    }
    if (target.room!==state) activate(target.room);
    const local={x:point.x-target.x,z:point.z-target.z};
    const item=ordered(state).reverse().find(candidate=>{
      const {width,depth}=catalog[candidate.kind];
      const x=local.x-candidate.x, z=local.z-candidate.z;
      const c=Math.cos(candidate.angle), s=Math.sin(candidate.angle);
      return Math.abs(x*c-z*s)<=width/2 && Math.abs(x*s+z*c)<=depth/2;
    });
    options(item?.id);
    redraw();
    if (!item) {selectFloor({room:target.room});return;}
    drag={item,initialX:item.x,initialZ:item.z,angle:item.angle,pointer:event.pointerId, x:point.x-item.x, z:point.z-item.z};
    plan.setPointerCapture(event.pointerId);
  };
  plan.onpointerup=event=>{
    if(marquee) {endMarquee(event);return;}
    if(roomDrag?.pointer===event.pointerId) {
      const {room,orig}=roomDrag;
      roomDrag=null; snapGuides=[];
      const changed=room.x!==orig.x||room.z!==orig.z||room.width!==orig.width||room.depth!==orig.depth;
      if(changed) {
        if(overlaps(room,room.x,room.z,room.width,room.depth)) {
          Object.assign(room,orig);
          status("ابعاد جدید با اتاق دیگری هم‌پوشانی دارد.");
        } else {
          remember(()=>{Object.assign(room,orig);room.items.forEach(item=>clamp(item,room));});
          status("ابعاد اتاق به‌روز شد.");
        }
      }
      roomFields(); fields(); redraw(); return;
    }
    if(wallDrag?.pointer===event.pointerId) {
      const {delta}=wallDrag;
      wallDrag=null;
      if(delta) moveWall(delta);
      redraw();return;
    }
    if(drag?.pointer===event.pointerId) {
      const {item,initialX,initialZ,angle}=drag;
      if(item.x!==initialX || item.z!==initialZ || item.angle!==angle)
        remember(()=>Object.assign(item,{x:initialX,z:initialZ,angle}));
      drag=undefined;
      return;
    }
    if(!startPoint) return;
    const first=startPoint,last=buildPoint(planPoint(event));
    startPoint=endPoint=undefined;
    commitBuild(first,last); redraw();
  };
  plan.onpointermove=event=>{
    if(marquee) {drawMarquee(event);return;}
    if(roomDrag?.pointer===event.pointerId) {
      applyRoomDrag(planPoint(event));
      fields(); queueRedraw(); return;
    }
    if(wallDrag?.pointer===event.pointerId) {
      const segment=wallSelection();
      wallDrag.delta=Math.round(((segment.horizontal?event.clientY:event.clientX)-wallDrag.start)/wallDrag.scale*100)/100;
      queueRedraw();return;
    }
    if(startPoint) {endPoint=buildPoint(planPoint(event));queueRedraw();return;}
    if (drag?.pointer!==event.pointerId) return;
    const point=planPoint(event);
    if(drag.axis==="rotate") {
      const angle=Math.atan2(point.z-drag.origin.z,point.x-drag.origin.x);
      drag.item.angle=drag.angle-(angle-drag.initialAngle);
    } else {
      if(drag.axis!=="moveZ") drag.item.x=point.x-drag.x;
      if(drag.axis!=="moveX") drag.item.z=point.z-drag.z;
    }
    clamp(drag.item);
    const ownerRoom=rooms.find(room=>room.items.includes(drag.item));
    if(ownerRoom && !drag.axis) snapItem(drag.item,ownerRoom);
    objectTravel=Math.hypot(drag.item.x-drag.initialX,drag.item.z-drag.initialZ);
    fields(); queueRedraw();
  };
  plan.onlostpointercapture=()=>{drag=startPoint=endPoint=undefined;wallDrag=null;roomDrag=null;snapGuides=[];cancelMarquee();redraw();};
  el("resize").onclick=()=>{
    const width=el("width"),depth=el("depth");
    if(!width.reportValidity()||!depth.reportValidity()||!width.value||!depth.value) return;
    const w=Number(width.value), d=Number(depth.value);
    const {x,z}=worldRooms().find(entry=>entry.room===state);
    const centerX=x+(w-state.width)/2, centerZ=z+(d-state.depth)/2;
    if (overlaps(state,centerX,centerZ,w,d)) {
      status("ابعاد جدید با اتاق دیگری هم‌پوشانی دارد."); return;
    }
    state.x=centerX; state.z=centerZ;
    state.width=w; state.depth=d;
    roomFields();
    if(mode==="3d") display3D();
    state.items.forEach(clamp);
    redraw(); fields();
  };
  el("studio-catalog").innerHTML = Object.entries(catalog).map(([kind, item]) =>
    '<button data-kind="'+kind+'"><img src="'+item.image+'" alt="" loading="lazy"><b>'+
    item.label+'</b><span class="price">'+format.format(item.price)+' تومان'+(item.per==="sqm"?" / متر مربع":"")+'</span>'+
    (item.per==="sqm"?'<small>اعمال روی '+(item.surface==="wall"?"دیوار":"کف")+'</small>':'<small>'+format.format(item.width)+' × '+format.format(item.depth)+' متر</small>')+'</button>'
  ).join("");
  const categoryIcons={
    all:'<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
    sofas:'<path d="M5 11V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4"/><path d="M3 13a2 2 0 0 1 4 0v1h10v-1a2 2 0 0 1 4 0v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M6 18v1M18 18v1"/>',
    chairs:'<path d="M7 4v8h10"/><path d="M7 8l-2 12M17 12v8"/><path d="M7 12a4 4 0 0 0 4 4"/>',
    tables:'<rect x="3" y="5" width="18" height="4" rx="1.5"/><path d="M5 9v11M19 9v11M9 14h6"/>',
    rugs:'<rect x="4" y="6" width="16" height="12" rx="2"/><rect x="7" y="9" width="10" height="6" rx="1"/><path d="M2 8v2M2 14v2M22 8v2M22 14v2"/>',
    decor:'<path d="M8 4h8l-1 5a4.5 4.5 0 0 1 3 4.24V19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-5.76A4.5 4.5 0 0 1 9 9z"/><path d="M9 13h6"/>',
    wallpaper:'<rect x="5" y="3" width="6" height="18" rx="3"/><path d="M11 7h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H11"/>',
    tile:'<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M4 12h16M12 4v16"/>',
    flooring:'<path d="M3 8l9-4 9 4-9 4z"/><path d="M3 13l9 4 9-4"/><path d="M3 18l9 4 9-4"/>',
    beds:'<path d="M3 18v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5"/><path d="M3 18h18"/><path d="M3 18v2M21 18v2"/><path d="M6 11V7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4"/>',
    storage:'<rect x="5" y="3" width="14" height="17" rx="1.5"/><path d="M12 3v17"/><path d="M9.5 11.5h.8M13.7 11.5h.8"/><path d="M7 20v1.5M17 20v1.5"/>',
    media:'<rect x="2.5" y="5" width="19" height="12" rx="2"/><path d="M9 21h6M12 17v4"/>',
    dining:'<path d="M4 3v6a2 2 0 0 0 2 2 2 2 0 0 0 2-2V3"/><path d="M6 3v18"/><path d="M18 3c-1.8 0-2.8 2.2-2.8 4.6V11H18v10"/><path d="M18 3v18"/>',
    kitchen:'<rect x="3" y="9" width="18" height="11" rx="1"/><path d="M3 14h18"/><path d="M7 20v1M17 20v1"/><path d="M9.5 11.5h1.5M13 11.5h1.5"/><path d="M7 9V5.5h7V9"/>',
    bath:'<path d="M4 13h16v1.5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M6 13V5.5a2 2 0 0 1 4 0"/><path d="M7 19.5 6 21M17 19.5 18 21"/>'
  };
  const categories={all:"همهٔ اشیا",sofas:"مبل",chairs:"صندلی",tables:"میز",beds:"تخت خواب",storage:"کمد",
    media:"تلویزیون",dining:"ناهارخوری",kitchen:"کابینت",bath:"سرویس بهداشتی",rugs:"فرش",decor:"دکوری و رومیزی",
    wallpaper:"کاغذ دیواری",tile:"سرامیک و سنگ",flooring:"کف‌پوش"};
  let objectCategory="all";
  const roomPresets={
    living:  {label:"پذیرایی",      image:"media/living-room.webp"},
    dining:  {label:"ناهارخوری",    image:"media/dining.webp"},
    bedroom: {label:"اتاق خواب",    image:"media/bedroom.webp"},
    kitchen: {label:"آشپزخانه",     image:"media/room-kitchen.webp"},
    bath:    {label:"حمام و سرویس", image:"media/room-bath.webp"},
    kids:    {label:"اتاق کودک",    image:"media/room-kids.webp"}
  };
  let objectRoom="living";
  el("room-categories").innerHTML=Object.entries(roomPresets).map(([key,room])=>
    '<button data-object-room="'+key+'" aria-pressed="'+(key===objectRoom)+'" title="'+room.label+'" aria-label="'+room.label+'">'+
    '<img src="'+room.image+'" alt="" loading="lazy"><span>'+room.label+'</span></button>').join("");
  el("room-categories").onclick=event=>{
    const button=event.target.closest("[data-object-room]");
    if(!button) return;
    objectRoom=button.dataset.objectRoom;
    document.querySelectorAll("[data-object-room]").forEach(tab=>tab.setAttribute("aria-pressed",String(tab===button)));
    filterObjects();
  };
  el("object-categories").innerHTML=Object.entries(categories).map(([key,label])=>
    '<button data-object-category="'+key+'" aria-pressed="'+(key==="all")+'" title="'+label+'" aria-label="'+label+'">'+
    '<svg viewBox="0 0 24 24" aria-hidden="true">'+(categoryIcons[key]||"")+'</svg><span>'+label+'</span></button>').join("");
  function filterObjects() {
    const query=normalizeText(el("object-search").value);
    let count=0;
    document.querySelectorAll("#studio-catalog [data-kind]").forEach(card=>{
      const item=catalog[card.dataset.kind];
      const visible=(objectRoom==="all" || (item.rooms||[]).includes(objectRoom)) &&
        (objectCategory==="all" || objectCategory===item.category) &&
        query.split(/\s+/).every(word=>normalizeText(item.label+" "+item.finish).includes(word));
      card.hidden=!visible;
      if(visible) count++;
    });
    el("catalog-empty").hidden=count>0;
    const title=el("catalog-title");
    if(title) {
      const roomLabel=objectRoom==="all"?"همهٔ فضاها":(roomPresets[objectRoom]&&roomPresets[objectRoom].label);
      title.textContent=objectCategory==="all"?roomLabel:roomLabel+" · "+(categories[objectCategory]||"");
    }
  }
  filterObjects();
  el("object-search").oninput=filterObjects;
  el("object-categories").onclick=event=>{
    const button=event.target.closest("[data-object-category]");
    if(!button) return;
    objectCategory=button.dataset.objectCategory;
    document.querySelectorAll("[data-object-category]").forEach(tab=>tab.setAttribute("aria-pressed",String(tab===button)));
    filterObjects();
  };
  document.querySelectorAll("[data-kind]").forEach(button=>button.onclick=()=>{
    const product=catalog[button.dataset.kind];
    if(product.surface) {
      if(product.surface==="wall") {
        const wall=wallSelection();
        if(wall) {
          for(const segment of pairedWalls(wall)) {
            if(segment.wall) segment.wall.finish=product.applyKey;
            else (segment.room.wallFinishes??={})[segment.side]=product.applyKey;
          }
          status(product.label+" روی دیوار انتخاب‌شده اعمال شد.");
        } else {
          state.wallFinishes={north:product.applyKey,south:product.applyKey,east:product.applyKey,west:product.applyKey};
          status(product.label+" روی همهٔ دیوارهای «"+state.name+"» اعمال شد. برای یک دیوار، ابتدا آن را انتخاب کنید.");
        }
      } else {
        if(selection?.type==="floor") {
          if(selection.room) selection.room.floorFinish=product.applyKey;
          else floorFinishes[selection.key]=product.applyKey;
          status(product.label+" روی کف انتخاب‌شده اعمال شد.");
        } else {
          state.floorFinish=product.applyKey;
          status(product.label+" روی کف «"+state.name+"» اعمال شد. برای کف دیگر، ابتدا آن را انتخاب کنید.");
        }
      }
      redraw(); return;
    }
    const item={id:nextId++,kind:button.dataset.kind,x:0,z:0,angle:0};
    if(catalog[item.kind].hang) item.y=catalog[item.kind].hang;
    const {width,depth,textile}=catalog[item.kind];
    if (!textile) {
      const fits = (x,z) => state.items.every(other => {
        const product = catalog[other.kind];
        if (product.textile) return true;
        const rotated = Math.round(other.angle/(Math.PI/2)) % 2 !== 0;
        const otherWidth = rotated ? product.depth : product.width;
        const otherDepth = rotated ? product.width : product.depth;
        return Math.abs(x-other.x) >= (width+otherWidth)/2+.12 ||
          Math.abs(z-other.z) >= (depth+otherDepth)/2+.12;
      });
      const x = (state.width-width)/2, z = (state.depth-depth)/2;
      const spots = [0,x/2,-x/2,x,-x].flatMap(px =>
        [0,-z/2,z/2,-z,z].map(pz=>[px,pz]));
      const available = spots.find(([px,pz])=>fits(px,pz));
      if (available) [item.x,item.z] = available;
    }
    state.items.push(item); clamp(item); roomFields(); options(item.id);
    if(buildTool!=="select") chooseTool("select");
    status(catalog[item.kind].label+" به اتاق فعال اضافه شد."); redraw();
  });
  el("items").onchange=()=>{group.clear();el("edit-nudge").hidden=true;selection=selected()?{type:"object"}:null;objectTravel=0;fields();redraw();};
  el("move").onclick=()=>{
    const item=selected();
    if(!item || !el("x").value || !el("z").value) return;
    if(!el("y").reportValidity() || !el("item-angle").reportValidity()) return;
    const before={x:item.x,y:item.y,z:item.z,angle:item.angle};
    remember(()=>Object.assign(item,before));
    item.x=Number(el("x").value); item.z=Number(el("z").value);
    item.y=Number(el("y").value);
    item.angle=Number(el("item-angle").value)*Math.PI/180;
    clamp(item); redraw(); fields();
  };
  el("rotate").onclick=()=>editObjects("rotate");
  function viewportPoint(event) {
    const bounds=el("editor-viewport").getBoundingClientRect();
    return {x:event.clientX-bounds.left,z:event.clientY-bounds.top};
  }
  function beginMarquee(event) {
    if(event.button!==0) return;
    marquee={first:viewportPoint(event),pointer:event.pointerId,add:event.shiftKey};
    event.currentTarget.setPointerCapture(event.pointerId);
    drawMarquee(event);
  }
  function boxBounds(a,b) {
    return {left:Math.min(a.x,b.x),right:Math.max(a.x,b.x),top:Math.min(a.z,b.z),bottom:Math.max(a.z,b.z)};
  }
  function drawMarquee(event) {
    if(marquee?.pointer!==event.pointerId) return;
    const rect=boxBounds(marquee.first,viewportPoint(event));
    const overlay=el("selection-rectangle");
    Object.assign(overlay.style,{left:rect.left+"px",top:rect.top+"px",width:(rect.right-rect.left)+"px",height:(rect.bottom-rect.top)+"px"});
    overlay.hidden=false;
  }
  function cancelMarquee() {
    marquee=null;
    el("selection-rectangle").hidden=true;
  }
  function endMarquee(event) {
    if(marquee?.pointer!==event.pointerId) return;
    const rect=boxBounds(marquee.first,viewportPoint(event)),keep=marquee.add?[...group,selected()?.id]:[];
    options();
    keep.filter(id=>id!=null).forEach(id=>group.add(id));
    if(mode==="plan") {
      const w=plan.clientWidth,h=plan.clientHeight,scale=planScale(w,h);
      for(const {room,x,z} of layout().placed) for(const item of room.items) {
        const {width,depth}=catalog[item.kind],c=Math.abs(Math.cos(item.angle)),s=Math.abs(Math.sin(item.angle));
        const cx=w/2+(x+item.x)*scale,cz=h/2+(z+item.z)*scale;
        const dx=(width*c+depth*s)*scale/2,dz=(width*s+depth*c)*scale/2;
        if(cx+dx>=rect.left && cx-dx<=rect.right && cz+dz>=rect.top && cz-dz<=rect.bottom) group.add(item.id);
      }
    } else {
      for(const item of projectSceneItems()) if(item.x>=rect.left && item.x<=rect.right && item.z>=rect.top && item.z<=rect.bottom) group.add(item.id);
    }
    cancelMarquee();redraw();
  }
  const box3d=el("box-3d");
  box3d.onpointerdown=beginMarquee;
  box3d.onpointermove=drawMarquee;
  box3d.onpointerup=endMarquee;
  box3d.onlostpointercapture=cancelMarquee;

  function editTargets() {
    if(group.size) return rooms.flatMap(room=>room.items.filter(item=>group.has(item.id)).map(item=>({room,item})));
    return selected()?[{room:state,item:selected()}]:[];
  }
  function editObjects(action,dx=0,dz=0) {
    const targets=editTargets();
    if(!targets.length) return;
    if(action==="delete") {
      const old=new Map(targets.map(({room})=>[room,[...room.items]]));
      for(const {room,item} of targets) room.items.splice(room.items.indexOf(item),1);
      remember(()=>{for(const [room,items] of old) room.items=items;options();});
      options();roomFields();status("وسایل انتخاب‌شده حذف شدند.");redraw();return;
    }
    if(action==="duplicate") {
      const copies=targets.map(({room,item})=>{
        const copy={...item,id:nextId++,x:item.x+.25,z:item.z+.25};
        clamp(copy,room);
        if(copy.x===item.x && copy.z===item.z) {copy.x-=.25;copy.z-=.25;clamp(copy,room);}
        room.items.push(copy);return {room,item:copy};
      });
      remember(()=>{for(const {room,item} of copies) {
        const i=room.items.indexOf(item);if(i>=0) room.items.splice(i,1);
      }options();});
      options(copies.length===1 && copies[0].room===state?copies[0].item.id:undefined);
      if(copies.length>1) copies.forEach(({item})=>group.add(item.id));
      status("از انتخاب نسخهٔ تازه ساخته شد.");redraw();return;
    }
    const before=targets.map(({item})=>({item,x:item.x,z:item.z,angle:item.angle}));
    for(const {room,item} of targets) {
      if(action==="rotate") item.angle=(item.angle+Math.PI/2)%(2*Math.PI);
      else {item.x+=dx;item.z+=dz;}
      clamp(item,room);
    }
    remember(()=>{for(const {item,...position} of before) Object.assign(item,position);});
    fields();redraw();
  }
  function deleteSelection() {
    const wall=wallSelection()?.wall;
    if(!wall) {editObjects("delete");return;}
    const i=walls.indexOf(wall), before=[...openings];
    const valid=(opening)=>edges().some(edge=>edge.horizontal===opening.horizontal &&
      near(edge.fixed,opening.fixed) && edge.lo<=opening.at-opening.width/2+.001 && edge.hi>=opening.at+opening.width/2-.001);
    const previouslySupported=before.filter(valid);
    walls.splice(i,1);
    const remaining=before.filter(opening=>!previouslySupported.includes(opening) || valid(opening));
    openings.splice(0,openings.length,...remaining);
    remember(()=>{walls.splice(i,0,wall);openings.splice(0,openings.length,...before);});
    options();redraw();status("دیوار مستقل حذف شد.");
  }
  el("remove").onclick=deleteSelection;
  el("edit-delete").onclick=deleteSelection;
  const editDirections={up:[0,-.1],down:[0,.1],left:[-.1,0],right:[.1,0]};
  document.querySelectorAll("[data-nudge]").forEach(button=>button.onclick=()=>editObjects("move",...editDirections[button.dataset.nudge]));
  el("edit-move").onclick=()=>{
    if(group.size) {el("edit-nudge").hidden=!el("edit-nudge").hidden;return;}
    chooseTool("select");
    el("item-panel").open=true;
    el("x").focus();
  };
  el("edit-rotate").onclick=()=>editObjects("rotate");
  el("edit-duplicate").onclick=()=>editObjects("duplicate");
  el("edit-clear").onclick=()=>{options();redraw();};
  window.addEventListener("keydown",event=>{
    if(el("scan-dialog").open || el("render-dialog").open || event.target.closest?.("input, select, textarea, [contenteditable]")) return;
    const key=event.key.toLowerCase(), modifier=event.ctrlKey || event.metaKey;
    if(modifier && key==="z" && !el("build-undo").disabled) {event.preventDefault();el("build-undo").click();return;}
    if(modifier && key==="d" && editTargets().length) {event.preventDefault();editObjects("duplicate");return;}
    if(modifier || event.altKey) return;
    if(key==="escape") {options();chooseTool("select");return;}
    if(key==="b") {chooseTool("box");return;}
    if(key==="delete") {deleteSelection();return;}
    if(key==="r") {editObjects("rotate");return;}
    if(key.startsWith("arrow") && editDirections[key.slice(5)] && editTargets().length) {event.preventDefault();editObjects("move",...editDirections[key.slice(5)]);}
  });
  const floorColors={oak:"#e4c7a0",walnut:"#c4a180",stone:"#e5dcd1",tile:"#d7e8e9",
    parquet:"#d9b384",herringbone:"#cf9f63",patternTile:"#bcd8d6",concrete:"#c9c6c0"};
  const wallColors={sage:"#667b63",sand:"#9c7857",clay:"#ab624c",
    plasterCream:"#bfae8c",plasterGray:"#8f8b83",plasterBlush:"#b08d7f",
    plasterMist:"#7f9499",plasterOlive:"#96a082",
    stuccoWhite:"#a9a396",plasteredWall:"#9d9484",plasterYellow:"#a08a52",
    plasterRed:"#9c5f4c",plasterBlue:"#5f7a8c",
    wallpaperStripes:"#8ba07e",wallpaperBotanic:"#7d9168",subwayTile:"#b8b0a1",marble:"#a89e8f"};
  function selectWall(segment) {
    options();
    selection={type:"wall",wall:segment.wall,room:segment.room,side:segment.side};
    lastWallDelta=0;
    el("wall-distance").value="0";
    redraw();
  }
  function selectFloor(floor) {
    if(floor.room) {state=floor.room;roomFields();}
    options();
    selection={type:"floor",...floor};
    redraw();
  }
  function selectionFields() {
    const title=el("selection-title"), measure=el("selection-measure"), finish=el("selected-finish");
    const wall=wallSelection(), item=selected();
    const floor=selection?.type==="floor"?selection:null;
    const object=item && catalog[item.kind];
    const kind=wall?"wall":floor?"floor":(object?.model||object?.build)?(["sofas","chairs"].includes(object.category)?"textile":"object"):object?.textile?"rug":null;
    let value=wall?wallMaterialKey(wall):floor?(floor.room?.floorFinish ?? floorFinishes[floor.key]):item?.finish;
    title.textContent=wall?"دیوار انتخاب‌شده":floor?(floor.room?.name || "کف خودکار"):object?.label || "ویرایش انتخاب";
    const meter=value=>format.format(value)+" متر";
    const delta=wallDrag?.delta ?? lastWallDelta;
    measure.textContent=wall?"طول "+meter(wall.hi-wall.lo)+" · ارتفاع ۲٫۷ متر · جابه‌جایی "+meter(delta):
      floor?.room?meter(floor.room.width)+" × "+meter(floor.room.depth):
      object?meter(object.width)+" × "+meter(object.depth)+" · ارتفاع از کف "+meter(item.y??0)+" · جابه‌جایی "+meter(objectTravel):
      floor?"کف محدودهٔ بسته":"کف، دیوار یا وسیله را در صحنه انتخاب کنید.";
    const batch=group.size;
    if(batch) {
      title.textContent=format.format(batch)+" وسیله انتخاب شد";
      measure.textContent="کلیدهای جهت‌دار: حرکت · R: چرخش · Ctrl+D: تکثیر · Delete: حذف";
    }
    el("edit-actions").hidden=!batch && !item && !wall?.wall;
    for(const id of ["edit-move","edit-rotate","edit-duplicate"]) el(id).hidden=!batch && !item;
    el("wall-move-tools").hidden=!wall;
    el("selected-finish-label").hidden=!kind;
    if(kind && finish.dataset.kind!==kind) {
      finish.replaceChildren(...Object.entries(surfaceOptions[kind]).map(([id,label])=>new Option(label,id)));
      finish.dataset.kind=kind;
    }
    if(kind) {
      value ??= kind==="wall"?"plaster":"default";
      if(finish.value!==value) finish.value=value;
    }
  }
  el("selected-finish").onchange=event=>{
    const value=event.target.value, wall=wallSelection();
    if(wall) {
      for(const segment of pairedWalls(wall)) {
        if(segment.wall) segment.wall.finish=value;
        else (segment.room.wallFinishes??={})[segment.side]=value;
      }
    } else if(selection?.type==="floor") {
      if(selection.room) selection.room.floorFinish=value;
      else floorFinishes[selection.key]=value;
    } else if(selected()) selected().finish=value;
    redraw();
  };
  function moveWall(delta) {
    const segment=wallSelection();
    if(!segment || !Number.isFinite(delta) || !delta || Math.abs(delta)>20) return;
    const affected=pairedWalls(segment);
    if(affected.some(s=>s.lo<segment.lo-.001 || s.hi>segment.hi+.001)) {
      status("برای جابه‌جایی، ضلع بلندتر دیوار مشترک را انتخاب کنید.");return;
    }
    const axis=segment.horizontal?"z":"x", size=segment.horizontal?"depth":"width";
    const changes=affected.filter(s=>s.room).map(s=>{
      const sign=["north","west"].includes(s.side)?-1:1;
      return {room:s.room,old:{[axis]:s.room[axis],[size]:s.room[size]},
        next:{[axis]:s.room[axis]+delta/2,[size]:s.room[size]+delta*sign}};
    });
    if(changes.some(change=>change.next[size]<(change.room.bath?1.5:2) || change.next[size]>12)) {
      status("این حرکت اتاق را از محدودهٔ ابعاد مجاز خارج می‌کند.");return;
    }
    const matching=affected.filter(s=>s.wall);
    const points=walls.flatMap(w=>[w.a,w.b]).filter(p=>near(p[axis],segment.fixed) &&
      matching.some(s=>[s.a,s.b].some(end=>near(end.x,p.x) && near(end.z,p.z))));
    const movedOpenings=openings.filter(o=>o.horizontal===segment.horizontal && near(o.fixed,segment.fixed) &&
      o.at>=segment.lo && o.at<=segment.hi);
    const oldEdges=edges();
    const fits=(opening,segments)=>segments.some(e=>e.horizontal===opening.horizontal && near(e.fixed,opening.fixed) &&
      e.lo<=opening.at-opening.width/2+.001 && e.hi>=opening.at+opening.width/2-.001);
    for(const change of changes) Object.assign(change.room,change.next);
    for(const point of points) point[axis]+=delta;
    for(const opening of movedOpenings) opening.fixed+=delta;
    function revertGeometry() {
      for(const change of changes) Object.assign(change.room,change.old);
      for(const point of points) point[axis]-=delta;
      for(const opening of movedOpenings) opening.fixed-=delta;
    }
    const newEdges=edges();
    if(changes.some(({room})=>overlaps(room,room.x,room.z,room.width,room.depth)) ||
        walls.some(w=>Math.hypot(w.a.x-w.b.x,w.a.z-w.b.z)<.25) ||
        openings.some(o=>!fits(o,newEdges) && (movedOpenings.includes(o) || fits(o,oldEdges)))) {
      revertGeometry();status("این حرکت با اتاق، دیوار یا بازشو تداخل دارد.");return;
    }
    const previousState=state, itemPositions=[];
    for(const {room,old} of changes) {
      state=room;
      for(const item of room.items) {
        itemPositions.push({item,x:item.x,z:item.z});
        item[axis]+=old[axis]-room[axis];
        clamp(item);
      }
    }
    state=previousState;
    remember(()=>{revertGeometry();for(const {item,x,z} of itemPositions) Object.assign(item,{x,z});lastWallDelta=0;});
    lastWallDelta=delta;
    roomFields(); fields(); status("دیوار جابه‌جا شد."); redraw();
  }
  el("wall-distance").onkeydown=event=>{if(event.key==="Enter") el("apply-wall-move").click();};
  el("apply-wall-move").onclick=()=>{
    if(el("wall-distance").reportValidity()) moveWall(el("wall-distance").valueAsNumber);
  };
  el("save").onclick=()=>{
    try {localStorage.setItem(storageKey,JSON.stringify({rooms,activeRoom:state.id,walls,openings,wallFinish,floorFinishes,lightLevel,lightAngle,lightTone}));status("چیدمان ذخیره شد.");}
    catch {status("مرورگر اجازهٔ ذخیره نداد.");}
  };
  /* ثبت وسایل و متریال‌های چیدمان در سبد خرید فروشگاه */
  el("add-to-basket").onclick=()=>{
    const basketKey="dream-home-basket-v1";
    let basket={};
    try {basket=JSON.parse(localStorage.getItem(basketKey))||{};}catch{}
    const add=(kind,qty)=>{
      if(!catalog[kind]||qty<=0) return;
      basket[kind]=(basket[kind]||0)+qty;
    };
    let pieces=0;
    for(const room of rooms) for(const item of room.items) {add(item.kind,1);pieces++;}
    /* متریال کف: مساحت هر اتاق با کف‌پوش انتخاب‌شده */
    const floorKindOf=applyKey=>Object.keys(catalog).find(k=>catalog[k].surface==="floor"&&catalog[k].applyKey===applyKey);
    for(const room of rooms) {
      const kind=floorKindOf(room.floorFinish);
      if(kind) add(kind,Math.ceil(room.width*room.depth));
    }
    for(const floor of automaticFloors()) {
      const kind=floorKindOf(floorFinishes[floorKey(floor)]);
      if(kind) add(kind,Math.ceil(floor.width*floor.depth));
    }
    /* پوشش دیوار: محیط × ارتفاع، منهای بازشوها */
    const wallKindOf=applyKey=>Object.keys(catalog).find(k=>catalog[k].surface==="wall"&&catalog[k].applyKey===applyKey);
    const wallAreas={};
    const addWallArea=(applyKey,area)=>{
      const kind=wallKindOf(applyKey);
      if(kind) wallAreas[kind]=(wallAreas[kind]||0)+area;
    };
    const openingArea=opening=>opening.width*((opening.top??2.1)-(opening.bottom??0));
    for(const room of rooms) {
      const sides=room.wallFinishes||{};
      const perSide={north:room.width,south:room.width,east:room.depth,west:room.depth};
      for(const [side,len] of Object.entries(perSide)) {
        const finish=sides[side];
        if(!finish||!wallKindOf(finish)) continue;
        addWallArea(finish,len*2.7);
      }
    }
    for(const wall of walls) {
      const kind=wallKindOf(wall.finish);
      if(kind) addWallArea(wall.finish,Math.hypot(wall.a.x-wall.b.x,wall.a.z-wall.b.z)*2.7);
    }
    for(const [kind,area] of Object.entries(wallAreas)) add(kind,Math.ceil(area));
    try {
      localStorage.setItem(basketKey,JSON.stringify(basket));
      const total=Object.values(basket).reduce((s,q)=>s+q,0);
      status(pieces+" وسیله و متریال‌های فضا به سبد خرید اضافه شد ("+total+" قلم). برای مشاهده به فروشگاه بروید.");
    } catch {status("مرورگر اجازهٔ ذخیره نداد.");}
  };
  /* پاک‌سازی کامل فضا: اتاق‌ها، وسایل، دیوارها و بازشوها — با قابلیت واگرد */
  el("clear-all").onclick=()=>{
    const empty=!rooms.some(r=>r.items.length)&&!walls.length&&!openings.length&&rooms.length===1;
    if(empty) {status("فضا از قبل خالی است.");return;}
    if(!confirm("همهٔ اتاق‌ها، وسایل، دیوارها و بازشوها پاک شود؟ این کار با دکمهٔ واگرد برگشت‌پذیر است.")) return;
    const backup={rooms:JSON.parse(JSON.stringify(rooms)),walls:JSON.parse(JSON.stringify(walls)),
      openings:JSON.parse(JSON.stringify(openings)),state:state.id,nextRoom,nextId};
    rooms.splice(0,rooms.length,roomTemplate(1,{width:6,depth:5}));
    walls.splice(0); openings.splice(0);
    state=rooms[0]; nextRoom=2; nextId=1;
    group.clear(); selection=null; selectedOpening=undefined;
    remember(()=>{
      rooms.splice(0,rooms.length,...backup.rooms.map(r=>roomTemplate(r.id,r)));
      walls.splice(0,walls.length,...backup.walls);
      openings.splice(0,openings.length,...backup.openings);
      state=rooms.find(r=>r.id===backup.state)||rooms[0];
      nextRoom=backup.nextRoom; nextId=backup.nextId;
      syncDoorControls();
    });
    roomFields(); fields(); options(); syncDoorControls(); redraw();
    status("فضا کاملاً پاک شد. برای بازگشت، دکمهٔ واگرد را بزنید.");
  };
  const scanDialog=el("scan-dialog"), scanCanvas=el("scan-preview");
  let scanLines=[],scanOriginal=[],scanBounds,scanFrame,scanPhoto,scanDraft,scanToken=0;
  const scanDrop=el("scan-drop");
  function setScan(result) {
    scanPhoto=result.photo?result:null;
    scanOriginal=result.lines;
    scanBounds=null;
    scanDraft=null;
    el("scan-add-line").setAttribute("aria-pressed","false");
    showScan([...scanOriginal]);
  }
  function showScan(lines) {
    scanLines=lines;
    scanCanvas.hidden=!lines.length && !scanPhoto && !scanOriginal.length;
    el("scan-review").hidden=scanCanvas.hidden;
    el("apply-scan").disabled=!lines.length;
    const xs=lines.flatMap(l=>l.horizontal?[l.lo,l.hi]:[l.fixed]);
    const zs=lines.flatMap(l=>l.horizontal?[l.fixed]:[l.lo,l.hi]);
    if(lines.length) {
      const left=Math.min(...xs),top=Math.min(...zs);
      scanBounds={left,top,width:Math.max(...xs)-left,depth:Math.max(...zs)-top};
    }
    if(scanCanvas.hidden) {
      el("scan-status").textContent="خط دیوار پیدا نشد. یک عکس روشن‌تر امتحان کنید.";
      return;
    }
    const context=scanCanvas.getContext("2d"), {width,height}=scanCanvas;
    const f=scanPhoto?{left:scanPhoto.mid-scanPhoto.photo.width/2,top:scanPhoto.mid-scanPhoto.photo.height/2,
      width:scanPhoto.photo.width,depth:scanPhoto.photo.height}:scanBounds;
    const scale=Math.min((width-42)/Math.max(1,f.width),(height-42)/Math.max(1,f.depth));
    const x=(width-f.width*scale)/2-f.left*scale, y=(height-f.depth*scale)/2-f.top*scale;
    scanFrame={scale,x,y};
    context.resetTransform();
    context.clearRect(0,0,width,height);
    context.setTransform(scale,0,0,scale,x,y);
    if(scanPhoto && el("scan-show-photo").checked) {
      context.save();
      context.globalAlpha=.52;
      context.translate(scanPhoto.mid,scanPhoto.mid);
      context.rotate(-scanPhoto.angle);
      context.drawImage(scanPhoto.photo,-scanPhoto.photo.width/2,-scanPhoto.photo.height/2);
      context.restore();
    }
    context.lineWidth=3/scale;context.strokeStyle="#11675c";context.lineCap="round";
    for(const line of lines) {
      context.beginPath();
      context.moveTo(line.horizontal?line.lo:line.fixed,line.horizontal?line.fixed:line.lo);
      context.lineTo(line.horizontal?line.hi:line.fixed,line.horizontal?line.fixed:line.hi);
      context.stroke();
    }
    if(scanDraft) {
      context.fillStyle="#bb552e";context.beginPath();
      context.arc(scanDraft.x,scanDraft.z,4/scale,0,Math.PI*2);context.fill();
    }
    context.resetTransform();
    el("scan-line-list").replaceChildren(...lines.map((line,index)=>{
      const row=document.createElement("button");
      row.type="button";
      row.textContent="حذف خط "+format.format(index+1)+" ("+(line.horizontal?"افقی":"عمودی")+")";
      row.onclick=()=>showScan(scanLines.filter(l=>l!==line));
      return row;
    }));
    const count=paperPlan.roomsFromLines(lines).length;
    el("scan-status").textContent=format.format(lines.length)+" خط دیوار و "+format.format(count)+
      " اتاق مستطیلی بسته تشخیص داده شد. پیش‌نمایش را بررسی کنید و عرض کلی را وارد کنید.";
  }
  el("open-scan").onclick=()=>scanDialog.showModal();
  el("close-scan").onclick=()=>scanDialog.close();
  async function readScanFile(file) {
    const token=++scanToken;
    if(!file) return;
    setScan({lines:[]});
    el("scan-width").value="";
    if(file.size>20*1024*1024) {el("scan-status").textContent="حجم عکس باید کمتر از ۲۰ مگابایت باشد.";return;}
    el("scan-status").textContent="در حال تشخیص خطوط پلان…";
    try {
      const result=await paperPlan.scan(file);
      if(token===scanToken) setScan(result);
    } catch {
      if(token===scanToken) el("scan-status").textContent="خواندن عکس ممکن نشد. فایل JPG، PNG یا WebP انتخاب کنید.";
    }
  }
  el("scan-file").onchange=event=>readScanFile(event.target.files[0]);
  scanDrop.ondragover=event=>{event.preventDefault();scanDrop.classList.add("dragover");};
  scanDrop.ondragleave=()=>scanDrop.classList.remove("dragover");
  scanDrop.ondrop=event=>{
    event.preventDefault();scanDrop.classList.remove("dragover");el("scan-file").value="";
    readScanFile(event.dataTransfer.files[0]);
  };
  el("scan-show-photo").onchange=()=>showScan(scanLines);
  el("scan-reset-lines").onclick=()=>{scanDraft=null;showScan([...scanOriginal]);};
  el("scan-add-line").onclick=()=>{
    const button=el("scan-add-line"), enabled=button.getAttribute("aria-pressed")!=="true";
    button.setAttribute("aria-pressed",String(enabled));
    scanDraft=null;showScan(scanLines);
    if(enabled) el("scan-status").textContent="نقطهٔ شروع و سپس پایان دیوار را روی پیش‌نمایش بزنید.";
  };
  scanCanvas.onclick=event=>{
    if(!scanFrame || el("scan-add-line").getAttribute("aria-pressed")!=="true") return;
    const rect=scanCanvas.getBoundingClientRect(),{scale,x,y}=scanFrame;
    const point={x:Math.round(((event.clientX-rect.left)*scanCanvas.width/rect.width-x)/scale),
      z:Math.round(((event.clientY-rect.top)*scanCanvas.height/rect.height-y)/scale)};
    function snapToLines(value,horizontal) {
      const nearest=scanLines.filter(line=>line.horizontal===horizontal && Math.abs(line.fixed-value)<9)
        .sort((a,b)=>Math.abs(a.fixed-value)-Math.abs(b.fixed-value))[0];
      return nearest?.fixed??value;
    }
    point.x=snapToLines(point.x,false);point.z=snapToLines(point.z,true);
    if(!scanDraft) {
      scanDraft=point;showScan(scanLines);
      el("scan-status").textContent="نقطهٔ پایان دیوار را بزنید.";return;
    }
    const start=scanDraft;
    scanDraft=null;
    const horizontal=Math.abs(point.x-start.x)>=Math.abs(point.z-start.z);
    const first=horizontal?start.x:start.z,last=horizontal?point.x:point.z;
    if(Math.abs(first-last)>=6 && scanLines.length<100) showScan([...scanLines,{horizontal,
      fixed:horizontal?start.z:start.x,lo:Math.min(first,last),hi:Math.max(first,last)}]);
    else showScan(scanLines);
  };
  el("scan-example").onclick=()=>{
    ++scanToken;
    el("scan-file").value="";
    el("scan-width").value="8";
    const gray=new Uint8Array(360*260).fill(244);
    function mark(x1,y1,x2,y2) {
      for(let y=y1;y<=y2;y++) for(let x=x1;x<=x2;x++) gray[y*360+x]=36;
    }
    mark(32,36,326,40);mark(32,220,326,224);
    mark(32,36,36,224);mark(322,36,326,224);mark(178,36,182,224);
    setScan({lines:paperPlan.readLines(gray,360,260)});
  };
  el("apply-scan").onclick=()=>{
    const width=el("scan-width");
    if(!scanLines.length || !width.value || !width.reportValidity()) {
      el("scan-status").textContent="برای تعیین مقیاس، عرض کلی طرح را به متر وارد کنید.";
      width.focus();return;
    }
    if(!scanBounds.width || !scanBounds.depth) {
      el("scan-status").textContent="برای ورود پلان، دست‌کم دو دیوار در جهت‌های متفاوت لازم است.";return;
    }
    const ratio=width.valueAsNumber/scanBounds.width;
    if(scanBounds.depth*ratio>100) {
      el("scan-status").textContent="با این مقیاس، طول طرح بیش از ۱۰۰ متر است.";return;
    }
    const right=Math.max(...worldRooms().map(({room,x})=>x+room.width/2),...walls.flatMap(wall=>[wall.a.x,wall.b.x]));
    const convert=(x,z)=>({x:right+2+(x-scanBounds.left)*ratio,z:(z-scanBounds.top)*ratio});
    const rectangles=paperPlan.roomsFromLines(scanLines).filter(room=>
      Math.min(room.width,room.depth)*ratio>=1.5 && Math.max(room.width,room.depth)*ratio<=12);
    const addedRooms=rectangles.map(room=>{
      const position=convert(room.left+room.width/2,room.top+room.depth/2);
      return roomTemplate(nextRoom++,{name:"اتاق واردشده "+format.format(nextRoom-1),
        ...position,width:room.width*ratio,depth:room.depth*ratio});
    });
    const addedWalls=[];
    for(const line of scanLines) {
      const coverage=rectangles.flatMap(r=>{
        const boundaries=line.horizontal?[r.top,r.top+r.depth]:[r.left,r.left+r.width];
        return boundaries.includes(line.fixed)?[[line.horizontal?r.left:r.top,line.horizontal?r.left+r.width:r.top+r.depth]]:[];
      }).sort((a,b)=>a[0]-b[0]);
      let at=line.lo;
      function add(lo,hi) {
        if((hi-lo)*ratio<.10) return;
        addedWalls.push({a:convert(line.horizontal?lo:line.fixed,line.horizontal?line.fixed:lo),
          b:convert(line.horizontal?hi:line.fixed,line.horizontal?line.fixed:hi)});
      }
      for(const [lo,hi] of coverage) {
        if(hi<=at || lo>=line.hi) continue;
        add(at,Math.min(lo,line.hi));
        at=Math.max(at,hi);
      }
      add(at,line.hi);
    }
    if(!addedRooms.length && !addedWalls.length) {
      el("scan-status").textContent="در این مقیاس، خط قابل‌استفاده‌ای برای ورود پیدا نشد.";return;
    }
    const previous=state;
    rooms.push(...addedRooms);walls.push(...addedWalls);
    if(addedRooms.length) state=addedRooms[0];
    remember(()=>{
      for(const room of addedRooms) if(rooms.includes(room)) rooms.splice(rooms.indexOf(room),1);
      for(const wall of addedWalls) if(walls.includes(wall)) walls.splice(walls.indexOf(wall),1);
      if(!rooms.includes(state)) state=rooms.includes(previous)?previous:rooms[0];
      options();
    });
    scanDialog.close();
    roomFields();options();chooseTool("select");switchMode("plan");
    status("پلان وارد شد: "+format.format(addedRooms.length)+" اتاق و "+format.format(addedWalls.length)+" دیوار مستقل.");
  };
  roomFields(); options(state.items[0]?.id); switchMode("plan");
  if(location.hash==="#scan") scanDialog.showModal();
  const product=new URLSearchParams(location.search).get("product");
  if (product && Object.hasOwn(catalog,product)) {
    document.querySelector('[data-kind="'+product+'"]').click();
    status(catalog[product].label+" به اتاق فعال اضافه شد.");
    window.history.replaceState(null,"",location.pathname);
  }
}
start();
