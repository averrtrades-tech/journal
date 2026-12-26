/* "<Month> in review" video (Dec 2026): a 15.5 s, 1920x1080, 60 fps animation of one month, drawn on a canvas in the browser.
   Loaded only when the Video tab of "Share month" is opened. The MP4 export is lib/video-export.js.
   MonthVideo.make(canvas, data, logo) -> draw(seconds). Any 16:9 canvas size works, the drawing scales to it.
   data = {year, month 0-11, upto (day, 0 = full month), bt, v:[0, running R...], ms:[[label, trade no]], wr, n, aw, al, pf, dd,
           tr:[[coin, dir, day, R, result]...]}   aw/al/pf may be null (shown as a dash) */
window.MonthVideo=(function(){"use strict";
const DUR=15.5;
function make(cv,D,logo){
const x=cv.getContext("2d"),Q=cv.width/1920,K=.96,MN="Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "),ML="January February March April May June July August September October November December".split(" ");
const BL="#54a8ff",WH="#eef1f6",GR="#8b929e",v=D.v,N=v.length-1,END=v[N],MO=ML[D.month];
/* Story: "climb" = a real low and a recovery since; "down" = red month without one; "up" = straight up or flat. PV = trade where the line turns blue. */
let LOW=1+v.slice(1).indexOf(Math.min(...v.slice(1))),run=0;for(let i=LOW;i>0&&D.tr[i-1][4]==="Loss";i--)run++;
const ST=LOW<N&&END-v[LOW]>=.5&&(run>1||v[LOW]<0)?"climb":END<0?"down":"up",PV=ST==="climb"?LOW:ST==="down"?N:0;
const WD="zero one two three four five six seven eight nine ten".split(" "),LT=ST==="climb"?(run>1?`${WD[run]?WD[run][0].toUpperCase()+WD[run].slice(1):run} losses in a row.`:`Down ${String(+Math.abs(v[LOW]).toFixed(2))}R at the low.`):ST==="down"?"A red month. Still logged.":END>0?(Math.min(...v)>=0?"Never below zero.":"A green month."):"A flat month.";
const rs=n=>n===0?"BE":(n<0?"−":"+")+String(+Math.abs(n).toFixed(2));
const cl=(a,b,t)=>Math.max(0,Math.min(1,(t-a)/(b-a))),io=k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2,out=k=>1-Math.pow(1-k,4),back=k=>k<=0?0:1+2.2*Math.pow(k-1,3)+1.2*Math.pow(k-1,2),mix=(a,b,k)=>a+(b-a)*k;
const sg=(n,d)=>{const s=(Math.round(Math.abs(n)*10**d+1e-7)/10**d).toFixed(d);return (+s===0?"":n<0?"−":"+")+s};
let S=1; /* current camera scale, shadows need it */
function font(px,f="s",w=400){x.font=f==="s"?`400 ${px}px "Instrument Serif"`:f==="i"?`italic 400 ${px}px "Instrument Serif"`:`${w} ${px}px Inter`}
function txt(s,X,Y,px,col,f,al="left",w){font(px,f,w);x.textAlign=al;x.fillStyle=col;x.fillText(s,X,Y);const m=x.measureText(s).width;x.textAlign="left";return m}
function glow(c,b){x.shadowColor=c;x.shadowBlur=b*S*K*Q}
function noglow(){x.shadowBlur=0;x.shadowColor="transparent"}
function rr(X,Y,w,h,r){x.beginPath();x.roundRect(X,Y,w,h,r)}
function card(X,Y,w,h,r=30){let g=x.createLinearGradient(X,Y+h,X+w*.62,Y+h*.45);g.addColorStop(0,"#223a60");g.addColorStop(.45,"#1a273a");g.addColorStop(1,"#101216");rr(X,Y,w,h,r);x.fillStyle=g;x.fill();g=x.createLinearGradient(0,Y,0,Y+h);g.addColorStop(0,"rgba(255,255,255,.2)");g.addColorStop(1,"rgba(255,255,255,.07)");x.strokeStyle=g;x.lineWidth=1.6;x.stroke()}
/* number with a blue italic unit */
function num(s,u,X,Y,px,col=WH){const w=txt(s,X,Y,px,col,"s");if(u)txt(u,X+w+px*.01,Y,px,BL,"i");return w}
const grain=document.createElement("canvas");grain.width=grain.height=256;{const q=grain.getContext("2d"),d=q.createImageData(256,256);let s=7;for(let i=0;i<d.data.length;i+=4){s=(s*16807)%2147483647;const a=s%255;d.data[i]=d.data[i+1]=d.data[i+2]=a;d.data[i+3]=9}q.putImageData(d,0,0)}
function drawLogo(cx,cy,h,a=1){if(!logo||!logo.naturalWidth)return;x.save();x.globalAlpha*=a;const w=logo.naturalWidth/logo.naturalHeight*h;x.drawImage(logo,cx-w/2,cy-h/2,w,h);x.restore()}
/* --- timeline --- */
const T0=1.35,T1=3.75,T2=4.6,T3=7.7,PB=8.9; /* fall, hold at the low, climb, pull back */
function prog(t){if(t<T0)return 0;if(ST!=="climb")return N*(io(cl(T0,T3,t))*.5+cl(T0,T3,t)*.5);if(t<T1){const k=cl(T0,T1,t);return LOW*(k*.35+.65*(1-Math.pow(1-k,2.2)))}if(t<T2)return LOW;return LOW+(N-LOW)*io(cl(T2,T3,t))*.5+(N-LOW)*cl(T2,T3,t)*.5}
const CX0=84,CX1=1169,CY0=534,CY1=654,vmax=Math.max(...v,Math.min(...v)+.01),vmin=Math.min(...v),vlow=v[LOW],px=i=>CX0+i/N*(CX1-CX0),py=q=>CY0+(vmax-q)/(vmax-vmin)*(CY1-CY0),val=p=>{const i=Math.floor(p);return i>=N?v[N]:mix(v[i],v[i+1],p-i)};
const hitT=i=>{let a=0,b=DUR;for(let k=0;k<40;k++){const m=(a+b)/2;prog(m)<i?a=m:b=m}return b};
const MS=D.ms.map(m=>({k:m[0],i:m[1],t:hitT(m[1])}));
function curve(t){const p=prog(t);if(p<=0&&t<T0)return;
  const lit=io(cl(PB,PB+1.1,t)),cp=Math.min(p,PV);
  x.save();x.setLineDash([9,9]);x.strokeStyle="rgba(255,255,255,.24)";x.lineWidth=1.8;x.beginPath();x.moveTo(CX0,py(0));x.lineTo(CX1,py(0));x.stroke();x.restore();txt("0R",CX1+10,py(0)+6,17,"rgba(255,255,255,.35)","n");
  function path(a,b){x.beginPath();x.moveTo(px(a),py(val(a)));for(let i=Math.floor(a)+1;i<b;i++)x.lineTo(px(i),py(v[i]));x.lineTo(px(b),py(val(b)))}
  function seg(a,b,c,al,g,lw){if(b<=a)return;path(a,b);x.lineTo(px(b),690);x.lineTo(px(a),690);x.closePath();const f=x.createLinearGradient(0,CY0,0,690);f.addColorStop(0,c==="b"?`rgba(47,116,238,${.5*al})`:`rgba(150,162,182,${.2*al})`);f.addColorStop(1,"rgba(30,60,140,0)");x.fillStyle=f;x.fill();
    path(a,b);x.lineJoin=x.lineCap="round";x.lineWidth=lw;x.globalAlpha=al;x.strokeStyle=c==="b"?BL:"#929baa";if(g){glow("rgba(84,168,255,.95)",20);x.stroke()}x.stroke();noglow();x.globalAlpha=1}
  seg(0,cp,"g",1-lit,0,4);if(lit>0)seg(0,cp,"b",lit,1,4.4);if(p>PV)seg(PV,p,"b",1,1,mix(5.4,4.4,lit));
  /* low marker */
  if(ST==="climb"&&t>T1-.05){const k=back(cl(T1-.05,T1+.35,t));x.fillStyle="#d5dae2";x.beginPath();x.arc(px(LOW),py(vlow),6*k,0,7);x.fill();x.globalAlpha=cl(T1,T1+.25,t);let lowY=py(vlow)+33;if(lowY-20<py(0)+4&&lowY+4>py(0))lowY=py(0)+24;txt("Low "+rs(vlow)+"R",px(LOW),lowY,20,"rgba(255,255,255,.78)","n","center",500);x.globalAlpha=1;
    const q=cl(T1,T1+.9,t);if(q<1){x.strokeStyle=`rgba(210,220,235,${.6*(1-q)})`;x.lineWidth=2.5;x.beginPath();x.arc(px(LOW),py(vlow),8+out(q)*56,0,7);x.stroke()}}
  /* milestones */
  MS.forEach((m,j)=>{const k=cl(m.t,m.t+.45,t);if(k<=0)return;const X=px(m.i),Y=py(v[m.i]),pyy=Math.min(CY0+30,Y-46)-(j%2)*46;x.strokeStyle=`rgba(124,192,255,${.6*k})`;x.lineWidth=1.6;x.beginPath();x.moveTo(X,Y-8);x.lineTo(X,mix(Y-8,pyy+19,out(k)));x.stroke();
    x.fillStyle="#fff";x.beginPath();x.arc(X,Y,5*back(k),0,7);x.fill();
    font(20,"n",500);const w=x.measureText(m.k).width+32,tx=Math.min(X-w/2,CX1+20-w),b=back(k);x.save();x.translate(tx+w/2,pyy);x.scale(b,b);rr(-w/2,-19,w,38,19);x.fillStyle="#12294a";glow("rgba(84,168,255,.8)",18);x.fill();noglow();x.strokeStyle="rgba(124,192,255,.85)";x.lineWidth=1.6;x.stroke();txt(m.k,0,7,20,"#e6f1ff","n","center",500);x.restore();
    const q=cl(m.t,m.t+.9,t);if(q<1){x.strokeStyle=`rgba(124,192,255,${.8*(1-q)})`;x.lineWidth=3;x.beginPath();x.arc(X,Y,6+out(q)*70,0,7);x.stroke()}});
  /* head */
  const up=p>PV,hx=px(p),hy=py(val(p)),pul=1+.18*Math.sin(t*5);x.fillStyle=up?"rgba(84,168,255,.25)":"rgba(200,210,225,.16)";x.beginPath();x.arc(hx,hy,17*pul,0,7);x.fill();x.fillStyle=up?"#fff":"#d5dae2";if(up)glow(BL,26);x.beginPath();x.arc(hx,hy,8,0,7);x.fill();noglow();
}
function caption(t){ /* story text, only while zoomed in */
  const o=1-cl(PB-.15,PB+.25,t);if(o<=0||t<T0+.1)return;x.save();x.globalAlpha=o;const p=prog(t),i=Math.max(1,Math.min(N,Math.ceil(p)));
  const R=1172;x.globalAlpha=o*cl(T0+.1,T0+.5,t);txt(`Trade ${i} of ${N}  ·  ${D.tr[i-1][2]} ${MN[D.month]}  ·  ${D.tr[i-1][0]} ${D.tr[i-1][1].toLowerCase()}`,R,306,21,"rgba(255,255,255,.6)","n","right",500);
  const c=ST==="climb",a=c?cl(T1+.05,T1+.45,t):cl(T3-1,T3-.5,t),b=c?cl(T2+.2,T2+.65,t):0;
  if(a>0){x.globalAlpha=o*a*(1-.5*b);txt(LT,R,362+(1-out(a))*18,58,c?"#b4bcc9":WH,"s","right")}
  if(b>0){x.globalAlpha=o*b;glow("rgba(84,168,255,.7)",30);txt(`${sg(val(p)-vlow,1)}R since.`,R,441+(1-out(b))*18,78,WH,"s","right");noglow()}x.restore()}
const TL=[["Win rate",k=>[Math.round(D.wr*k)+"","%"]],["Trades",k=>[Math.round(D.n*k)+"",""]],["Average win",k=>D.aw==null?["–",""]:[sg(D.aw*k,1),"R"]],["Average loss",k=>D.al==null?["–",""]:[sg(D.al*k,1),"R"]],["Profit factor",k=>D.pf==null?["–",""]:[(D.pf*k).toFixed(2),""]],["Max drawdown",k=>[sg(D.dd*k,1),"R"]]];
function pop(t,t0,cx,cy,f){const k=cl(t0,t0+.6,t);if(k<=0)return;const s=.86+.14*back(k);x.save();x.globalAlpha*=Math.min(1,k*2.4);x.translate(cx,cy+(1-out(k))*34);x.scale(s,s);x.translate(-cx,-cy);f();x.restore()}
function shine(X,Y,w,h,k,r=30){if(k<=0||k>=1)return;x.save();rr(X,Y,w,h,r);x.clip();const q=X-300+(w+600)*k,g=x.createLinearGradient(q-160,Y,q+160,Y+90);g.addColorStop(0,"rgba(160,205,255,0)");g.addColorStop(.5,"rgba(160,205,255,.17)");g.addColorStop(1,"rgba(160,205,255,0)");x.fillStyle=g;x.fillRect(X,Y,w,h);x.restore()}
function draw(t){
  x.setTransform(Q,0,0,Q,0,0);x.globalAlpha=1;noglow();x.fillStyle="#000";x.fillRect(0,0,1920,1080);
  /* backdrop: blue edges plus a slow drifting light */
  let g=x.createRadialGradient(960+300*Math.sin(t*.45),1180,0,960+300*Math.sin(t*.45),1180,1100);const amb=.10+.12*(ST==="down"?0:cl(T2,T2+.8,t))*(1-cl(PB,PB+1.5,t)*.6);g.addColorStop(0,`rgba(60,130,255,${amb})`);g.addColorStop(1,"rgba(60,130,255,0)");x.fillStyle=g;x.fillRect(0,0,1920,1080);
  [[0,130],[1920,1790]].forEach(e=>{g=x.createLinearGradient(e[0],0,e[1],0);g.addColorStop(0,"rgba(40,90,190,.3)");g.addColorStop(1,"rgba(40,90,190,0)");x.fillStyle=g;x.fillRect(0,0,1920,1080)});
  /* intro: readable from the first frame */
  const io_=1-cl(1.1,1.45,t);if(io_>0){S=1;x.setTransform(K*Q,0,0,K*Q,0,0);x.save();const s=1+.05*t+.5*Math.pow(cl(1.1,1.45,t),2);x.translate(1000,560);x.scale(s,s);x.translate(-1000,-560);x.globalAlpha=io_;drawLogo(1000,300,250);
    font(210,"s");const a=MO+" ",w1=x.measureText(a).width;font(210,"i");const w=w1+x.measureText("in review").width,X=1000-w/2;glow("rgba(84,168,255,.55)",50);txt(a,X,640,210,WH,"s");txt("in review",X+w1,640,210,BL,"i");noglow();
    const k=out(cl(.15,.6,t));x.globalAlpha=io_*k;txt(N===1?"1 closed trade.":`${N} closed trades. Every one counted.`,1000,740+(1-k)*16,44,"rgba(255,255,255,.72)","n","center");x.restore()}
  /* camera */
  if(t>1.1){const inn=cl(1.1,1.7,t),z=io(cl(PB,PB+1.25,t)),push=cl(T0,PB,t);let s=mix(mix(1.4,1.52,out(inn))+.09*push,1,z),cx=mix(634,1000,z),cy=mix(490,562.5,z);
    const sh=ST==="climb"&&t>T1?Math.exp(-(t-T1)*6)*7:0;cx+=Math.sin(t*71)*sh;cy+=Math.cos(t*63)*sh;S=s;
    x.setTransform(Q*K*s,0,0,Q*K*s,Q*(960-cx*K*s),Q*(540-cy*K*s));
    x.save();x.globalAlpha=out(inn);card(44,263,1181,455);
    txt("Net result",84,315,29,GR,"n","left",500);const p=prog(t),fin=t>=T3,q=val(p),bg=ST==="down"?cl(PB,PB+1.1,t):cl(T2,T2+.8,t);if(bg>0)glow(`rgba(84,168,255,${.5*bg})`,34);num(sg(q,fin?2:1),"R",84,462,178);noglow();
    curve(t);caption(t);shine(44,263,1181,455,cl(12,13.2,t));x.restore();
    if(t>PB){/* header */
      const h=out(cl(PB+.45,PB+1.15,t));x.save();x.globalAlpha=h;x.translate((1-h)*-50,0);const w=txt(MO+" ",50,164,152,WH,"s");txt("in review",50+w,164,152,BL,"i");txt(`${D.bt?"Backtest · ":""}${D.upto?`${D.upto>1?"1 to ":""}${D.upto} ${MO} ${D.year}`:`${MO} ${D.year}`}, every closed trade in R`,52,220,31,"rgba(255,255,255,.72)","n");x.restore();
      pop(t,PB+.6,1896,138,()=>drawLogo(1896,138,176));
      TL.forEach((c,i)=>{const X=1248+(i%2)*366,Y=263+Math.floor(i/2)*160,t0=PB+.65+i*.11;pop(t,t0,X+171,Y+68,()=>{card(X,Y,342,136,28);txt(c[0],X+27,Y+41,29,GR,"n","left",500);const r=c[1](out(cl(t0+.1,t0+1.2,t)));num(r[0],r[1],X+26,Y+116,80);shine(X,Y,342,136,cl(12.3+i*.06,13.3+i*.06,t),28)})});
      /* months */
      const b0=PB+1.15;pop(t,b0,1000,899,()=>{card(44,742,1912,314);const B=D.tr,mx=Math.max(1,...B.map(m=>m[3])),mn=Math.min(-1,...B.map(m=>m[3])),u=Math.min(132/(mx-mn),60),y0=806+mx*u,st=1832/B.length,bw=Math.min(78,st*.6),fs=Math.min(28,st*.27);x.strokeStyle="rgba(255,255,255,.2)";x.lineWidth=1.6;x.beginPath();x.moveTo(84,y0);x.lineTo(1916,y0);x.stroke();
        B.forEach((m,i)=>{const cx=84+st*(i+.5),t1=b0+.3+i*.055,k=cl(t1,t1+.65,t),h=Math.abs(m[3])*u*Math.max(0,back(k)),q=Math.min(10,h);if(st>=44)txt(m[0],cx,1010,Math.min(26,st*.25),"#aeb5c1","n","center",500);if(st>=58)txt(m[2]+" "+MN[D.month],cx,1037,Math.min(19,st*.19),"rgba(139,146,158,.8)","n","center",400);if(k<=0)return;x.save();
          const lb=st>=36;if(m[3]===0){x.globalAlpha=k;x.fillStyle="#8b929e";x.fillRect(cx-bw/2,y0-2,bw,4);if(lb)txt(m[4]==="Loss"?"Loss":"BE",cx,y0-15,fs*.86,"#a4abb7","n","center",600)}
          else if(m[3]>0){x.beginPath();x.roundRect(cx-bw/2,y0-h,bw,h,[q,q,0,0]);x.fillStyle="#3079f6";glow("rgba(60,130,255,.55)",22);x.fill();noglow();x.globalAlpha=k;if(lb)txt(rs(m[3]),cx,y0-h-15,fs,WH,"n","center",600)}
          else{x.beginPath();x.roundRect(cx-bw/2,y0,bw,h,[0,0,q,q]);x.fillStyle="#5d636f";x.fill();x.globalAlpha=k;if(lb)txt(rs(m[3]),cx,y0+h+33,fs,"#a4abb7","n","center",600)}x.restore()});shine(44,742,1912,314,cl(12.5,13.7,t))});
      x.globalAlpha=cl(PB+1.5,PB+2,t);txt("@averrcapital",52,1099,28,"rgba(255,255,255,.62)","n","left",500);x.globalAlpha=1}
    /* flash at the low */
    if(ST==="climb"&&t>T1&&t<T1+.4){x.setTransform(Q,0,0,Q,0,0);x.fillStyle=`rgba(200,215,240,${.1*(1-cl(T1,T1+.4,t))})`;x.fillRect(0,0,1920,1080)}}
  x.setTransform(Q,0,0,Q,0,0);x.globalAlpha=1;x.fillStyle=x.createPattern(grain,"repeat");x.fillRect(0,0,1920,1080)}
return draw}
return {DUR,make}})();
