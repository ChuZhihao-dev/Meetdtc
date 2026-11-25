// The canvas bends each textured poster around the same helix, then moves its
// vertices into the catalogue grid. Coordinates in the shader are CSS pixels.
import { DialogComponent } from '@theme/dialog';
import { getIntersectionRoot, getScrollEventTarget, scrollContainerMediaQuery } from '@theme/scroll-container';

const compactDetailTitleScale = .84;
const compactCategorySize = 34;
const compactCategoryHeight = compactCategorySize + 10;
const desktopCategorySize = 20;
const desktopCategoryHeight = desktopCategorySize + 11;
const initialCategoryScale = 1.4;
const posterPadding = 40;
const inkGutter = 16; // Transparent pixels around the lettering at smaller mip levels.

const vertexSource = `
attribute vec2 uv;
uniform vec2 viewport;
uniform vec4 grid;
uniform vec4 gridCell;
uniform vec4 detailRect;
uniform vec2 helixGap;
uniform float lift, reverseFace;
uniform float progress, index, count, pass, hover;
varying vec2 texcoord;

void main() {
  float width = viewport.x, height = viewport.y;
  float camera = width >= 1200. ? 22. : 24.;
  float focal = height * .5 / tan(radians(width >= 1200. ? 26. : 27.));
  if (width < 750.) focal *= .78;
  texcoord = uv;
  vec2 originCenter = vec2(0.);
  float faceWidth = 0.;
  if (pass < 1.5) {
    // A continuous, stationary, two-turn ribbon. Every vertex advances along
    // its arc length, including the vertices between the corners of a card.
    float radius = 12., turns = 12.56637, rise = 28. / turns;
    float unit = length(vec2(radius, rise));
    float path = turns * unit;
    float train = (count - 1.) * 6.2 + 5.8;
    float travel = clamp(progress / .535, 0., 1.) * (path + train) - train + 16.;
    // Keep the card's identity and move its slot along the same curve.
    float slot = index > helixGap.x ? index - helixGap.y : index;
    float start = travel + (count - 1. - slot) * 6.2;
    float angle = (start + 2.9 + (uv.x - .5) * 5.8 * (1. + .08 * hover)) / unit;
    if (pass > .5) angle = turns * (1. - uv.x);
    float cs = cos(angle), sn = sin(angle);
    float dip = (angle - 6.283185) * .5;
    float sag = 2.5 * exp(-dip*dip);
    vec3 axis = vec3(radius * cs, -16. + rise * angle - sag, radius * sn);
    vec3 tangent = vec3(-radius * sn, rise + dip * sag, radius * cs);
    vec3 up = normalize(cross(normalize(tangent), vec3(cs, 0., sn)));
    up = normalize(up + vec3(0., .6, 0.));
    vec3 pos = axis + up * (.5 - uv.y) * (pass > .5 ? 5.1 : 4.06 * (1. + .08 * hover));
    float distance = camera - pos.z;
    gl_Position = vec4(2.*focal*pos.xy/viewport, distance - 2., distance);
    if (lift > 0.) {
      float mid = (start + 2.9) / unit;
      float projection = focal / (camera - radius*sin(mid));
      float midDip = (mid-6.283185)*.5;
      originCenter = .5*viewport + projection*vec2(radius*cos(mid),16.-rise*mid+2.5*exp(-midDip*midDip));
      faceWidth = projection*5.8*(1.+.08*hover);
    }
    if (pass < .5 && (start < -5.8 || start > path)) gl_Position = vec4(3.,3.,0.,1.);
  } else {
    float cols = grid.x, rows = gridCell.z, tile = grid.z;
    float gap = tile*.047, tileH = tile*.70;
    vec2 size = vec2(tile,tileH);
    float col = gridCell.x, row = gridCell.y;
    float visibleRows = grid.y;
    float pan = smoothstep(.77,.96,progress) * max(rows-visibleRows,0.)*(tileH+gap);
    vec2 gridSize = vec2(cols*tile+(cols-1.)*gap,visibleRows*tileH+(visibleRows-1.)*gap);
    vec2 center = .5*(viewport-gridSize+size) + vec2(col*(tile+gap),row*(tileH+gap)-pan);
    center.y += grid.w - height*.5;
    float entrance = clamp((progress-.405-gridCell.w*.022)/.195,0.,1.);
    float remaining = pow(1.-entrance,3.);
    vec2 offset = vec2((col-(cols-1.)*.5)*(width*.76), row<1. ? -height : height);
    vec2 point = center + remaining*offset + (uv-.5)*size;
    originCenter = center + remaining*offset;
    faceWidth = tile*(1.+hover*.018);
    float wave = (1.-entrance)*sin(entrance*7.+uv.x*2.8+uv.y*1.7);
    point += (uv-.5)*size*(wave*.22 + hover*.018);
    point.y += wave*(uv.x-.5)*tileH*.17;
    gl_Position = vec4(point.x/width*2.-1.,1.-point.y/height*2.,0.,1.);
    if (entrance <= 0.) gl_Position = vec4(3.,3.,0.,1.);
  }
  if (lift > 0.) {
    vec2 local = vec2(mix(uv.x, 1.-uv.x, reverseFace), uv.y) - .5;
    vec2 source = (.5 + vec2(.5,-.5)*gl_Position.xy/gl_Position.w)*viewport;
    vec2 destination = detailRect.xy+.5*detailRect.zw;
    float flatten = lift;
    vec2 point;
    if (pass < .5) {
      // A single curved flight: always advance toward the dialog, even at the
      // peak of the arc. Each vertex starts at its original projected position.
      vec2 route = destination-originCenter;
      float distance = length(route);
      float side = originCenter.x < .5*width ? -1. : 1.;
      vec2 normal = distance>1. ? vec2(-route.y,route.x)/distance : vec2(side*.6,-.8);
      if(normal.y>0.) normal = -normal;
      // Bank the whole face into the kick, then settle it flush with the dialog.
      float pulse = 4.*lift*(1.-lift);
      float reach = min(min(width*.09,78.),faceWidth*.10+distance*.26);
      vec2 center = mix(originCenter,destination,lift)+normal*reach*pulse;
      float bank = side*radians(12.)*pulse*(1.-lift);
      float cs = cos(bank), sn = sin(bank);
      vec2 face = mix(source-originCenter,local*detailRect.zw,lift);
      point = center+mat2(cs,sn,-sn,cs)*face;
    } else {
      flatten = smoothstep(0.,.33,lift);
      float scaleUp = smoothstep(.33,1.,lift);
      vec2 cardSize = vec2(1.,.70)*mix(faceWidth,detailRect.z,scaleUp);
      vec2 center = mix(originCenter,destination,lift);
      center.y -= sin(lift*3.14159)*min(32.,height*.04);
      point = center+mix(source-originCenter,local*cardSize,flatten);
    }
    float w = mix(gl_Position.w,1.,flatten);
    gl_Position = vec4((point/viewport-.5)*vec2(2.,-2.)*w,0.,w);
  }
}`;

const fragmentSource = `
precision highp float;
uniform sampler2D poster;
uniform sampler2D headingInk;
uniform vec2 viewport;
uniform vec4 grid, detailRect;
uniform vec4 headingMap;
uniform vec2 titleLayout;
uniform float categoryScale;
uniform float pass, pick, index, progress, gridTop, gridBottom, pixelHeight;
uniform float lift, reverseFace;
varying vec2 texcoord;
void main() {
  if (pass > .5 && pass < 1.5) {
    float head = progress/.535*1.18;
    if (texcoord.x > head || texcoord.x < head-.15) discard;
    gl_FragColor = vec4(.62,.62,.62,1.);
    return;
  }
  float coverage = 1.;
  if (pass > 1.5) {
    float y = 1.-gl_FragCoord.y/pixelHeight;
    float mask = smoothstep(.57,.70,progress)*(1.-smoothstep(0.,.22,lift));
    if(y<gridTop*mask || y>mix(1.,gridBottom,mask)) discard;
    vec2 d = abs(texcoord-.5)-vec2(.481,.473);
    float edge = length(max(d*vec2(1.,.70),0.))-.019;
    // This outline is cut inside the mesh, so hardware MSAA cannot resolve it.
    float faceWidth = mix(grid.z,detailRect.z,smoothstep(.33,1.,lift));
    float pixel = viewport.y/(pixelHeight*max(faceWidth,1.));
    coverage = 1.-smoothstep(-.5*pixel,.5*pixel,edge);
    if(coverage<=0. || (pick>.5 && edge>0.)) discard;
  }
  vec2 st = texcoord;
  if (pass < .5 && (lift > 0. ? reverseFace > .5 : !gl_FrontFacing)) st.x = 1.-st.x;
  if (pick>.5) {
    gl_FragColor = vec4((index+1.)/255.,pass/255.,gl_FrontFacing ? 0. : 1.,1.);
    return;
  }
  vec2 origin = vec2(${posterPadding}./900.,titleLayout.y);
  float expansion = pass < .5 ? lift : smoothstep(.33,1.,lift);
  vec2 labelUV = origin+(st-origin)/mix(categoryScale,1.,expansion);
  vec2 titleUV = origin+(st-origin)*mix(titleLayout.x,1.,expansion);
  vec2 headingOrigin = vec2(origin.x,${posterPadding}./630.);
  // Sample each continuous mapping before selecting the band. A jump in UVs
  // across one pixel would select a blurry mip level along the title edge.
  vec4 label = texture2D(headingInk,(labelUV-headingOrigin)*headingMap.xy+headingMap.zw);
  vec4 title = texture2D(headingInk,(titleUV-headingOrigin)*headingMap.xy+headingMap.zw);
  vec4 ink = mix(label,title,step(origin.y,st.y));
  vec4 body = texture2D(poster,st);
  gl_FragColor = coverage*vec4(ink.rgb + body.rgb*(1.-ink.a),body.a);
}`;

const limit = (n, low, high) => Math.max(low, Math.min(high, n));

function gridLayout(width, height, count) {
  const compact = width < 750;
  const cols = Math.min(compact ? 2 : 3, count);
  const rows = Math.ceil(count / cols);
  const widthLimit = width * (compact ? .90 : .80) / (cols + .047 * (cols - 1));
  const centerY = height / 2;
  if (compact) {
    const verticalInset = Math.min(64, height * .11);
    const usableHeight = height - 2 * verticalInset;
    const rowsThatFit = Math.round((usableHeight / widthLimit + .047) / .747);
    const shown = limit(rowsThatFit, 1, rows);
    const tile = Math.min(widthLimit, usableHeight / (shown * .70 + (shown - 1) * .047));
    return { cols, rows, shown, tile, centerY };
  }
  return { cols, rows, shown: Math.min(2, rows), tile: Math.min(widthLimit, height * .30 / .70), centerY };
}

function linesFor(ctx, words, width) {
  const lines = [];
  let line = '';
  for (const word of words.trim().split(/\s+/u)) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

// A coarse silhouette is enough to choose the cursor. Clicks still pick the
// exact visible mesh, including its index, depth and orientation, in WebGL.
function movingCardOutlines(width,height,count,p) {
  const strip=(segments,point)=>{
    const outline=new Path2D();
    outline.moveTo(...point(0,0));
    for(let i=1;i<=segments;i++) outline.lineTo(...point(i/segments,0));
    for(let i=segments;i>=0;i--) outline.lineTo(...point(i/segments,1));
    outline.closePath();
    return outline;
  };
  const paths=[];
  const turns=4*Math.PI,rise=28/turns,unit=Math.hypot(12,rise);
  const train=(count-1)*6.2+5.8;
  const focal=height*.5/Math.tan((width>=1200 ? 26 : 27)*Math.PI/180)*(width<750 ? .78 : 1);
  if(p<.535){
    for(let i=0;i<count;i++){
      const start=p/.535*(turns*unit+train)-train+16+(count-1-i)*6.2;
      if(start < -5.8 || start>turns*unit) continue;
      const path=strip(6,(u,v)=>{
        const angle=(start+5.8*u)/unit,cos=Math.cos(angle),sin=Math.sin(angle);
        const dip=(angle-2*Math.PI)*.5,sag=2.5*Math.exp(-dip*dip);
        const slope=rise+dip*sag,norm=Math.hypot(12,slope);
        const radial=slope/norm,up=12/norm+.6;
        const side=(.5-v)*4.06/Math.hypot(radial,up);
        const depth=(width>=1200?22:24)-(12*sin-side*radial*cos);
        return [width*.5+focal*(12*cos+side*radial*sin)/depth,
          height*.5-focal*(-16+rise*angle-sag+side*up)/depth];
      });
      // Keep silhouettes separate so oppositely wound overlapping faces still register.
      paths.push({path,clip:0});
    }
  }
  if(p>.405){
    const {cols,shown,tile,centerY}=gridLayout(width,height,count);
    const gap=tile*.047,tileH=tile*.70;
    const gridHeight=shown*tileH+(shown-1)*gap;
    const mask=limit((p-.57)/.13,0,1);
    const clip=(centerY-gridHeight*.5-height*.001)*mask*mask*(3-2*mask);
    for(let i=0;i<count;i++){
      const entrance=limit((p-.405-i%6*.022)/.195,0,1);
      if(!entrance) continue;
      const row=Math.floor(i/cols),column=i%cols,remaining=(1-entrance)**3;
      const cx=width*.5+(column-(cols-1)*.5)*(tile+gap+remaining*width*.76);
      const cy=centerY-gridHeight*.5+tileH*.5+row*(tileH+gap)+remaining*(row<1?-height:height);
      const path=strip(3,(u,v)=>{
        const wave=(1-entrance)*Math.sin(entrance*7+u*2.8+v*1.7);
        return [cx+(u-.5)*tile*(1+wave*.22),
          cy+(v-.5)*tileH*(1+wave*.22)+wave*(u-.5)*tileH*.17];
      });
      paths.push({path,clip});
    }
  }
  return paths;
}

function cardArtwork(card) {
  return card.querySelector(':scope > img, .scope-catalogue__illustration img');
}

function paintPoster(card, image, font, compact, illustrationInk, maxTextureSize) {
  const surface = document.createElement('canvas');
  surface.height = compact ? 512 : 1024;
  surface.width = surface.height;
  const ctx = surface.getContext('2d');
  ctx.scale(surface.height / 900, surface.height / 630);
  const padding = posterPadding;
  const artHeight = compact ? 230 : 250;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 900, 630);
  let artSize=null;
  if (image) {
    const illustration = cardArtwork(card)?.hasAttribute('data-service-illustration');
    const inset = illustration ? Math.floor(image.naturalHeight * .06) : 0;
    const sourceHeight = image.naturalHeight - inset * 2;
    const scale = Math.min(490 / image.naturalWidth, artHeight / sourceHeight);
    const width = image.naturalWidth * scale;
    const height = sourceHeight * scale;
    artSize={width,height};
    const x = 900 - padding - width;
    const y = 630 - padding - height;
    ctx.save();
    if (illustration) ctx.filter = 'brightness(1.05)';
    ctx.drawImage(image, 0, inset, image.naturalWidth, sourceHeight, x, y, width, height);
    if (illustration) {
      // Map the drawing from brand-blue ink to white, retaining its tonal detail.
      ctx.filter = 'none';
      ctx.globalCompositeOperation = 'saturation';
      ctx.fillStyle = '#fff';
      ctx.fillRect(x, y, width, height);
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = illustrationInk;
      ctx.fillRect(x, y, width, height);
    }
    ctx.restore();
  }
  const category = card.querySelector('[data-category]');
  const logo = category.querySelector('[data-platform-logo]');
  const title = card.querySelector('[data-title]').textContent.trim();
  const available = 900 - padding * 2;
  let size = compact ? 74 : 50;
  let lines;
  do {
    ctx.font = '600 ' + size + 'px ' + font;
    lines = linesFor(ctx, title, available);
    if (lines.length <= (compact ? 3 : 2) || size <= 34) break;
    size -= 2;
  } while (true);
  const lineHeight = size * 1.05;
  const categorySize = compact ? compactCategorySize : desktopCategorySize;
  const categoryHeight = compact ? compactCategoryHeight : desktopCategoryHeight;
  const titleScale = compact ? compactDetailTitleScale : 1;
  // Print this heading onto the mesh, then use the very same lettering in the open card.
  const heading=document.createElement('canvas');
  const logicalHeight=categoryHeight+(lines.length*lineHeight+4)*titleScale;
  const density=Math.min(2,(maxTextureSize-2*inkGutter)/Math.max(available,logicalHeight));
  heading.width=Math.ceil(available*density);
  heading.height=Math.ceil(logicalHeight*density);
  heading.className='scope-catalogue__poster-heading';
  heading.setAttribute('aria-hidden','true');
  const ink=heading.getContext('2d');
  ink.imageSmoothingQuality='high';
  ink.scale(density,density);
  ink.textBaseline='top';
  ink.fillStyle=getComputedStyle(category).color;
  ink.font='500 '+categorySize+'px '+font;
  let label=category.textContent.trim();
  let labelX=0;
  let labelY=0;
  if(logo?.naturalWidth){
    const height=categorySize*1.12;
    const width=height*logo.naturalWidth/logo.naturalHeight;
    const metrics=ink.measureText(label || 'Ag');
    // Align the visible ink, including descenders, instead of aligning the two top edges.
    const center=Math.max(height,metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent)/2;
    labelY=center+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2;
    ink.drawImage(logo,0,center-height/2,width,height);
    labelX=width+categorySize*.25;
  } else if(logo){
    label=(logo.alt+' '+label).trim();
  }
  ink.fillText(label,labelX,labelY,available-labelX);
  const labelWidth=labelX+ink.measureText(label).width;
  const categoryScale=limit(available/Math.max(1,labelWidth),1,initialCategoryScale);
  ink.translate(0,categoryHeight);
  ink.scale(titleScale,titleScale);
  ink.font='600 '+size+'px '+font;
  ink.fillStyle='#211c2b';
  lines.forEach((line,index)=>ink.fillText(line,0,index*lineHeight,available));
  // WebGL 1 needs power-of-two textures for mipmaps. Pad the heading so the
  // mesh and the dialog use identical pixels without resampling the lettering.
  const inkSurface=document.createElement('canvas');
  inkSurface.width=2**Math.ceil(Math.log2(heading.width+2*inkGutter));
  inkSurface.height=2**Math.ceil(Math.log2(heading.height+2*inkGutter));
  inkSurface.getContext('2d').drawImage(heading,inkGutter,inkGutter);
  const headingMap=[900*density/inkSurface.width,630*density/inkSurface.height,inkGutter/inkSurface.width,inkGutter/inkSurface.height];
  return {surface,artSize,heading,categoryScale,inkSurface,headingMap};
}

class HelixRenderer {
  constructor(canvas, cards, font, invalidate) {
    this.canvas = canvas;
    this.compact = canvas.clientWidth < 750;
    const illustrationInk = getComputedStyle(canvas).getPropertyValue('--scope-illustration-ink').trim();
    this.cards = cards;
    // MSAA resolves the opaque card against transparent black. Composite that
    // premultiplied edge directly so it doesn't acquire a dark fringe.
    this.gl = canvas.getContext('webgl', { alpha:true, antialias:true, premultipliedAlpha:true, depth:true });
    if (!this.gl) throw new Error('WebGL unavailable');
    const gl = this.gl;
    this.textures = [];
    this.inkTextures = [];
    this.headingMaps = [];
    this.artSizes = [];
    this.headings = [];
    this.categoryScales = [];
    this.buffers = [];
    this.uploads = [];
    this.uploadFrame = 0;
    this.program = gl.createProgram();
    try {
      for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource],[gl.FRAGMENT_SHADER, fragmentSource]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader,source); gl.compileShader(shader);
        const message = gl.getShaderInfoLog(shader);
        if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) { gl.deleteShader(shader); throw new Error(message); }
        gl.attachShader(this.program,shader); gl.deleteShader(shader);
      }
      gl.linkProgram(this.program);
      if (!gl.getProgramParameter(this.program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.program));
      gl.useProgram(this.program);
      const categoryHeight=this.compact ? compactCategoryHeight : desktopCategoryHeight;
      gl.uniform2f(gl.getUniformLocation(this.program,'titleLayout'),this.compact ? compactDetailTitleScale : 1,(posterPadding+categoryHeight)/630);
      gl.uniform1i(gl.getUniformLocation(this.program,'headingInk'),1);
      this.helixGap=gl.getUniformLocation(this.program,'helixGap');
      const maxTextureSize=gl.getParameter(gl.MAX_TEXTURE_SIZE);
      this.anisotropy=gl.getExtension('EXT_texture_filter_anisotropic');
      if(this.anisotropy) this.textureSamples=Math.min(4,gl.getParameter(this.anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      this.u = Object.fromEntries(['viewport','grid','gridCell','progress','index','count','pass','pick','hover','gridTop','gridBottom','pixelHeight','detailRect','lift','reverseFace','categoryScale','headingMap'].map(k=>[k,gl.getUniformLocation(this.program,k)]));
      this.uv = gl.getAttribLocation(this.program,'uv');
      const strip=[], guide=[];
      for (let i=0;i<=64;i++) strip.push(i/64,0,i/64,1);
      for (let i=0;i<=400;i++) guide.push(i/400,0);
      this.mesh=this.buffer(strip); this.line=this.buffer(guide);
      this.ribbon=this.buffer(guide.map((v,i)=>i%2 ? 1 : v));
      for (const [index,card] of cards.entries()) {
        const tex=this.createTexture(gl.TEXTURE0,[255,255,255,255]);
        const inkTex=this.createTexture(gl.TEXTURE1,[0,0,0,0]);
        this.textures.push(tex);
        this.inkTextures.push(inkTex);
        const upload = image => {
          if(this.disposed) return;
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D,tex);
          const {surface,artSize,heading,categoryScale,inkSurface,headingMap}=paintPoster(card,image,font,this.compact,illustrationInk,maxTextureSize);
          this.artSizes[index]=artSize;
          this.headings[index]=heading;
          this.categoryScales[index]=categoryScale;
          this.headingMaps[index]=headingMap;
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,surface);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D,inkTex);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,inkSurface);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
          gl.generateMipmap(gl.TEXTURE_2D);
          invalidate();
        };
        const logo=card.querySelector('[data-platform-logo]');
        if(logo) logo.loading='eager';
        const logoReady=logo?.decode().catch(()=>{});
        const schedulePoster=async image=>{
          await logoReady;
          this.queueUpload(()=>upload(image));
        };
        const element=cardArtwork(card);
        if(element) {
          const img=new Image();
          img.crossOrigin='anonymous';
          img.onload=()=>schedulePoster(img);
          img.onerror=()=>schedulePoster(null);
          img.src=element.currentSrc || element.src;
        } else schedulePoster(null);
      }
    } catch(error) { this.dispose(); throw error; }
  }

  createTexture(unit,placeholder) {
    const gl=this.gl,texture=gl.createTexture();
    gl.activeTexture(unit);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    if(this.anisotropy) gl.texParameterf(gl.TEXTURE_2D,this.anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,this.textureSamples);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(placeholder));
    return texture;
  }

  get pixelRatio() {
    const {clientWidth,clientHeight}=this.canvas;
    // Supersample low-density screens. Limit the extra fill cost on large viewports.
    const minimum=limit(Math.sqrt(4800000/(clientWidth*clientHeight)),1,1.5);
    const maxRatio=this.compact ? limit(Math.sqrt(3200000/(clientWidth*clientHeight)),2,3) : 2;
    return limit(devicePixelRatio,minimum,maxRatio);
  }

  queueUpload(work) {
    if (this.disposed) return;
    this.uploads.push(work);
    if (!this.uploadFrame) this.uploadFrame=requestAnimationFrame(this.uploadNext);
  }

  uploadNext=()=>{
    this.uploadFrame=0;
    this.uploads.shift()?.();
    if (this.uploads.length) this.uploadFrame=requestAnimationFrame(this.uploadNext);
  };

  buffer(data) {
    const gl=this.gl, buffer=gl.createBuffer();
    this.buffers.push(buffer); gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    return buffer;
  }

  bind(buffer) {
    const gl=this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.enableVertexAttribArray(this.uv); gl.vertexAttribPointer(this.uv,2,gl.FLOAT,false,0,0);
  }

  draw(progress, hoverAmounts, picking=false, flight=null) {
    const {gl,u,canvas,cards}=this;
    const w=canvas.clientWidth,h=canvas.clientHeight,count=cards.length;
    if(!w || !h) return;
    const ratio=this.pixelRatio;
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(canvas.width!==width || canvas.height!==height){canvas.width=width;canvas.height=height;}
    gl.viewport(0,0,width,height); gl.useProgram(this.program);
    gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(u.viewport,w,h);
    for(const [key,value] of Object.entries({progress,count,hover:0,pass:0,pick:Number(picking),pixelHeight:height,lift:0,reverseFace:0})) gl.uniform1f(u[key],value);
    const {cols,rows,shown,tile,centerY}=gridLayout(w,h,count);
    const phase=flight?.phase ?? 0;
    const travel=limit(phase/.72,0,1);
    // Reuse the reversible dialog timeline so even a mid-open close retraces the move.
    let lift=travel*travel*(3-2*travel);
    if(flight?.pass===0){
      // Bias the kick toward takeoff while keeping zero velocity at both ends.
      const impulse=travel*(1-travel);
      lift+=1.5*impulse*impulse;
    }
    gl.uniform2f(this.helixGap,flight?.index ?? count,flight?.pass===0 ? lift : 0);
    gl.uniform4f(u.grid,cols,shown,tile,centerY);
    const halfHeight=(tile*.7*shown+tile*.047*(shown-1))/2;
    gl.uniform1f(u.gridTop,(centerY-halfHeight)/h-.001);
    gl.uniform1f(u.gridBottom,(centerY+halfHeight)/h+.001);
    const setCardIndex = (index,pass) => {
      gl.uniform1f(u.index,index);
      gl.uniform1f(u.categoryScale,this.categoryScales[index] ?? 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,this.textures[index]);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D,this.inkTextures[index]);
      if(this.headingMaps[index]) gl.uniform4fv(u.headingMap,this.headingMaps[index]);
      // Integer cell coordinates keep row breaks stable across WebGL drivers.
      if(pass===2) gl.uniform4f(u.gridCell,index%cols,Math.floor(index/cols),rows,index%6);
    };
    const drawCards = pass => {
      this.bind(this.mesh);
      gl.uniform1f(u.pass, pass);
      for (let i = 0; i < count; i++) {
        const selected=flight && flight.pass === pass && flight.index === i;
        if (selected && travel>0) continue;
        setCardIndex(i,pass);
        gl.uniform1f(u.hover,hoverAmounts?.[i] ?? 0);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,130);
      }
    };
    if (progress < .535) {
      gl.enable(gl.DEPTH_TEST);
      drawCards(0);
      // Test the rails against the cards so only the nearer strand crosses in front.
      if (!picking) {
        gl.uniform1f(u.pass,1);
        for (const rail of [this.line,this.ribbon]) {
          this.bind(rail);
          gl.drawArrays(gl.LINE_STRIP,0,401);
        }
      }
    }
    gl.disable(gl.DEPTH_TEST);
    if(!picking) gl.enable(gl.BLEND);
    if (progress > .405) drawCards(2);
    if (flight && travel>0 && !flight.detailFace) {
      const {index,pass,rect,back}=flight;
      const bounds=canvas.getBoundingClientRect();
      gl.uniform4f(u.detailRect,rect.left-bounds.left,rect.top-bounds.top,rect.width,rect.width*.70);
      gl.uniform1f(u.lift,lift);
      gl.uniform1f(u.reverseFace,Number(pass===0 && back));
      setCardIndex(index,pass);
      gl.uniform1f(u.pass,pass);
      gl.uniform1f(u.hover,hoverAmounts?.[index] ?? 0);
      this.bind(this.mesh);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,130);
    }
    gl.disable(gl.BLEND);
  }

  hit(event,progress,hoverAmounts) {
    const {canvas,gl}=this;
    const rect=canvas.getBoundingClientRect();
    if(event.clientX<rect.left || event.clientX>=rect.right || event.clientY<rect.top || event.clientY>=rect.bottom) return null;
    const ratio=this.pixelRatio;
    const width=Math.round(canvas.clientWidth*ratio), height=Math.round(canvas.clientHeight*ratio);
    const x=Math.floor((event.clientX-rect.left)*width/rect.width);
    const y=height-1-Math.floor((event.clientY-rect.top)*height/rect.height);
    const pixel=new Uint8Array(4);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(x,y,1,1);
    try {
      this.draw(progress,hoverAmounts,true);
      gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    } finally {
      gl.disable(gl.SCISSOR_TEST);
    }
    return pixel[3] && pixel[0] ? {index:pixel[0]-1,pass:pixel[1]===2 ? 2 : 0,back:pixel[2]>127} : null;
  }

  dispose() {
    this.disposed=true;
    cancelAnimationFrame(this.uploadFrame);
    this.uploads.length=0;
    for(const texture of this.textures) this.gl.deleteTexture(texture);
    for(const texture of this.inkTextures) this.gl.deleteTexture(texture);
    for(const buffer of this.buffers) this.gl.deleteBuffer(buffer);
    this.gl.deleteProgram(this.program);
  }
}

class ServiceScopeGallery extends DialogComponent {
  /** @type {DialogComponent['refs'] & {stage: HTMLElement, canvas: HTMLCanvasElement, cards?: HTMLDetailsElement[], shortcuts?: HTMLButtonElement[], first?: HTMLElement, second?: HTMLElement, caption?: HTMLElement}} */
  refs;
  #mode=matchMedia('(prefers-reduced-motion: no-preference)');
  #events;
  #observer;
  #size;
  #renderer;
  #root;
  #frame=0;
  #visible=false;
  #progress=NaN;
  #lastFrame=0;
  #hoverPhases=[];
  #hoverAmounts=[];
  #pointer;
  #hoverIndex=-1;
  #outlineCache;
  #pathContext;
  #failed=false;
  #opening=false;
  #flight=null;
  #flightFrame=0;
  // DialogComponent owns the scroll lock, native focus restoration and close events.
  #finishClose=this.closeDialog;
  closeDialog=()=>{
    const flight=this.#flight;
    if(!flight) return this.#finishClose();
    if(!this.#mode.matches || this.#failed || !this.#renderer){
      this.#clearFlight();
      return this.#finishClose();
    }
    if(flight.direction===-1) return;
    flight.direction=-1;
    flight.closePhase=flight.phase;
    flight.closeScroll=flight.body.scrollTop;
    flight.lastTime=performance.now();
    this.#queueFlight();
  };

  connectedCallback(){super.connectedCallback();this.#connect();}
  updatedCallback(){super.updatedCallback();this.#connect();}
  disconnectedCallback(){super.disconnectedCallback();this.#clean();}

  #hideCursor=()=>{
    this.#pointer=null;
    this.refs?.canvas?.removeAttribute('data-over-card');
    if(this.#hoverIndex>=0){
      this.#hoverIndex=-1;
      this.#schedule();
    }
  };

  #clean(){
    this.#clearFlight();
    this.#visible=false;
    this.#hideCursor();
    this.#events?.abort(); this.#observer?.disconnect(); this.#size?.disconnect();
    this.#renderer?.dispose(); this.#renderer=null;
    cancelAnimationFrame(this.#frame); this.#frame=0; this.#visible=false;
    this.#hoverPhases=[];
    this.#hoverAmounts=[];
    this.#outlineCache=null;
    this.#pathContext=null;
    this.#progress=NaN;
    this.#lastFrame=0;
  }

  #connect(){
    this.#clean();
    this.#failed=false;
    this.#events=new AbortController();
    const opt={signal:this.#events.signal,passive:true};
    const {stage,canvas,dialog}=this.refs;
    if(!stage || !canvas || !dialog) return;
    this.#root=getIntersectionRoot();
    getScrollEventTarget().addEventListener('scroll',this.#schedule,opt);
    scrollContainerMediaQuery.addEventListener('change',()=>this.#connect(),opt);
    this.#mode.addEventListener('change',this.#setMode,opt);
    window.addEventListener('blur',this.#hideCursor,opt);
    this.addEventListener('focusin',this.#hideCursor,opt);
    this.#size=new ResizeObserver(this.#schedule);this.#size.observe(stage);
    this.#observer=new IntersectionObserver(([entry])=>{
      this.#visible=entry.isIntersecting;
      if (!this.#visible) {this.#progress=NaN;this.#hideCursor();}
      this.#schedule();
    },{root:this.#root,rootMargin:'85% 0px'});
    this.#observer.observe(this);
    const trackPointer=e=>{
      if(e.pointerType!=='mouse' || dialog.open || this.#opening) return this.#hideCursor();
      this.#pointer=e;
      if(this.#updateHover(this.#progress)) this.#schedule();
    };
    canvas.addEventListener('pointerenter',trackPointer,opt);
    canvas.addEventListener('pointermove',trackPointer,opt);
    canvas.addEventListener('pointerdown',trackPointer,opt);
    canvas.addEventListener('pointerleave',this.#hideCursor,opt);
    canvas.addEventListener('pointercancel',this.#hideCursor,opt);
    canvas.addEventListener('click',e=>{
      if(!this.#renderer || this.#opening || dialog.open) return;
      const hit=this.#renderer.hit(e,this.#progress,this.#hoverAmounts);
      this.#renderer.draw(this.#progress,this.#hoverAmounts);
      if(hit) this.#open(hit.index,hit);
    },opt);
    dialog.addEventListener('click', e=>{
      if(dialog.hasAttribute('data-single') && e.target.closest('summary')) e.preventDefault();
    },{signal:this.#events.signal});
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.#failed=true;this.#setMode();},{signal:this.#events.signal});
    canvas.addEventListener('webglcontextrestored',()=>{this.#renderer?.dispose();this.#renderer=null;this.#failed=false;this.#setMode();},opt);
    this.addEventListener('shopify:block:select',e=>{
      const index=this.refs.cards?.indexOf(e.target.closest('details'));
      if(index>=0 && this.hasAttribute('data-scene')) this.#open(index);
    },opt);
    this.addEventListener('dialog:open',()=>{
      this.#opening=false;
      if(!this.hasAttribute('data-scene')) {
        this.closeDialog();
        return;
      }
      dialog.querySelector('details[open] [data-title]')?.focus({preventScroll:true});
      if(this.#flight){
        this.#flight.lastTime=performance.now();
        this.#queueFlight();
      }
    },opt);
    this.addEventListener('dialog:close',()=>{
      this.#clearFlight();
      this.#setMode();
    },opt);
    this.#setMode();
  }

  #setMode=()=>{
    const enable=this.#mode.matches && !this.#failed && Boolean(this.refs.cards?.length);
    if(!enable) this.#hideCursor();
    this.toggleAttribute('data-scene',enable);
    const dialog=this.refs.dialog;
    if(enable && dialog.open && !dialog.matches(':modal')) dialog.close();
    if(!enable && dialog.matches(':modal')){
      if(!dialog.classList.contains('dialog-closing')) this.closeDialog();
      return;
    }
    if(!enable && this.#opening) return;
    dialog.classList.toggle('dialog-modal',enable);
    dialog.classList.toggle('color-custom-popover',enable);
    dialog.toggleAttribute('scroll-lock',enable);
    if(!enable){
      dialog.removeAttribute('data-single');
      dialog.setAttribute('aria-labelledby',dialog.querySelector('h3').id);
      dialog.open=true;
      for(const el of [this.refs.first,this.refs.second,this.refs.caption]) el?.style.removeProperty('transform');
      this.refs.caption?.style.removeProperty('opacity');
    }
    this.#schedule();
  };

  #queueFlight=()=>{
    if(!this.#flightFrame) this.#flightFrame=requestAnimationFrame(this.#paintFlight);
  };

  #paintFlight=now=>{
    this.#flightFrame=0;
    const flight=this.#flight;
    const dialog=this.refs.dialog;
    if(!flight || !this.#renderer || !dialog.matches(':modal')) return;
    const elapsed=Math.max(0,now-flight.lastTime);
    const heading=this.#renderer.headings[flight.index];
    const ready=flight.mediaReady && Boolean(heading);
    const endPhase=ready || flight.pass===0 ? 1 : .72;
    flight.phase=limit(flight.phase+flight.direction*elapsed/960,0,endPhase);
    flight.lastTime=now;
    // The poster and the HTML illustration share the inner face, excluding the dialog border.
    flight.rect=flight.body.getBoundingClientRect();
    if(heading && heading!==flight.heading){
      flight.heading?.remove();
      flight.summary.append(heading);
      flight.heading=heading;
    }
    flight.detailFace=flight.phase>=.72 && ready;
    dialog.toggleAttribute('data-detail-face',flight.detailFace);
    dialog.style.setProperty('--scope-flight',String(flight.phase));
    const art=this.#renderer.artSizes[flight.index];
    if(art && flight.art!==art){
      // Both renderers use the poster's 900-unit design width and its cropped image bounds.
      dialog.style.setProperty('--scope-art-width',art.width/9+'cqw');
      dialog.style.setProperty('--scope-art-height',art.height/9+'cqw');
      flight.art=art;
    }
    const copyTop=flight.summary.getBoundingClientRect().bottom-flight.summary.parentElement.getBoundingClientRect().top;
    if(flight.copyTop!==copyTop){
      dialog.style.setProperty('--scope-copy-top',copyTop+'px');
      flight.copyTop=copyTop;
    }
    if(flight.direction<0 && flight.closeScroll){
      flight.body.scrollTop=flight.closeScroll*limit((flight.phase-.72)/Math.max(.001,flight.closePhase-.72),0,1);
    }
    this.#renderer.draw(flight.progress,this.#hoverAmounts,false,flight);
    if(flight.direction<0 && flight.phase===0){
      this.#progress=flight.progress;
      if(!dialog.classList.contains('dialog-closing')) this.#finishClose();
    } else if(flight.direction<0 || flight.phase<endPhase) {
      this.#queueFlight();
    }
  };

  #clearFlight(){
    cancelAnimationFrame(this.#flightFrame);
    this.#flightFrame=0;
    this.#flight?.heading?.remove();
    this.#flight=null;
    const dialog=this.refs?.dialog;
    dialog?.removeAttribute('data-flight');
    dialog?.removeAttribute('data-detail-face');
    for(const name of ['--scope-flight','--scope-art-width','--scope-art-height','--scope-copy-top']){
      dialog?.style.removeProperty(name);
    }
  }

  #schedule=()=>{
    if(this.#flight && this.refs.dialog.matches(':modal')) this.#queueFlight();
    else if(!this.#frame && this.#visible && this.hasAttribute('data-scene')) this.#frame=requestAnimationFrame(this.#paint);
  };

  #updateHover(p){
    if(!this.#pointer || !Number.isFinite(p)) return false;
    const {canvas,cards}=this.refs;
    const {left,top,width,height}=canvas.getBoundingClientRect();
    const x=this.#pointer.clientX-left, y=this.#pointer.clientY-top;
    let index=-1, overCard=false;
    if(x>=0 && x<width && y>=0 && y<height){
      if(p<.71){
        const cached=this.#outlineCache;
        if(!cached || cached.p!==p || cached.width!==width || cached.height!==height){
          this.#outlineCache={p,width,height,paths:movingCardOutlines(width,height,cards.length,p)};
        }
        this.#pathContext??=document.createElement('canvas').getContext('2d');
        overCard=this.#outlineCache.paths.some(({path,clip})=>
          y>=clip && y<height-clip && this.#pathContext?.isPointInPath(path,x,y)
        );
      } else {
        const {cols,rows,shown,tile,centerY}=gridLayout(width,height,cards.length);
        const gap=tile*.047, tileHeight=tile*.70;
        const gridWidth=cols*tile+(cols-1)*gap, gridHeight=shown*tileHeight+(shown-1)*gap;
        const gridX=x-(width-gridWidth)/2, gridY=y-centerY+gridHeight/2;
        const pan=limit((p-.77)/.19,0,1);
        const rowY=gridY+pan*pan*(3-2*pan)*(rows-shown)*(tileHeight+gap);
        const col=Math.floor(gridX/(tile+gap)),row=Math.floor(rowY/(tileHeight+gap));
        const candidate=row*cols+col;
        if(gridX>=0 && gridX<gridWidth && gridY>=0 && gridY<gridHeight && gridX%(tile+gap)<tile && rowY%(tileHeight+gap)<tileHeight && candidate<cards.length){
          index=candidate;
          overCard=true;
        }
      }
    }
    canvas.toggleAttribute('data-over-card',overCard);
    const changed=this.#hoverIndex!==index;
    this.#hoverIndex=index;
    return changed;
  }

  #paint=(now)=>{
    this.#frame=0;
    if(!this.hasAttribute('data-scene') || !this.#visible || this.#opening || this.refs.dialog.open) return;
    const {stage,canvas,cards,first,second,caption}=this.refs;
    if(this.#renderer && this.#renderer.compact !== (canvas.clientWidth < 750)){
      this.#renderer.dispose();
      this.#renderer=null;
    }
    if(!this.#renderer){
      try{this.#renderer=new HelixRenderer(canvas,cards,getComputedStyle(this).fontFamily,this.#schedule);}
      catch(error){console.warn('Service gallery:',error);this.#failed=true;this.#setMode();return;}
    }
    const top=this.#root?.getBoundingClientRect().top ?? 0;
    const target=limit((top-this.getBoundingClientRect().top)/Math.max(1,this.offsetHeight-stage.offsetHeight),0,1);
    // A wheel notch sets a destination. Continue drawing the intervening frames
    // after the input stops, using elapsed time so refresh rate doesn't change the motion.
    const dt=limit(now-this.#lastFrame,1,48);
    this.#lastFrame=now;
    const distance=target-this.#progress;
    const moving=Number.isFinite(distance) && Math.abs(distance)>.000025;
    const p=moving ? this.#progress + distance * (-Math.expm1(-dt/138)) : target;
    this.#progress=p;
    const t=limit((p+.06)/.49,0,1);
    for(const [word,dir] of [[first,1],[second,-1]]){
      if(word) word.style.transform='translateX('+dir*((stage.clientWidth+word.offsetWidth+4)*t-word.offsetWidth)+'px)';
    }
    if(caption) caption.style.opacity=String(1-limit((p-.36)/.08,0,1));
    this.#updateHover(p);
    let hoverMoving=false;
    for(let i=0;i<cards.length;i++){
      const previous=this.#hoverPhases[i] ?? 0;
      const entering=i===this.#hoverIndex;
      const phase=limit(previous+(entering ? dt : -dt)/280,0,1);
      this.#hoverPhases[i]=phase;
      this.#hoverAmounts[i]=phase*phase*(3-2*phase);
      if(phase!==(entering ? 1 : 0)) hoverMoving=true;
    }
    this.#renderer.draw(p,this.#hoverAmounts);
    if(moving || hoverMoving) this.#schedule();
  };

  #open(index,hit=null){
    const {dialog,cards}=this.refs;
    if (!cards[index]) return;
    this.#hideCursor();
    dialog.setAttribute('data-single','');
    const heading = cards[index].querySelector('[data-title]');
    if (heading?.id) dialog.setAttribute('aria-labelledby',heading.id);
    for(const [i,card] of cards.entries()) card.open=i===index;
    const body=dialog.querySelector('.scope-catalogue__body');
    body.scrollTop=0;
    if(!dialog.open && !this.#opening){
      if(hit){
        const img=cardArtwork(cards[index]);
        const flight={...hit,body,summary:cards[index].querySelector('summary'),progress:this.#progress,phase:0,direction:1,lastTime:0,mediaReady:!img};
        this.#flight=flight;
        if(img){
          img.loading='eager';
          img.decode().catch(()=>{}).then(()=>{
            flight.mediaReady=true;
            if(this.#flight===flight) this.#schedule();
          });
        }
        dialog.setAttribute('data-flight','');
      }
      this.#opening=true;
      this.showDialog();
    }
  }
  /** @param {MouseEvent} event */
  selectService(event){this.#open(this.refs.shortcuts?.indexOf(event.target) ?? -1);}
}

if(!customElements.get('service-scope-gallery')) customElements.define('service-scope-gallery',ServiceScopeGallery);
