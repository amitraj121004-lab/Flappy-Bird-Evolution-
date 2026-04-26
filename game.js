const canvas = document.getElementById("view");
const gl = canvas.getContext("webgl", { antialias: true, alpha: false });

if (!gl) {
  alert("WebGL is required for this game.");
  throw new Error("WebGL unavailable");
}

const statusEl = document.getElementById("status");
const scoreEl = document.getElementById("score");
const healthEl = document.getElementById("health");
const fpsEl = document.getElementById("fps");

const state = {
  time: 0,
  speed: 0.65,
  steer: 0,
  fire: 0,
  damage: 0,
  health: 100,
  distance: 0,
  lastTime: performance.now(),
  fpsSmoothing: 60,
};

const vertexSrc = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const fragmentSrc = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uSteer;
uniform float uSpeed;
uniform float uFire;
uniform float uDamage;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float trench(vec3 p) {
  float floorY = p.y + 1.2;
  float wall = abs(abs(p.x) - 3.5) - 0.25;
  float ribs = abs(sin((p.z + 2.0) * 2.4)) - 0.93;
  return min(floorY, min(wall, ribs * 0.08 + floorY + 0.1));
}

float enemy(vec3 p) {
  float zLoop = mod(p.z + uTime * 28.0, 22.0) - 11.0;
  vec3 q = vec3(p.x - sin(uTime * 1.7 + floor((p.z + 11.0) / 22.0)) * 1.9, p.y - 0.2, zLoop);
  float body = sdBox(q, vec3(0.35, 0.22, 0.35));
  float wing1 = sdBox(q + vec3(1.1, 0.0, 0.0), vec3(0.9, 0.08, 0.7));
  float wing2 = sdBox(q - vec3(1.1, 0.0, 0.0), vec3(0.9, 0.08, 0.7));
  return min(body, min(wing1, wing2));
}

vec2 mapScene(vec3 p) {
  float dTrench = trench(p);
  float dEnemy = enemy(p);
  if (dEnemy < dTrench) return vec2(dEnemy, 2.0);
  return vec2(dTrench, 1.0);
}

vec3 normalAt(vec3 p) {
  float e = 0.001;
  vec2 h = vec2(e, 0.0);
  float dx = mapScene(p + h.xyy).x - mapScene(p - h.xyy).x;
  float dy = mapScene(p + h.yxy).x - mapScene(p - h.yxy).x;
  float dz = mapScene(p + h.yyx).x - mapScene(p - h.yyx).x;
  return normalize(vec3(dx, dy, dz));
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / min(uRes.x, uRes.y);
  vec3 ro = vec3(uSteer * 2.0, -0.12 + sin(uTime * 4.0) * 0.03, 3.5 + uTime * 15.0 * uSpeed);
  vec3 rd = normalize(vec3(uv * vec2(1.0, 0.72), -1.6));

  float yaw = uSteer * 0.18;
  mat2 r = mat2(cos(yaw), -sin(yaw), sin(yaw), cos(yaw));
  rd.xz = r * rd.xz;

  float t = 0.0;
  float hitMat = 0.0;
  for (int i = 0; i < 84; i++) {
    vec3 p = ro + rd * t;
    vec2 m = mapScene(p);
    if (m.x < 0.001 || t > 80.0) { hitMat = m.y; break; }
    t += m.x * 0.72;
  }

  vec3 col = vec3(0.004, 0.007, 0.016);
  float stars = pow(hash(vec3(uv * 280.0, floor(uTime * 4.0))), 40.0);
  col += vec3(stars * 2.5);

  if (t < 80.0) {
    vec3 p = ro + rd * t;
    vec3 n = normalAt(p);
    vec3 lightDir = normalize(vec3(-0.45, 0.75, -0.6));
    float diff = max(dot(n, lightDir), 0.0);
    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 2.0);

    if (hitMat > 1.5) {
      col = mix(vec3(0.17, 0.18, 0.21), vec3(0.95, 0.25, 0.22), diff * 0.7 + uFire * 0.6);
      col += rim * vec3(1.0, 0.45, 0.3);
    } else {
      float lane = smoothstep(0.0, 0.02, abs(sin(p.z * 0.8) - 0.97));
      vec3 base = vec3(0.11, 0.12, 0.16) + lane * vec3(0.12, 0.5, 0.7);
      col = base * (0.3 + diff * 0.7) + rim * vec3(0.2, 0.35, 0.55);
    }

    float fog = exp(-t * 0.03);
    col = mix(vec3(0.01, 0.015, 0.03), col, fog);
  }

  float laser = smoothstep(0.02, 0.0, abs(uv.x - 0.03)) * smoothstep(0.9, -0.25, uv.y) * uFire;
  laser += smoothstep(0.02, 0.0, abs(uv.x + 0.03)) * smoothstep(0.9, -0.25, uv.y) * uFire;
  col += vec3(0.25, 0.95, 0.35) * laser;

  col *= vec3(1.0, 0.95, 1.08);
  col += vec3(uDamage * 0.18, 0.0, 0.0);
  col = pow(col, vec3(0.8));

  gl_FragColor = vec4(col, 1.0);
}`;

function compileShader(type, source) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(sh));
  }
  return sh;
}

const prog = gl.createProgram();
gl.attachShader(prog, compileShader(gl.VERTEX_SHADER, vertexSrc));
gl.attachShader(prog, compileShader(gl.FRAGMENT_SHADER, fragmentSrc));
gl.linkProgram(prog);
if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
  throw new Error(gl.getProgramInfoLog(prog));
}
gl.useProgram(prog);

const quad = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, quad);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
  -1, -1,
  1, -1,
  -1, 1,
  1, 1,
]), gl.STATIC_DRAW);

const aPos = gl.getAttribLocation(prog, "aPos");
gl.enableVertexAttribArray(aPos);
gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

const uRes = gl.getUniformLocation(prog, "uRes");
const uTime = gl.getUniformLocation(prog, "uTime");
const uSteer = gl.getUniformLocation(prog, "uSteer");
const uSpeed = gl.getUniformLocation(prog, "uSpeed");
const uFire = gl.getUniformLocation(prog, "uFire");
const uDamage = gl.getUniformLocation(prog, "uDamage");

const input = { left: false, right: false, boost: false, fire: false };

function bindButton(id, key) {
  const el = document.getElementById(id);
  const on = (v) => {
    input[key] = v;
    el.classList.toggle("active", v);
  };
  ["pointerdown", "touchstart"].forEach((ev) => el.addEventListener(ev, (e) => {
    e.preventDefault();
    on(true);
  }, { passive: false }));
  ["pointerup", "pointercancel", "pointerout", "touchend", "touchcancel"].forEach((ev) => el.addEventListener(ev, (e) => {
    e.preventDefault();
    on(false);
  }, { passive: false }));
}

bindButton("left", "left");
bindButton("right", "right");
bindButton("boost", "boost");
bindButton("fire", "fire");

window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") input.left = true;
  if (e.key === "ArrowRight") input.right = true;
  if (e.key === " ") input.boost = true;
  if (e.key.toLowerCase() === "f") input.fire = true;
});
window.addEventListener("keyup", (e) => {
  if (e.key === "ArrowLeft") input.left = false;
  if (e.key === "ArrowRight") input.right = false;
  if (e.key === " ") input.boost = false;
  if (e.key.toLowerCase() === "f") input.fire = false;
});

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  gl.viewport(0, 0, canvas.width, canvas.height);
}
window.addEventListener("resize", resize);
resize();

function tick(now) {
  const dt = Math.min((now - state.lastTime) / 1000, 0.05);
  state.lastTime = now;
  state.time += dt;

  const targetSteer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  state.steer += (targetSteer - state.steer) * Math.min(1, dt * 10);

  const targetSpeed = input.boost ? 1.2 : 0.65;
  state.speed += (targetSpeed - state.speed) * Math.min(1, dt * 6);
  state.fire = input.fire ? 1 : Math.max(0, state.fire - dt * 5);

  const collisionRisk = Math.max(0, Math.abs(state.steer) - 0.82) * 18 + (state.speed > 1.0 ? 1.5 : 0.2);
  state.damage = Math.min(1, collisionRisk * 0.05);
  state.health = Math.max(0, state.health - collisionRisk * dt * 0.45);
  state.distance += dt * state.speed * 82;

  if (state.health <= 0) {
    statusEl.textContent = "Ship destroyed. Reload to retry the trench run.";
  } else if (state.speed > 1.0) {
    statusEl.textContent = "Hyper-boost engaged. Stay in the trench!";
    statusEl.classList.add("good");
  } else {
    statusEl.textContent = "Lock target and survive the gauntlet.";
    statusEl.classList.remove("good");
  }

  scoreEl.textContent = `Distance: ${Math.floor(state.distance)}m`;
  healthEl.textContent = `Hull: ${Math.round(state.health)}%`;
  healthEl.classList.toggle("low", state.health < 30);

  const fps = 1 / Math.max(dt, 0.0001);
  state.fpsSmoothing += (fps - state.fpsSmoothing) * 0.05;
  fpsEl.textContent = `FPS: ${Math.round(state.fpsSmoothing)}`;

  gl.uniform2f(uRes, canvas.width, canvas.height);
  gl.uniform1f(uTime, state.time);
  gl.uniform1f(uSteer, state.steer);
  gl.uniform1f(uSpeed, state.speed);
  gl.uniform1f(uFire, state.fire);
  gl.uniform1f(uDamage, state.damage);

  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  requestAnimationFrame(tick);
}

requestAnimationFrame((t) => {
  state.lastTime = t;
  tick(t);
});
