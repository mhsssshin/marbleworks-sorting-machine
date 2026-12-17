// Signed-distance models of every object in the game, in world units, y down like the canvas, z towards the viewer.
// bake.mjs renders them once; the game itself never runs these shaders.

export const LIB = `#version 300 es
precision highp float; precision highp int;
uniform vec4 R; uniform vec2 res; uniform vec2 jit; uniform vec2 tile; uniform int MODE;
out vec4 O;
const float PI = 3.14159265;
// integer hash: a float one rounds differently at the two sides of a cell on some GPUs, which shows as blocks
float h1(vec2 p){ uvec2 q = uvec2(ivec2(floor(p * 16. + .5))) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; return float(n >> 8) / 16777216.; }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float smin(float a, float b, float k){ float h = max(k - abs(a-b), 0.) / k; return min(a, b) - h*h*k*.25; }
vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c*p.x + s*p.y, -s*p.x + c*p.y); }
float box2(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - r; }
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p-a, ba = b-a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }
float tri(vec2 p, vec2 a, vec2 b, vec2 c){
  vec2 e0=b-a,e1=c-b,e2=a-c,v0=p-a,v1=p-b,v2=p-c;
  vec2 q0=v0-e0*clamp(dot(v0,e0)/dot(e0,e0),0.,1.),q1=v1-e1*clamp(dot(v1,e1)/dot(e1,e1),0.,1.),q2=v2-e2*clamp(dot(v2,e2)/dot(e2,e2),0.,1.);
  float s=sign(e0.x*e2.y-e0.y*e2.x);
  vec2 d=min(min(vec2(dot(q0,q0),s*(v0.x*e0.y-v0.y*e0.x)),vec2(dot(q1,q1),s*(v1.x*e1.y-v1.y*e1.x))),vec2(dot(q2,q2),s*(v2.x*e2.y-v2.y*e2.x)));
  return -sqrt(d.x)*sign(d.y); }
// extrude a 2D distance between z0 and z1 with rounded edges
float ext(float d, float z, float z0, float z1, float r){ vec2 w = vec2(d + r, abs(z - (z0+z1)*.5) - (z1-z0)*.5 + r); return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - r; }
float ell(vec3 p, vec3 r){ float k0 = length(p/r), k1 = length(p/(r*r)); return k0*(k0-1.)/max(k1, 1e-5); }
void U(inout vec2 a, float d, float id){ if (d < a.x) a = vec2(d, id); }
// a slotted screw head on a surface at height z
void screw(inout vec2 a, vec3 p, vec2 c, float z, float r, float ang, float id){
  vec3 q = p - vec3(c, z); float d = ell(q, vec3(r, r, r*.62)); vec2 s = rot(q.xy, ang);
  d = max(d, -max(max(abs(s.y) - r*.15, abs(s.x) - r*.72), -(q.z - r*.22))); U(a, d, id); }
`;

export const MATERIALS = `
struct M { vec3 alb; float metal; float rough; float tint; };
vec3 wood(vec2 p, vec3 dark, vec3 light, float s){ // grain runs along x
  vec2 q = p * s; float w = fbm(q * vec2(.022, .07) + 3.1);
  float ring = .5 + .5*sin((q.y*.19 + w*5.2) * PI);
  float fine = vn(vec2(q.x*.07, q.y*2.6)) * .6 + vn(vec2(q.x*.16 + 9., q.y*5.)) * .4;
  float pore = smoothstep(.72, .95, vn(vec2(q.x*.11 + 31., q.y*3.4)));
  float k = clamp(.5 + (ring-.5)*.5 + (fine-.5)*.62 + (w-.5)*.5, 0., 1.);
  return mix(dark, light, k) * (1. - pore*.3); }
vec3 rainbow(float t){ vec3 c[5]; c[0]=vec3(.94,.20,.20); c[1]=vec3(1.,.78,.05); c[2]=vec3(.15,.80,.38); c[3]=vec3(.18,.50,1.); c[4]=vec3(.66,.30,.98);
  t = clamp(t, 0., .999)*4.; int i = int(t); float f = smoothstep(.15,.85,fract(t)); return mix(c[i], c[min(i+1,4)], f); }
M mtl(float id, vec3 p, vec3 n){
  int i = int(id + .5);
  float g = vn(p.xy*1.7)*.5 + vn(p.xy*.35)*.5;
  if (i == 1) return M(wood(p.xy + p.z*.35, vec3(.34,.105,.035), vec3(.70,.29,.10), 1.), 0., .3, 0.);      // oak
  if (i == 2) return M(vec3(1., .60, .19) * (.9 + .14*g), 1., .26, 0.);                                     // brass
  if (i == 3) return M(vec3(.74, .79, .86) * (.93 + .1*g), 1., .2, 0.);                                     // steel
  if (i == 4) return M(vec3(.9), 0., .16, 1.);                                                              // enamel in the marble colour
  if (i == 5) return M(vec3(.005, .36, .33), 0., .18, 0.);                                                   // teal enamel
  if (i == 6) return M(vec3(.74, .03, .035), 0., .18, 0.);                                                 // red enamel
  if (i == 7) return M(vec3(.085, .085, .10) * (.9 + .25*g), 0., .55, 0.);                                  // rubber
  if (i == 8) return M(wood(p.xy + p.z*.35, vec3(.13,.055,.025), vec3(.36,.17,.075), .9), 0., .36, 0.);     // walnut
  if (i == 9) return M(vec3(.96, .91, .79), 0., .3, 0.);                                                    // ivory
  if (i == 10) return M(mix(vec3(.95,.18,.50), vec3(1.,.93,.95), step(.5, fract(p.x/13.2+.25))), 0., .3, 0.); // candy stripes
  if (i == 11) return M(vec3(1., .40, .20) * (.92 + .12*g), 1., .24, 0.);                                  // copper
  if (i == 12) return M(vec3(.05, .035, .03), 0., .7, 0.);                                                  // dark hole
  if (i == 14) return M(rainbow((p.x + 24.) / 48.), 0., .14, 0.);
  if (i == 15) return M(vec3(.20, .19, .20) * (.8 + .4*g), 1., .4, 0.);                                     // iron
  if (i == 16) return M(rainbow((p.x + 17.) / 34.) * .62 + .2, 0., .08, 0.);                               // prism glass
  if (i == 17) return M(wood(p.yx, vec3(.52,.285,.105), vec3(.80,.515,.235), .62), 0., .5, 0.);                 // maple, grain upright
  if (i == 18) return M(vec3(.03, .10, .24) * (.9 + .25*fbm(p.xy*.06)), 0., .8, 0.);                        // blueprint
  if (i == 19) return M(vec3(.93, .86, .70) * (.92 + .12*fbm(p.xy*.05)), 0., .8, 0.);                       // paper
  if (i == 20) return M(vec3(.10, .035, .012), 0., .12, 0.);                                                // coffee
  if (i == 21) return M(vec3(1., .66, .06), 0., .3, 0.);                                                    // yellow paint
  if (i == 22) return M(vec3(1., .55, .07), 1., .16, 0.);                                                   // gold
  if (i == 23) return M(vec3(.09, .26, .34), 0., .2, 0.);                                                   // mug glaze
  if (i >= 30 && i < 35) { int k = i - 30; vec3 c = k==0?vec3(.86,.06,.06):k==1?vec3(.05,.23,.92):k==2?vec3(1.,.62,.01):k==3?vec3(.03,.55,.14):vec3(.39,.09,.93); return M(c, 0., .05, 0.); }
  return M(vec3(1.,0.,1.), 0., .5, 0.);
}
// the walnut planks of the bench
M mtl2(float id, vec3 p, vec3 n){
  if (id < 23.5 || id > 24.5) return mtl(id, p, n);
  float row = floor(p.y / 200.); vec2 q = p.xy + vec2(h1(vec2(row, 1.)), h1(vec2(row, 2.)))*700.;
  vec3 c = wood(q, vec3(.050,.019,.009), vec3(.205,.092,.040), .42); c *= .82 + .4*h1(vec2(row, 5.));
  vec2 k = p.xy - vec2(320. + h1(vec2(row, 8.))*1000., row*200. + 60. + h1(vec2(row, 9.))*80.);
  float kn = length(k*vec2(.55,1.)) + 5.*fbm(p.xy*.05); c *= mix(.35, 1., smoothstep(6., 22., kn));
  c *= 1. - .35*smoothstep(.55, .9, fbm(p.xy*vec2(.003,.012))); return M(c, 0., .45, 0.); }
`;

const MAIN = `
vec3 nrm(vec3 p, float e){ vec2 k = vec2(1., -1.); return normalize(k.xyy*map(p+k.xyy*e).x + k.yyx*map(p+k.yyx*e).x + k.yxy*map(p+k.yxy*e).x + k.xxx*map(p+k.xxx*e).x); }
float ao(vec3 p, vec3 n, float s){ float o = 0., k = 1.; for (int i = 1; i <= 5; i++) { float h = s * float(i) * .55; o += (h - map(p + n*h).x) * k; k *= .72; } return clamp(1. - o * .47 / s, 0., 1.); }
float shadow(vec3 p, vec3 l, float mx){ float t = .6, r = 1.; for (int i = 0; i < 60; i++) { float h = map(p + l*t).x; r = min(r, 7.*h/t); t += clamp(h, .35, 6.); if (r < .005 || t > mx) break; } return clamp(r, 0., 1.); }
vec3 env(vec3 r){ // a warm workshop: big window top left, lamp low right. Same as studio() in src/render/Art.ts
  float up = -r.y*.5 + .5; vec3 c = mix(vec3(.055,.028,.016), vec3(.56,.50,.43), smoothstep(.18, .9, up));
  vec2 w = r.xy - vec2(-.46, -.56); float win = smoothstep(.34, .22, abs(w.x)) * smoothstep(.30, .18, abs(w.y)) * step(0., r.z);
  c += win * vec3(2.6, 2.45, 2.15);
  c += smoothstep(.45, .95, dot(r, normalize(vec3(.7, .55, .25)))) * vec3(.85, .42, .16); return c; }
vec3 sh(vec3 p, vec3 n, M m, float a, float s){
  vec3 L = normalize(vec3(-.46, -.66, .60)); float d = max(dot(n, L), 0.) * s;
  vec3 hemi = mix(vec3(.22,.15,.12), vec3(.46,.45,.46), -n.y*.5 + .5) * (.35 + .65*n.z);
  vec3 r = vec3(2.*n.z*n.x, 2.*n.z*n.y, 2.*n.z*n.z - 1.); float f = pow(1. - clamp(n.z, 0., 1.), 4.);
  vec3 H = normalize(L + vec3(0,0,1)); float sp = pow(max(dot(n, H), 0.), mix(260., 14., m.rough)) * mix(1.7, .10, m.rough) * s;
  vec3 e = env(r) * mix(1., .55, m.rough);
  vec3 dif = m.alb * (hemi * a + vec3(.98, .87, .71) * d);
  return mix(dif + (e * (.035 + .4*f) * (1. - m.rough) + sp) * (.35 + .65*a), m.alb * (e * (.4 + .6*a) * 1.05 + vec3(.42,.38,.32)*d*d + hemi*.1) + sp*.8, m.metal); }
void main(){
  vec2 uv = (gl_FragCoord.xy + tile + jit) / res; vec2 q = R.xy + vec2(uv.x, 1. - uv.y) * R.zw;
  vec3 p = vec3(q, ZTOP); vec2 h; bool ok = false;
  for (int i = 0; i < 220; i++) { h = map(p); if (h.x < .012) { ok = true; break; } p.z -= h.x * .72; if (p.z < ZBOT) break; }
  if (!ok) { O = vec4(0.); return; }
  vec3 n = nrm(p, EPS); if (abs(h.y - 2.) < .1 || abs(h.y - 3.) < .1 || abs(h.y - 11.) < .1) { vec2 q = p.xy*.11; n.xy += (vec2(vn(q), vn(q + 40.)) - .5)*.30 + (vec2(vn(q*5.), vn(q*5. + 40.)) - .5)*.05; n = normalize(n); } n.z = max(n.z, 0.);
  M m = mtl2(h.y, p, n); float a = ao(p, n, AOS);
  #ifdef DECAL
  decal(p, n, m);
  #endif
  if (MODE == 0) O = vec4(pow(clamp(m.alb, 0., 1.), vec3(1./2.2)), 1.);
  else if (MODE == 1) O = vec4(n.xy*.5 + .5, a, 1.);
  else if (MODE == 2) O = vec4(m.metal, m.rough, m.tint, 1.);
  else { vec3 L = normalize(vec3(-.46, -.66, .60)); float s = shadow(p + n*.25, L, 90.); vec3 c = sh(p, n, m, a, mix(.06, 1., s));
    c = (c*(2.2*c + .10)) / (c*(2.0*c + .62) + .10); O = vec4(pow(clamp(c, 0., 1.), vec3(1./2.2)), 1.); }
}`;

const T = (n) => (String(n).includes('.') ? String(n) : n + '.');
const ENDS = 'for (float s = -1.; s < 2.; s += 2.)';

function gear(r, n) {
  return `float l = length(p.xy), an = atan(p.y, p.x); float tooth = ${T(r)}*(.875 + .115*smoothstep(-.28, .28, cos(an*${T(n)})));
    float d2 = (l - tooth)*.72; float k = floor(an/(PI*.4) + .5)*PI*.4; vec2 q = rot(p.xy, k);
    float hole = length((q - vec2(${T(r * 0.47)}, 0.)) * vec2(1., .92)) - ${T(r * 0.175)};
    float d = ext(max(d2, -hole), p.z, -9., 7., 2.); d = max(d, -max(abs(l - ${T(r * 0.755)}) - 1.6, 5.6 - p.z)); U(a, d, 2.);
    U(a, ext(l - ${T(r * 0.235)}, p.z, -9., 12., 2.6), 2.); U(a, ext(l - ${T(r * 0.15)}, p.z, 0., 14., 2.), 15.); screw(a, p, vec2(0), 14., ${T(r * 0.085)}, .5, 3.);`;
}

const rod = (mat, disc) => `
    U(a, max(length(vec2(p.y, p.z*.9)) - 5.2, abs(p.x) - 33.), ${mat});
    ${ENDS} { U(a, length(p - vec3(s*31.5,0,0)) - 7., 2.); U(a, ext(box2(p.xy - vec2(s*21.5,0), vec2(2.1,6.6), 1.), p.z, -6.6, 6.6, 1.), 2.); }
    float l = length(p.xy); U(a, ext(l - 11.8, p.z, -6., 7.2, 1.5), 2.); U(a, ext(l - 9.2, p.z, 0., 7.9, 1.), ${disc});`;

/** name: [x, y, w, h, body of map()] — p is the point, U(a, distance, material) adds a solid */
export const PARTS = {
  ramp: [-52, -10, 104, 20, `
    U(a, ext(box2(p.xy, vec2(49,6.2), 5.), p.z, -7., 7., 2.6), 1.);
    ${ENDS} { U(a, ext(box2(p.xy - vec2(s*42.5, 0), vec2(6.4, 7.2), 3.6), p.z, -8., 8., 2.2), 2.); screw(a, p, vec2(s*42.5, 0), 8., 3.2, .6 + s, 3.); }`],
  wall: [-130, -12, 260, 24, `
    U(a, ext(box2(p.xy, vec2(128,8.4), 6.), p.z, -9., 8., 2.6), 8.);
    ${ENDS} { U(a, ext(box2(p.xy - vec2(s*119., 0), vec2(8.5, 9.8), 3.5), p.z, -9., 9.4, 1.8), 15.); screw(a, p, vec2(s*119., 0), 9.4, 4., .4 + s, 2.); }`],
  chute: [-54, -24, 108, 40, `
    vec2 q = p.xy; float g = smin(smin(seg(q, vec2(-46,-14), vec2(-20,4)), seg(q, vec2(46,-14), vec2(20,4)), 9.), seg(q, vec2(-15,6.2), vec2(15,6.2)), 9.);
    float d = ext(g - 6.2, p.z, -7., 7., 2.); d = max(d, -(length(vec2(g, p.z - 8.6)) - 4.4)); U(a, d, 11.);
    ${ENDS} { vec2 e = rot(p.xy - vec2(s*43.5, -12.3), s*-.6); U(a, ext(box2(e, vec2(3.6, 7.6), 2.), p.z, -8., 8.4, 1.6), 2.); }`],
  funnel: [-42, -38, 84, 74, `
    vec2 q = vec2(abs(p.x), p.y); float g = min(seg(q, vec2(34,-30), vec2(15,8)), seg(q, vec2(15,8), vec2(15,30)));
    U(a, length(vec2(g, p.z)) - 3.5, 2.); U(a, length(vec3(q, p.z) - vec3(34., -30., 0.)) - 5., 2.);
    U(a, ext(box2(p.xy - vec2(0,13.5), vec2(20.5,5.2), 2.6), p.z, -6., 6.6, 1.8), 5.); screw(a, p, vec2(-15.5,13.5), 6.6, 2.4, .5, 2.); screw(a, p, vec2(15.5,13.5), 6.6, 2.4, 1.6, 2.);`],
  hopper: [-50, -16, 100, 80, `
    vec2 q = vec2(abs(p.x), p.y); float g = min(seg(q, vec2(40,-8), vec2(14,40)), seg(q, vec2(14,40), vec2(14,56)));
    U(a, length(vec2(g, p.z)) - 3.4, 2.);
    U(a, ext(box2(p.xy - vec2(0,41.), vec2(21.5,6.4), 3.), p.z, -7., 7.6, 2.), 6.); screw(a, p, vec2(-16,41.), 7.6, 2.7, .5, 2.); screw(a, p, vec2(16,41.), 7.6, 2.7, 1.9, 2.);
    U(a, ext(box2(q - vec2(40., -8.), vec2(6.,5.), 3.), p.z, -6., 6., 2.), 2.);`],
  splitter: [-38, -28, 76, 62, `
    float t = tri(p.xy, vec2(0,-18), vec2(30,24), vec2(-30,24)); float d = ext(t - 4.4, p.z, -8., 7., 2.4);
    d = max(d, -ext(t + 7., p.z, 5., 12., .6)); U(a, d, 2.); U(a, ext(t + 7.2, p.z, -6., 5.4, .5), 8.);
    U(a, length(p - vec3(0,-18.5,6.5)) - 4.6, 3.); screw(a, p, vec2(-27.5,22), 7., 2.7, .5, 3.); screw(a, p, vec2(27.5,22), 7., 2.7, 1.8, 3.);`],
  flap: [-7, -22, 14, 30, `U(a, ext(box2(p.xy - vec2(0,-6.5), vec2(3.9,12.), 3.9), p.z, -3., 3., 1.8), 5.); screw(a, p, vec2(0,0), 3., 3., .7, 3.);`],
  bumper: [-20, -20, 40, 40, `
    float l = length(p.xy); U(a, ext(l - 16.4, p.z, -8., 4., 3.6), 5.); U(a, length(vec2(l - 11.4, p.z - 4.4)) - 2.1, 2.);
    U(a, ell(p - vec3(0,0,3.6), vec3(9.4,9.4,7.2)), 2.); screw(a, p, vec2(0), 10.4, 3., .8, 3.);`],
  gate: [-42, -14, 84, 28, rod('4.', '4.')],
  reverse: [-42, -14, 84, 28, rod('14.', '9.')],
  magnet: [-24, -24, 48, 46, `
    vec2 q = p.xy; float g = q.y < 0. ? abs(length(q) - 11.) : abs(abs(q.x) - 11.); float d2 = max(g - 6.2, q.y - 17.); float d = ext(d2, p.z, -7., 7., 2.6);
    U(a, d * .92, q.y > 7.6 ? 3. : 6.); U(a, ext(max(g - 6.9, abs(q.y - 7.6) - 1.5), p.z, -7.6, 7.6, .8), 2.);`],
  belt: [-68, -15, 136, 30, `
    float b = box2(p.xy, vec2(64.5,11.6), 11.6); float sg = sign(p.x); float ex = abs(p.x) - 53.; float u = ex < 0. ? p.x : sg*(53. + 11.6*atan(ex, abs(p.y)));
    float tr = smoothstep(.25, .5, abs(fract(u/7.6) - .5)) * .9; U(a, ext(b + tr, p.z, -9., 6., 1.6) * .8, 7.);
    U(a, ext(b + 3.8, p.z, -9., 7., 1.), 15.); U(a, ext(box2(p.xy, vec2(43.,5.8), 3.), p.z, 0., 8.6, 1.2), 2.); U(a, ext(box2(p.xy, vec2(40.5,3.8), 2.), p.z, 2., 8.9, .3), 12.);
    ${ENDS} { float l = length(p.xy - vec2(s*53.,0)); U(a, ext(l - 7., p.z, 0., 8.4, 1.4), 3.); screw(a, p, vec2(s*53.,0), 8.4, 3.4, .4 + s, 2.); }`],
  fan: [-28, -36, 56, 64, `
    float l = length(p.xy); float d = ext(box2(p.xy, vec2(24.,24.), 9.), p.z, -10., 7., 3.); d = max(d, -(max(l - 18.4, -(p.z + 4.)))); U(a, d, 5.);
    U(a, max(l - 18.6, abs(p.z + 5.) - 1.), 12.); U(a, length(vec2(l - 18.9, p.z - 6.6)) - 1.9, 2.);
    for (float x = -1.; x < 2.; x += 2.) for (float y = -1.; y < 2.; y += 2.) screw(a, p, vec2(x,y)*18.6, 7., 2.5, x + y*.6, 2.);
    U(a, ext(tri(p.xy, vec2(0,-33), vec2(6.5,-25), vec2(-6.5,-25)) - 1.2, p.z, -4., 5., 1.4), 21.);`],
  blades: [-18, -18, 36, 36, `
    float an = atan(p.y, p.x); float k = floor(an/(PI*.4) + .5) * PI*.4; vec2 q = rot(p.xy, k); vec3 w = vec3(q - vec2(9.6, 1.2), p.z); w.yz = rot(w.yz, .55); w.xy = rot(w.xy, .22);
    U(a, ext(length(w.xy / vec2(7.2,4.4))*4.4 - 4.4, w.z, -.9, .9, .6) * .7, 9.); U(a, ell(p - vec3(0,0,1.), vec3(5.2,5.2,4.6)), 2.);`],
  tramp: [-38, -11, 76, 34, `
    U(a, ext(box2(p.xy, vec2(33.5,5.8), 5.4), p.z, -8., 8., 3.4), 10.); U(a, ext(box2(p.xy - vec2(0,18.4), vec2(30.,2.9), 2.), p.z, -8., 8., 1.6), 8.);
    for (float s = -1.; s < 2.; s += 1.) { vec3 q = p - vec3(s*19., 0., 0.); float y = q.y - atan(q.z, q.x)/(2.*PI)*3.6; y = mod(y, 3.6) - 1.8; float d = length(vec2(length(q.xz) - 5., y)) - 1.; U(a, max(d * .75, abs(q.y - 10.) - 7.), 3.); }`],
  prism: [-28, -29, 56, 52, `
    float t = tri(p.xy, vec2(0,-20), vec2(20,14), vec2(-20,14)); U(a, ext(t - 2.6, p.z, -6., 8., 4.4), 16.);
    U(a, ext(abs(t - 2.8) - 1.5, p.z, -7., 3.4, 1.), 2.); for (float i = 0.; i < 3.; i++) { vec2 c = i < .5 ? vec2(0,-21) : vec2(i < 1.5 ? -21. : 21., 15.); U(a, length(p - vec3(c, 2.)) - 5., 2.); }`],
  bin: [0, 0, 160, 84, `
    vec2 q = p.xy - vec2(80, 42); float o = box2(q, vec2(79,41), 8.); float w = box2(q - vec2(0,1.), vec2(68.5,29.5), 5.);
    U(a, ext(max(o, -w), p.z, -8., 8., 3.2), 4.); U(a, ext(abs(w - 1.) - 1.3, p.z, 2., 8.6, .9), 2.);
    for (float x = -1.; x < 2.; x += 2.) for (float y = -1.; y < 2.; y += 2.) screw(a, p, vec2(80, 42) + vec2(x*74.2, y*35.8), 8., 2.9, x*.7 + y, 2.);`],
  medal: [-20, -16, 40, 32, `
    U(a, ext(box2(p.xy, vec2(18.5,14.5), 7.), p.z, -5., 5., 2.2), 2.); U(a, ext(box2(p.xy, vec2(15.2,11.2), 5.), p.z, 0., 5.8, 1.2), 4.);`],
  gearA: [-84, -84, 168, 168, gear(80, 16)],
  gearB: [-84, -84, 168, 168, gear(80, 11)],
  star: [-50, -50, 100, 98, `
    vec2 q = p.xy - vec2(0., 2.); float k = PI*2./5.; float an = atan(q.x, -q.y); an = mod(an + k*.5, k) - k*.5; vec2 s = length(q) * vec2(abs(sin(an)), cos(an));
    vec2 A = vec2(0, 44.), B = vec2(sin(k*.5), cos(k*.5)) * 22.; vec2 e = B - A, w = s - A; float d = length(w - e*clamp(dot(w,e)/dot(e,e), 0., 1.)) * -sign(w.x*e.y - w.y*e.x);
    U(a, smin(ext(d - 2.6, p.z, -8., 6., 4.), 1e3, 1.), 22.); U(a, max(d + 1., (p.z - 5. + d*.55)*.8), 22.);`],
  coin: [-26, -26, 52, 52, `
    float l = length(p.xy); U(a, ext(l - 24., p.z, -5., 5., 2.), 22.); U(a, length(vec2(l - 21., p.z - 4.6)) - 2.2, 22.);
    float an = atan(p.y, p.x); float g = l - 11.5 - 2.6*smoothstep(-.3, .3, cos(an*8.)); U(a, ext(max(g*.8, 5. - l), p.z, 3., 7., 1.2), 22.);`],
};

/** fully lit pictures: [x, y, w, h, body, options] */
export const LIT = {
  // the machine: walnut and brass cabinet around a maple pegboard
  cabinet: [-44, -44, 712, 808, `
    vec2 c = p.xy - vec2(312, 360); float o = box2(c, vec2(332,380), 24.), i = box2(c, vec2(312.5,360.5), 9.);
    U(a, ext(max(o, 3. - i), p.z, -30., 13., 3.), 8.);
    U(a, ext(abs(o + 2.6) - 2.6, p.z, -30., 15.5, 2.), 2.); U(a, ext(abs(i - 3.2) - 2.7, p.z, -30., 15., 2.), 2.);
    vec2 g = abs(mod(p.xy, 24.) - 12.) - 12.; float hole = length(g) - 1.75; if (p.y < 84. || p.y > 612. || p.x < 12. || p.x > 612.) hole = 9.;
    float seam = p.x > 10. && p.x < 614. ? 78. - abs(mod(p.x, 156.) - 78.) - .6 : 9.;
    float cl = length(p.xy - vec2(312,342)); float et = min(min(abs(cl - 196.), abs(cl - 189.)), abs(cl - 120.)) - .5;
    float pd = p.z + 16.; pd = max(pd, -max(hole, -(p.z + 23.))); pd = max(pd, -max(min(seam, et), -(p.z + 16.5))); pd = max(pd, p.y - 676.);
    U(a, max(pd, i) * .8, 17.);
    U(a, max(ext(box2(p.xy - vec2(312, 700), vec2(316, 28), 1.), p.z, -50., -26., 1.), i), 8.); U(a, max(length(vec2(p.y - 675., p.z + 17.)) - 3.2, i), 2.);
    U(a, max(length(vec2(p.y + 3.5, p.z - 4.)) - 7.2, abs(c.x) - 314.), 2.);
    vec2 s = abs(c), k = vec2(332,380) - s; float cor = max(box2(k - vec2(24,24), vec2(23.4,23.4), 20.), (k.x + k.y) - 54.); cor = max(cor, min(k.x,k.y) - 22.5);
    U(a, ext(cor * .8, p.z, 0., 18.6, 1.8), 2.); vec3 kk = vec3(k, p.z); screw(a, kk, vec2(12.5,12.5), 18.6, 4.6, .4, 3.); screw(a, kk, vec2(35.,9.), 18.6, 2.6, 1.4, 3.); screw(a, kk, vec2(9.,35.), 18.6, 2.6, .2, 3.);
    vec2 rv = vec2(mod(s.x + 36., 72.) - 36., s.y - 370.2); if (s.x < 280.) U(a, ell(vec3(rv, p.z - 13.), vec3(3.1,3.1,2.2)), 2.);
    rv = vec2(s.x - 322.2, mod(s.y + 36., 72.) - 36.); if (s.y < 325.) U(a, ell(vec3(rv, p.z - 13.), vec3(3.1,3.1,2.2)), 2.);`,
    { ss: 2, px: 2.1, ztop: 26, zbot: -60, ao: 7, eps: 0.25, q: 84 }],
  // the sunlit bench top: wide walnut planks
  bench: [0, 0, 1600, 1000, `
    float row = floor(p.y / 200.); float y = mod(p.y, 200.) - 100.; float x = p.x - h1(vec2(row, 3.)) * 900. - 300.;
    float d = min(100. - abs(y), abs(x)); float b = smoothstep(0., 5., d); U(a, (p.z + (1. - b)*4. + .5*fbm(p.xy*vec2(.02,.16))) * .6, 24.);`,
    { ss: 2, px: 1, ztop: 6, zbot: -20, ao: 5, eps: 0.7, q: 74 }],
  // a turned bowl full of glass marbles
  bowl: [-120, -120, 240, 240, `
    float l = length(p.xy); float d = ext(l - 104., p.z, -34., 22., 9.); d = max(d, -ell(p - vec3(0,0,26.), vec3(91.,91.,46.))); U(a, d * .85, 8.); U(a, length(vec2(l - 98., p.z - 22.)) - 2.6, 2.);
    vec2 q = p.xy; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { float ry = floor(q.y/22.5 + .5) + float(j); float off = mod(ry, 2.)*13.; float rx = floor((q.x - off)/26. + .5) + float(i); vec2 c = vec2(rx*26. + off, ry*22.5);
      float h = h1(vec2(rx + 20., ry + 31.)); c += (vec2(h, h1(vec2(ry + 9., rx + 7.))) - .5)*5.; float lc = length(c);
      if (lc < 80.) U(a, length(p - vec3(c, 6. - (1. - lc*lc/8600.)*13. + 9.*h1(vec2(rx+3.,ry+50.)))) - 13., 30. + floor(h1(vec2(rx*1.7 + 40.,ry*3.1 + 11.))*4.999)); }`,
    { ss: 3, px: 2, ztop: 50, zbot: -40, ao: 8, eps: 0.2, q: 86 }],
  // blueprint with a pencil and a brass rule
  plan: [-165, -125, 330, 250, `
    vec2 q = p.xy; float curl = pow(clamp((q.x + q.y*.35 - 100.)/58., 0., 1.), 2.)*16. + pow(clamp((-q.x - q.y*.5 - 110.)/60., 0., 1.), 2.)*11.;
    float pz = p.z - curl - .8*fbm(q*.02); U(a, max(abs(pz) - .7, box2(q, vec2(138,98), 2.)) * .7, 18.);
    vec2 e = rot(q - vec2(34, 62), -.18); U(a, ext(box2(e, vec2(96,8.5), 1.5), p.z, 17., 20., .8), 2.);
    e = rot(q - vec2(-20, -12), .62); float ez = p.z - 14.; float hx = max(abs(e.y)*.866 + abs(ez)*.5, abs(ez)) - 5.2; U(a, max(hx, abs(e.x) - 62.), 21.);
    float cn = clamp((e.x - 62.)/20., 0., 1.); float rr = length(vec2(e.y, ez)); U(a, max(rr - 5.6*(1. - cn), max(62. - e.x, e.x - 81.))*.8, cn > .72 ? 12. : 9.); U(a, max(rr - 5.9, abs(e.x + 67.) - 5.), 2.); U(a, max(rr - 5.5, abs(e.x + 77.) - 6.), 6.);`,
    { ss: 3, px: 1.8, ztop: 44, zbot: -10, ao: 6, eps: 0.25, q: 84, decal: `
    if (m.metal < .5 && m.alb.b > m.alb.r*3.) { vec2 q = p.xy; float k = 0.; vec2 g = abs(mod(q, 14.) - 7.); k = smoothstep(6.4, 7., max(g.x, g.y))*.16;
      #define LN(d) k = max(k, smoothstep(1.3, .5, abs(d)))
      vec2 u = q - vec2(-78,14); float l = length(u); LN(l - 36. - 5.*smoothstep(-.25,.25,cos(atan(u.y, u.x)*14.))); LN(l - 25.); LN(l - 9.);
      u = q - vec2(-92,-58); l = length(u); LN(l - 20. - 4.*smoothstep(-.25,.25,cos(atan(u.y, u.x)*10.))); LN(l - 6.);
      LN(box2(q - vec2(84,-34), vec2(34,44), 3.)); LN(box2(q - vec2(84,-58), vec2(22,9), 1.)); LN(seg(q, vec2(62,-34), vec2(102,-18))); LN(seg(q, vec2(106,-10), vec2(66,4)));
      LN(box2(q, vec2(128,88), 1.)); LN(max(abs(q.y - 66.), abs(q.x + 78.) - 40.)); for (float i = 0.; i < 2.; i++) LN(max(abs(q.y - 74. - i*7.), abs(q.x + 88. + i*4.) - 28. + i*6.));
      m.alb = mix(m.alb, vec3(.62,.82,.95), k*.85); }
    if (m.metal > .5) { vec2 e = rot(p.xy - vec2(34, 62), -.18); float t = mod(e.x, 8.) - 4.; float big = step(abs(mod(e.x + 4., 40.) - 4.), 4.); if (abs(e.x) < 92. && e.y < -2. + big*3. && abs(e.y) < 8.) m.alb *= mix(1., .25, smoothstep(.9, .4, abs(t))); }` }],
  // a mug of coffee seen from above
  mug: [-80, -60, 140, 120, `
    float l = length(p.xy); float d = ext(l - 46., p.z, -40., 30., 5.); d = max(d, -max(l - 38.5, 12. - p.z)); U(a, d, 23.); U(a, max(l - 39., p.z - 13.), 20.);
    vec2 q = p.xy - vec2(-50, -14); U(a, ext(abs(box2(rot(q, .28), vec2(20,12), 10.)) - 4.6, p.z, -8., 8., 4.), 23.);`,
    { ss: 3, px: 2, ztop: 40, zbot: -44, ao: 8, eps: 0.2, q: 86 }],
  // spanner and screwdriver
  tools: [-70, -135, 140, 270, `
    vec2 q = rot(p.xy - vec2(-26, 0), .10); float d = box2(q, vec2(9.5, 84.), 6.);
    vec2 t = q - vec2(0,-92.), u = rot(t, .3); float hd = max(length(t) - 25., -max(abs(u.x) - 10.5, u.y - 3.)); d = smin(d, hd, 10.); d = max(d, -max(abs(u.x) - 10.5, u.y - 3.));
    t = q - vec2(0, 92.); d = smin(d, length(t) - 21., 10.); d = max(d, -(max(abs(t.x)*.866 + abs(t.y)*.5, abs(t.y)) - 11.5));
    float e = ext(d, p.z, -5., 7., 2.4); e = max(e, -ext(box2(q, vec2(4.6,62.), 4.), p.z, 5., 12., 1.)); U(a, e, 3.);
    q = rot(p.xy - vec2(34, 4), -.12); float ez = p.z - 4.; float an = atan(ez, q.x); float rr = length(vec2(q.x, ez)); float hr = 13.5 - 1.3*smoothstep(-.2, .6, cos(an*8.)) - 4.*smoothstep(-30., -16., q.y) - 3.*smoothstep(-96., -112., q.y);
    U(a, max(rr - hr, abs(q.y + 64.) - 48.) * .7, 6.); U(a, max(rr - 8.4, abs(q.y + 12.) - 5.), 2.); U(a, max(rr - 4.2, abs(q.y - 46.) - 56.), 3.); U(a, max(max(abs(q.x) - 4.2 - 2.6*smoothstep(88.,112.,q.y), abs(ez) - 4.2 + 3.2*smoothstep(92.,114.,q.y)), abs(q.y - 106.) - 9.), 3.);`,
    { ss: 3, px: 1.8, ztop: 30, zbot: -10, ao: 6, eps: 0.22, q: 86 }],
};

export function shader(body, o = {}) {
  return `${LIB}
#define ZTOP ${T(o.ztop ?? 24)}
#define ZBOT ${T(o.zbot ?? -14)}
#define EPS ${T(o.eps ?? 0.16)}
#define AOS ${T(o.ao ?? 4)}
${o.decal ? '#define DECAL' : ''}
${MATERIALS}
vec2 map(vec3 p){ vec2 a = vec2(1e3, 0.); ${body} return a; }
${o.decal ? `void decal(vec3 p, vec3 n, inout M m){ ${o.decal} }` : ''}
${MAIN}`;
}
