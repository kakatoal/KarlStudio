/* =========================================================
   KARL STUDIO — Flowing noise background
   Domain-warped FBM ("displaced turbulence") in WebGL.
   - Flows on its own (no mouse input)
   - Sharp + blurred: a slow "focus map" drifts across the screen,
     so some regions have crisp edges and others melt into blur
   - Animated film grain is rendered per pixel
   ========================================================= */

/* ---------- Film grain ----------
   True random noise (no pattern → no diagonal streaks), drawn once into a tile.
   The tile is sized so 1 grain = 1 physical screen pixel at ANY browser zoom:
   zooming changes devicePixelRatio, so we re-apply the size on every resize. */
(() => {
  const grain = document.querySelector(".grain");
  if (!grain) return;

  const TILE = 256;
  const c = document.createElement("canvas");
  c.width = c.height = TILE;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(TILE, TILE);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = (Math.random() * 255) | 0;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const applySize = () => {
    const size = TILE / (window.devicePixelRatio || 1);
    grain.style.backgroundSize = `${size}px ${size}px`;
  };

  c.toBlob((blob) => {
    if (!blob) return;
    grain.style.backgroundImage = `url(${URL.createObjectURL(blob)})`;
    applySize();
  });
  window.addEventListener("resize", applySize);
})();

(() => {
  const canvas = document.getElementById("bg");
  if (!canvas) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Phones/tablets (iOS + Android) render at lower resolution to save battery and heat
  const isTouch = window.matchMedia("(pointer: coarse)").matches;
  const SCALE = isTouch ? 0.5 : 0.6;     // fraction of CSS pixels
  const MAX_PIXELS = isTouch ? 260000 : 900000; // hard cap for very large screens
  const FPS = 30;                          // the flow is slow; 30fps is plenty

  let raf = 0;
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
  if (!gl) { canvas.classList.add("bg--fallback"); return; }

  // iOS can drop the GL context when the app is backgrounded: fall back to CSS gradient
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    cancelAnimationFrame(raf);
    canvas.classList.add("bg--fallback");
  });

  const vertSrc = `
    attribute vec2 a_pos;
    void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
  `;

  // highp where supported: mediump on many phones (esp. iOS) makes the sin-hash blocky
  const fragSrc = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif

    uniform vec2  u_res;
    uniform float u_time;
    uniform float u_seed;   // fixed → grain stays still while the flow moves beneath it

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
                 mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
    }

    // 4 octaves with a lower gain → fewer tiny details, bolder shapes
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
      for (int i = 0; i < 4; i++) { v += a * noise(p); p = rot * p * 2.0; a *= 0.42; }
      return v / 0.86;   // renormalise to ~0..1
    }

    // ---------------------------------------------------------
    // Liquid metal: the warped noise is treated as a height map.
    // We take its slope to get a surface normal, then light it
    // like polished chrome (soft body + environment reflection
    // + sharp specular highlights). Black & white only.
    // ---------------------------------------------------------
    void main() {
      vec2 uv = gl_FragCoord.xy / u_res;
      vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y) * 1.25;
      float t = u_time * 0.028;   // flow speed (lower = slower)

      // Domain warping → smooth, molten folds
      const float WARP = 2.0;
      vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, 1.3) - t));
      vec2 r = vec2(fbm(p + WARP * q + vec2(1.7, 9.2) + 0.6 * t),
                    fbm(p + WARP * q + vec2(8.3, 2.8) - 0.5 * t));
      vec2 w = p + WARP * r;

      // Height + slope (finite differences on the final layer; the warp is reused)
      const float E = 0.012;
      float h  = fbm(w);
      float hx = fbm(w + vec2(E, 0.0));
      float hy = fbm(w + vec2(0.0, E));
      vec3 n = normalize(vec3(-(hx - h) / E * 0.55, -(hy - h) / E * 0.55, 1.0));

      // Focus map: 1 = mirror-sharp highlights, 0 = brushed / soft. Drifts slowly.
      float focus = smoothstep(0.35, 0.65, fbm(p * 0.5 + vec2(t * 0.8, -t * 0.5) + 12.0));

      vec3 V = vec3(0.0, 0.0, 1.0);
      vec3 L1 = normalize(vec3(-0.45, 0.60, 0.70));   // key light, top-left
      vec3 L2 = normalize(vec3(0.70, -0.35, 0.55));   // dim rim light, bottom-right

      // Body: dark metal with soft diffuse shading
      float diff = max(dot(n, L1), 0.0);
      float body = 0.012 + 0.060 * diff;

      // Environment reflection: a soft studio "horizon" reflected in the metal
      vec3 R = reflect(-V, n);
      float env = smoothstep(-0.15, 0.55, R.y) * 0.08 + smoothstep(0.25, 0.9, -R.x) * 0.04;

      // Specular: sharp where in focus, broad and soft elsewhere
      float shininess = mix(14.0, 120.0, focus);
      float s1 = pow(max(dot(n, normalize(L1 + V)), 0.0), shininess);
      float s2 = pow(max(dot(n, normalize(L2 + V)), 0.0), shininess * 0.6);
      float spec = s1 * mix(0.17, 0.34, focus) + s2 * 0.09;

      // Fresnel: edges of folds catch a little more light
      float fres = pow(1.0 - max(n.z, 0.0), 3.0) * 0.08;

      vec3 col = vec3(body + env + spec + fres);

      // Overall darkness: scale down, then a gentle curve so the
      // shadows sink to near-black while highlights keep their shine
      col *= 0.78;
      col = pow(col, vec3(1.18));

      // Vignette keeps edges dark
      col *= 1.0 - 0.45 * length(uv - 0.5);

      // No grain/dither here: a sin-hash on a low-res, upscaled canvas shows
      // diagonal streaks. The grain lives in the .grain overlay instead.

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };

  let program;
  try {
    program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertSrc));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragSrc));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  } catch (err) {
    console.warn("Background shader failed, using fallback:", err);
    canvas.classList.add("bg--fallback");
    return;
  }
  gl.useProgram(program);

  // Full-screen quad
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, "a_pos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(program, "u_res");
  const uTime = gl.getUniformLocation(program, "u_time");
  const uSeed = gl.getUniformLocation(program, "u_seed");
  gl.uniform1f(uSeed, 37.0); // static grain pattern

  // Mobile browsers fire resize whenever the address bar shows/hides.
  // Ignore small height-only changes so the background doesn't flicker
  // (CSS stretches the canvas to the screen anyway).
  const resize = () => {
    let s = SCALE;
    const px = window.innerWidth * window.innerHeight * s * s;
    if (px > MAX_PIXELS) s *= Math.sqrt(MAX_PIXELS / px);
    const w = Math.max(1, Math.round(window.innerWidth * s));
    const h = Math.max(1, Math.round(window.innerHeight * s));
    if (canvas.width === w && Math.abs(canvas.height - h) < 160 * s) return;
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(uRes, w, h);
  };
  window.addEventListener("resize", resize);
  resize();

  const start = performance.now();
  const draw = (now) => {
    gl.uniform1f(uTime, (now - start) / 1000 + 20);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  };

  if (reduceMotion) { draw(start); return; } // one still frame

  let last = 0;
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    if (now - last < 1000 / FPS - 1) return;
    last = now;
    draw(now);
  };
  raf = requestAnimationFrame(loop);

  // Pause when the tab is hidden
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else if (!canvas.classList.contains("bg--fallback")) raf = requestAnimationFrame(loop);
  });
})();
