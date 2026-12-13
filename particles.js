import * as T from './assets/three.js'

// Advect pointer momentum in XY, solve pressure in Z and divergence in W.
function fluid(renderer, size) {
  const target=()=>new T.WebGLRenderTarget(size,size,{type:T.HalfFloatType,depthBuffer:false})
  let read=target(),write=target(),last,until=0
  const stroke=new T.Vector4(0,0,0,0)
  const uniforms={field:{value:null},stroke:{value:stroke},aspect:{value:1},pass:{value:0},dt:{value:1}}
  const camera=new T.Camera()
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D field;
      uniform vec4 stroke;
      uniform float aspect,dt;
      uniform int pass;
      void main(){
        vec2 dx=vec2(1./${size}.0,0.),dy=dx.yx;
        vec4 c=texture2D(field,v);
        vec4 l=texture2D(field,v-dx),r=texture2D(field,v+dx);
        vec4 b=texture2D(field,v-dy),t=texture2D(field,v+dy);
        if(pass==0){
          vec2 vel=texture2D(field,v-c.xy*dt*.013).xy*pow(.945,dt);
          vec2 scale=vec2(aspect,1.);
          vec2 d=stroke.zw*scale,p=(v-stroke.xy)*scale;
          p-=d*clamp(dot(p,d)/max(.000001,dot(d,d)),0.,1.);
          float radius=.038+min(length(d),.05);
          vel+=exp(-dot(p,p)/(radius*radius))*(d+vec2(-p.y,p.x)*min(length(d)*25.,1.))*5.;
          gl_FragColor=vec4(clamp(vel,-.8,.8),c.z*.9,0.);
        }else if(pass==1){
          gl_FragColor=vec4(c.xyz,.5*(r.x-l.x+t.y-b.y));
        }else if(pass==2){
          gl_FragColor=vec4(c.xy,(l.z+r.z+t.z+b.z-c.w)*.25,c.w);
        }else{
          gl_FragColor=vec4(c.xy-.5*vec2(r.z-l.z,t.z-b.z),c.zw);
        }
      }`
  }))
  quad.frustumCulled=false
  function move(x,y){
    const now=performance.now()
    if(last && now-last.time<110){
      if(!stroke.z && !stroke.w) stroke.set(last.x,last.y,0,0)
      stroke.z=x-stroke.x
      stroke.w=y-stroke.y
      until=now+1900
    }
    last={x,y,time:now}
  }
  function step(dt){
    if(performance.now()>until) return null
    uniforms.aspect.value=innerWidth/innerHeight
    uniforms.dt.value=Math.min(4,dt*60)
    for(const pass of [0,1,2,2,2,2,2,3]){
      uniforms.pass.value=pass
      uniforms.field.value=read.texture
      renderer.setRenderTarget(write)
      renderer.render(quad,camera)
      ;[read,write]=[write,read]
    }
    stroke.set(0,0,0,0)
    renderer.setRenderTarget(null)
    return read.texture
  }
  return {move,step}
}

export function createCloud(renderer,scene,mark){
  const mobile=matchMedia('(pointer:coarse)').matches || innerWidth<700
  const flow=renderer.extensions.has('EXT_color_buffer_float') ? fluid(renderer,mobile?128:256) : null
  let count=mobile?16384:262144
  const geometry=new T.BufferGeometry()
  const random=new Float32Array(count*3)
  const logo=new Float32Array(count*2)
  const stamp=document.createElement('canvas')
  stamp.width=512
  stamp.height=256
  const ctx=stamp.getContext('2d')
  ctx.font='900 225px Anybody, sans-serif'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.fillText(mark || 'ZHY',256,142,500)
  const pixels=ctx.getImageData(0,0,512,256).data
  const points=[]
  for(let i=3;i<pixels.length;i+=4) if(pixels[i]>110) points.push(i>>2)
  for(let i=0;i<count;i++){
    const p=points[Math.floor(Math.random()*points.length)] || 0
    logo[2*i]=(p%512+Math.random()-256)/256
    logo[2*i+1]=(128-(p>>9)+Math.random())/256
    for(let k=0;k<3;k++) random[3*i+k]=Math.random()
  }
  geometry.setAttribute('position',new T.BufferAttribute(random,3))
  geometry.setAttribute('logo',new T.BufferAttribute(logo,2))
  const uniforms={}
  for(const key of 'time spin warp intro aspect center radius accent mark fade light density logoPointScale field dpr'.split(' ')) uniforms[key]={value:null}
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false,uniforms,
    vertexShader:`
    attribute vec2 logo;
    uniform float time,spin,warp,intro,aspect,radius,mark,dpr,density,logoPointScale;
    uniform vec2 center;
    uniform sampler2D field;
    varying float power,spark;
    void main(){
      float a=position.x*6.283185+spin+time*.045;
      float phase=position.y*6.283185+time*.09;
      float dust=pow(position.z,9.);
      float tube=(.205+.105*cos(3.*a+time*.19))*(.55+.45*position.z);
      float r=.72+.08*sin(2.*a+time*.22)+tube*cos(phase)+dust*.53+warp*.09;
      float z=tube*sin(phase)+.16*sin(3.*a+time*.23);
      vec2 q=vec2(cos(a)*r,sin(a)*r*.73+z*.86);
      q=mat2(.93,.36,-.36,.93)*q;
      q+=.018*vec2(sin(5.*a+phase+time),cos(4.*a+time*.4));
      q=mix(q,logo*1.53+vec2(cos(a),sin(a))*.012,mark);
      q*=1.+(1.-intro)*position.z*2.;
      vec2 ratio=vec2(1./aspect,1.);
      vec2 uv=center+q*radius*ratio;
      vec2 vel=texture2D(field,uv).xy;
      uv+=vel*ratio*(.15+.23*position.z);
      gl_Position=vec4(uv*2.-1.,.9,1.);
      spark=pow(fract(position.y*173.31),18.);
      power=(.12+.38*position.z+spark*.6)*(.76+.24*sin(time*1.3+position.x*95.));
      power*=1.-.74*dust;
      gl_PointSize=(1.05+spark*1.65)*dpr*density*mix(1.,logoPointScale,mark);
    }`,
    fragmentShader:`
    uniform vec3 accent;
    uniform float fade,light,intro,mark;
    varying float power,spark;
    void main(){
      float d=length(gl_PointCoord-.5)*2.;
      if(d>1.) discard;
      vec3 tint=mix(vec3(.76,.75,.93),accent,.095+.23*spark);
      tint=mix(tint,vec3(.12,.08,.26),light);
      float opacity=power*(1.-d*d)*fade*intro*mix(1.,1.19,mark);
      gl_FragColor=vec4(tint,min(opacity,1.));
    }`
  })
  const cloud=new T.Points(geometry,material)
  cloud.frustumCulled=false
  cloud.renderOrder=-100
  scene.add(cloud)
  let slow=0
  function update(state){
    if(state.dt>.035 && count>32768 && ++slow>20){
      count/=2
      geometry.setDrawRange(0,count)
      slow=0
    }
    uniforms.density.value=Math.min(2.1,Math.sqrt(262144/count))
    // As the logo covers more screen area, grow the points instead of raising the GPU budget.
    const logoRadiusPx=renderer.domElement.clientHeight*state.radius
    uniforms.logoPointScale.value=T.MathUtils.clamp(logoRadiusPx/320,1.08,2.6)
    uniforms.field.value=flow?.step(state.dt) || null
    material.blending=state.light?T.NormalBlending:T.AdditiveBlending
    for(const key of Object.keys(state)) if(uniforms[key]) uniforms[key].value=state[key]
  }
  return {update,move:flow?.move}
}
