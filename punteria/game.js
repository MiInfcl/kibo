(() => {
  "use strict";

  const ROUND_SECONDS = 60;
  const BEST_KEY = "punteria_colectiva_best_v1";

  const DIFF_CONFIG = {
    easy: { radius: 44, maxTargets: 3, lifeMs: 3200, moveChance: 0.2 },
    normal: { radius: 34, maxTargets: 3, lifeMs: 2500, moveChance: 0.35 },
    hard: { radius: 25, maxTargets: 3, lifeMs: 2000, moveChance: 0.55 }
  };

  // DOM
  const canvas = document.getElementById("range-canvas");
  const ctx = canvas.getContext("2d");

  const turnCardEl = document.getElementById("turn-card");
  const turnLabelEl = document.getElementById("turn-label");
  const timerCardEl = document.getElementById("timer-card");
  const timerValueEl = document.getElementById("timer-value");
  const scoreValueEl = document.getElementById("score-value");
  const hitsValueEl = document.getElementById("hits-value");
  const accValueEl = document.getElementById("acc-value");
  const streakValueEl = document.getElementById("streak-value");
  const bestValueEl = document.getElementById("best-value");

  const overlayEl = document.getElementById("overlay");
  const overlayStart = document.getElementById("overlay-start");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayInter = document.getElementById("overlay-intermission");
  const overlayFinal = document.getElementById("overlay-final");

  const btnStartP1 = document.getElementById("btn-start-p1");
  const btnStartP2 = document.getElementById("btn-start-p2");
  const btnPlayAgain = document.getElementById("btn-play-again");
  const btnSound = document.getElementById("btn-sound");
  const iconSoundOn = document.getElementById("icon-sound-on");
  const iconSoundOff = document.getElementById("icon-sound-off");
  const btnPause = document.getElementById("btn-pause");
  const iconPause = document.getElementById("icon-pause");
  const iconPlay = document.getElementById("icon-play");
  const btnRestart = document.getElementById("btn-restart");
  const btnResume = document.getElementById("btn-resume");
  const btnResumeX = document.getElementById("btn-resume-x");
  const btnPauseRestart = document.getElementById("btn-pause-restart");
  const diffBtns = Array.from(document.querySelectorAll(".diff-btn"));

  // Intermisión y final DOM
  const p1TargetScoreEl = document.getElementById("p1-target-score");
  const p1InterHitsEl = document.getElementById("p1-inter-hits");
  const p1InterAccEl = document.getElementById("p1-inter-acc");
  const p1InterBullsEl = document.getElementById("p1-inter-bulls");
  const p1InterStreakEl = document.getElementById("p1-inter-streak");

  const winnerBadgeEl = document.getElementById("winner-badge");
  const winnerTitleEl = document.getElementById("winner-title");
  const finalCardP1 = document.getElementById("final-card-p1");
  const finalCardP2 = document.getElementById("final-card-p2");
  const finalP1Score = document.getElementById("final-p1-score");
  const finalP1Hits = document.getElementById("final-p1-hits");
  const finalP1Acc = document.getElementById("final-p1-acc");
  const finalP1Bulls = document.getElementById("final-p1-bulls");
  const finalP1Streak = document.getElementById("final-p1-streak");
  const finalP2Score = document.getElementById("final-p2-score");
  const finalP2Hits = document.getElementById("final-p2-hits");
  const finalP2Acc = document.getElementById("final-p2-acc");
  const finalP2Bulls = document.getElementById("final-p2-bulls");
  const finalP2Streak = document.getElementById("final-p2-streak");

  // Estado
  let difficulty = "normal";
  let state = "idle"; // idle | playing | paused | intermission | final
  let currentPlayer = 1;
  let timeLeftMs = ROUND_SECONDS * 1000;
  let lastSecondBeep = 6;
  let bestScore = loadBestScore();

  let canvasWidth = 800;
  let canvasHeight = 520;
  let dpr = 1;

  let targets = [];
  let ripples = [];
  let particles = [];
  let floatingTexts = [];
  let pointerPos = null;
  let lastPointerType = "mouse";
  let lastTime = 0;

  let stats = {
    1: createEmptyStats(),
    2: createEmptyStats()
  };

  bestValueEl.textContent = formatNumber(bestScore);

  function createEmptyStats() {
    return {
      score: 0,
      hits: 0,
      shots: 0,
      bulls: 0,
      streak: 0,
      maxStreak: 0
    };
  }

  function loadBestScore() {
    try {
      const val = Number(localStorage.getItem(BEST_KEY) || "0");
      return Number.isFinite(val) ? val : 0;
    } catch {
      return 0;
    }
  }

  function saveBestScore(val) {
    try {
      localStorage.setItem(BEST_KEY, String(val));
    } catch {
      // Ignorar si no hay almacenamiento
    }
  }

  function formatNumber(n) {
    return n.toLocaleString("es-ES");
  }

  function formatTime(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  }

  function getAccuracy(s) {
    if (s.shots === 0) return 100;
    return Math.round((s.hits / s.shots) * 100);
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvasWidth = rect.width;
    canvasHeight = rect.height;
    canvas.width = Math.round(canvasWidth * dpr);
    canvas.height = Math.round(canvasHeight * dpr);

    // Mantener dianas dentro del área si la ventana cambió de tamaño
    for (const t of targets) {
      const margin = t.radius + 12;
      t.x = Math.max(margin, Math.min(canvasWidth - margin, t.x));
      t.y = Math.max(margin, Math.min(canvasHeight - margin, t.y));
    }
  }

  function spawnTarget() {
    const cfg = DIFF_CONFIG[difficulty] || DIFF_CONFIG.normal;
    // Escalar ligeramente el radio si es pantalla muy pequeña
    const minSide = Math.min(canvasWidth, canvasHeight);
    const scaleFactor = minSide < 420 ? 0.85 : 1;
    const isGolden = Math.random() < 0.14;
    const baseRadius = Math.round(cfg.radius * scaleFactor * (isGolden ? 0.82 : 1));
    const margin = baseRadius + 16;

    if (canvasWidth <= margin * 2 || canvasHeight <= margin * 2) return;

    let bestX = canvasWidth / 2;
    let bestY = canvasHeight / 2;

    // Intentar que no nazca encimada con otra diana activa
    for (let attempt = 0; attempt < 16; attempt++) {
      const cx = margin + Math.random() * (canvasWidth - margin * 2);
      const cy = margin + Math.random() * (canvasHeight - margin * 2);
      let overlaps = false;
      for (const existing of targets) {
        const dx = existing.x - cx;
        const dy = existing.y - cy;
        if (Math.hypot(dx, dy) < existing.radius + baseRadius + 14) {
          overlaps = true;
          break;
        }
      }
      bestX = cx;
      bestY = cy;
      if (!overlaps) break;
    }

    const willMove = Math.random() < cfg.moveChance;
    const angle = Math.random() * Math.PI * 2;
    const speed = willMove ? (45 + Math.random() * 55) * (isGolden ? 1.25 : 1) : 0;

    targets.push({
      x: bestX,
      y: bestY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: baseRadius,
      maxLife: isGolden ? cfg.lifeMs * 0.78 : cfg.lifeMs,
      life: isGolden ? cfg.lifeMs * 0.78 : cfg.lifeMs,
      spawnAnim: 0,
      golden: isGolden
    });
  }

  function ensureTargets() {
    const cfg = DIFF_CONFIG[difficulty] || DIFF_CONFIG.normal;
    while (targets.length < cfg.maxTargets) {
      spawnTarget();
    }
  }

  function startTurn(playerNum) {
    currentPlayer = playerNum;
    stats[playerNum] = createEmptyStats();
    timeLeftMs = ROUND_SECONDS * 1000;
    lastSecondBeep = 6;
    targets = [];
    ripples = [];
    particles = [];
    floatingTexts = [];

    resizeCanvas();
    ensureTargets();

    state = "playing";
    hideOverlays();
    updatePauseIcon();
    updateHud();
  }

  function resetDuel() {
    stats[1] = createEmptyStats();
    stats[2] = createEmptyStats();
    currentPlayer = 1;
    timeLeftMs = ROUND_SECONDS * 1000;
    targets = [];
    ripples = [];
    particles = [];
    floatingTexts = [];
    state = "idle";
    showOverlay("start");
    updatePauseIcon();
    updateHud();
  }

  function togglePause() {
    if (state === "playing") {
      state = "paused";
      showOverlay("pause");
      updatePauseIcon();
    } else if (state === "paused") {
      state = "playing";
      hideOverlays();
      updatePauseIcon();
    }
  }

  function finishTurn() {
    const s = stats[currentPlayer];
    if (s.score > bestScore) {
      bestScore = s.score;
      saveBestScore(bestScore);
    }

    if (currentPlayer === 1) {
      state = "intermission";
      window.aimSound.roundEnd();
      p1TargetScoreEl.textContent = formatNumber(s.score);
      p1InterHitsEl.textContent = String(s.hits);
      p1InterAccEl.textContent = `${getAccuracy(s)}%`;
      p1InterBullsEl.textContent = String(s.bulls);
      p1InterStreakEl.textContent = String(s.maxStreak);
      showOverlay("intermission");
    } else {
      state = "final";
      window.aimSound.fanfare();
      spawnWinnerConfetti();
      renderFinalResults();
      showOverlay("final");
    }

    updatePauseIcon();
    updateHud();
  }

  function renderFinalResults() {
    const s1 = stats[1];
    const s2 = stats[2];

    finalP1Score.textContent = formatNumber(s1.score);
    finalP1Hits.textContent = String(s1.hits);
    finalP1Acc.textContent = `${getAccuracy(s1)}%`;
    finalP1Bulls.textContent = String(s1.bulls);
    finalP1Streak.textContent = String(s1.maxStreak);

    finalP2Score.textContent = formatNumber(s2.score);
    finalP2Hits.textContent = String(s2.hits);
    finalP2Acc.textContent = `${getAccuracy(s2)}%`;
    finalP2Bulls.textContent = String(s2.bulls);
    finalP2Streak.textContent = String(s2.maxStreak);

    finalCardP1.classList.remove("winner");
    finalCardP2.classList.remove("winner");
    winnerBadgeEl.classList.remove("winner-p2");

    if (s1.score > s2.score) {
      winnerBadgeEl.textContent = "VICTORIA JUGADOR 1";
      winnerTitleEl.textContent = "¡Ganó el Jugador 1!";
      finalCardP1.classList.add("winner");
    } else if (s2.score > s1.score) {
      winnerBadgeEl.textContent = "VICTORIA JUGADOR 2";
      winnerBadgeEl.classList.add("winner-p2");
      winnerTitleEl.textContent = "¡Ganó el Jugador 2!";
      finalCardP2.classList.add("winner");
    } else {
      winnerBadgeEl.textContent = "EMPATE PERFECTO";
      winnerTitleEl.textContent = "¡Empate entre los dos!";
    }
  }

  function showOverlay(mode) {
    overlayEl.classList.remove("hidden");
    overlayStart.classList.toggle("hidden", mode !== "start");
    overlayPause.classList.toggle("hidden", mode !== "pause");
    overlayInter.classList.toggle("hidden", mode !== "intermission");
    overlayFinal.classList.toggle("hidden", mode !== "final");
  }

  function hideOverlays() {
    overlayEl.classList.add("hidden");
    overlayStart.classList.add("hidden");
    overlayPause.classList.add("hidden");
    overlayInter.classList.add("hidden");
    overlayFinal.classList.add("hidden");
  }

  function updatePauseIcon() {
    const isPaused = state === "paused";
    iconPause.classList.toggle("hidden", isPaused);
    iconPlay.classList.toggle("hidden", !isPaused);
  }

  function updateHud() {
    const s = stats[currentPlayer];
    turnLabelEl.textContent = `Jugador ${currentPlayer}`;
    turnCardEl.classList.toggle("p2", currentPlayer === 2);

    timerValueEl.textContent = formatTime(timeLeftMs);
    timerCardEl.classList.toggle("urgent", state === "playing" && timeLeftMs <= 10000);

    scoreValueEl.textContent = formatNumber(s.score);
    hitsValueEl.textContent = String(s.hits);
    accValueEl.textContent = `${getAccuracy(s)}%`;
    streakValueEl.textContent = String(s.streak);
    bestValueEl.textContent = formatNumber(bestScore);
  }

  // Manejo unificado de clic (mouse) y toque (pantalla táctil)
  function handleShot(clientX, clientY, pointerType) {
    if (state !== "playing") return;

    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const s = stats[currentPlayer];
    s.shots += 1;

    // Buscar la diana más cercana que contenga el punto (priorizando la más reciente si se tocan bordes)
    let hitIndex = -1;
    let hitDist = Infinity;
    for (let i = targets.length - 1; i >= 0; i--) {
      const t = targets[i];
      const dist = Math.hypot(x - t.x, y - t.y);
      // Tolerancia extra ligera en táctil (+4px) para compensar el tamaño del dedo sin perder precisión
      const touchForgiveness = pointerType === "touch" ? 4 : 0;
      if (dist <= t.radius + touchForgiveness) {
        hitIndex = i;
        hitDist = dist;
        break;
      }
    }

    if (hitIndex >= 0) {
      const target = targets[hitIndex];
      targets.splice(hitIndex, 1);

      const ratio = hitDist / target.radius;
      let ring = "outer";
      let basePoints = 30;
      let label = "+30";
      let color = "#38bdf8";

      if (ratio <= 0.34) {
        ring = "bull";
        basePoints = 100;
        label = "¡CENTRO!";
        color = "#f59e0b";
        s.bulls += 1;
      } else if (ratio <= 0.68) {
        ring = "mid";
        basePoints = 60;
        label = "+60";
        color = "#60a5fa";
      }

      if (target.golden) {
        basePoints *= 2;
        label = ring === "bull" ? "¡ORO CENTRO!" : "¡DIANA ORO!";
        color = "#fbbf24";
      }

      s.hits += 1;
      s.streak += 1;
      if (s.streak > s.maxStreak) {
        s.maxStreak = s.streak;
      }

      const streakBonus = Math.min(50, Math.max(0, (s.streak - 1) * 10));
      const totalEarned = basePoints + streakBonus;
      s.score += totalEarned;

      if (s.score > bestScore) {
        bestScore = s.score;
        saveBestScore(bestScore);
      }

      if (target.golden) {
        window.aimSound.goldenHit();
      } else {
        window.aimSound.hit(ring, s.streak);
      }

      ripples.push({ x, y, radius: 6, maxRadius: target.radius + 22, color, life: 1 });
      spawnHitParticles(target.x, target.y, target.golden ? "#fbbf24" : color, ring === "bull" ? 16 : 10);
      addFloatingText(x, y - 12, `${label} +${totalEarned}`, color, ring === "bull" || target.golden ? 1.15 : 0.96);

      ensureTargets();
    } else {
      s.streak = 0;
      window.aimSound.miss();
      ripples.push({ x, y, radius: 4, maxRadius: 22, color: "#ef4444", life: 1 });
      addFloatingText(x, y - 8, "FALLO", "#f87171", 0.85);
    }

    updateHud();
  }

  function spawnHitParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 170;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.random() * 4,
        color,
        life: 1.0
      });
    }
  }

  function spawnWinnerConfetti() {
    const colors = ["#38bdf8", "#f59e0b", "#22c55e", "#60a5fa", "#fbbf24", "#ffffff"];
    for (let i = 0; i < 65; i++) {
      particles.push({
        x: Math.random() * canvasWidth,
        y: canvasHeight * 0.35 + (Math.random() - 0.5) * 80,
        vx: (Math.random() - 0.5) * 260,
        vy: -140 - Math.random() * 180,
        size: 4 + Math.random() * 5,
        color: colors[i % colors.length],
        life: 1.5,
        gravity: 300
      });
    }
  }

  function addFloatingText(x, y, text, color, scale = 1) {
    floatingTexts.push({
      x: Math.max(60, Math.min(canvasWidth - 60, x)),
      y: Math.max(30, y),
      text,
      color,
      scale,
      life: 1.0
    });
  }

  function update(dtMs) {
    const dtSec = dtMs / 1000;

    // Partículas y textos incluso al finalizar
    ripples = ripples.filter((rp) => {
      rp.life -= dtSec * 3.2;
      rp.radius += (rp.maxRadius - rp.radius) * Math.min(1, dtSec * 12);
      return rp.life > 0;
    });

    particles = particles.filter((pt) => {
      pt.x += pt.vx * dtSec;
      pt.y += pt.vy * dtSec;
      if (pt.gravity) pt.vy += pt.gravity * dtSec;
      pt.life -= dtSec * 1.6;
      return pt.life > 0;
    });

    floatingTexts = floatingTexts.filter((ft) => {
      ft.y -= 42 * dtSec;
      ft.life -= dtSec * 1.25;
      return ft.life > 0;
    });

    if (state !== "playing") return;

    timeLeftMs -= dtMs;
    const secLeft = Math.ceil(timeLeftMs / 1000);
    if (secLeft <= 5 && secLeft >= 1 && secLeft < lastSecondBeep) {
      lastSecondBeep = secLeft;
      window.aimSound.tick();
    }

    if (timeLeftMs <= 0) {
      timeLeftMs = 0;
      finishTurn();
      return;
    }

    // Actualizar dianas
    let expiredAny = false;
    targets = targets.filter((t) => {
      t.spawnAnim = Math.min(1, t.spawnAnim + dtSec * 6.5);
      t.life -= dtMs;

      if (t.vx !== 0 || t.vy !== 0) {
        t.x += t.vx * dtSec;
        t.y += t.vy * dtSec;
        const margin = t.radius + 14;
        if (t.x < margin) { t.x = margin; t.vx = Math.abs(t.vx); }
        if (t.x > canvasWidth - margin) { t.x = canvasWidth - margin; t.vx = -Math.abs(t.vx); }
        if (t.y < margin) { t.y = margin; t.vy = Math.abs(t.vy); }
        if (t.y > canvasHeight - margin) { t.y = canvasHeight - margin; t.vy = -Math.abs(t.vy); }
      }

      if (t.life <= 0) {
        expiredAny = true;
        return false;
      }
      return true;
    });

    if (expiredAny) {
      ensureTargets();
    }

    updateHud();
  }

  function draw() {
    ctx.save();
    ctx.scale(dpr, dpr);

    // Fondo limpio con cuadrícula sutil de galería de tiro
    ctx.fillStyle = "#080e1a";
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    ctx.strokeStyle = "rgba(148, 184, 255, 0.05)";
    ctx.lineWidth = 1;
    const step = 48;
    for (let x = step; x < canvasWidth; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, canvasHeight);
      ctx.stroke();
    }
    for (let y = step; y < canvasHeight; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(canvasWidth, y + 0.5);
      ctx.stroke();
    }

    // Dibujar dianas
    for (const t of targets) {
      const pop = 0.35 + 0.65 * (1 - Math.pow(1 - t.spawnAnim, 3));
      const r = t.radius * pop;
      const lifeRatio = Math.max(0, t.life / t.maxLife);

      ctx.save();
      ctx.translate(t.x, t.y);

      // Aro de tiempo restante exterior
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lifeRatio);
      ctx.strokeStyle = t.golden ? "rgba(251, 191, 36, 0.85)" : "rgba(56, 189, 248, 0.65)";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Anillo exterior
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = t.golden ? "#d97706" : "#2563eb";
      ctx.fill();

      // Anillo blanco/claro separador
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.fillStyle = "#0f172a";
      ctx.fill();

      // Anillo medio
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
      ctx.fillStyle = t.golden ? "#fbbf24" : "#38bdf8";
      ctx.fill();

      // Separador centro
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = "#0f172a";
      ctx.fill();

      // Centro (Bullseye)
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = t.golden ? "#ffffff" : "#f59e0b";
      ctx.fill();

      ctx.restore();
    }

    // Ondas de impacto
    for (const rp of ripples) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, rp.life);
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Partículas
    for (const pt of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life));
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Textos flotantes
    for (const ft of floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, ft.life));
      ctx.font = `800 ${Math.round(18 * ft.scale)}px Segoe UI, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(8, 14, 26, 0.92)";
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // Mira sutil para mouse (se oculta en táctil)
    if (state === "playing" && pointerPos && lastPointerType === "mouse") {
      ctx.save();
      ctx.translate(pointerPos.x, pointerPos.y);
      ctx.strokeStyle = "rgba(241, 245, 249, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(50, timestamp - lastTime);
    lastTime = timestamp;

    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // Eventos de puntero unificados (Mouse + Táctil + Lápiz)
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    lastPointerType = e.pointerType || "mouse";
    const rect = canvas.getBoundingClientRect();
    pointerPos = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    handleShot(e.clientX, e.clientY, lastPointerType);
  });

  canvas.addEventListener("pointermove", (e) => {
    lastPointerType = e.pointerType || "mouse";
    if (lastPointerType === "mouse") {
      const rect = canvas.getBoundingClientRect();
      pointerPos = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }
  });

  canvas.addEventListener("pointerleave", () => {
    pointerPos = null;
  });

  // Botones UI y atajos
  diffBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      diffBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      difficulty = btn.dataset.diff || "normal";
    });
  });

  btnStartP1.addEventListener("click", () => startTurn(1));
  btnStartP2.addEventListener("click", () => startTurn(2));
  btnPlayAgain.addEventListener("click", resetDuel);
  btnRestart.addEventListener("click", resetDuel);
  btnPauseRestart.addEventListener("click", resetDuel);
  btnPause.addEventListener("click", togglePause);
  btnResume.addEventListener("click", togglePause);
  btnResumeX.addEventListener("click", togglePause);

  btnSound.addEventListener("click", () => {
    const muted = window.aimSound.toggleMute();
    iconSoundOn.classList.toggle("hidden", muted);
    iconSoundOff.classList.toggle("hidden", !muted);
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyP" || e.code === "Escape") {
      if (state === "playing" || state === "paused") {
        togglePause();
      }
    } else if (e.code === "KeyR" && !e.repeat) {
      if (state !== "idle") {
        resetDuel();
      }
    }
  });

  window.addEventListener("resize", resizeCanvas);

  // Inicialización
  resizeCanvas();
  showOverlay("start");
  updateHud();
  requestAnimationFrame(loop);
})();
