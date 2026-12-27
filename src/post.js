/* ---------- finishing pass: soft glow around bright things, water ripple, lens fringe, vignette ---------- */
const BRIGHT_FS = `
uniform sampler2D uTex;
void main(){
  vec2 uv = gl_FragCoord.xy/uRes, o = 0.25/uRes;
  vec3 c = 0.25*(texture(uTex, uv+o).rgb + texture(uTex, uv-o).rgb + texture(uTex, uv+vec2(o.x,-o.y)).rgb + texture(uTex, uv+vec2(-o.x,o.y)).rgb);
  float level = mix(dot(c, vec3(0.3,0.55,0.15)), max(c.r, max(c.g,c.b)), 0.45);
  outColor = vec4(c*smoothstep(0.6, 0.98, level), 1.0);
}`;
const BLUR_FS = `
uniform sampler2D uTex; uniform vec2 uDir;
void main(){
  vec2 uv = gl_FragCoord.xy/uRes, d = uDir/uRes;
  vec3 c = texture(uTex, uv).rgb*0.227;
  c += (texture(uTex, uv+d*1.385).rgb + texture(uTex, uv-d*1.385).rgb)*0.316;
  c += (texture(uTex, uv+d*3.231).rgb + texture(uTex, uv-d*3.231).rgb)*0.070;
  outColor = vec4(c, 1.0);
}`;
const COMP_FS = `
uniform sampler2D uTex, uBloom; uniform float uWet;
void main(){
  vec2 uv = gl_FragCoord.xy/uRes;
  uv += vec2(sin(uv.y*24.0 + uTime*1.7), cos(uv.x*19.0 + uTime*1.35))*0.0012*uWet;
  vec2 d = uv - 0.5, ca = d*dot(d,d)*0.006*uWet;
  vec3 c = vec3(texture(uTex, uv+ca).r, texture(uTex, uv).g, texture(uTex, uv-ca).b);
  c += texture(uBloom, uv).rgb*mix(0.16, 0.52, uWet);
  c *= 1.0 - dot(d,d)*dot(d,d)*1.3;
  outColor = vec4(c, 1.0);
}`;

/* returns null where the framebuffers are not supported; the scene then draws straight to the screen */
function makePost(gl, program, emptyVAO) {
  const bright = program(SCREEN_VS, BRIGHT_FS), blur = program(SCREEN_VS, BLUR_FS), comp = program(SCREEN_VS, COMP_FS);
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  const msaa = gl.createFramebuffer(), colour = gl.createRenderbuffer(), depth = gl.createRenderbuffer();
  const target = () => {
    const fb = gl.createFramebuffer(), tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return { fb, tex, w: 1, h: 1 };
  };
  const full = target(), a = target(), b = target();
  let W = 0, H = 0;
  function attach(t, w, h) {
    t.w = w; t.h = h;
    gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  }
  function resize(w, h) {
    W = w; H = h;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindRenderbuffer(gl.RENDERBUFFER, colour); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, msaa);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colour);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    attach(full, w, h); attach(a, Math.ceil(w / 4), Math.ceil(h / 4)); attach(b, a.w, a.h);
  }
  function pass(prog, from, to, values = {}) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); gl.viewport(0, 0, to.w, to.h);
    gl.useProgram(prog.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.tex); gl.uniform1i(prog.loc('uTex'), 0);
    gl.uniform2f(prog.loc('uRes'), to.w, to.h);
    if (values.dir) gl.uniform2f(prog.loc('uDir'), ...values.dir);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  resize(4, 4);
  const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE && (gl.bindFramebuffer(gl.FRAMEBUFFER, msaa), gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (!complete) return null;
  return {
    begin(w, h) {
      if (w !== W || h !== H) resize(w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, msaa); gl.viewport(0, 0, w, h);
    },
    end(time, wet) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaa); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, full.fb);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(emptyVAO);
      pass(bright, full, a);
      for (const r of [1, 2.2]) { pass(blur, a, b, { dir: [r, 0] }); pass(blur, b, a, { dir: [0, r] }); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
      gl.useProgram(comp.p);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, a.tex); gl.uniform1i(comp.loc('uBloom'), 1);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, full.tex); gl.uniform1i(comp.loc('uTex'), 0);
      gl.uniform2f(comp.loc('uRes'), W, H); gl.uniform1f(comp.loc('uTime'), time); gl.uniform1f(comp.loc('uWet'), wet);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
    }
  };
}
