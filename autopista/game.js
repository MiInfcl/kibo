(() => {
  "use strict";

  const CANVAS_W = 440;
  const CANVAS_H = 680;
  const LANE_COUNT = 3;
  const ROAD_LEFT = 46;
  const ROAD_RIGHT = CANVAS_W - 46;
  const ROAD_W = ROAD_RIGHT - ROAD_LEFT;
  const LANE_W = ROAD_W / LANE_COUNT;
  const BEST_KEY = "autopista_3_pistas_best_v1";

  const PACE_CONFIG = {
    easy: { baseSpeed: 310, maxSpeed: 640, spawnBase: 1.08, accelRate: 4.2 },
    normal: { baseSpeed: 370, maxSpeed: 760, spawnBase: 0.88, accelRate: 5.5 },
    fast: { baseSpeed: 440, maxSpeed: 880, spawnBase: 0.72, accelRate: 6.8 }
  };

  const TRAFFIC_MODELS = [
    { name: "compact", w: 48, h: 82, colors: ["#f59e0b", "#ef4444", "#22c55e", "#e2e8f0"] },
    { name: "sedan", w: 52, h: 94, colors: ["#fb923c", "#a855f7", "#cbd5e1", "#eab308"] },
    { name: "van", w: 56, h: 112, colors: ["#f97316", "#64748b", "#94a3b8"] }
  ];

  // DOM
  const canvas = document.getElementById("road-canvas");
  const ctx = canvas.getContext("2d");

  const scoreValueEl = document.getElementById("score-value");
  const overtakeValueEl = document.getElementById("overtake-value");
  const speedValueEl = document.getElementById("speed-value");
  const distanceValueEl = document.getElementById("distance-value");
  const bestValueEl = document.getElementById("best-value");

  const overlayEl = document.getElementById("overlay");
  const overlayStart = document.getElementById("overlay-start");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayGameover = document.getElementById("overlay-gameover");

  const gameoverBadgeEl = document.getElementById("gameover-badge");
  const finalScoreEl = document.getElementById("final-score");
  const finalOvertakesEl = document.getElementById("final-overtakes");
  const finalDistanceEl = document.getElementById("final-distance");
  const finalSpeedEl = document.getElementById("final-speed");

  const btnStart = document.getElementById("btn-start");
  const btnPlayAgain = document.getElementById("btn-play-again");
  const btnPause = document.getElementById("btn-pause");
  const iconPause = document.getElementById("icon-pause");
  const iconPlay = document.getElementById("icon-play");
  const btnRestart = document.getElementById("btn-restart");
  const btnResume = document.getElementById("btn-resume");
  const btnResumeX = document.getElementById("btn-resume-x");
  const btnPauseRestart = document.getElementById("btn-pause-restart");
  const btnSound = document.getElementById("btn-sound");
  const iconSoundOn = document.getElementById("icon-sound-on");
  const iconSoundOff = document.getElementById("icon-sound-off");
  const paceBtns = Array.from(document.querySelectorAll(".pace-btn"));
  const lanePills = [
    document.getElementById("lane-pill-0"),
    document.getElementById("lane-pill-1"),
    document.getElementById("lane-pill-2")
  ];

  // Estado
  let selectedPace = "normal";
  let state = "idle"; // idle | playing | paused | gameover
  let bestScore = loadBestScore();

  let score = 0;
  let overtakes = 0;
  let distanceMeters = 0;
  let playerSpeed = 370; // px/s avance del jugador
  let maxKmh = 90;
  let roadScroll = 0;
  let spawnTimer = 0;
  let shakeTime = 0;
  let lastTime = 0;

  let player = {
    lane: 1, // 0: izquierda, 1: medio, 2: derecha
    x: laneCenterX(1),
    y: CANVAS_H - 132,
    w: 50,
    h: 92,
    tilt: 0
  };

  let traffic = [];
  let particles = [];
  let floatingTexts = [];
  let lastOpenLanes = [0, 1, 2];

  // Control táctil por deslizamiento (swipe)
  let activeSwipe = null;

  bestValueEl.textContent = formatNumber(bestScore);

  function laneCenterX(lane) {
    return ROAD_LEFT + LANE_W * lane + LANE_W / 2;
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
      // Ignorar si localStorage no está disponible
    }
  }

  function formatNumber(n) {
    return Math.floor(n).toLocaleString("es-ES");
  }

  function toKmh(speedPx) {
    return Math.round(speedPx * 0.25);
  }

  function updateLanePills() {
    lanePills.forEach((pill, idx) => {
      pill.classList.toggle("active", idx === player.lane);
    });
  }

  function changeLane(delta) {
    if (state !== "playing") return;
    const nextLane = Math.max(0, Math.min(LANE_COUNT - 1, player.lane + delta));
    if (nextLane !== player.lane) {
      player.lane = nextLane;
      player.tilt = delta * 0.22;
      window.roadSound.laneShift();
      updateLanePills();
    }
  }

  function startNewGame() {
    const cfg = PACE_CONFIG[selectedPace] || PACE_CONFIG.normal;
    score = 0;
    overtakes = 0;
    distanceMeters = 0;
    playerSpeed = cfg.baseSpeed;
    maxKmh = toKmh(playerSpeed);
    roadScroll = 0;
    spawnTimer = 0.35;
    shakeTime = 0;

    player = {
      lane: 1,
      x: laneCenterX(1),
      y: CANVAS_H - 132,
      w: 50,
      h: 92,
      tilt: 0
    };

    traffic = [];
    particles = [];
    floatingTexts = [];
    lastOpenLanes = [0, 1, 2];
    state = "playing";

    hideOverlays();
    updatePauseIcon();
    updateLanePills();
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

  function triggerCrash() {
    state = "gameover";
    shakeTime = 0.32;
    window.roadSound.crash();

    const finalPts = Math.floor(score);
    if (finalPts > bestScore) {
      bestScore = finalPts;
      saveBestScore(bestScore);
    }

    spawnCrashParticles(player.x, player.y - 18);

    finalScoreEl.textContent = formatNumber(finalPts);
    finalOvertakesEl.textContent = String(overtakes);
    finalDistanceEl.textContent = `${Math.floor(distanceMeters)} m`;
    finalSpeedEl.textContent = `${maxKmh} km/h`;
    gameoverBadgeEl.textContent = finalPts >= bestScore && finalPts > 0 ? "NUEVO RÉCORD" : "CHOQUE";

    showOverlay("gameover");
    updatePauseIcon();
    updateHud();
  }

  function showOverlay(mode) {
    overlayEl.classList.remove("hidden");
    overlayStart.classList.toggle("hidden", mode !== "start");
    overlayPause.classList.toggle("hidden", mode !== "pause");
    overlayGameover.classList.toggle("hidden", mode !== "gameover");
  }

  function hideOverlays() {
    overlayEl.classList.add("hidden");
    overlayStart.classList.add("hidden");
    overlayPause.classList.add("hidden");
    overlayGameover.classList.add("hidden");
  }

  function updatePauseIcon() {
    const isPaused = state === "paused";
    iconPause.classList.toggle("hidden", isPaused);
    iconPlay.classList.toggle("hidden", !isPaused);
  }

  function updateHud() {
    const kmh = toKmh(playerSpeed);
    if (kmh > maxKmh) maxKmh = kmh;

    scoreValueEl.textContent = formatNumber(score);
    overtakeValueEl.textContent = String(overtakes);
    speedValueEl.textContent = `${kmh} km/h`;
    distanceValueEl.textContent = `${Math.floor(distanceMeters)} m`;
    bestValueEl.textContent = formatNumber(bestScore);
  }

  // Generación segura de autos en 3 pistas:
  // 1) Nunca ocupa las 3 pistas a la vez.
  // 2) Mantiene un espacio vertical mínimo garantizado entre oleadas.
  // 3) Garantiza al menos una pista libre alcanzable desde la oleada anterior.
  function spawnTrafficWave() {
    const cfg = PACE_CONFIG[selectedPace] || PACE_CONFIG.normal;
    const desiredGap = 200 + Math.max(0, (playerSpeed - cfg.baseSpeed) * 0.25);

    // No generar nueva oleada hasta que exista espacio libre real entre defensas (>= desiredGap)
    let minTopEdge = Infinity;
    for (const car of traffic) {
      const topEdge = car.y - car.h / 2;
      if (topEdge < minTopEdge) minTopEdge = topEdge;
    }
    if (traffic.length > 0 && minTopEdge < desiredGap - 20) {
      return false;
    }

    const progress = Math.min(1, overtakes / 45);
    const twoCarsChance = 0.28 + progress * 0.42;
    const desiredCars = Math.random() < twoCarsChance ? 2 : 1;

    // Elegir una pista libre garantizada que sea alcanzable (distancia <= 1 pista de alguna pista libre previa)
    const reachableOpen = [0, 1, 2].filter((lane) =>
      lastOpenLanes.some((prev) => Math.abs(lane - prev) <= 1)
    );
    const guaranteedOpen =
      reachableOpen[Math.floor(Math.random() * reachableOpen.length)];

    const candidateCarLanes = [0, 1, 2].filter((l) => l !== guaranteedOpen);
    for (let i = candidateCarLanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidateCarLanes[i], candidateCarLanes[j]] = [candidateCarLanes[j], candidateCarLanes[i]];
    }

    const chosenLanes = candidateCarLanes.slice(0, desiredCars);
    const openLanes = [0, 1, 2].filter((l) => !chosenLanes.includes(l));
    lastOpenLanes = openLanes;

    const trafficSpeed = cfg.baseSpeed * 0.44;

    for (const lane of chosenLanes) {
      const model = TRAFFIC_MODELS[Math.floor(Math.random() * TRAFFIC_MODELS.length)];
      const color = model.colors[Math.floor(Math.random() * model.colors.length)];

      traffic.push({
        lane,
        x: laneCenterX(lane),
        y: -model.h / 2 - 20,
        w: model.w,
        h: model.h,
        color,
        model: model.name,
        forwardSpeed: trafficSpeed,
        passed: false
      });
    }

    return true;
  }

  function spawnCrashParticles(x, y) {
    const colors = ["#ef4444", "#f59e0b", "#38bdf8", "#f8fafc"];
    for (let i = 0; i < 32; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 210;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.random() * 5,
        color: colors[i % colors.length],
        life: 1.0
      });
    }
  }

  function addFloatingText(x, y, text, color) {
    floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 1.0
    });
  }

  function checkCollision(a, b) {
    // Caja ligeramente ajustada para que los roces visuales se sientan justos
    const padA = 6;
    const padB = 5;
    const ax1 = a.x - a.w / 2 + padA;
    const ax2 = a.x + a.w / 2 - padA;
    const ay1 = a.y - a.h / 2 + padA;
    const ay2 = a.y + a.h / 2 - padA;

    const bx1 = b.x - b.w / 2 + padB;
    const bx2 = b.x + b.w / 2 - padB;
    const by1 = b.y - b.h / 2 + padB;
    const by2 = b.y + b.h / 2 - padB;

    return ax1 < bx2 && ax2 > bx1 && ay1 < by2 && ay2 > by1;
  }

  function update(dtSec) {
    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dtSec);
    }

    particles = particles.filter((pt) => {
      pt.x += pt.vx * dtSec;
      pt.y += pt.vy * dtSec;
      pt.life -= dtSec * 1.6;
      return pt.life > 0;
    });

    floatingTexts = floatingTexts.filter((ft) => {
      ft.y -= 48 * dtSec;
      ft.life -= dtSec * 1.25;
      return ft.life > 0;
    });

    if (state !== "playing") return;

    const cfg = PACE_CONFIG[selectedPace] || PACE_CONFIG.normal;

    // El jugador acelera progresivamente con el tiempo
    playerSpeed = Math.min(cfg.maxSpeed, playerSpeed + cfg.accelRate * dtSec);

    // Desplazamiento de la carretera y distancia
    roadScroll = (roadScroll + playerSpeed * dtSec) % 88;
    const deltaMeters = (playerSpeed * dtSec) / 14;
    distanceMeters += deltaMeters;
    score += deltaMeters * 1.5;

    // Movimiento suave hacia el centro de la pista elegida
    const targetX = laneCenterX(player.lane);
    const dx = targetX - player.x;
    player.x += dx * Math.min(1, dtSec * 16);
    player.tilt += (0 - player.tilt) * Math.min(1, dtSec * 10);

    // Aparición de tráfico (controlada por separación real en pista)
    spawnTimer -= dtSec;
    if (spawnTimer <= 0) {
      const spawned = spawnTrafficWave();
      if (spawned) {
        const speedFactor = cfg.baseSpeed / playerSpeed;
        spawnTimer = Math.max(0.45, cfg.spawnBase * speedFactor * (0.9 + Math.random() * 0.25));
      } else {
        spawnTimer = 0.08;
      }
    }

    // Actualizar autos adelantables
    for (let i = traffic.length - 1; i >= 0; i--) {
      const car = traffic[i];
      // Velocidad relativa: tú avanzas más rápido que el auto de adelante
      const relativeSpeed = Math.max(95, playerSpeed - car.forwardSpeed);
      car.y += relativeSpeed * dtSec;

      // Adelantamiento completado cuando su parte trasera pasa por detrás de tu defensa
      if (!car.passed && car.y - car.h / 2 > player.y + player.h / 2 - 8) {
        car.passed = true;
        overtakes += 1;

        // Bono por adelantamiento cercano en pista vecina
        const nearLane = Math.abs(car.lane - player.lane) === 1;
        const pts = nearLane ? 120 : 80;
        score += pts;
        window.roadSound.overtake(nearLane);
        addFloatingText(player.x, player.y - 62, `+${pts}`, nearLane ? "#f59e0b" : "#38bdf8");
      }

      if (checkCollision(player, car)) {
        triggerCrash();
        return;
      }

      if (car.y - car.h / 2 > CANVAS_H + 40) {
        traffic.splice(i, 1);
      }
    }

    if (Math.floor(score) > bestScore) {
      bestScore = Math.floor(score);
      saveBestScore(bestScore);
    }

    updateHud();
  }

  function drawCar(x, y, w, h, bodyColor, isPlayer, tilt = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    // Sombra bajo el auto
    ctx.fillStyle = "rgba(2, 6, 23, 0.45)";
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 3, -h / 2 + 5, w, h, 11);
    ctx.fill();

    // Llantas
    ctx.fillStyle = "#090d16";
    const wheelW = 6;
    const wheelH = 16;
    ctx.fillRect(-w / 2 - 2, -h / 2 + 12, wheelW, wheelH);
    ctx.fillRect(w / 2 - 4, -h / 2 + 12, wheelW, wheelH);
    ctx.fillRect(-w / 2 - 2, h / 2 - 28, wheelW, wheelH);
    ctx.fillRect(w / 2 - 4, h / 2 - 28, wheelW, wheelH);

    // Carrocería principal
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 12);
    ctx.fill();

    // Franja o techo central
    ctx.fillStyle = isPlayer ? "#0ea5e9" : "rgba(15, 23, 42, 0.2)";
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 6, -h / 2 + 18, w - 12, h - 34, 7);
    ctx.fill();

    // Parabrisas delantero y trasero
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 8, -h / 2 + 20, w - 16, 18, 4);
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(-w / 2 + 9, h / 2 - 28, w - 18, 12, 3);
    ctx.fill();

    // Luces delanteras (apuntando hacia arriba, sentido de avance)
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 6, -h / 2 + 2, 10, 4, 2);
    ctx.roundRect(w / 2 - 16, -h / 2 + 2, 10, 4, 2);
    ctx.fill();

    // Luces traseras rojas
    ctx.fillStyle = isPlayer ? "#fb7185" : "#ef4444";
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 6, h / 2 - 5, 10, 4, 2);
    ctx.roundRect(w / 2 - 16, h / 2 - 5, 10, 4, 2);
    ctx.fill();

    // Contorno sutil del jugador para ubicarlo al instante
    if (isPlayer) {
      ctx.strokeStyle = "#e0f2fe";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-w / 2 + 0.5, -h / 2 + 0.5, w - 1, h - 1, 12);
      ctx.stroke();
    }

    ctx.restore();
  }

  function draw() {
    ctx.save();
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    if (shakeTime > 0) {
      const mag = 8 * (shakeTime / 0.32);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // Arcenes exteriores
    ctx.fillStyle = "#0b1324";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Asfalto de las 3 pistas
    ctx.fillStyle = "#131e36";
    ctx.fillRect(ROAD_LEFT, 0, ROAD_W, CANVAS_H);

    // Bandas laterales de carretera
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(ROAD_LEFT - 4, 0, 4, CANVAS_H);
    ctx.fillRect(ROAD_RIGHT, 0, 4, CANVAS_H);

    // Líneas divisorias entre las 3 pistas (animadas según velocidad)
    ctx.fillStyle = "rgba(226, 232, 240, 0.45)";
    const dashH = 44;
    const gap = 44;
    const period = dashH + gap;
    for (let lane = 1; lane < LANE_COUNT; lane++) {
      const lx = ROAD_LEFT + LANE_W * lane - 2;
      for (let y = -period + roadScroll; y < CANVAS_H + period; y += period) {
        ctx.beginPath();
        ctx.roundRect(lx, y, 4, dashH, 2);
        ctx.fill();
      }
    }

    // Líneas sutiles de velocidad en los costados
    ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
    for (let y = -period + roadScroll; y < CANVAS_H + period; y += period) {
      ctx.fillRect(18, y, 4, 24);
      ctx.fillRect(CANVAS_W - 22, y, 4, 24);
    }

    // Autos del tráfico
    for (const car of traffic) {
      drawCar(car.x, car.y, car.w, car.h, car.color, false, 0);
    }

    // Auto del jugador
    drawCar(player.x, player.y, player.w, player.h, "#38bdf8", true, player.tilt);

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
      ctx.font = "800 18px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(8, 14, 26, 0.9)";
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }

  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dtSec = Math.min(0.05, (timestamp - lastTime) / 1000);
    lastTime = timestamp;

    update(dtSec);
    draw();
    requestAnimationFrame(loop);
  }

  // Controles de teclado
  window.addEventListener("keydown", (e) => {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === "KeyP" || e.code === "Escape") {
      if (state === "playing" || state === "paused") {
        togglePause();
      }
      return;
    }

    if (e.code === "KeyR" && !e.repeat) {
      if (state !== "idle") {
        startNewGame();
      }
      return;
    }

    if (state !== "playing" || e.repeat) return;

    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      changeLane(-1);
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      changeLane(1);
    }
  });

  // Controles táctiles por deslizamiento (swipe izquierda / derecha)
  canvas.addEventListener("pointerdown", (e) => {
    if (state !== "playing") return;
    e.preventDefault();
    activeSwipe = {
      id: e.pointerId,
      startX: e.clientX,
      triggered: false
    };
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!activeSwipe || e.pointerId !== activeSwipe.id || activeSwipe.triggered) return;
    const dx = e.clientX - activeSwipe.startX;
    if (Math.abs(dx) >= 28) {
      changeLane(dx < 0 ? -1 : 1);
      activeSwipe.triggered = true;
    }
  });

  function clearSwipe(e) {
    if (activeSwipe && e.pointerId === activeSwipe.id) {
      activeSwipe = null;
    }
  }

  canvas.addEventListener("pointerup", clearSwipe);
  canvas.addEventListener("pointercancel", clearSwipe);

  // Botones UI
  paceBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      paceBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedPace = btn.dataset.pace || "normal";
    });
  });

  btnStart.addEventListener("click", startNewGame);
  btnPlayAgain.addEventListener("click", startNewGame);
  btnRestart.addEventListener("click", startNewGame);
  btnPauseRestart.addEventListener("click", startNewGame);
  btnPause.addEventListener("click", togglePause);
  btnResume.addEventListener("click", togglePause);
  btnResumeX.addEventListener("click", togglePause);

  btnSound.addEventListener("click", () => {
    const muted = window.roadSound.toggleMute();
    iconSoundOn.classList.toggle("hidden", muted);
    iconSoundOff.classList.toggle("hidden", !muted);
  });

  // Inicio
  showOverlay("start");
  updateLanePills();
  updateHud();
  requestAnimationFrame(loop);
})();
