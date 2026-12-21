(()=>{
  const canvas=document.getElementById("map"),ctx=canvas.getContext("2d");
  const sites=[{x:.21,y:.68,n:"성도",k:"liu"},{x:.56,y:.28,n:"허창",k:"cao"},{x:.83,y:.64,n:"건업",k:"sun"}];
  let selected=null;
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    const d=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);
    const left=w<600?w*.38:w*.35, width=w-left, xs=t=>left+t*width, ys=t=>t*h;
    const step=4, nx=Math.ceil(w/step)+1,ny=Math.ceil(h/step)+1, heights=new Float32Array(nx*ny);
    function terrain(x,y){
      const a=x*.010+y*.008+.6*Math.sin(y*.021), b=y*.018-x*.005+1.3*Math.sin(x*.007);
      return .43*Math.sin(a+.9*Math.sin(b))+.30*Math.cos(b*1.7+.5*Math.cos(a*2))+.18*Math.sin(a*2.8-b*1.3)+.085*Math.cos(a*5.5+b*2.7);
    }
    ctx.fillStyle="#203a32";ctx.fillRect(0,0,w,h);
    for(let yy=0;yy<ny;yy++)for(let xx=0;xx<nx;xx++){
      const x=xx*step,y=yy*step,z=terrain(x,y);heights[yy*nx+xx]=z;
      const shade=(terrain(x-3,y-4)-z)*3.9+z*.35;
      ctx.fillStyle="rgb("+[43,65,51].map((v,i)=>Math.round(v+shade*[40,35,24][i])).join(",")+")";
      ctx.fillRect(x,y,step,step);
    }
    for(let level=-.98;level<1;level+=.094){
      ctx.beginPath();
      for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
        const i=y*nx+x, vs=[heights[i],heights[i+1],heights[i+nx+1],heights[i+nx]], pts=[];
        const cx=[x,x+1,x+1,x],cy=[y,y,y+1,y+1];
        for(let k=0;k<4;k++){const j=(k+1)%4;if((vs[k]>level)===(vs[j]>level))continue;
          const t=(level-vs[k])/(vs[j]-vs[k]);pts.push([(cx[k]+t*(cx[j]-cx[k]))*step,(cy[k]+t*(cy[j]-cy[k]))*step]);}
        for(let k=1;k<pts.length;k+=2){ctx.moveTo(...pts[k-1]);ctx.lineTo(...pts[k]);}
      }
      ctx.strokeStyle="rgba(193,191,134,.36)";ctx.lineWidth=.72;ctx.stroke();
    }
    // The rivers and place markers form a schematic atlas behind the controls.
    function river(start,segments,weight){
      ctx.beginPath();ctx.moveTo(xs(start[0]),ys(start[1]));
      for(const p of segments)ctx.bezierCurveTo(xs(p[0]),ys(p[1]),xs(p[2]),ys(p[3]),xs(p[4]),ys(p[5]));
      ctx.lineWidth=weight+2.2;ctx.strokeStyle="#243e36";ctx.stroke();
      ctx.lineWidth=weight;ctx.strokeStyle="#879481";ctx.stroke();
    }
    river([-.13,.61],[[.01,.5,.12,.82,.2,.75],[.27,.65,.31,.92,.43,.78],[.51,.69,.47,.53,.58,.59],[.66,.7,.67,.8,.72,.7],[.84,.53,.91,.69,1.08,.47]],2.5);
    river([.12,-.1],[[.23,.11,.18,.32,.28,.29],[.39,.27,.37,.04,.47,.12],[.56,.28,.62,.12,.68,.17],[.77,.25,.86,.17,1.07,.25]],1.7);
    ctx.save();ctx.strokeStyle="rgba(203,189,137,.12)";ctx.lineWidth=.65;
    for(let x=xs(-.2);x<w;x+=54){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}
    for(let y=14;y<h;y+=54){ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(w,y);ctx.stroke();}ctx.restore();
    const fade=ctx.createLinearGradient(0,0,w,0);
    fade.addColorStop(0,"#18332e");fade.addColorStop(.21,"rgba(24,51,46,.97)");
    fade.addColorStop(w<600?.61:.44,"rgba(24,51,46,.53)");fade.addColorStop(.77,"rgba(24,51,46,.04)");
    ctx.fillStyle=fade;ctx.fillRect(0,0,w,h);
    for(const p of sites){if(w<570&&p.k==="liu")continue;
      const x=xs(p.x),y=ys(p.y),active=p.k===selected;
      ctx.save();ctx.translate(x,y);ctx.strokeStyle=active?"#eac078":"#d2ccb0";
      ctx.fillStyle=active?"#eac078":"#d2ccb0";ctx.lineWidth=1.3;ctx.rotate(Math.PI/4);
      ctx.strokeRect(-5,-5,10,10);ctx.fillRect(-2,-2,4,4);if(active){ctx.globalAlpha=.35;ctx.strokeRect(-9,-9,18,18);}ctx.restore();
      ctx.font="600 "+(w<570?12:14)+"px 'Malgun Gothic',sans-serif";ctx.textAlign="center";ctx.lineWidth=3;ctx.strokeStyle="#283d31";ctx.strokeText(p.n,x,y+25);ctx.fillStyle=active?"#f2d298":"#d4d6be";ctx.fillText(p.n,x,y+25);
    }
  }
  window.setMapFaction=k=>{selected=k;draw();};new ResizeObserver(draw).observe(canvas);draw();
})();
