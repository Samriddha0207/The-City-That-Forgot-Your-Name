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
  scene.background = new T.Color('#8eb8d0');
  scene.fog = new T.FogExp2('#9bb9c4', 0.012);
  const camera = new T.PerspectiveCamera(58, 1, .1, 180);
  const raycaster = new T.Raycaster(), pointer = new T.Vector2();
  const clock = new T.Clock();
  const world = { w: 72, d: 56 };
  const player = { x: -27, z: 21, r: .45, lastMove: 0 };
  const keys = {};
  let cameraYaw = 0, cameraPitch = .42, pointerLooking = false;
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
  function mat(color, emissive = '#000000', intensity = 0, roughness = .72, metalness = .15) { return new T.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity: intensity }); }
  function addBox(x, y, z, w, h, d, material, cast = true) { const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material); mesh.position.set(x, y, z); mesh.castShadow = cast; mesh.receiveShadow = true; scene.add(mesh); return mesh; }
  function addWindows(b) {
    const glowColors = ['#ffcf70', '#74e7df', '#ff6b9d'];
    for (let y = 1.5; y < b.h - .5; y += 1.65) for (let x = b.x - b.w / 2 + 1.2; x < b.x + b.w / 2 - .5; x += 1.55) {
      const color = glowColors[Math.abs(Math.floor(x * 7 + y * 9 + b.z)) % glowColors.length];
      const win = new T.Mesh(new T.BoxGeometry(.42, .35, .045), new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.8, roughness: .3 }));
      win.position.set(x, y, b.z - b.d / 2 - .025); scene.add(win);
    }
    for (let y = 2; y < b.h - .5; y += 2.1) {
      const antenna = new T.Mesh(new T.CylinderGeometry(.035, .06, 1.8, 5), mat('#31545a', '#74e7df', .3)); antenna.position.set(b.x + b.w * .25, b.h + .9, b.z); scene.add(antenna);
    }
  }
  function makeCity() {
    const ground = addBox(0, -.35, 0, world.w, .5, world.d, mat('#536a70', '#000000', 0, .28, .42), false);
    ground.receiveShadow = true;
    addBox(0, -.06, 0, 10, .08, world.d, mat('#102d33'), false);
    addBox(0, -.04, 0, world.w, .06, 9, mat('#102d33'), false);
    // Rain-dark asphalt and shallow puddles catch the sun and skyline highlights.
    for (let i = 0; i < 26; i++) { const x = -32 + (i * 17 % 64), z = -23 + (i * 13 % 46); const puddle = new T.Mesh(new T.CircleGeometry(.35 + (i % 4) * .16, 12), mat('#78a4ad', '#17343a', .15, .08, .82)); puddle.rotation.x = -Math.PI / 2; puddle.scale.y = .45; puddle.position.set(x, -.075, z); scene.add(puddle); }
    addBox(0, -.01, 0, world.w, .025, .025, mat('#d6ff65', '#d6ff65', .8), false);
    addBox(0, -.01, 0, .025, .025, world.d, mat('#74e7df', '#74e7df', .8), false);
    blocks.forEach(b => { addBox(b.x, b.h / 2, b.z, b.w, b.h, b.d, mat(b.c)); addWindows(b); });
    // Dense perimeter skyline: a low-poly Manhattan wall that gives the district scale.
    const skyline = [
      [-31, -23, 5, 7, 21], [-22, -24, 5, 6, 15], [-12, -25, 4, 6, 25], [-2, -25, 6, 5, 18],
      [9, -25, 5, 7, 28], [19, -25, 5, 6, 17], [30, -24, 4, 7, 23],
      [-32, -12, 5, 6, 16], [-32, -2, 5, 7, 27], [-32, 10, 5, 6, 19], [-32, 21, 5, 7, 24],
      [32, -13, 5, 6, 20], [32, -1, 5, 7, 30], [32, 11, 5, 6, 18], [32, 22, 5, 7, 26],
      [-30, 27, 5, 7, 19], [-18, 27, 5, 6, 25], [-5, 27, 5, 7, 16], [8, 27, 5, 6, 23], [21, 27, 5, 7, 20]
    ];
    skyline.forEach(([x, z, w, d, h], i) => { const colors = ['#193640', '#223b4d', '#2e3e55', '#26394a']; const b = { x, z, w, d, h, c: colors[i % colors.length] }; addBox(x, h / 2, z, w, h, d, mat(b.c)); addWindows(b); if (i % 3 === 0) addBox(x, h + 1.3, z, .08, 2.6, .08, mat('#d6ff65', '#d6ff65', 1.5), false); });
    const water = addBox(-25, .015, 15, 10, .03, 11, mat('#12384a', '#74e7df', .15), false); water.material.transparent = true; water.material.opacity = .82;
    const bridge = addBox(-25, .1, 15, 10, .12, 1.5, mat('#2e5d62'), false); bridge.rotation.y = .08;
    const towerMat = mat('#d6ff65', '#d6ff65', 1.3); addBox(tower.x, tower.h / 2, tower.z, tower.w, tower.h, tower.d, towerMat);
    for (let y = 3; y < tower.h; y += 2.3) addBox(tower.x, y, tower.z - tower.d / 2 - .04, tower.w * .62, .12, .06, mat('#10241e', '#10241e', .2), false);
    const beacon = new T.PointLight('#d6ff65', 9, 30, 2); beacon.position.set(tower.x, tower.h + 3, tower.z); beacon.castShadow = true; scene.add(beacon);
    const towerRing = new T.Mesh(new T.TorusGeometry(5.2, .08, 8, 48), new T.MeshStandardMaterial({ color: '#d6ff65', emissive: '#d6ff65', emissiveIntensity: 3 })); towerRing.rotation.x = Math.PI / 2; towerRing.position.set(tower.x, .15, tower.z); scene.add(towerRing);
    const sun = new T.Mesh(new T.SphereGeometry(4.5, 24, 16), new T.MeshBasicMaterial({ color: '#ffd477' })); sun.position.set(-38, 30, -42); scene.add(sun);
    const sunGlow = new T.PointLight('#ffd477', 5, 80, 2); sunGlow.position.copy(sun.position); scene.add(sunGlow);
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
  function setupLights() { scene.add(new T.HemisphereLight('#e5f5ff', '#34484a', 2.1)); const sun = new T.DirectionalLight('#fff0cf', 3.8); sun.position.set(-38, 42, -42); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -45; sun.shadow.camera.right = 45; sun.shadow.camera.top = 40; sun.shadow.camera.bottom = -35; sun.shadow.bias = -.00025; sun.shadow.normalBias = .025; scene.add(sun); const pink = new T.PointLight('#ff6b9d', 3, 20, 2); pink.position.set(-16, 5, -7); scene.add(pink); }
  const rainCount = 900, rainPositions = new Float32Array(rainCount * 3), rainVel = []; for (let i = 0; i < rainCount; i++) { rainPositions[i * 3] = (Math.random() - .5) * world.w; rainPositions[i * 3 + 1] = Math.random() * 30; rainPositions[i * 3 + 2] = (Math.random() - .5) * world.d; rainVel.push(.05 + Math.random() * .12); }
  const rainGeo = new T.BufferGeometry(); rainGeo.setAttribute('position', new T.BufferAttribute(rainPositions, 3)); const rain = new T.Points(rainGeo, new T.PointsMaterial({ color: '#74e7df', size: .075, transparent: true, opacity: .6 })); scene.add(rain);
  function updateRain(dt) { if (reducedMotion) return; const a = rainGeo.attributes.position.array; for (let i = 0; i < rainCount; i++) { a[i * 3 + 1] -= rainVel[i] * dt * 45; if (a[i * 3 + 1] < 0) a[i * 3 + 1] = 28; } rainGeo.attributes.position.needsUpdate = true; }
  function updateFacts() { factsEl.replaceChildren(); Object.entries(facts).forEach(([key, value]) => { const row = document.createElement('div'); row.className = 'fact'; row.textContent = value ? `${key.toUpperCase()}: ${value}` : factText[key]; factsEl.append(row); }); }
  function say(text) { messageEl.textContent = text; }
  function playTone(freq, duration) { if (!audioEnabled || !audioCtx) return; const osc = audioCtx.createOscillator(), gain = audioCtx.createGain(); osc.frequency.value = freq; gain.gain.setValueAtTime(.0001, audioCtx.currentTime); gain.gain.exponentialRampToValueAtTime(.04, audioCtx.currentTime + .01); gain.gain.exponentialRampToValueAtTime(.0001, audioCtx.currentTime + duration); osc.connect(gain).connect(audioCtx.destination); osc.start(); osc.stop(audioCtx.currentTime + duration + .02); }
  function startAudio() { try { if (!audioCtx) audioCtx = new AudioContext(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch {} }
  function collision(x, z) { const gate = !facts.route ? { x: 17, z: -2, w: 1, d: 7 } : null; return blocks.concat(gate ? [gate] : []).some(b => { const nx = Math.max(b.x - b.w / 2, Math.min(x, b.x + b.w / 2)), nz = Math.max(b.z - b.d / 2, Math.min(z, b.z + b.d / 2)); return (x - nx) ** 2 + (z - nz) ** 2 < .8 ** 2; }); }
  function observe(w) { if (facts[w.kind]) return; const value = w.kind === 'color' ? (player.x < w.x ? 'red' : 'blue') : w.kind === 'route' ? (player.z > w.z ? 'below' : 'east') : w.kind === 'pace' ? (elapsed - player.lastMove > 1 ? 'slow' : 'unstoppable') : (player.lastMove === 0 ? 'shadowless' : 'trailing'); facts[w.kind] = value; updateFacts(); playTone(440, .1); say(`The city records your ${value} ${w.kind}. The district has changed.`); }
  function dailyComplete() { return (dailyMode === 'RED MEMORY' && facts.color === 'red') || (dailyMode === 'EASTERN ROUTE' && facts.route === 'east') || (dailyMode === 'UNSTOPPABLE PACE' && facts.pace === 'unstoppable') || (dailyMode === 'SHADOWLESS CITY' && facts.shadow === 'shadowless'); }
  function scoreList() { try { const v = JSON.parse(localStorage.getItem('city-forgot-your-name-leaderboard-v1') || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  function renderScores() { const list = scoreList().slice(0, 10); [startScores, endScores].forEach(el => { el.replaceChildren(); if (!list.length) { const e = document.createElement('div'); e.className = 'hint'; e.textContent = 'No memories recorded yet.'; el.append(e); } list.forEach((s, i) => { const r = document.createElement('div'); r.className = 'leader-row'; r.textContent = `${i + 1}. ${s.name} — ${s.score.toLocaleString()}`; el.append(r); }); }); }
  function finish(success) { won = true; const perfect = facts.color === 'red' && facts.route === 'east' && facts.pace === 'unstoppable'; const daily = dailyComplete(); currentScore = success ? Math.max(100, Math.round(6000 - elapsed * 55 + (perfect ? 1500 : 0) + (daily ? 600 : 0))) : 0; scoreLine.textContent = success ? `SCORE ${currentScore.toLocaleString()} · TIME ${Math.ceil(elapsed)}s${daily ? ' · DAILY COMPLETE' : ''}` : 'No score recorded'; playerName.value = ''; playerName.disabled = !success; saveScore.disabled = !success; scoreSaved = false; endTitle.textContent = success ? (daily ? 'The city recognized the lie.' : perfect ? 'The perfect lie.' : 'You are nobody now.') : 'The city remembers everything.'; endCopy.textContent = success ? `You reached the tower in ${Math.ceil(elapsed)} seconds. CITY PROFILE: ${Object.entries(facts).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(' · ')}.` : 'The loop closed before you reached the tower. Try a different profile next time.'; end.classList.remove('hidden'); end.style.display = 'grid'; end.setAttribute('aria-hidden', 'false'); if (success) requestAnimationFrame(() => playerName.focus()); playTone(success ? 660 : 140, .2); }
  function reset() { player.x = -27; player.z = 21; player.lastMove = 0; elapsed = 0; won = false; facts = { color: null, route: null, pace: null, shadow: null }; playerGroup.position.set(player.x, 0, player.z); updateFacts(); start.classList.add('hidden'); start.style.display = 'none'; start.setAttribute('aria-hidden', 'true'); end.classList.add('hidden'); end.style.display = 'none'; end.setAttribute('aria-hidden', 'true'); dailyEl.textContent = `DAILY // ${dailyMode}`; say(`Daily objective: ${dailyMode}. Find a cyan witness.`); startAudio(); started = true; }
  function move(dt) { const strafe = (keys.d || keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.a || keys.KeyA || keys.ArrowLeft ? 1 : 0); const forward = (keys.w || keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.s || keys.KeyS || keys.ArrowDown ? 1 : 0); if (!strafe && !forward) return; player.lastMove = elapsed; const n = Math.hypot(strafe, forward); const sx = strafe / n, fz = forward / n; const fx = Math.sin(cameraYaw) * fz, fzWorld = -Math.cos(cameraYaw) * fz; const rx = Math.cos(cameraYaw) * sx, rz = Math.sin(cameraYaw) * sx; const dx = fx + rx, dz = fzWorld + rz; const speed = facts.pace === 'slow' ? 2.8 : facts.pace === 'unstoppable' ? 6.2 : 4.5; const nx = player.x + dx * speed * dt, nz = player.z + dz * speed * dt; if (Math.abs(nx) < 34 && Math.abs(nz) < 26 && !collision(nx, nz)) { player.x = nx; player.z = nz; playerGroup.position.set(nx, 0, nz); playerGroup.rotation.y = Math.atan2(dx, dz); } }
  function frameUpdate(dt) { if (!started || won) return; elapsed += dt; move(dt); updateRain(dt); witnesses.forEach(w => { if (Math.hypot(player.x - w.x, player.z - w.z) < 2.7) observe(w); w.group.rotation.y += dt * (reducedMotion ? .4 : 1.6); w.group.position.y = 1.2 + (reducedMotion ? 0 : Math.sin(elapsed * 2 + w.phase) * .18); }); const unlocked = Object.values(facts).filter(Boolean).length >= 3; if (Math.hypot(player.x - tower.x, player.z - tower.z) < 4) { if (unlocked) finish(true); else say('The tower is sealed. Teach the city three memories.'); } if (elapsed >= 60) finish(false); clockEl.textContent = Math.max(0, 60 - elapsed).toFixed(1); }
  function render() { const target = new T.Vector3(player.x, 1.35, player.z); const desired = new T.Vector3(player.x - Math.sin(cameraYaw) * 10.5, 7.5 + cameraPitch * 3, player.z + Math.cos(cameraYaw) * 10.5); camera.position.lerp(desired, .08); camera.lookAt(target); renderer.render(scene, camera); }
  function animate() { requestAnimationFrame(animate); const dt = Math.min(.04, clock.getDelta()); frameUpdate(dt); render(); }

  document.getElementById('startBtn').addEventListener('click', reset); document.getElementById('againBtn').addEventListener('click', reset);
  saveScore.onclick = () => { if (!currentScore || scoreSaved) return; const name = playerName.value.trim().replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 16).toUpperCase(); if (!name) { saveStatus.textContent = 'Enter a name first.'; return; } const scores = scoreList(); scores.push({ name, score: currentScore }); scores.sort((a, b) => b.score - a.score); try { localStorage.setItem('city-forgot-your-name-leaderboard-v1', JSON.stringify(scores.slice(0, 10))); scoreSaved = true; saveScore.disabled = true; saveStatus.textContent = 'Score saved on this device.'; renderScores(); } catch { saveStatus.textContent = 'Storage is unavailable in this browser.'; } };
  shareBtn.onclick = () => { const text = `I escaped The City That Forgot Your Name with a score of ${currentScore.toLocaleString()}.`; if (navigator.share) navigator.share({ title: 'The City That Forgot Your Name', text }).catch(() => {}); else navigator.clipboard?.writeText(text); };
  audioToggle.onclick = () => { audioEnabled = !audioEnabled; audioToggle.textContent = audioEnabled ? 'AUDIO ON' : 'AUDIO OFF'; if (audioEnabled) startAudio(); };
  motionToggle.onclick = () => { reducedMotion = !reducedMotion; document.body.classList.toggle('reduce-motion', reducedMotion); motionToggle.textContent = reducedMotion ? 'MOTION REDUCED' : 'REDUCE MOTION'; };
  contrastToggle.onclick = () => { highContrast = !highContrast; document.body.classList.toggle('high-contrast', highContrast); contrastToggle.textContent = highContrast ? 'CONTRAST ON' : 'HIGH CONTRAST'; };
  addEventListener('keydown', e => { if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault(); const key = e.key.toLowerCase(); keys[key] = true; keys[e.code] = true; if (key === 'r') reset(); });
  addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; keys[e.code] = false; }); addEventListener('blur', () => Object.keys(keys).forEach(k => keys[k] = false)); addEventListener('resize', resize);
  frame.addEventListener('contextmenu', e => e.preventDefault());
  frame.addEventListener('pointerdown', e => { if (e.button !== 0 || !started) return; const rect = renderer.domElement.getBoundingClientRect(); pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1; pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1; raycaster.setFromCamera(pointer, camera); const hit = raycaster.intersectObjects(witnesses.map(w => w.group), true)[0]; if (hit) { const witness = witnesses.find(w => w.group === hit.object || w.group.getObjectById(hit.object.id)); if (witness) observe(witness); } });
  frame.addEventListener('pointerdown', e => { if (e.button === 2) { e.preventDefault(); pointerLooking = true; frame.requestPointerLock?.(); } });
  addEventListener('pointerup', e => { if (e.button === 2 && document.pointerLockElement !== frame) pointerLooking = false; });
  addEventListener('pointerlockchange', () => { pointerLooking = document.pointerLockElement === frame; });
  addEventListener('mousemove', e => { if (!pointerLooking) return; cameraYaw += e.movementX * .0025; cameraPitch = Math.max(-.15, Math.min(.9, cameraPitch - e.movementY * .0015)); });
  fullscreenToggle.onclick = async () => { try { if (!document.fullscreenElement) await frame.requestFullscreen(); else await document.exitFullscreen(); fullscreenToggle.textContent = document.fullscreenElement ? 'EXIT FULL SCREEN' : 'FULL SCREEN'; } catch { fullscreenToggle.textContent = 'FULL SCREEN UNAVAILABLE'; } };
  document.querySelectorAll('[data-key]').forEach(btn => { const k = btn.dataset.key; btn.addEventListener('pointerdown', e => { e.preventDefault(); keys[k] = true; }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(type => btn.addEventListener(type, e => { e.preventDefault(); keys[k] = false; })); });
  makeCity(); makePlayer(); setupLights(); renderScores(); dailyEl.textContent = `DAILY // ${dailyMode}`; resize(); animate();
})();
