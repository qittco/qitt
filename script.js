'use strict';
// Qitt Obsidian: procedural SDF sculpture, no external textures or dependencies.
(() => {
 const $ = id => document.getElementById(id), stage=$('stage'), canvas=$('fluid');
 const media=matchMedia('(prefers-reduced-motion: reduce)');
 let paused=media.matches, gl, program, buffer, uniforms, frame=0, last=0, elapsed=0, scale=.85, fps=0, average=16.7, samples=0, ready=false, lost=false;
 const pointer=[0,0], target=[0,0];
 const vertex=`#version 300 es
 in vec2 a; void main(){gl_Position=vec4(a,0.,1.);}`;
 const fragment=`#version 300 es
 precision highp float;
 uniform vec2 resolution, pointer; uniform float time; out vec4 color;
 mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,-s,s,c);}
 float field(vec3 p){
  p.xy=rot(.22*sin(time*.24)+pointer.x*.25)*p.xy;
  p.xz=rot(time*.19+pointer.x*.5)*p.xz;
  p.yz=rot(.4+pointer.y*.3)*p.yz;
  float a=atan(p.y,p.x); float r=length(p.xy);
  float ring=.71+.09*sin(3.*a+time*.5)+.045*cos(5.*a-time*.3);
  float z=p.z-.17*sin(2.*a+time*.42);
  float tube=.29+.065*cos(3.*a-time*.48)+.025*sin(7.*a+time*.3);
  return length(vec2(r-ring,z))-tube+.025*sin(p.x*10.+time*.4)*sin(p.y*9.)*sin(p.z*8.);
 }
 vec3 normal(vec3 p){vec2 e=vec2(.002,0.);return normalize(vec3(field(p+e.xyy)-field(p-e.xyy),field(p+e.yxy)-field(p-e.yxy),field(p+e.yyx)-field(p-e.yyx)));}
 float panel(vec3 d,vec3 axis,float power){return pow(max(dot(d,normalize(axis)),0.),power);}
 vec3 environment(vec3 d){
  vec3 c=vec3(.018,.021,.03)+vec3(.055,.07,.10)*max(d.y,0.);
  float strip=exp(-pow((d.x+.32+d.y*.22)*8.,2.))*smoothstep(-.7,-.15,d.y)*(1.-smoothstep(.65,.98,d.y));
  float rim=exp(-pow((d.y+.43-d.x*.2)*11.,2.))*smoothstep(-.95,-.5,d.x)*(1.-smoothstep(.5,.95,d.x));
  c+=vec3(1.8,1.95,2.2)*strip+vec3(.8,.88,1.1)*rim;
  c+=vec3(2.2,2.15,2.05)*panel(d,vec3(.6,.9,1.),18.);
  c+=vec3(.23,.33,.65)*panel(d,vec3(-1.,.1,-.5),5.);
  c+=vec3(.7,.75,.83)*panel(d,vec3(.8,-.3,.7),8.);
  return c;
 }
 void main(){
  vec2 uv=(2.*gl_FragCoord.xy-resolution)/resolution.y;
  vec3 ro=vec3(0.,0.,3.8),rd=normalize(vec3(uv*.83,-2.8));
  float t=0.,h=0.; bool hit=false;
  for(int i=0;i<88;i++){h=field(ro+rd*t);if(h<.0015){hit=true;break;}t+=max(h*.72,.002);if(t>6.)break;}
  if(!hit){color=vec4(0.);return;}
  vec3 p=ro+rd*t,n=normal(p),refl=reflect(rd,n);
  float fresnel=pow(1.-max(dot(n,-rd),0.),4.);
  vec3 c=environment(refl)*( .74+.26*fresnel );
  c+=vec3(.09,.12,.19)*fresnel;
  float ao=clamp(field(p+n*.12)/.12,0.,1.);c*=.6+.4*ao;
  c=c/(c+vec3(.65));c=pow(c,vec3(.83));
  color=vec4(c,1.);
 }`;
 function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(message);}return s;}
 function init(){try{
  gl=canvas.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:false,powerPreference:'low-power'});if(!gl)throw Error('WebGL2 unavailable');
  const vs=shader(gl.VERTEX_SHADER,vertex),fs=shader(gl.FRAGMENT_SHADER,fragment);program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const a=gl.getAttribLocation(program,'a');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);uniforms=Object.fromEntries(['resolution','pointer','time'].map(k=>[k,gl.getUniformLocation(program,k)]));ready=true;resize();draw();stage.classList.add('ready');$('renderer').textContent='WebGL 2 / SDF';
 }catch(e){ready=false;stage.classList.remove('ready');$('renderer').textContent='CSS fallback';console.warn('Qitt rendering fallback:',e.message);}}
 function resize(){if(!ready||lost)return;const r=stage.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,1.5)*scale;canvas.width=Math.max(1,Math.round(r.width*dpr));canvas.height=Math.max(1,Math.round(r.height*dpr));gl.viewport(0,0,canvas.width,canvas.height);if(paused)draw();}
 function draw(){if(!ready||lost)return;gl.uniform2f(uniforms.resolution,canvas.width,canvas.height);gl.uniform2f(uniforms.pointer,...pointer);gl.uniform1f(uniforms.time,elapsed);gl.drawArrays(gl.TRIANGLES,0,3);}
 function stop(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;}
 function start(){if(!frame&&!paused&&!document.hidden&&ready&&!lost)frame=requestAnimationFrame(tick);}
 function tick(now){frame=0;if(paused||document.hidden||lost||!ready)return;const dt=last?now-last:16.7;last=now;elapsed+=Math.min(dt,50)/1000;const smoothing=1-Math.exp(-Math.min(dt,50)/230);for(let i=0;i<2;i++)pointer[i]+=(target[i]-pointer[i])*smoothing;average=average*.96+dt*.04;samples++;if(samples%90===0){fps=1000/average;let next=scale;if(average>25)next=Math.max(.45,scale-.1);else if(average<18)next=Math.min(1,scale+.05);if(next!==scale){scale=next;resize();}updateLab();}draw();start();}
 function updateLab(){$('fps').textContent=ready&&!paused&&fps?fps.toFixed(1)+' FPS':'—';$('scale').textContent=ready?scale.toFixed(2)+'×':'—';$('motion-state').textContent=paused?'Paused':'Active';}
 function setPaused(value){paused=value;document.body.classList.toggle('paused',paused);$('motion').textContent=paused?'Resume motion':'Pause motion';$('motion').setAttribute('aria-pressed',String(paused));if(paused){stop();draw();}else start();updateLab();}
 stage.addEventListener('pointermove',e=>{if(paused)return;const r=stage.getBoundingClientRect();target[0]=(e.clientX-r.left)/r.width*2-1;target[1]=1-(e.clientY-r.top)/r.height*2;});stage.addEventListener('pointerleave',()=>{target.fill(0);});
 document.querySelectorAll('.glass').forEach(a=>a.addEventListener('pointermove',e=>{const r=a.getBoundingClientRect();a.style.setProperty('--px',`${(e.clientX-r.left)/r.width*100}%`);a.style.setProperty('--py',`${(e.clientY-r.top)/r.height*100}%`);}));
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;stop();stage.classList.remove('ready');$('renderer').textContent='CSS fallback';});canvas.addEventListener('webglcontextrestored',()=>{lost=false;init();start();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else start();});window.addEventListener('resize',()=>{resize();draw();});media.addEventListener('change',e=>setPaused(e.matches));
 $('motion').hidden=false;$('motion').addEventListener('click',()=>setPaused(!paused));const toggle=$('lab-toggle'),lab=$('lab');toggle.hidden=false;function openLab(value){lab.hidden=!value;toggle.setAttribute('aria-expanded',String(value));if(value){updateLab();$('lab-close').focus();}else toggle.focus();}toggle.addEventListener('click',()=>openLab(lab.hidden));$('lab-close').addEventListener('click',()=>openLab(false));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!lab.hidden)openLab(false);});
 init();setPaused(paused);
})();
