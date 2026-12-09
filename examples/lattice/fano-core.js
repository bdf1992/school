
// Fano light cube: the simulation core. One source for the page (embedded verbatim) and the headless study.
// Rules are MODEL.md's; space is any box tiled by 8×8×5 blocks, w is time. State lives in typed arrays.
(function(root){
'use strict';
const BM=[[[1,-2,2],[2,-1,2],[2,-2,3]],[[1,2,2],[2,1,2],[2,2,3]],[[-1,2,2],[-2,1,2],[-2,2,3]]];
// starting headings: one primitive Pythagorean direction per ball code; the 15-ball cell uses all fifteen
const STARTS=[[8,15,17],[20,21,29],[12,35,37],[9,40,41],[28,45,53],[11,60,61],[33,56,65],
  [20,99,101],[60,91,109],[15,112,113],[44,117,125],[88,105,137],[17,144,145],[24,143,145],[51,140,149]];
const TH0=STARTS.map(t=>Math.atan2(t[1],t[0]));
const STEPS=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const DELAY=8,DT=0.015,NLEV=5;
function treeLevels(n){const L=[[[3,4,5]]];for(let d=1;d<n;d++){const nx=[];L[d-1].forEach(t=>BM.forEach(M=>nx.push(M.map(r=>Math.abs(r[0]*t[0]+r[1]*t[1]+r[2]*t[2])))));L.push(nx);}return L;}
const LEVELS=treeLevels(NLEV);
function hash(a,b,c,d,e){let h=Math.imul(a^0x9e3779b9,0x85ebca6b);for(const v of [b,c,d,e]){h=Math.imul(h^v,0xcc9e2d51);h=(h<<13)|(h>>>19);h=Math.imul(h,5)+0xe6546b64|0;}
  h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;return h>>>0;}

// cfg: nx ny nz nw; balls 7 (Fano plane, codes 001-111) or 15 (PG(3,2), codes 0001-1111); orient 'z'|'x'|'y'|'mixed' (mixed: y-slabs in xSlabs have the 5-axis along x, the rest along z);
// level 'w'|'z'|'shell' (which coordinate picks the Berggren level); init 'hash'|'index'; seed; pyth held propagate
function makeWorld(cfg){
  const NX=cfg.nx,NY=cfg.ny,NZ=cfg.nz,NW=cfg.nw,LS=NX*NY*NZ,NC=LS*NW,K=cfg.balls===15?15:7,NB=NC*K;
  const id=(x,y,z,w)=>((w*NZ+z)*NY+y)*NX+x;
  const coords=c=>{const w=(c/LS)|0,r=c-w*LS,z=(r/(NX*NY))|0,r2=r-z*NX*NY;return[r2%NX,(r2/NX)|0,z,w];};
  // ---- blocks: each 8×8×5 block keeps its own local index (u fastest, 5-axis s slowest), as in the 8×8×5 complex
  const ORI=new Uint8Array(LS),LOC=new Uint16Array(LS),BLK=new Int32Array(LS);const keys=new Map();
  const xs=new Set(cfg.xSlabs||[]);
  for(let z=0;z<NZ;z++)for(let y=0;y<NY;y++)for(let x=0;x<NX;x++){
    let o=cfg.orient==='mixed'?(xs.has((y/8)|0)?0:2):({x:0,y:1,z:2})[cfg.orient];let u,v,s,key;
    if(o===2){u=x%8;v=y%8;s=z%5;key=`z${(x/8)|0},${(y/8)|0},${(z/5)|0}`;}
    else if(o===0){u=y%8;v=z%8;s=x%5;key=`x${(x/5)|0},${(y/8)|0},${(z/8)|0}`;}
    else{u=z%8;v=x%8;s=y%5;key=`y${(x/8)|0},${(y/5)|0},${(z/8)|0}`;}
    if(!keys.has(key))keys.set(key,keys.size);const r=(z*NY+y)*NX+x;ORI[r]=o;LOC[r]=(s*8+v)*8+u;BLK[r]=keys.get(key);}
  const blockCount=keys.size,blockSizes=new Uint32Array(blockCount);for(let r=0;r<LS;r++)blockSizes[BLK[r]]++;
  const tiled=blockSizes.every(n=>n===320)&&blockCount*320===LS;
  // ---- shapes: every Berggren triangle up to level 4, plus the right isosceles
  const SH=[];const shIdx=new Map();LEVELS.forEach(L=>L.forEach(t=>{const k=t.join();if(!shIdx.has(k)){shIdx.set(k,SH.length);SH.push(t);}}));
  const ISO=SH.length;SH.push(null);
  const SB=new Float64Array(SH.length),SA=new Float64Array(SH.length),SBETA=new Float64Array(SH.length);
  SH.forEach((t,i)=>{if(t){SB[i]=t[1]/t[2];SA[i]=t[0]/t[2];SBETA[i]=Math.atan2(t[0],t[1]);}else{SB[i]=SA[i]=Math.SQRT1_2;SBETA[i]=Math.PI/4;}});
  const maxd=((Math.min(NX,NY,NZ)-1)/2)|0;
  const LEVC=new Uint8Array(NC),SHC=new Uint16Array(NC),DEPTH=new Uint8Array(LS);
  for(let r=0;r<LS;r++){const x=r%NX,y=((r/NX)|0)%NY,z=(r/(NX*NY))|0;DEPTH[r]=Math.min(x,y,z,NX-1-x,NY-1-y,NZ-1-z);}
  // ---- rays: CSR from each cell at w to its six spatial neighbours at w+1
  const outStart=new Int32Array(NC+1);let nr=0;
  for(let c=0;c<NC;c++){outStart[c]=nr;const [x,y,z,w]=coords(c);if(w<NW-1)for(const [dx,dy,dz] of STEPS){const X=x+dx,Y=y+dy,Z=z+dz;if(X>=0&&X<NX&&Y>=0&&Y<NY&&Z>=0&&Z<NZ)nr++;}}
  outStart[NC]=nr;const outTo=new Int32Array(nr),outDir=new Int8Array(nr),outAxis=new Uint8Array(nr);
  for(let c=0,k=0;c<NC;c++){const [x,y,z,w]=coords(c);if(w<NW-1)STEPS.forEach(([dx,dy,dz],j)=>{const X=x+dx,Y=y+dy,Z=z+dz;
    if(X>=0&&X<NX&&Y>=0&&Y<NY&&Z>=0&&Z<NZ){outTo[k]=id(X,Y,Z,w+1);outDir[k]=dx+dy+dz>0?1:-1;outAxis[k]=j>>1;k++;}});}
  // ---- balls
  const PX=new Float64Array(NB),PY=new Float64Array(NB),VX=new Float64Array(NB),VY=new Float64Array(NB);
  const EPS=new Int8Array(NB),NH=new Uint8Array(NB),M=new Int32Array(NB),LAST=new Int8Array(NB),T0=new Uint8Array(NB);
  // pulses travel as emission events: one per nudge, fanned out over the emitter's rays on arrival. Each event carries
  // the origin of its chain (cell, hop count, the origin's clock rates) so a receiver can read the light's redshift.
  const cap=Math.max(1,NC-LS),BN=new Int32Array(DELAY),mk=T=>[...Array(DELAY)].map(()=>new T(cap));
  const E_FROM=mk(Int32Array),E_CODE=mk(Uint8Array),E_NUN=mk(Float32Array),E_NUB=mk(Float32Array),E_HOP=mk(Uint8Array),E_ORG=mk(Int32Array);
  // clocks: each cell's nudges per tick and bounces per tick, running averages over about 64 ticks
  const CLKN=new Float32Array(NC),CLKB=new Float32Array(NC);
  // a pulse's turn clears the ball's last wall, as a nudge does: otherwise a ball turned back toward that wall passes
  // through it and leaves the triangle (the 8×8×5 complex and sim4d.js still do this)
  // a ball turned by an arriving pulse that flips its vertical sign causes this tick's nudge; the cell keeps that pulse's chain
  const CST=new Int32Array(NC),CNUN=new Float32Array(NC),CNUB=new Float32Array(NC),CHOP=new Uint8Array(NC),CORG=new Int32Array(NC);
  const W={cfg,NX,NY,NZ,NW,LS,NC,NB,K,id,coords,ORI,LOC,BLK,blockCount,tiled,SH,ISO,SB,SA,SBETA,LEVC,SHC,DEPTH,maxd,
    outStart,outTo,outDir,outAxis,rays:nr,PX,PY,VX,VY,EPS,NH,M,LAST,T0,CLKN,CLKB,ticks:0,nudges:0,arrived:0,inflight:0,light:null,
    held:cfg.held!==false,propagate:cfg.propagate!==false,pyth:cfg.pyth!==false,
    momentN:new Float64Array(NW),cellN:null,heat:null,lastCode:null};
  function levelOf(r,w){if(cfg.level==='z'){const z=(r/(NX*NY))|0;return Math.min(NLEV-1,(z*NLEV/NZ)|0);}
    if(cfg.level==='shell')return Math.min(NLEV-1,(DEPTH[r]*NLEV/(maxd+1))|0);return Math.min(NLEV-1,w);}
  function setVel(b,sh){const th=EPS[b]*TH0[T0[b]]+NH[b]*Math.PI+2*M[b]*SBETA[sh];VX[b]=Math.cos(th);VY[b]=Math.sin(th);}
  function kick(b,sh){EPS[b]=-EPS[b];M[b]=-M[b];setVel(b,sh);LAST[b]=-1;}
  function reading(c){let s=0;const o=c*K;for(let i=0;i<K;i++)if(VY[o+i]>=0)s^=i+1;return s;}
  // the triangle is (0,0),(B,0),(0,A); walls 0 bottom, 1 hypotenuse, 2 left; heading theta = eps*theta0 + n*pi + 2*m*beta
  function advance(b,sh){const B=SB[sh],A=SA[sh];let px=PX[b],py=PY[b],vx=VX[b],vy=VY[b],last=LAST[b],rem=DT,nb=0;
    for(let g=0;g<40&&rem>0;g++){let best=Infinity,bi=-1;
      if(last!==0&&vy<0){const t=-py/vy;if(t>1e-12&&t<best){best=t;bi=0;}}
      if(last!==2&&vx<0){const t=-px/vx;if(t>1e-12&&t<best){best=t;bi=2;}}
      if(last!==1){const ds=vx/B+vy/A;if(ds>0){const t=(1-px/B-py/A)/ds;if(t>1e-12&&t<best){best=t;bi=1;}}}
      if(bi<0){px=B/3;py=A/3;last=-1;break;}
      if(best>rem){px+=rem*vx;py+=rem*vy;break;}
      const hx=px+best*vx,hy=py+best*vy,u=bi===2?hy/A:hx/B;
      if(u<1e-9||u>1-1e-9){px=B/3;py=A/3;last=-1;break;}
      px=hx;py=hy;rem-=best;EPS[b]=-EPS[b];M[b]=-M[b];if(bi===2)NH[b]^=1;if(bi===1)M[b]-=1;
      const th=EPS[b]*TH0[T0[b]]+NH[b]*Math.PI+2*M[b]*SBETA[sh];vx=Math.cos(th);vy=Math.sin(th);last=bi;nb++;}
    PX[b]=px;PY[b]=py;VX[b]=vx;VY[b]=vy;LAST[b]=last;return nb;}
  W.reset=function(){
    for(let c=0;c<NC;c++){const w=(c/LS)|0,r=c-w*LS,lv=levelOf(r,w),L=LEVELS[lv];LEVC[c]=lv;const sh=W.pyth?shIdx.get(L[LOC[r]%L.length].join()):ISO;SHC[c]=sh;
      let h,e,n;if(cfg.init==='index'){h=c;e=(c>>1)&1;n=c&1;}else{const [x,y,z]=coords(c);h=hash(cfg.seed|0,x,y,z,w);e=(h>>>3)&1;n=(h>>>4)&1;h%=K;}
      for(let i=0;i<K;i++){const b=c*K+i;T0[b]=(i+1+h)%K;EPS[b]=e?-1:1;NH[b]=n;M[b]=0;PX[b]=SB[sh]/3;PY[b]=SA[sh]/3;LAST[b]=-1;setVel(b,sh);}}
    W.ticks=0;W.nudges=0;W.arrived=0;W.inflight=0;BN.fill(0);W.momentN.fill(0);CLKN.fill(0);CLKB.fill(0);CST.fill(0);
    if(W.held)for(let c=0;c<NC;c++){const s=reading(c);if(s)kick(c*K+s-1,SHC[c]);}};
  // W.light, when set, gathers what receivers see: per cell the summed redshift z = (receiver clock / origin clock) - 1
  // for both clocks (zn nudge, zb bounce) and a count; with full: true also sums by (origin moment, receiver moment),
  // by hop count and by distance in space from the origin; and wd counts every arrival by moments travelled (receiver w − origin w,
  // offset by NW − 1 so a backward arrival has a row) and taxicab distance from the chain's origin, whatever the clocks
  W.enableLight=function(full){const L={zn:new Float32Array(NC),zb:new Float32Array(NC),n:new Uint32Array(NC),full:!!full};
    if(full){L.m=new Float64Array(NW*NW*5);L.h=new Float64Array(NW*5);L.d=new Float64Array((NX+NY+NZ)*5);L.wd=new Float64Array((2*NW-1)*(NX+NY+NZ));}W.light=L;return L;};
  W.tick=function(){const t=W.ticks,k=t%DELAY,nd=BN[k],EF=E_FROM[k],EC=E_CODE[k],ENN=E_NUN[k],ENB=E_NUB[k],EH=E_HOP[k],EO=E_ORG[k],L=W.light;let na=0;
    for(let j=0;j<nd;j++){const f=EF[j],code=EC[j],hop=EH[j]+1,nun=ENN[j],nub=ENB[j],org=EO[j];
      for(let r=outStart[f],re=outStart[f+1];r<re;r++){const to=outTo[r],b=to*K+code-1,up=VY[b]>=0;if(W.Q)W.Q[to]+=PAIRED[r]?outDir[r]:0;M[b]+=outDir[r];setVel(b,SHC[to]);LAST[b]=-1;na++;
        if((VY[b]>=0)!==up&&(CST[to]!==t+1||hop>CHOP[to])){CST[to]=t+1;CNUN[to]=nun;CNUB[to]=nub;CHOP[to]=hop;CORG[to]=org;}
        if(L&&L.full){const wo=(org/LS)|0,wr=(to/LS)|0,ro=org-wo*LS,rr=to-wr*LS;
          L.wd[(wr-wo+NW-1)*(NX+NY+NZ)+Math.abs(ro%NX-rr%NX)+Math.abs(((ro/NX)|0)%NY-((rr/NX)|0)%NY)+Math.abs(((ro/(NX*NY))|0)-((rr/(NX*NY))|0))]++;}
        if(L&&nun>0&&nub>0){const zn=CLKN[to]/nun-1,zb=CLKB[to]/nub-1;L.zn[to]+=zn;L.zb[to]+=zb;L.n[to]++;
          if(L.full){const wo=(org/LS)|0,wr=(to/LS)|0,ro=org-wo*LS,rr=to-wr*LS;
            const dd=Math.abs(ro%NX-rr%NX)+Math.abs(((ro/NX)|0)%NY-((rr/NX)|0)%NY)+Math.abs(((ro/(NX*NY))|0)-((rr/(NX*NY))|0));
            let q=(wo*NW+wr)*5;L.m[q]+=zn;L.m[q+1]+=zb;L.m[q+2]++;L.m[q+3]+=zn*zn;L.m[q+4]+=zb*zb;
            q=hop*5;L.h[q]+=zn;L.h[q+1]+=zb;L.h[q+2]++;L.h[q+3]+=zn*zn;L.h[q+4]+=zb*zb;
            q=dd*5;L.d[q]+=zn;L.d[q+1]+=zb;L.d[q+2]++;L.d[q+3]+=zn*zn;L.d[q+4]+=zb*zb;}}}}
    W.arrived+=na;W.inflight-=na;let ne=0;const cellN=W.cellN,heat=W.heat,lastCode=W.lastCode,mN=W.momentN,prop=W.propagate&&W.held,a=Math.max(1/(t+1),1/64);
    for(let c=0;c<NC;c++){const sh=SHC[c],o=c*K;let nb=0;for(let i=0;i<K;i++)nb+=advance(o+i,sh);let nudged=0;
      if(W.held){let s=0;for(let i=0;i<K;i++)if(VY[o+i]>=0)s^=i+1;
        if(s){kick(o+s-1,sh);nudged=1;W.nudges++;mN[(c/LS)|0]++;if(cellN)cellN[c]++;if(heat)heat[c]=1;if(lastCode)lastCode[c]=s;
          if(prop&&outStart[c+1]>outStart[c]){const caused=CST[c]===t+1;EF[ne]=c;EC[ne]=s;
            if(caused){ENN[ne]=CNUN[c];ENB[ne]=CNUB[c];EH[ne]=CHOP[c];EO[ne]=CORG[c];}else{ENN[ne]=CLKN[c];ENB[ne]=CLKB[c];EH[ne]=0;EO[ne]=c;}
            ne++;W.inflight+=outStart[c+1]-outStart[c];}}}
      CLKN[c]+=a*(nudged-CLKN[c]);CLKB[c]+=a*(nb-CLKB[c]);}
    BN[k]=ne;W.ticks++;};
  // charge (opt-in: set W.Q = new Int32Array(NC)): a pulse on a ray whose emitter also has the opposite ray on that axis
  // carries its direction sign (+1 along +x, +y, +z; -1 along -x, -y, -z) into the receiving cell's W.Q; unpaired face rays
  // carry neutral light. Every emission then nets zero, so the total is conserved exactly; the dynamics are unchanged.
  const PAIRED=new Uint8Array(nr);for(let c=0;c<NC;c++){const ax=[0,0,0];for(let r=outStart[c];r<outStart[c+1];r++)ax[outAxis[r]]++;
    for(let r=outStart[c];r<outStart[c+1];r++)PAIRED[r]=ax[outAxis[r]]===2?1:0;}
  W.PAIRED=PAIRED;W.Q=null;
  W.reading=reading;
  W.charge=function(out){out=out||new Float64Array(NC);for(let c=0;c<NC;c++){let m=0;const o=c*K;for(let i=0;i<K;i++)m+=VY[o+i];out[c]=m/K;}return out;};
  W.exactHeading=function(b){const c=(b/K)|0,t=SH[SHC[c]];if(!t)return null;const gm=(p,q)=>[p[0]*q[0]-p[1]*q[1],p[0]*q[1]+p[1]*q[0]];
    const [x0,y0,c0]=STARTS[T0[b]].map(BigInt);let z=EPS[b]<0?[x0,-y0]:[x0,y0];const a=BigInt(t[0]),bb=BigInt(t[1]),cc=BigInt(t[2]);
    let w=[bb*bb-a*a,2n*a*bb];if(M[b]<0)w=[w[0],-w[1]];let den=c0;for(let i=0;i<Math.abs(M[b]);i++){z=gm(z,w);den*=cc*cc;}
    if(NH[b])z=[-z[0],-z[1]];const g=(p,q)=>{p=p<0n?-p:p;q=q<0n?-q:q;while(q){[p,q]=[q,p%q];}return p;};const d=g(g(z[0],z[1]),den);return[z[0]/d,z[1]/d,den/d];};
  W.reset();return W;}
const api={makeWorld,LEVELS,DELAY,DT,STARTS};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FanoCube=api;
})(typeof self!=='undefined'?self:this);

