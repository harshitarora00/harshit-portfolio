/* ---------- GLSL ---------- */
const COMMON = `#version 300 es
precision highp float;
precision highp int;
uniform float uTime, uSplit, uSide, uLensY;
uniform vec3 uCam, uRight, uUp, uFwd, uSunAir;
uniform vec2 uTan, uRes;
const vec3 SUN_SEA = vec3(0.16, 0.90, -0.40);

float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=0.5; } return s; }

/* calmer right around the lens so the waterline stays readable */
float waveAmp(vec2 p){
  float far = smoothstep(2.0, 34.0, length(p-uCam.xz));
  return mix(0.16, 1.0, max(far, 0.8*smoothstep(0.5, 2.6, uLensY)));
}

/* sharp-crested travelling waves: x = height, yz = slope */
vec3 waves(vec2 p, int n){
  float freq=0.21, amp=0.36, h=0.0; vec2 g=vec2(0.0);
  for(int i=0;i<n;i++){
    float ang = 1.35 + sin(float(i)*2.4)*1.15;
    vec2 d = vec2(cos(ang), sin(ang));
    float x = dot(d,p)*freq + uTime*sqrt(9.8*freq);
    float w = exp(sin(x)-1.0), dw = w*cos(x);
    h += amp*(w-0.466); g += d*dw*amp*freq;
    p -= d*dw*amp*0.55;
    freq *= 1.19; amp *= 0.80;
  }
  return vec3(h,g);
}

vec3 sky(vec3 d){
  float y = max(d.y, 0.0);
  vec3 c = mix(vec3(0.95,0.42,0.24), vec3(0.36,0.30,0.45), smoothstep(0.0,0.17,y));
  c = mix(c, vec3(0.035,0.10,0.27), smoothstep(0.10,0.62,y));
  float s = max(dot(d, uSunAir), 0.0);
  c += vec3(1.0,0.36,0.12)*pow(s,7.0)*0.45;
  if(d.y > 0.0){
    vec2 uv = d.xz/(d.y+0.09);
    float n = fbm(uv*vec2(0.9,2.3) + vec2(uTime*0.012, 3.0));
    float cl = smoothstep(0.46,0.80,n) * smoothstep(0.012,0.09,d.y) * (1.0-smoothstep(0.35,0.8,d.y));
    vec3 cc = mix(vec3(0.13,0.10,0.19), vec3(1.25,0.46,0.24), clamp(pow(s,4.0)+ (0.8-n)*0.9, 0.0, 1.0));
    c = mix(c, cc, cl*0.85);
  }
  c += vec3(1.0,0.68,0.34)*pow(s,120.0)*0.7;
  c += vec3(1.0,0.84,0.56)*smoothstep(0.99925,0.99955,s)*7.0;
  return c;
}

/* colour of open water looking along d from height y (red fades first) */
vec3 water(vec3 d, float y){
  float depth = max(-y, 0.0);
  float up = clamp(d.y*0.5+0.5, 0.0, 1.0);
  vec3 c = mix(vec3(0.002,0.022,0.055), vec3(0.018,0.27,0.40), pow(up,2.2));
  c *= exp(-depth*vec3(0.062,0.043,0.031));
  c += vec3(0.0006,0.0022,0.0068);
  c += vec3(0.06,0.25,0.27)*pow(max(dot(d,SUN_SEA),0.0),7.0)*exp(-depth*0.07);
  return c;
}

vec3 tone(vec3 c){ c = (c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14); return pow(clamp(c,0.0,1.0), vec3(1.0/2.2)); }
`;

const FRAG = `
out vec4 outColor;
float lensDist(vec2 frag){
  vec2 ndc = frag/uRes*2.0-1.0;
  vec3 P = vec3(uCam.x, uLensY, uCam.z) + (uFwd + uRight*ndc.x*uTan.x + uUp*ndc.y*uTan.y)*0.5;
  return P.y - waves(P.xz, 8).x*waveAmp(P.xz);
}
void splitTest(){ if(uSplit>0.5 && lensDist(gl_FragCoord.xy)*uSide < 0.0) discard; }
vec3 viewRay(){ vec2 ndc = gl_FragCoord.xy/uRes*2.0-1.0; return normalize(uFwd + uRight*ndc.x*uTan.x + uUp*ndc.y*uTan.y); }
`;

const SCREEN_VS = `
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2)*2.0-1.0; gl_Position = vec4(p,0.0,1.0); }`;

const SKY_FS = `
void main(){ splitTest(); outColor = vec4(tone(sky(viewRay())) + (hash(gl_FragCoord.xy)-0.5)/255.0, 1.0); }`;

const OCEAN_VS = `
layout(location=0) in vec2 aPolar;
uniform mat4 uVP;
out vec3 vPos;
void main(){
  vec2 p = uCam.xz + vec2(sin(aPolar.x), -cos(aPolar.x))*aPolar.y;
  float h = waves(p, 9).x * waveAmp(p) * (1.0 - smoothstep(300.0, 900.0, aPolar.y));
  vPos = vec3(p.x, h, p.y);
  gl_Position = uVP*vec4(vPos,1.0);
}`;

const OCEAN_FS = `
in vec3 vPos;
vec2 ripple(vec2 q){ const float e = 0.1; float c = noise(q); return vec2(noise(q+vec2(e,0.0))-c, noise(q+vec2(0.0,e))-c)/e; }
void main(){
  splitTest();
  vec3 toEye = uCam - vPos; float dist = length(toEye); vec3 V = toEye/dist;
  int n = int(mix(24.0, 10.0, smoothstep(10.0, 220.0, dist)));
  vec3 w = waves(vPos.xz, n);
  vec2 g = w.yz * waveAmp(vPos.xz) * 1.3;
  float near = 1.0 - smoothstep(4.0, 60.0, dist);
  g += (ripple(vPos.xz*2.1 + vec2(uTime*0.7, uTime*0.5))*0.075 + ripple(vPos.xz*5.3 - vec2(uTime*0.9, -uTime*0.4))*0.045) * near;
  g /= 1.0 + dist*0.006;
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  float nv = max(dot(N,V), 0.02);
  float F = 0.02 + 0.98*pow(1.0-nv, 5.0);
  vec3 R = reflect(-V,N); R.y = abs(R.y);
  float h = w.x;
  float towardSun = pow(max(dot(-V.xz, normalize(uSunAir.xz)), 0.0), 3.0);
  vec3 body = vec3(0.002,0.022,0.042) + vec3(0.012,0.13,0.115)*clamp(h+0.35,0.0,1.2)*(0.35+towardSun);
  vec3 col = mix(body, sky(R), F);
  float rs = max(dot(R, uSunAir), 0.0);
  col += vec3(1.0,0.55,0.22)*pow(rs, mix(420.0, 90.0, smoothstep(5.0,250.0,dist)))*2.6;
  if(h > 0.52){
    float foam = smoothstep(0.52,0.92,h) * smoothstep(0.45,0.8,fbm(vPos.xz*2.2 + uTime*0.25));
    col = mix(col, vec3(0.62,0.48,0.46), foam*0.55);
  }
  if(dist > 60.0) col = mix(col, sky(normalize(vec3(-V.x, 0.012, -V.z))), smoothstep(60.0, 1000.0, dist));
  outColor = vec4(tone(col),1.0);
}`;

/* open water seen from inside: Snell's window, total internal reflection, light shafts */
const DEEP_FS = `
void main(){
  splitTest();
  vec3 rd = viewRay();
  vec3 col = water(rd, uCam.y);
  if(rd.y > 0.03 && uCam.y > -60.0){
    float t = -uCam.y/rd.y;
    vec2 p = uCam.xz + rd.xz*t;
    vec2 g = waves(p, 16).yz * 1.25 * exp(-t*0.018);
    vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
    vec3 refr = refract(rd, -N, 1.333);
    vec3 mirror = water(reflect(rd,-N), uCam.y*0.4)*1.25;
    vec3 c = mirror;
    if(dot(refr,refr) > 0.0){
      float F = 0.02 + 0.98*pow(1.0-max(dot(refr,N),0.0), 5.0);
      c = mix(sky(refr)*vec3(0.55,1.0,1.1) + vec3(0.02,0.14,0.18), mirror, F);
    }
    col = mix(col, c, exp(-t*0.034));
  }
  vec3 s = SUN_SEA;
  vec3 tg = normalize(cross(s, vec3(0,0,1))), bt = cross(s,tg);
  float a = atan(dot(rd,tg), dot(rd,bt));
  float n = noise(vec2(a*11.0 + uTime*0.07, uTime*0.28)) * noise(vec2(a*27.0 - uTime*0.11, uTime*0.4+9.0));
  float shafts = smoothstep(0.10,0.62,n) * pow(max(dot(rd,s),0.0), 2.0);
  col += vec3(0.16,0.55,0.55)*shafts*0.75*exp(uCam.y*0.06);
  outColor = vec4(tone(col) + (hash(gl_FragCoord.xy+fract(uTime))-0.5)/190.0, 1.0);
}`;

const LIGHT = `
uniform vec3 uTorch, uTorchPos, uLampPos, uLampCol, uRim, uFill;
uniform vec2 uCone;
uniform float uTorchPow, uFog;
float caustic(vec2 p){
  float t = uTime*0.35;
  vec2 q = p + vec2(noise(p*0.6+t), noise(p*0.6-t+4.0))*1.2;
  float a = noise(q + vec2(t, t*0.7)), b = noise(q*1.21 - vec2(t*0.8, -t*0.6) + 7.3);
  return pow(1.0 - abs(a-b), 11.0);
}
vec3 lit(vec3 albedo, vec3 N, vec3 P, float emit){
  float depth = max(-P.y, 0.0);
  vec3 sun = vec3(1.05,1.0,0.9)*exp(-depth*vec3(0.085,0.040,0.033));
  float diff = max(dot(N,SUN_SEA), 0.0);
  float caus = caustic(P.xz*0.95 + P.y*0.35) * exp(-depth*0.045) * clamp(N.y*0.8+0.4, 0.0, 1.0);
  vec3 amb = water(vec3(N.x, N.y*0.6+0.35, N.z), P.y)*1.9 + vec3(0.004,0.007,0.012);
  vec3 col = albedo*(amb + sun*(diff*0.95 + caus*2.6));
  vec3 L = P - uCam; float dist = length(L); L /= dist;
  vec3 T = P - uTorchPos; float td = length(T); T /= td;
  float cone = smoothstep(uCone.x, uCone.y, dot(T,uTorch));
  col += albedo*vec3(0.85,0.95,1.0)*cone*uTorchPow*(0.25+0.75*abs(dot(N,T)))*2.4/(1.0+td*td*0.008);
  vec3 toL = uLampPos - P; float dl = length(toL);
  col += albedo*uLampCol*max(dot(N,toL/dl),0.0)/(1.0+dl*dl*0.45);
  col += albedo*emit;
  col += albedo*uFill*(0.35 + 0.65*clamp(N.y*0.5+0.5, 0.0, 1.0));
  col += uRim*pow(1.0 - abs(dot(N,L)), 2.0);
  return mix(water(L, uCam.y), col, exp(-dist*uFog));
}
`;

const SOLID_VS = `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aCol;
layout(location=3) in float aSway;
uniform mat4 uVP, uModel;
uniform int uMode;
uniform float uFlap;
out vec3 vPos, vNrm; out vec4 vCol;
void main(){
  vec3 p = (uModel*vec4(aPos,1.0)).xyz;
  vec3 n = mat3(uModel)*aNrm;
  if(uMode==1){
    float ph = uTime*uFlap - abs(aPos.z)*1.25 + aPos.x*0.5;
    p += mat3(uModel)*vec3(0.0, sin(ph)*aSway, 0.0);
  } else {
    p.x += sin(uTime*0.9 + p.y*0.55 + p.z*0.4)*aSway;
    p.z += cos(uTime*0.7 + p.y*0.45 + p.x*0.3)*aSway*0.6;
  }
  vPos = p; vNrm = n; vCol = aCol;
  gl_Position = uVP*vec4(p,1.0);
}`;

const SOLID_FS = `
in vec3 vPos, vNrm; in vec4 vCol;
void main(){
  splitTest();
  vec3 N = normalize(vNrm);
  if(dot(N, uCam-vPos) < 0.0) N = -N;
  float grain = 0.82 + 0.36*noise(vPos.xz*7.0 + vPos.y*5.0);
  outColor = vec4(tone(lit(vCol.rgb*grain, N, vPos, vCol.a)),1.0);
}`;

const GLASS_FS = `
in vec3 vPos, vNrm; in vec4 vCol;
void main(){
  splitTest();
  vec3 N = normalize(vNrm), V = normalize(uCam - vPos);
  if(dot(N,V) < 0.0) N = -N;
  float rim = pow(1.0 - dot(N,V), 2.0);
  vec3 R = reflect(-V, N);
  float s1 = pow(max(dot(R, normalize(vec3(0.25,0.85,0.45))),0.0), 30.0);
  float s2 = pow(max(dot(R, normalize(vec3(-0.6,0.15,0.75))),0.0), 80.0);
  outColor = vec4(vCol.rgb*(0.09 + rim*0.8) + vec3(0.8,1.0,0.92)*(s1*0.75 + s2*0.55), 1.0);
}`;

const FISH_VS = `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aCol;
layout(location=3) in vec4 iPos;
layout(location=4) in vec4 iDir;
layout(location=5) in vec4 iTint;
uniform mat4 uVP;
uniform float uBeat, uVert, uBend;
out vec3 vPos, vNrm, vLocal; out vec4 vCol, vTint;
void main(){
  vec3 f = normalize(iDir.xyz);
  vec3 r = normalize(cross(f, vec3(0,1,0)));
  vec3 u = cross(r,f);
  vec3 p = aPos;
  float k = clamp((0.55 - p.x)*0.62, 0.0, 1.1);
  float bend = sin(p.x*2.8 + uTime*uBeat + iDir.w)*0.19*k*k*uBend;
  p.z += bend*(1.0-uVert); p.y += bend*uVert;
  vPos = iPos.xyz + (f*p.x + u*p.y + r*p.z)*iPos.w;
  vNrm = f*aNrm.x + u*aNrm.y + r*aNrm.z;
  vLocal = aPos; vCol = aCol; vTint = iTint;
  gl_Position = uVP*vec4(vPos,1.0);
}`;

const FISH_FS = `
in vec3 vPos, vNrm, vLocal; in vec4 vCol, vTint;
uniform float uAbove, uGlow;
void main(){
  splitTest();
  vec3 N = normalize(vNrm), V = normalize(uCam - vPos);
  if(dot(N,V) < 0.0) N = -N;
  vec3 base = vCol.rgb*vTint.rgb;
  if(vTint.a > 0.5) base *= mix(1.0, 0.16, smoothstep(0.55,0.8, sin(vLocal.x*9.0+0.6)));
  if(length(vLocal - vec3(0.74,0.055,vLocal.z)) < 0.05 && uAbove < 0.5) base = vec3(0.008);
  vec3 col;
  if(uAbove > 0.5){
    float d = max(dot(N,uSunAir),0.0);
    col = base*(vec3(0.20,0.22,0.34) + vec3(1.0,0.55,0.3)*d*1.1);
    col += sky(reflect(-V,N))*0.22*(0.2 + pow(1.0-max(dot(N,V),0.0),3.0));
    col = mix(col, sky(normalize(vec3(-V.x,0.02,-V.z))), smoothstep(40.0,400.0,length(uCam-vPos))*0.8);
  } else {
    col = lit(base, N, vPos, 0.0);
    float depth = max(-vPos.y,0.0);
    float spec = pow(max(dot(reflect(-SUN_SEA,N),V),0.0), 18.0);
    col += vec3(0.5,0.85,0.9)*spec*exp(-depth*0.055)*0.9;
    float dots = step(0.86, noise(vLocal.xy*vec2(14.0,26.0))) * smoothstep(0.0,-0.14,vLocal.y);
    col += vec3(0.15,0.85,1.0)*dots*uGlow;
  }
  outColor = vec4(tone(col),1.0);
}`;

const BELL_VS = `
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aUV;
uniform mat4 uVP; uniform vec4 uJelly; uniform float uPhase, uScale;
out vec3 vPos, vNrm; out vec2 vUV;
void main(){
  float beat = sin(uTime*1.7 + uPhase);
  float k = smoothstep(0.15,1.0,aUV.x);
  vec3 p = aPos;
  p.xz *= 1.0 + beat*0.15*k;
  p.y *= 1.0 - beat*0.11;
  vNrm = normalize(aPos);
  vPos = uJelly.xyz + p*uJelly.w*uScale;
  vUV = aUV;
  gl_Position = uVP*vec4(vPos,1.0);
}`;

const BELL_FS = `
in vec3 vPos, vNrm; in vec2 vUV;
uniform vec3 uColor; uniform float uFog;
void main(){
  splitTest();
  vec3 V = normalize(uCam - vPos);
  float rim = pow(1.0 - abs(dot(normalize(vNrm),V)), 1.8);
  float canal = pow(abs(cos(vUV.y*8.0)), 40.0) * smoothstep(0.15,1.0,vUV.x);
  float edge = smoothstep(0.86,1.0,vUV.x) * (0.6 + 0.4*sin(vUV.y*64.0));
  float speck = step(0.8, noise(vUV*vec2(26.0,19.0)))*0.12;
  float a = 0.05 + rim*0.55 + canal*0.22 + edge*0.45 + speck;
  outColor = vec4(uColor*a*exp(-length(uCam-vPos)*uFog), 1.0);
}`;

const TENT_VS = `
layout(location=0) in vec4 aData; /* angle, along, side, kind */
uniform mat4 uVP; uniform vec4 uJelly; uniform float uPhase;
out float vAlong, vDist, vSide;
void main(){
  float a = aData.x, s = aData.y, side = aData.z, arm = aData.w;
  float beat = sin(uTime*1.7 + uPhase - s*2.5);
  float r = mix(0.97, 0.16, arm) * (1.0 + beat*0.14) * (1.0 - s*0.4);
  float len = mix(3.4, 2.1, arm);
  vec3 p = vec3(cos(a)*r, -s*len + mix(0.02, 0.25, arm), sin(a)*r);
  p.x += sin(uTime*1.25 - s*6.5 + a*3.0 + uPhase)*0.24*s;
  p.z += cos(uTime*1.05 - s*5.5 + a*2.0 + uPhase)*0.24*s;
  float width = mix(0.014, 0.10*(1.0 + 0.6*sin(s*34.0 - uTime*2.0 + a)), arm) * (1.0 - s*0.85);
  p += vec3(-sin(a + s*3.0*arm), 0.0, cos(a + s*3.0*arm))*side*width;
  vec3 w = uJelly.xyz + p*uJelly.w;
  vAlong = s; vSide = side; vDist = length(uCam - w);
  gl_Position = uVP*vec4(w,1.0);
}`;

const TENT_FS = `
in float vAlong, vDist, vSide;
uniform vec3 uColor; uniform float uFog;
void main(){
  splitTest();
  float a = (1.0 - vAlong)*(0.45 + 0.25*abs(vSide));
  outColor = vec4(uColor*a*exp(-vDist*uFog), 1.0);
}`;

/* marine snow (uKind 0) and rising bubbles (uKind 1) that wrap around the camera */
const DRIFT_VS = `
layout(location=0) in vec4 aSeed;
uniform mat4 uVP; uniform float uKind, uTorchPow; uniform vec3 uTorch, uTorchPos, uAhead;
out float vA;
void main(){
  vec3 box = vec3(34.0, 24.0, 30.0);
  vec3 origin = uCam + uAhead - box*0.5;
  vec3 p = aSeed.xyz*box;
  if(uKind < 0.5) p += vec3(sin(uTime*0.2+aSeed.w*40.0)*0.6, -uTime*0.16*(0.4+aSeed.w), uTime*0.07);
  else p += vec3(sin(uTime*2.0+aSeed.w*60.0)*0.14, uTime*(0.7+aSeed.w*1.3), 0.0);
  p = origin + mod(p - origin, box);
  vec3 L = p - uCam; float dist = length(L);
  float cone = smoothstep(0.955, 0.998, dot(normalize(p - uTorchPos), uTorch))*uTorchPow;
  float depth = max(-p.y,0.0);
  vA = (uKind < 0.5 ? 0.04 + 0.42*exp(-depth*0.04) + cone*0.8 : 0.55*exp(-depth*0.035) + cone*0.3) * exp(-dist*0.07) * smoothstep(0.4,1.6,dist);
  if(p.y > -0.15) vA = 0.0;
  float size = uKind < 0.5 ? 0.016+aSeed.w*0.028 : 0.025+aSeed.w*aSeed.w*0.085;
  gl_Position = uVP*vec4(p,1.0);
  gl_PointSize = clamp(size*uRes.y/(uTan.y*2.0*max(dist,0.6))*2.0, 1.0, 28.0);
}`;

const DRIFT_FS = `
in float vA; uniform float uKind;
void main(){
  splitTest();
  vec2 q = gl_PointCoord*2.0-1.0; float r = length(q);
  if(r > 1.0) discard;
  float a = uKind < 0.5 ? (1.0-r*r) : smoothstep(0.55,0.85,r)*(1.0-smoothstep(0.85,1.0,r)) + 0.9*(1.0-smoothstep(0.05,0.25,length(q-vec2(-0.3,-0.35)))) + 0.08;
  outColor = vec4(vec3(0.66,0.85,0.92)*a*vA, 1.0);
}`;

/* bioluminescent plankton that lights up where the pointer has been */
const GLOW_VS = `
layout(location=0) in vec4 aSeed;
uniform mat4 uVP; uniform vec4 uTrail[14]; uniform float uBase, uWrap; uniform vec3 uDiver;
out vec3 vCol;
void main(){
  float t = uTime*0.12;
  vec3 p = vec3((aSeed.x-0.5)*40.0, uBase + (aSeed.y-0.5)*30.0, -3.0 - aSeed.z*24.0);
  p += vec3(sin(t*3.0 + aSeed.w*50.0 + p.y*0.2), cos(t*2.0 + aSeed.w*31.0 + p.x*0.2), sin(t*2.5+aSeed.w*17.0))*0.9;
  if(uWrap > 0.5){ vec3 box = vec3(40.0, 30.0, 40.0), o = uCam + uFwd*14.0 - box*0.5; p = o + mod(p - o, box); }
  vec3 L = p - uCam; float dist = length(L);
  float excite = 0.0;
  if(uWrap > 0.5){ float dd = distance(p, uDiver); excite = exp(-dd*dd*0.12); }
  for(int i=0;i<14;i++){
    float along = dot(L, uTrail[i].xyz);
    if(along > 0.0){ float d = length(L - uTrail[i].xyz*along); excite = max(excite, uTrail[i].w*exp(-d*d*1.1)); }
  }
  float tw = pow(0.5+0.5*sin(uTime*(0.6+aSeed.w) + aSeed.w*90.0), 8.0);
  vec3 hue = aSeed.w > 0.82 ? vec3(0.55,0.35,1.0) : vec3(0.15,0.95,0.85);
  vCol = hue*(0.07 + tw*0.55 + excite*1.6)*exp(-dist*0.035);
  gl_Position = uVP*vec4(p,1.0);
  gl_PointSize = clamp((0.035+excite*0.09)*uRes.y/(uTan.y*2.0*max(dist,0.8))*2.0, 1.5, 22.0);
}`;

const GLOW_FS = `
in vec3 vCol;
void main(){
  splitTest();
  float r = length(gl_PointCoord*2.0-1.0); if(r>1.0) discard;
  outColor = vec4(vCol*(pow(1.0-r,2.0)*1.4 + (1.0-smoothstep(0.15,0.35,r))*0.6), 1.0);
}`;

/* CPU-driven sprites: spray, bubble bursts, glows, vent smoke */
const SPRITE_VS = `
layout(location=0) in vec4 aPosSize;
layout(location=1) in vec4 aColor;
layout(location=2) in float aKind;
uniform mat4 uVP;
out vec4 vColor; out float vKind;
void main(){
  float dist = length(uCam - aPosSize.xyz);
  vColor = aColor; vKind = aKind;
  gl_Position = uVP*vec4(aPosSize.xyz,1.0);
  gl_PointSize = clamp(aPosSize.w*uRes.y/(uTan.y*2.0*max(dist,0.5)), 1.0, 500.0);
}`;

const SPRITE_FS = `
in vec4 vColor; in float vKind;
void main(){
  splitTest();
  vec2 q = gl_PointCoord*2.0-1.0; float r = length(q); if(r>1.0) discard;
  float a;
  if(vKind > 0.5) a = smoothstep(0.6,0.86,r)*(1.0-smoothstep(0.86,1.0,r)) + 0.85*(1.0-smoothstep(0.05,0.28,length(q-vec2(-0.3,-0.35)))) + 0.1;
  else a = pow(1.0-r, 2.0);
  outColor = vec4(vColor.rgb*vColor.a*a, vColor.a*a);
}`;

const FLAT_VS = `
layout(location=0) in vec3 aPos;
uniform mat4 uVP;
void main(){ gl_Position = uVP*vec4(aPos,1.0); }`;

const FLAT_FS = `
void main(){ splitTest(); outColor = vec4(0.17,0.11,0.19,1.0); }`;

/* the bright meniscus where water meets the lens */
const LINE_FS = `
void main(){
  float d = lensDist(gl_FragCoord.xy);
  float core = exp(-abs(d)*330.0), soft = exp(-abs(d)*55.0)*step(d,0.0);
  float a = clamp(core*0.75 + soft*0.35, 0.0, 1.0);
  vec3 c = mix(vec3(0.01,0.09,0.13), vec3(0.95,0.93,0.9), core);
  outColor = vec4(c*a, a);
}`;

/* columns of light that mark the places in the dive world */
const BEAM_VS = `
layout(location=0) in vec3 aPos;
uniform mat4 uVP; uniform vec3 uBase; uniform vec2 uSize;
out vec3 vPos; out vec2 vOut; out float vH;
void main(){
  vPos = uBase + vec3(aPos.x*uSize.x, aPos.y*uSize.y, aPos.z*uSize.x);
  vOut = aPos.xz; vH = aPos.y;
  gl_Position = uVP*vec4(vPos,1.0);
}`;
const BEAM_FS = `
in vec3 vPos; in vec2 vOut; in float vH; uniform vec3 uColor;
void main(){
  float face = abs(dot(normalize(vOut), normalize(uCam.xz - vPos.xz)));
  float a = pow(face, 3.0)*pow(1.0-vH, 0.6)*(0.86 + 0.14*sin(vPos.y*1.1 - uTime*2.5));
  outColor = vec4(uColor*a*exp(-length(uCam-vPos)*0.008), 1.0);
}`;
