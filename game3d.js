/* The City That Forgot Your Name — low-poly WebGL build. */
(() => {
  const T = window.THREE;
  const frame = document.querySelector('.game-frame');
  const oldCanvas = document.getElementById('game');
  const factsEl = document.getElementById('facts');
  const messageEl = document.getElementById('message');
  const clockEl = document.getElementById('clock');
  const loopEl = document.getElementById('loop');
  const dailyEl = document.getElementById('daily');
  const start = document.getElementById('start');
  const end = document.getElementById('end');
  const endTitle = document.getElementById('endTitle');
  const endCopy = document.getElementById('endCopy');
  const scoreLine = document.getElementById('scoreLine');
  const playerName = document.getElementById('playerName');
  const saveScore = document.getElementById('saveScore');
  const saveStatus = document.getElementById('saveStatus');
  const startScores = document.getElementById('startScores');
  const endScores = document.getElementById('endScores');
  const audioToggle = document.getElementById('audioToggle');
  const motionToggle = document.getElementById('motionToggle');
  const contrastToggle = document.getElementById('contrastToggle');
  const fullscreenToggle = document.getElementById('fullscreenToggle');
  const controlsPanel = document.getElementById('controlsPanel');
  const closeControls = document.getElementById('closeControls');
  const shareBtn = document.getElementById('shareBtn');

  if (!T) {
    messageEl.textContent = 'The 3D renderer could not load. Check your connection and reload.';
    oldCanvas.style.display = 'block';
    return;
  }

  oldCanvas.style.display = 'none';
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' }); }
  catch { messageEl.textContent = 'WebGL is unavailable in this browser. Please enable hardware acceleration.'; oldCanvas.style.display = 'block'; return; }
  renderer.domElement.className = 'three-canvas';
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  frame.insertBefore(renderer.domElement, frame.firstChild);

  const scene = new T.Scene();
  scene.background = new T.Color('#10151c');
  scene.fog = new T.FogExp2('#34414a', 0.024);
  const camera = new T.PerspectiveCamera(58, 1, .1, 180);
  const raycaster = new T.Raycaster(), pointer = new T.Vector2();
  const clock = new T.Clock();
  const world = { w: 72, d: 56 };
  const player = { x: -27, z: 21, r: .45, lastMove: 0, y: 0, vy: 0, vx: 0, vz: 0, grounded: true, step: 0 };
  const keys = {};
  let cameraYaw = 0, cameraPitch = .42, cameraDistance = 10.5, pointerLooking = false;
  let started = false, won = false, elapsed = 0, reducedMotion = false, highContrast = false;
  let audioEnabled = true, audioCtx = null, currentScore = 0, scoreSaved = false;
  let facts = { color: null, route: null, pace: null, shadow: null };
  const blocks = [
    { x: -25, z: -17, w: 12, d: 9, h: 6, c: '#173e48' },
    { x: -7, z: -18, w: 12, d: 8, h: 8, c: '#234550' },
    { x: 10, z: -16, w: 11, d: 10, h: 5, c: '#3b304d' },
    { x: -20, z: 1, w: 13, d: 11, h: 7, c: '#25454b' },
    { x: 1, z: 2, w: 15, d: 12, h: 5, c: '#234d41' },
    { x: 20, z: 7, w: 13, d: 13, h: 8, c: '#26394d' },
    { x: -8, z: 19, w: 12, d: 8, h: 5, c: '#42384d' },
    { x: 12, z: 23, w: 10, d: 8, h: 6, c: '#24444b' },
  ];
  const skyline = [
    [-31, -23, 5, 7, 21], [-22, -24, 5, 6, 15], [-12, -25, 4, 6, 25], [-2, -25, 6, 5, 18], [9, -25, 5, 7, 28], [19, -25, 5, 6, 17], [30, -24, 4, 7, 23],
    [-32, -12, 5, 6, 16], [-32, -2, 5, 7, 27], [-32, 10, 5, 6, 19], [-32, 21, 5, 7, 24], [32, -13, 5, 6, 20], [32, -1, 5, 7, 30], [32, 11, 5, 6, 18], [32, 22, 5, 7, 26],
    [-30, 27, 5, 7, 19], [-18, 27, 5, 6, 25], [-5, 27, 5, 7, 16], [8, 27, 5, 6, 23], [21, 27, 5, 7, 20]
  ].map(([x, z, w, d, h]) => ({ x, z, w, d, h }));
  const witnesses = [
    { x: -16, z: -7, kind: 'color', color: '#ff6b9d', phase: 0 },
    { x: 4, z: -10, kind: 'pace', color: '#74e7df', phase: 1 },
    { x: 16, z: -2, kind: 'route', color: '#d6ff65', phase: 2 },
    { x: 24, z: 18, kind: 'shadow', color: '#b77dff', phase: 3 },
  ];
  const tower = { x: 27, z: -22, w: 7, d: 7, h: 20 };
  const factText = { color: 'THE CITY BELIEVES YOUR COLOR', route: 'THE CITY BELIEVES YOUR ROUTE', pace: 'THE CITY BELIEVES YOUR PACE', shadow: 'THE CITY BELIEVES YOUR SHADOW' };
  const dailySeed = new Date().toISOString().slice(0, 10);
  const dailyModes = ['RED MEMORY', 'EASTERN ROUTE', 'UNSTOPPABLE PACE', 'SHADOWLESS CITY'];
  const dailyMode = dailyModes[Math.abs([...dailySeed].reduce((a, c) => a + c.charCodeAt(0), 0)) % dailyModes.length];
  const scoreKey = 'city-forgot-your-name-leaderboard-v1';

  function resize() { const w = frame.clientWidth, h = frame.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  let grimeMap;
  function makeGrimeMap() {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d'), image = ctx.createImageData(128, 128);
    for (let i = 0; i < image.data.length; i += 4) { const n = 96 + Math.random() * 112; image.data[i] = image.data[i + 1] = image.data[i + 2] = n; image.data[i + 3] = 255; }
    ctx.putImageData(image, 0, 0); const texture = new T.CanvasTexture(canvas); texture.wrapS = texture.wrapT = T.RepeatWrapping; texture.repeat.set(3, 3); return texture;
  }
  function mat(color, emissive = '#000000', intensity = 0, roughness = .72, metalness = .15) {
    grimeMap ||= makeGrimeMap();
    return new T.MeshStandardMaterial({ color, roughness, metalness, bumpMap: grimeMap, bumpScale: .045, emissive, emissiveIntensity: intensity });
  }
  function addBox(x, y, z, w, h, d, material, cast = true) { const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material); mesh.position.set(x, y, z); mesh.castShadow = cast; mesh.receiveShadow = true; scene.add(mesh); return mesh; }
  function addWindows(b) {
    const frameMat = mat('#343431', '#000000', 0, .88, .12), sillMat = mat('#666057', '#000000', 0, .8, .15);
    const lit = ['#b78654', '#53717a', '#8d674b', '#39484b'];
    const side = (count, span, axis, sign) => {
      for (let row = 1; row < b.h - .4; row += 2.45) {
        for (let i = 0; i < count; i++) {
          const pos = -span / 2 + (i + .5) * span / count;
          const on = (i * 13 + Math.floor(row * 3) + Math.round(b.x * 2 + b.z)) % 7 === 0;
          const glassMat = new T.MeshStandardMaterial({ color: on ? lit[Math.abs(i + Math.round(b.z)) % lit.length] : '#12191c', emissive: on ? lit[Math.abs(i + Math.round(b.z)) % lit.length] : '#000000', emissiveIntensity: on ? .22 : 0, roughness: .22, metalness: .68 });
          const win = new T.Mesh(new T.BoxGeometry(axis === 'z' ? .78 : .045, 1.05, axis === 'z' ? .045 : .78), glassMat);
          win.position.set(axis === 'z' ? b.x + pos : b.x + sign * (b.w / 2 + .026), row, axis === 'z' ? b.z + sign * (b.d / 2 + .026) : b.z + pos); scene.add(win);
          const sill = new T.Mesh(new T.BoxGeometry(axis === 'z' ? .95 : .11, .09, axis === 'z' ? .1 : .95), sillMat);
          sill.position.set(win.position.x, row - .58, win.position.z); scene.add(sill);
          if (axis === 'z') { const jamb = new T.Mesh(new T.BoxGeometry(.08, 1.2, .1), frameMat); jamb.position.set(win.position.x - .44, row, win.position.z); scene.add(jamb); }
        }
      }
      for (let y = 2.3; y < b.h; y += 2.45) { const band = new T.Mesh(new T.BoxGeometry(axis === 'z' ? span : .11, .11, axis === 'z' ? .11 : span), sillMat); band.position.set(axis === 'z' ? b.x : b.x + sign * (b.w / 2 + .03), y, axis === 'z' ? b.z + sign * (b.d / 2 + .03) : b.z); scene.add(band); }
    };
    side(Math.max(2, Math.floor(b.w / 1.25)), b.w - .6, 'z', -1); side(Math.max(2, Math.floor(b.w / 1.25)), b.w - .6, 'z', 1);
    side(Math.max(2, Math.floor(b.d / 1.25)), b.d - .6, 'x', -1); side(Math.max(2, Math.floor(b.d / 1.25)), b.d - .6, 'x', 1);
    // Roof parapet and mechanical clutter break the toy-block silhouette.
    addBox(b.x, b.h + .28, b.z, b.w + .18, .5, b.d + .18, frameMat, true);
    for (let i = 0; i < 2; i++) { const unit = addBox(b.x - b.w * .2 + i * b.w * .38, b.h + .75, b.z, .8, .85, .75, mat('#343a3b', '#000000', 0, .86, .35)); unit.castShadow = true; }
    if (b.h > 12) { const antenna = new T.Mesh(new T.CylinderGeometry(.04, .07, 2.4, 8), frameMat); antenna.position.set(b.x + b.w * .28, b.h + 1.6, b.z + b.d * .2); scene.add(antenna); }
  }
  function makeCity() {
    const ground = addBox(0, -.35, 0, world.w, .5, world.d, mat('#252b30', '#000000', 0, .32, .48), false);
    ground.receiveShadow = true;
    addBox(0, -.06, 0, 10, .08, world.d, mat('#181d22', '#090d12', .08, .25, .58), false);
    addBox(0, -.04, 0, world.w, .06, 9, mat('#181d22', '#090d12', .08, .25, .58), false);
    // Rain-dark asphalt and shallow puddles catch the sun and skyline highlights.
    for (let i = 0; i < 26; i++) { const x = -32 + (i * 17 % 64), z = -23 + (i * 13 % 46); const puddle = new T.Mesh(new T.CircleGeometry(.35 + (i % 4) * .16, 12), mat('#78a4ad', '#17343a', .15, .08, .82)); puddle.rotation.x = -Math.PI / 2; puddle.scale.y = .45; puddle.position.set(x, -.075, z); scene.add(puddle); }
    addBox(0, -.01, 0, world.w, .025, .025, mat('#d6ff65', '#d6ff65', .8), false);
    addBox(0, -.01, 0, .025, .025, world.d, mat('#74e7df', '#74e7df', .8), false);
    blocks.forEach(b => { addBox(b.x, b.h / 2, b.z, b.w, b.h, b.d, mat(b.c)); addWindows(b); });
    // Dense perimeter skyline: a low-poly Manhattan wall that gives the district scale.
    skyline.forEach((b, i) => { const colors = ['#454543', '#50504d', '#3c4142', '#59544b']; b.c = colors[i % colors.length]; addBox(b.x, b.h / 2, b.z, b.w, b.h, b.d, mat(b.c, '#000000', 0, .9, .08)); addWindows(b); if (i % 3 === 0) addBox(b.x, b.h + 1.3, b.z, .08, 2.6, .08, mat('#51504a', '#000000', 0, .85, .1), false); });
    const water = addBox(-25, .015, 15, 10, .03, 11, mat('#12384a', '#74e7df', .15), false); water.material.transparent = true; water.material.opacity = .82;
    const bridge = addBox(-25, .1, 15, 10, .12, 1.5, mat('#2e5d62'), false); bridge.rotation.y = .08;
    const towerMat = mat('#d6ff65', '#d6ff65', 1.3); addBox(tower.x, tower.h / 2, tower.z, tower.w, tower.h, tower.d, towerMat);
    for (let y = 3; y < tower.h; y += 2.3) addBox(tower.x, y, tower.z - tower.d / 2 - .04, tower.w * .62, .12, .06, mat('#10241e', '#10241e', .2), false);
    const beacon = new T.PointLight('#d6ff65', 9, 30, 2); beacon.position.set(tower.x, tower.h + 3, tower.z); beacon.castShadow = true; scene.add(beacon);
    const towerRing = new T.Mesh(new T.TorusGeometry(5.2, .08, 8, 48), new T.MeshStandardMaterial({ color: '#d6ff65', emissive: '#d6ff65', emissiveIntensity: 3 })); towerRing.rotation.x = Math.PI / 2; towerRing.position.set(tower.x, .15, tower.z); scene.add(towerRing);
    // Sodium lamps, damaged holographic warnings, and sagging utility cables define the lower district.
    for (const [x, z] of [[-29, -5], [-8, 12], [18, -12], [28, 13], [-25, 25]]) {
      const pole = new T.Mesh(new T.CylinderGeometry(.07, .11, 7, 7), mat('#3d3731', '#ffad55', .08, .82, .18)); pole.position.set(x, 3.5, z); pole.castShadow = true; scene.add(pole);
      const arm = addBox(x + 1, 6.85, z, 2, .1, .12, mat('#55463a'), false); const bulb = new T.PointLight('#ffad55', 7, 13, 2); bulb.position.set(x + 1.7, 6.6, z); scene.add(bulb);
      const shade = new T.Mesh(new T.ConeGeometry(.13, .2, 8), new T.MeshBasicMaterial({ color: '#ffd19a' })); shade.position.copy(bulb.position); scene.add(shade);
    }
    const cableMat = new T.MeshStandardMaterial({ color: '#14191d', roughness: .92, metalness: .45 });
    for (let i = 0; i < 7; i++) { const points = [new T.Vector3(-35, 11 + i * .34, -18 + i * 5), new T.Vector3(-12, 8.5 + i * .34, -18 + i * 5), new T.Vector3(10, 9.2 + i * .34, -18 + i * 5), new T.Vector3(35, 11 + i * .34, -18 + i * 5)]; const curve = new T.CatmullRomCurve3(points); const cable = new T.Mesh(new T.TubeGeometry(curve, 32, .045, 5, false), cableMat); cable.castShadow = true; scene.add(cable); }
    for (const [x, z, color] of [[-12, -7, '#ff6b62'], [7, 12, '#65dce2'], [25, -8, '#ffb04f']]) { const sign = addBox(x, 4.2, z, 2.8, 1.8, .12, mat('#182126', color, .55, .42, .28), false); sign.rotation.y = -.22; for (let k = 0; k < 3; k++) { const stripe = addBox(x, 4.65 - k * .42, z - .08, 1.9 - k * .25, .045, .025, mat(color, color, 1.8, .35, .2), false); stripe.rotation.y = -.22; } }
    const search = new T.SpotLight('#a6dcff', 95, 90, .32, .65, 1.2); search.position.set(26, 34, -25); search.target.position.set(-18, 0, 15); search.castShadow = true; scene.add(search, search.target);
    witnesses.forEach(w => { const group = new T.Group(); group.position.set(w.x, 1.2, w.z); const orb = new T.Mesh(new T.IcosahedronGeometry(.55, 1), new T.MeshStandardMaterial({ color: w.color, emissive: w.color, emissiveIntensity: 2.5, metalness: .2, roughness: .25 })); group.add(orb); const ring = new T.Mesh(new T.TorusGeometry(1.25, .035, 8, 32), new T.MeshStandardMaterial({ color: w.color, emissive: w.color, emissiveIntensity: 2 })); ring.rotation.x = Math.PI / 2; group.add(ring); const light = new T.PointLight(w.color, 2.2, 8); group.add(light); w.group = group; w.orb = orb; w.ring = ring; scene.add(group); });
  }
  const playerGroup = new T.Group();
  function makePlayer() {
    const suit = mat('#d6ff65', '#d6ff65', .7), dark = mat('#15282f', '#74e7df', .2), skin = mat('#d99578');
    const torso = new T.Mesh(new T.CapsuleGeometry(.42, .75, 6, 12), suit); torso.position.y = 1.22; torso.scale.set(1.05, 1, .7); torso.castShadow = true; playerGroup.add(torso);
    const head = new T.Mesh(new T.SphereGeometry(.34, 16, 12), skin); head.position.y = 2.18; head.castShadow = true; playerGroup.add(head);
    const visor = new T.Mesh(new T.BoxGeometry(.42, .11, .12), new T.MeshStandardMaterial({ color: '#0a2028', emissive: '#74e7df', emissiveIntensity: 1.5, metalness: .6, roughness: .2 })); visor.position.set(0, 2.2, -.27); playerGroup.add(visor);
    const backpack = new T.Mesh(new T.BoxGeometry(.42, .55, .18), dark); backpack.position.set(0, 1.35, .34); backpack.castShadow = true; playerGroup.add(backpack);
    [-.48, .48].forEach(x => { const arm = new T.Mesh(new T.CapsuleGeometry(.12, .55, 4, 8), suit); arm.position.set(x, 1.32, 0); arm.rotation.z = x < 0 ? -.12 : .12; arm.castShadow = true; playerGroup.add(arm); });
    [-.19, .19].forEach(x => { const leg = new T.Mesh(new T.CapsuleGeometry(.14, .65, 4, 8), dark); leg.position.set(x, .53, 0); leg.castShadow = true; playerGroup.add(leg); });
    const halo = new T.Mesh(new T.TorusGeometry(.72, .035, 8, 32), new T.MeshStandardMaterial({ color: '#d6ff65', emissive: '#d6ff65', emissiveIntensity: 2 })); halo.rotation.x = Math.PI / 2; halo.position.y = .08; playerGroup.add(halo); scene.add(playerGroup);
  }
  function setupLights() { scene.add(new T.HemisphereLight('#8fb6d0', '#090d12', .85)); const moon = new T.DirectionalLight('#9abed4', 1.9); moon.position.set(-30, 34, 20); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); moon.shadow.camera.left = -45; moon.shadow.camera.right = 45; moon.shadow.camera.top = 40; moon.shadow.camera.bottom = -35; moon.shadow.bias = -.00025; moon.shadow.normalBias = .025; scene.add(moon); const cyan = new T.PointLight('#55c9ed', 3.5, 28, 2); cyan.position.set(-16, 8, -7); scene.add(cyan); }
  const rainCount = 900, rainPositions = new Float32Array(rainCount * 3), rainVel = []; for (let i = 0; i < rainCount; i++) { rainPositions[i * 3] = (Math.random() - .5) * world.w; rainPositions[i * 3 + 1] = Math.random() * 30; rainPositions[i * 3 + 2] = (Math.random() - .5) * world.d; rainVel.push(.05 + Math.random() * .12); }
  const rainGeo = new T.BufferGeometry(); rainGeo.setAttribute('position', new T.BufferAttribute(rainPositions, 3)); const rain = new T.Points(rainGeo, new T.PointsMaterial({ color: '#74e7df', size: .075, transparent: true, opacity: .6 })); scene.add(rain);
  function updateRain(dt) { if (reducedMotion) return; const a = rainGeo.attributes.position.array; for (let i = 0; i < rainCount; i++) { a[i * 3 + 1] -= rainVel[i] * dt * 45; if (a[i * 3 + 1] < 0) a[i * 3 + 1] = 28; } rainGeo.attributes.position.needsUpdate = true; }
  function updateFacts() { factsEl.replaceChildren(); Object.entries(facts).forEach(([key, value]) => { const row = document.createElement('div'); row.className = 'fact'; row.textContent = value ? `${key.toUpperCase()}: ${value}` : factText[key]; factsEl.append(row); }); }
  function say(text) { messageEl.textContent = text; }
  function playTone(freq, duration) { if (!audioEnabled || !audioCtx) return; const osc = audioCtx.createOscillator(), gain = audioCtx.createGain(); osc.frequency.value = freq; gain.gain.setValueAtTime(.0001, audioCtx.currentTime); gain.gain.exponentialRampToValueAtTime(.04, audioCtx.currentTime + .01); gain.gain.exponentialRampToValueAtTime(.0001, audioCtx.currentTime + duration); osc.connect(gain).connect(audioCtx.destination); osc.start(); osc.stop(audioCtx.currentTime + duration + .02); }
  function startAudio() { try { if (!audioCtx) audioCtx = new AudioContext(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch {} }
  function collision(x, z) { const gate = !facts.route ? [{ x: 17, z: -2, w: 1, d: 7 }] : []; return blocks.concat(skyline, gate).some(b => { const nx = Math.max(b.x - b.w / 2, Math.min(x, b.x + b.w / 2)), nz = Math.max(b.z - b.d / 2, Math.min(z, b.z + b.d / 2)); return (x - nx) ** 2 + (z - nz) ** 2 < (player.r + .12) ** 2; }); }
  function observe(w) { if (facts[w.kind]) return; const value = w.kind === 'color' ? (player.x < w.x ? 'red' : 'blue') : w.kind === 'route' ? (player.z > w.z ? 'below' : 'east') : w.kind === 'pace' ? (elapsed - player.lastMove > 1 ? 'slow' : 'unstoppable') : (player.lastMove === 0 ? 'shadowless' : 'trailing'); facts[w.kind] = value; updateFacts(); playTone(440, .1); say(`The city records your ${value} ${w.kind}. The district has changed.`); }
  function dailyComplete() { return (dailyMode === 'RED MEMORY' && facts.color === 'red') || (dailyMode === 'EASTERN ROUTE' && facts.route === 'east') || (dailyMode === 'UNSTOPPABLE PACE' && facts.pace === 'unstoppable') || (dailyMode === 'SHADOWLESS CITY' && facts.shadow === 'shadowless'); }
  function scoreList() { try { const v = JSON.parse(localStorage.getItem('city-forgot-your-name-leaderboard-v1') || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  function renderScores() { const list = scoreList().slice(0, 10); [startScores, endScores].forEach(el => { el.replaceChildren(); if (!list.length) { const e = document.createElement('div'); e.className = 'hint'; e.textContent = 'No memories recorded yet.'; el.append(e); } list.forEach((s, i) => { const r = document.createElement('div'); r.className = 'leader-row'; r.textContent = `${i + 1}. ${s.name} — ${s.score.toLocaleString()}`; el.append(r); }); }); }
  function finish(success) { won = true; const perfect = facts.color === 'red' && facts.route === 'east' && facts.pace === 'unstoppable'; const daily = dailyComplete(); currentScore = success ? Math.max(100, Math.round(6000 - elapsed * 55 + (perfect ? 1500 : 0) + (daily ? 600 : 0))) : 0; scoreLine.textContent = success ? `SCORE ${currentScore.toLocaleString()} · TIME ${Math.ceil(elapsed)}s${daily ? ' · DAILY COMPLETE' : ''}` : 'No score recorded'; playerName.value = ''; playerName.disabled = !success; saveScore.disabled = !success; scoreSaved = false; endTitle.textContent = success ? (daily ? 'The city recognized the lie.' : perfect ? 'The perfect lie.' : 'You are nobody now.') : 'The city remembers everything.'; endCopy.textContent = success ? `You reached the tower in ${Math.ceil(elapsed)} seconds. CITY PROFILE: ${Object.entries(facts).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(' · ')}.` : 'The loop closed before you reached the tower. Try a different profile next time.'; end.classList.remove('hidden'); end.style.display = 'grid'; end.setAttribute('aria-hidden', 'false'); if (success) requestAnimationFrame(() => playerName.focus()); playTone(success ? 660 : 140, .2); }
  function reset() { player.x = -27; player.z = 21; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; player.grounded = true; player.lastMove = 0; elapsed = 0; won = false; facts = { color: null, route: null, pace: null, shadow: null }; playerGroup.position.set(player.x, 0, player.z); updateFacts(); start.classList.add('hidden'); start.style.display = 'none'; start.setAttribute('aria-hidden', 'true'); end.classList.add('hidden'); end.style.display = 'none'; end.setAttribute('aria-hidden', 'true'); dailyEl.textContent = `DAILY // ${dailyMode}`; say(`Daily objective: ${dailyMode}. Find a cyan witness.`); startAudio(); started = true; }
  function move(dt) {
    const strafe = (keys.d || keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.a || keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const forward = (keys.w || keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.s || keys.KeyS || keys.ArrowDown ? 1 : 0);
    if (keys.Space && player.grounded) { player.vy = 7.2; player.grounded = false; playTone(260, .07); }
    player.vy -= 18 * dt; player.y = Math.max(0, player.y + player.vy * dt); if (player.y === 0) { player.vy = 0; player.grounded = true; }
    if (strafe || forward) {
      player.lastMove = elapsed; const n = Math.hypot(strafe, forward), sx = strafe / n, fz = forward / n;
      const dx = Math.sin(cameraYaw) * fz + Math.cos(cameraYaw) * sx, dz = -Math.cos(cameraYaw) * fz + Math.sin(cameraYaw) * sx;
      const sprint = keys.ShiftLeft || keys.ShiftRight; const speed = (facts.pace === 'slow' ? 2.8 : facts.pace === 'unstoppable' ? 6.2 : 4.5) * (sprint ? 1.7 : 1);
      const accel = player.grounded ? 26 : 12, targetX = dx * speed, targetZ = dz * speed;
      player.vx += (targetX - player.vx) * Math.min(1, accel * dt); player.vz += (targetZ - player.vz) * Math.min(1, accel * dt);
      player.step += dt * Math.hypot(player.vx, player.vz); playerGroup.rotation.y = Math.atan2(dx, dz);
    } else {
      const drag = Math.exp(-(player.grounded ? 13 : 1.5) * dt); player.vx *= drag; player.vz *= drag;
    }
    const nx = player.x + player.vx * dt, nz = player.z + player.vz * dt;
    // Resolve axes separately so the player slides along solid walls instead of sticking on corners.
    if (Math.abs(nx) < 34 && !collision(nx, player.z)) player.x = nx; else player.vx = 0;
    if (Math.abs(nz) < 26 && !collision(player.x, nz)) player.z = nz; else player.vz = 0;
    playerGroup.position.set(player.x, player.y + (!reducedMotion && (strafe || forward) && player.grounded ? Math.sin(player.step * 8) * .045 : 0), player.z);
  }
  function frameUpdate(dt) { if (!started || won) return; elapsed += dt; move(dt); updateRain(dt); witnesses.forEach(w => { if (Math.hypot(player.x - w.x, player.z - w.z) < 2.7) observe(w); w.group.rotation.y += dt * (reducedMotion ? .4 : 1.6); w.group.position.y = 1.2 + (reducedMotion ? 0 : Math.sin(elapsed * 2 + w.phase) * .18); }); const unlocked = Object.values(facts).filter(Boolean).length >= 3; if (Math.hypot(player.x - tower.x, player.z - tower.z) < 4) { if (unlocked) finish(true); else say('The tower is sealed. Teach the city three memories.'); } if (elapsed >= 60) finish(false); clockEl.textContent = Math.max(0, 60 - elapsed).toFixed(1); }
  function render() { const target = new T.Vector3(player.x, 1.35 + player.y * .35, player.z); const horizontal = cameraDistance * Math.cos(cameraPitch), vertical = cameraDistance * Math.sin(cameraPitch); const desired = new T.Vector3(player.x - Math.sin(cameraYaw) * horizontal, 1.6 + vertical, player.z + Math.cos(cameraYaw) * horizontal); camera.position.lerp(desired, .12); camera.lookAt(target); renderer.render(scene, camera); }
  function animate() { requestAnimationFrame(animate); const dt = Math.min(.04, clock.getDelta()); frameUpdate(dt); render(); }

  document.getElementById('startBtn').addEventListener('click', reset); document.getElementById('againBtn').addEventListener('click', reset);
  saveScore.onclick = () => { if (!currentScore || scoreSaved) return; const name = playerName.value.trim().replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 16).toUpperCase(); if (!name) { saveStatus.textContent = 'Enter a name first.'; return; } const scores = scoreList(); scores.push({ name, score: currentScore }); scores.sort((a, b) => b.score - a.score); try { localStorage.setItem('city-forgot-your-name-leaderboard-v1', JSON.stringify(scores.slice(0, 10))); scoreSaved = true; saveScore.disabled = true; saveStatus.textContent = 'Score saved on this device.'; renderScores(); } catch { saveStatus.textContent = 'Storage is unavailable in this browser.'; } };
  shareBtn.onclick = () => { const text = `I escaped The City That Forgot Your Name with a score of ${currentScore.toLocaleString()}.`; if (navigator.share) navigator.share({ title: 'The City That Forgot Your Name', text }).catch(() => {}); else navigator.clipboard?.writeText(text); };
  audioToggle.onclick = () => { audioEnabled = !audioEnabled; audioToggle.textContent = audioEnabled ? 'AUDIO ON' : 'AUDIO OFF'; if (audioEnabled) startAudio(); };
  motionToggle.onclick = () => { reducedMotion = !reducedMotion; document.body.classList.toggle('reduce-motion', reducedMotion); motionToggle.textContent = reducedMotion ? 'MOTION REDUCED' : 'REDUCE MOTION'; };
  contrastToggle.onclick = () => { highContrast = !highContrast; document.body.classList.toggle('high-contrast', highContrast); contrastToggle.textContent = highContrast ? 'CONTRAST ON' : 'HIGH CONTRAST'; };
  function toggleControls(force) { const open = typeof force === 'boolean' ? force : controlsPanel.classList.contains('hidden'); controlsPanel.classList.toggle('hidden', !open); controlsPanel.setAttribute('aria-hidden', String(!open)); if (open) Object.keys(keys).forEach(k => keys[k] = false); }
  addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); toggleControls(); return; } if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault(); const key = e.key.toLowerCase(); keys[key] = true; keys[e.code] = true; if (key === 'r') reset(); });
  addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; keys[e.code] = false; }); addEventListener('blur', () => Object.keys(keys).forEach(k => keys[k] = false)); addEventListener('resize', resize);
  frame.addEventListener('contextmenu', e => e.preventDefault());
  frame.addEventListener('wheel', e => { e.preventDefault(); cameraDistance = Math.max(4.5, Math.min(18, cameraDistance + e.deltaY * .012)); }, { passive: false });
  frame.addEventListener('pointerdown', e => { if (e.button !== 0 || !started) return; const rect = renderer.domElement.getBoundingClientRect(); pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1; pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1; raycaster.setFromCamera(pointer, camera); const hit = raycaster.intersectObjects(witnesses.map(w => w.group), true)[0]; if (hit) { const witness = witnesses.find(w => w.group === hit.object || w.group.getObjectById(hit.object.id)); if (witness) observe(witness); } });
  frame.addEventListener('pointerdown', e => { if (e.button === 2) { e.preventDefault(); pointerLooking = true; frame.requestPointerLock?.(); } });
  addEventListener('pointerup', e => { if (e.button === 2 && document.pointerLockElement !== frame) pointerLooking = false; });
  addEventListener('pointerlockchange', () => { pointerLooking = document.pointerLockElement === frame; });
  addEventListener('mousemove', e => { if (!pointerLooking) return; cameraYaw += e.movementX * .0025; cameraPitch = Math.max(-.35, Math.min(1.1, cameraPitch - e.movementY * .0025)); });
  fullscreenToggle.onclick = async () => { try { if (!document.fullscreenElement) await frame.requestFullscreen(); else await document.exitFullscreen(); fullscreenToggle.textContent = document.fullscreenElement ? 'EXIT FULL SCREEN' : 'FULL SCREEN'; } catch { fullscreenToggle.textContent = 'FULL SCREEN UNAVAILABLE'; } };
  closeControls.onclick = () => toggleControls(false);
  document.querySelectorAll('[data-key]').forEach(btn => { const k = btn.dataset.key; btn.addEventListener('pointerdown', e => { e.preventDefault(); keys[k] = true; }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(type => btn.addEventListener(type, e => { e.preventDefault(); keys[k] = false; })); });
  makeCity(); makePlayer(); setupLights(); renderScores(); dailyEl.textContent = `DAILY // ${dailyMode}`; resize(); animate();
})();
