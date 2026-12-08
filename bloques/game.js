(() => {
  "use strict";

  const COLS = 14;
  const ROWS = 20;
  const CELL = 32; // 14 * 32 = 448, 20 * 32 = 640
  const STREAK_WINDOW = 3; // Ventana de racha de racha
  const LOCK_DELAY_MS = 450;
  const MAX_LOCK_RESETS = 10;
  const BEST_KEY = "tetris_colectivo_best_v1";

  const SPEED_MAP = {
    slow: 850,
    normal: 620,
    fast: 410
  };

  // Piezas estándar (7-bag)
  const SHAPES = {
    I: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ],
    O: [
      [1, 1],
      [1, 1]
    ],
    T: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0]
    ],
    S: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0]
    ],
    Z: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0]
    ],
    J: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0]
    ],
    L: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0]
    ]
  };

  const SHAPE_KEYS = Object.keys(SHAPES);

  // Paletas por jugador (J1 gama azul/cian, J2 gama ámbar/coral)
  const PLAYER_PALETTES = {
    1: {
      I: "#38bdf8",
      O: "#60a5fa",
      T: "#818cf8",
      S: "#2dd4bf",
      Z: "#3b82f6",
      J: "#0ea5e9",
      L: "#22d3ee",
      accent: "#38bdf8",
      ghost: "rgba(56, 189, 248, 0.22)",
      ghostStroke: "rgba(56, 189, 248, 0.65)"
    },
    2: {
      I: "#fbbf24",
      O: "#f59e0b",
      T: "#fb923c",
      S: "#facc15",
      Z: "#f97316",
      J: "#eab308",
      L: "#fdba74",
      accent: "#f59e0b",
      ghost: "rgba(245, 158, 11, 0.22)",
      ghostStroke: "rgba(245, 158, 11, 0.65)"
    }
  };

  const BLAST_WORDS = [
    "¡BIEN!",
    "¡GENIAL!",
    "¡EXCELENTE!",
    "¡INCREÍBLE!",
    "¡BRUTAL!",
    "¡IMPARABLE!"
  ];

  // Referencias DOM
  const boardCanvas = document.getElementById("board-canvas");
  const ctx = boardCanvas.getContext("2d");

  const p1NextCanvas = document.getElementById("p1-next");
  const p1HoldCanvas = document.getElementById("p1-hold");
  const p2NextCanvas = document.getElementById("p2-next");
  const p2HoldCanvas = document.getElementById("p2-hold");

  const scoreEl = document.getElementById("score-value");
  const bestEl = document.getElementById("best-value");
  const linesEl = document.getElementById("lines-value");
  const levelEl = document.getElementById("level-value");
  const comboCardEl = document.getElementById("combo-card");
  const comboBadgeEl = document.getElementById("combo-badge");
  const streakPips = Array.from(document.querySelectorAll("#streak-pips .pip"));

  const p1PiecesEl = document.getElementById("p1-pieces");
  const p2PiecesEl = document.getElementById("p2-pieces");
  const synergyCountEl = document.getElementById("synergy-count");
  const blastBonusCountEl = document.getElementById("blast-bonus-count");

  const overlayEl = document.getElementById("overlay");
  const overlayStart = document.getElementById("overlay-start");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayGameover = document.getElementById("overlay-gameover");

  const finalScoreEl = document.getElementById("final-score");
  const finalComboEl = document.getElementById("final-combo");
  const finalLinesEl = document.getElementById("final-lines");
  const finalSynergyEl = document.getElementById("final-synergy");
  const gameoverBadgeEl = document.getElementById("gameover-badge");

  const btnSound = document.getElementById("btn-sound");
  const iconSoundOn = document.getElementById("icon-sound-on");
  const iconSoundOff = document.getElementById("icon-sound-off");
  const btnPause = document.getElementById("btn-pause");
  const iconPause = document.getElementById("icon-pause");
  const iconPlay = document.getElementById("icon-play");
  const btnRestart = document.getElementById("btn-restart");

  const btnStart = document.getElementById("btn-start");
  const btnResume = document.getElementById("btn-resume");
  const btnResumeX = document.getElementById("btn-resume-x");
  const btnPauseRestart = document.getElementById("btn-pause-restart");
  const btnPlayAgain = document.getElementById("btn-play-again");
  const speedBtns = Array.from(document.querySelectorAll(".speed-btn"));

  // Estado del juego
  let selectedSpeed = "normal";
  let state = "idle"; // idle | playing | paused | gameover
  let board = createEmptyBoard();
  let score = 0;
  let bestScore = loadBestScore();
  let totalLines = 0;
  let level = 1;
  let comboLevel = 0;
  let maxCombo = 1;
  let streakLives = 0;
  let synergyLines = 0;
  let blastBonuses = 0;

  let players = {};
  let particles = [];
  let floatingTexts = [];
  let flashRows = [];
  let shakeTime = 0;
  let shakeIntensity = 0;

  let lastTime = 0;
  const heldKeys = new Set();
  const keyTimers = new Map();

  bestEl.textContent = formatNumber(bestScore);

  function createEmptyBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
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
    return n.toLocaleString("es-ES");
  }

  function cloneMatrix(m) {
    return m.map((row) => row.slice());
  }

  function rotateCW(matrix) {
    const N = matrix.length;
    const res = Array.from({ length: N }, () => Array(N).fill(0));
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        res[c][N - 1 - r] = matrix[r][c];
      }
    }
    return res;
  }

  function createBag() {
    const bag = SHAPE_KEYS.slice();
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    return bag;
  }

  function createPlayerState(id, spawnCol) {
    const p = {
      id,
      spawnCol,
      bag: createBag(),
      nextType: null,
      holdType: null,
      canHold: true,
      active: null,
      dropTimer: 0,
      lockTimer: 0,
      lockResets: 0,
      piecesPlaced: 0,
      waitingSpawn: false
    };
    p.nextType = pullFromBag(p);
    return p;
  }

  function pullFromBag(player) {
    if (player.bag.length === 0) {
      player.bag = createBag();
    }
    return player.bag.pop();
  }

  function makePiece(playerId, type, spawnCol) {
    const matrix = cloneMatrix(SHAPES[type]);
    const width = matrix[0].length;
    const x = Math.max(0, Math.min(COLS - width, spawnCol));
    return {
      playerId,
      type,
      matrix,
      x,
      y: -1,
      color: PLAYER_PALETTES[playerId][type]
    };
  }

  function getPieceCells(piece, ox = 0, oy = 0, mat = piece.matrix) {
    const cells = [];
    for (let r = 0; r < mat.length; r++) {
      for (let c = 0; c < mat[r].length; c++) {
        if (mat[r][c]) {
          cells.push({ x: piece.x + c + ox, y: piece.y + r + oy });
        }
      }
    }
    return cells;
  }

  function getOtherActive(playerId) {
    const otherId = playerId === 1 ? 2 : 1;
    return players[otherId] ? players[otherId].active : null;
  }

  function collidesWithBoard(piece, dx = 0, dy = 0, mat = piece.matrix) {
    for (let r = 0; r < mat.length; r++) {
      for (let c = 0; c < mat[r].length; c++) {
        if (!mat[r][c]) continue;
        const nx = piece.x + c + dx;
        const ny = piece.y + r + dy;
        if (nx < 0 || nx >= COLS || ny >= ROWS) {
          return true;
        }
        if (ny >= 0 && board[ny][nx] !== null) {
          return true;
        }
      }
    }
    return false;
  }

  function collidesWithOther(piece, dx = 0, dy = 0, mat = piece.matrix, otherPiece = null) {
    if (!otherPiece) return false;
    const otherCells = getPieceCells(otherPiece);
    for (let r = 0; r < mat.length; r++) {
      for (let c = 0; c < mat[r].length; c++) {
        if (!mat[r][c]) continue;
        const nx = piece.x + c + dx;
        const ny = piece.y + r + dy;
        for (let i = 0; i < otherCells.length; i++) {
          if (otherCells[i].x === nx && otherCells[i].y === ny) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function collides(piece, dx = 0, dy = 0, mat = piece.matrix, otherPiece = null) {
    return collidesWithBoard(piece, dx, dy, mat) || collidesWithOther(piece, dx, dy, mat, otherPiece);
  }

  function spawnPiece(player, forcedType = null) {
    const type = forcedType || player.nextType;
    if (!forcedType) {
      player.nextType = pullFromBag(player);
    }

    const candidate = makePiece(player.id, type, player.spawnCol);
    // Bajar una fila si cabe libremente arriba
    if (!collidesWithBoard(candidate, 0, 1)) {
      candidate.y = 0;
    }

    // Verificar si el tablero bloqueado impide nacer
    if (collidesWithBoard(candidate, 0, 0)) {
      triggerGameOver();
      return false;
    }

    const other = getOtherActive(player.id);
    if (collidesWithOther(candidate, 0, 0, candidate.matrix, other)) {
      // Buscar una columna cercana libre para no chocar al nacer
      const offsets = [-1, 1, -2, 2, -3, 3];
      let placed = false;
      for (const ox of offsets) {
        if (!collides(candidate, ox, 0, candidate.matrix, other)) {
          candidate.x += ox;
          placed = true;
          break;
        }
      }
      if (!placed) {
        player.active = null;
        player.waitingSpawn = true;
        player.pendingType = type;
        return true;
      }
    }

    player.active = candidate;
    player.waitingSpawn = false;
    player.dropTimer = 0;
    player.lockTimer = 0;
    player.lockResets = 0;
    drawPreviews();
    return true;
  }

  function getDropInterval() {
    const base = SPEED_MAP[selectedSpeed] || 620;
    const reduction = (level - 1) * 42;
    return Math.max(120, base - reduction);
  }

  function movePlayer(playerId, dx) {
    if (state !== "playing") return false;
    const p = players[playerId];
    if (!p || !p.active) return false;
    const other = getOtherActive(playerId);

    if (!collides(p.active, dx, 0, p.active.matrix, other)) {
      p.active.x += dx;
      resetLockIfResting(p);
      window.soundEngine.move();
      return true;
    }
    return false;
  }

  function rotatePlayer(playerId) {
    if (state !== "playing") return false;
    const p = players[playerId];
    if (!p || !p.active) return false;
    if (p.active.type === "O") return true;

    const rotated = rotateCW(p.active.matrix);
    const other = getOtherActive(playerId);
    const kicks = [
      [0, 0],
      [-1, 0],
      [1, 0],
      [-2, 0],
      [2, 0],
      [0, -1],
      [-1, -1],
      [1, -1]
    ];

    for (const [kx, ky] of kicks) {
      if (!collides(p.active, kx, ky, rotated, other)) {
        p.active.matrix = rotated;
        p.active.x += kx;
        p.active.y += ky;
        resetLockIfResting(p);
        window.soundEngine.rotate();
        return true;
      }
    }
    return false;
  }

  function softDropPlayer(playerId, byInput = false) {
    if (state !== "playing") return false;
    const p = players[playerId];
    if (!p || !p.active) return false;
    const other = getOtherActive(playerId);

    if (!collides(p.active, 0, 1, p.active.matrix, other)) {
      p.active.y += 1;
      p.dropTimer = 0;
      if (byInput) {
        addScore(2);
      }
      return true;
    }
    return false;
  }

  function hardDropPlayer(playerId) {
    if (state !== "playing") return;
    const p = players[playerId];
    if (!p || !p.active) return;
    const other = getOtherActive(playerId);

    let dropped = 0;
    while (!collides(p.active, 0, 1, p.active.matrix, other)) {
      p.active.y += 1;
      dropped += 1;
    }
    if (dropped > 0) {
      addScore(dropped * 4);
    }

    // Solo bloquear si realmente descansa sobre el tablero o fondo (no sobre el otro jugador en el aire)
    if (collidesWithBoard(p.active, 0, 1)) {
      window.soundEngine.hardDrop();
      lockPiece(p);
    } else {
      window.soundEngine.move();
    }
  }

  function holdPlayer(playerId) {
    if (state !== "playing") return;
    const p = players[playerId];
    if (!p || !p.active || !p.canHold) return;

    const currentType = p.active.type;
    p.canHold = false;

    if (p.holdType === null) {
      p.holdType = currentType;
      spawnPiece(p);
    } else {
      const swapType = p.holdType;
      p.holdType = currentType;
      spawnPiece(p, swapType);
    }

    window.soundEngine.hold();
    drawPreviews();
  }

  function resetLockIfResting(player) {
    if (player.active && collidesWithBoard(player.active, 0, 1) && player.lockResets < MAX_LOCK_RESETS) {
      player.lockTimer = 0;
      player.lockResets += 1;
    }
  }

  function addScore(points) {
    score += points;
    if (score > bestScore) {
      bestScore = score;
      saveBestScore(bestScore);
    }
    updateHud();
  }

  function lockPiece(player) {
    const piece = player.active;
    if (!piece) return;

    let cellsPlaced = 0;
    let outOfTop = false;

    for (let r = 0; r < piece.matrix.length; r++) {
      for (let c = 0; c < piece.matrix[r].length; c++) {
        if (!piece.matrix[r][c]) continue;
        const bx = piece.x + c;
        const by = piece.y + r;
        if (by < 0) {
          outOfTop = true;
        } else if (by < ROWS && bx >= 0 && bx < COLS) {
          board[by][bx] = {
            color: piece.color,
            owner: player.id
          };
          cellsPlaced += 1;
        }
      }
    }

    player.piecesPlaced += 1;
    player.canHold = true;
    player.active = null;
    player.lockTimer = 0;
    player.lockResets = 0;

    if (outOfTop && cellsPlaced === 0) {
      triggerGameOver();
      return;
    }

    // Puntos base por colocar bloques de racha
    addScore(cellsPlaced * 10);

    // Revisar líneas completadas
    const clearedInfo = checkAndClearLines();

    if (clearedInfo.count > 0) {
      handleBlockBlastScoring(clearedInfo);
    } else {
      window.soundEngine.lock();
      if (comboLevel > 0) {
        streakLives -= 1;
        if (streakLives <= 0) {
          comboLevel = 0;
          streakLives = 0;
        }
      }
      updateHud();
    }

    if (state === "playing") {
      spawnPiece(player);
      // Si el otro jugador estaba esperando espacio para nacer, intentarlo ahora
      const other = players[player.id === 1 ? 2 : 1];
      if (other && other.waitingSpawn) {
        spawnPiece(other, other.pendingType);
      }
    }
  }

  function checkAndClearLines() {
    const fullRows = [];
    let hasSynergy = false;
    let synergyRowsCount = 0;

    for (let r = 0; r < ROWS; r++) {
      let full = true;
      let hasP1 = false;
      let hasP2 = false;
      for (let c = 0; c < COLS; c++) {
        const cell = board[r][c];
        if (!cell) {
          full = false;
          break;
        }
        if (cell.owner === 1) hasP1 = true;
        if (cell.owner === 2) hasP2 = true;
      }
      if (full) {
        fullRows.push(r);
        if (hasP1 && hasP2) {
          hasSynergy = true;
          synergyRowsCount += 1;
        }
      }
    }

    if (fullRows.length === 0) {
      return { count: 0, hasSynergy: false, synergyRowsCount: 0, allClear: false, avgRow: 10 };
    }

    // Efectos visuales de las filas eliminadas
    const avgRow = fullRows.reduce((a, b) => a + b, 0) / fullRows.length;
    for (const r of fullRows) {
      flashRows.push({ row: r, life: 1.0 });
      for (let c = 0; c < COLS; c++) {
        const cell = board[r][c];
        spawnCellParticles(c, r, cell ? cell.color : "#38bdf8", 3);
      }
    }

    // Eliminar filas y desplazar hacia abajo
    const fullSet = new Set(fullRows);
    const nextBoard = board.filter((_, idx) => !fullSet.has(idx));
    while (nextBoard.length < ROWS) {
      nextBoard.unshift(Array(COLS).fill(null));
    }
    board = nextBoard;

    // Seguridad: si algún bloque desplazado cayó sobre la pieza activa del otro jugador, subirla
    [1, 2].forEach((pid) => {
      const p = players[pid];
      if (p && p.active) {
        while (collidesWithBoard(p.active, 0, 0) && p.active.y > -2) {
          p.active.y -= 1;
        }
      }
    });

    // Verificar Tablero Limpio (All Clear)
    let isEmpty = true;
    for (let r = 0; r < ROWS && isEmpty; r++) {
      for (let c = 0; c < COLS; c++) {
        if (board[r][c] !== null) {
          isEmpty = false;
          break;
        }
      }
    }

    return {
      count: fullRows.length,
      hasSynergy,
      synergyRowsCount,
      allClear: isEmpty,
      avgRow
    };
  }

  function handleBlockBlastScoring(info) {
    comboLevel += 1;
    streakLives = STREAK_WINDOW;
    if (comboLevel > maxCombo) {
      maxCombo = comboLevel;
    }

    totalLines += info.count;
    level = 1 + Math.floor(totalLines / 10);
    synergyLines += info.synergyRowsCount;

    const lineBaseMap = { 1: 150, 2: 400, 3: 800, 4: 1400 };
    const lineBase = lineBaseMap[info.count] || info.count * 400;
    let earned = lineBase * comboLevel;

    if (info.hasSynergy) {
      earned = Math.round(earned * 1.5);
    }

    if (info.allClear) {
      earned += 2000 * comboLevel;
    }

    if (comboLevel >= 2 || info.count >= 2 || info.hasSynergy || info.allClear) {
      blastBonuses += 1;
    }

    addScore(earned);

    // Sonido y sacudida
    if (info.allClear) {
      window.soundEngine.allClear();
    } else {
      window.soundEngine.clear(info.count, comboLevel);
    }

    if (comboLevel >= 2 || info.count >= 2) {
      shakeTime = 0.22;
      shakeIntensity = Math.min(8, 2 + comboLevel + info.count);
    }

    // Confeti cuando hay gran jugada
    if (comboLevel >= 3 || info.count >= 3 || info.allClear) {
      spawnCelebrationConfetti(info.avgRow);
    }

    // Textos flotantes de racha
    const cy = info.avgRow * CELL + CELL / 2;
    const cx = (COLS * CELL) / 2;

    const lineLabels = { 2: "DOBLE", 3: "TRIPLE", 4: "TETRIS" };
    if (info.allClear) {
      addFloatingText(cx, cy - 36, "¡TABLERO LIMPIO!", "#38bdf8", 1.25);
    } else if (comboLevel >= 2) {
      const word = BLAST_WORDS[Math.min(comboLevel - 2, BLAST_WORDS.length - 1)];
      addFloatingText(cx, cy - 34, `${word} COMBO x${comboLevel}`, "#f59e0b", 1.15);
    } else if (lineLabels[info.count]) {
      addFloatingText(cx, cy - 30, lineLabels[info.count], "#38bdf8", 1.1);
    }

    addFloatingText(cx, cy, `+${formatNumber(earned)}`, "#ffffff", 1.15);

    if (info.hasSynergy) {
      addFloatingText(cx, cy + 28, "SINERGIA +50%", "#22c55e", 0.92);
    }

    // Pulso en tarjeta de combo
    comboCardEl.classList.remove("pulse");
    void comboCardEl.offsetWidth;
    comboCardEl.classList.add("pulse");
  }

  function addFloatingText(x, y, text, color, scale = 1) {
    floatingTexts.push({
      x,
      y,
      text,
      color,
      scale,
      life: 1.0,
      vy: -36
    });
  }

  function spawnCellParticles(col, row, color, count) {
    const px = col * CELL + CELL / 2;
    const py = row * CELL + CELL / 2;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 140;
      particles.push({
        x: px,
        y: py,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: 3 + Math.random() * 5,
        color,
        life: 1.0,
        gravity: 280
      });
    }
  }

  function spawnCelebrationConfetti(avgRow) {
    const colors = ["#38bdf8", "#f59e0b", "#22c55e", "#60a5fa", "#fbbf24", "#ffffff"];
    const originY = avgRow * CELL;
    for (let i = 0; i < 36; i++) {
      const x = Math.random() * (COLS * CELL);
      particles.push({
        x,
        y: originY,
        vx: (Math.random() - 0.5) * 220,
        vy: -120 - Math.random() * 180,
        size: 4 + Math.random() * 5,
        color: colors[i % colors.length],
        life: 1.35,
        gravity: 340
      });
    }
  }

  function updateHud() {
    scoreEl.textContent = formatNumber(score);
    bestEl.textContent = formatNumber(bestScore);
    linesEl.textContent = String(totalLines);
    levelEl.textContent = String(level);

    const displayCombo = Math.max(1, comboLevel);
    comboBadgeEl.textContent = `x${displayCombo}`;
    comboCardEl.classList.toggle("combo-hot", comboLevel >= 2);

    streakPips.forEach((pip, idx) => {
      pip.classList.toggle("active", comboLevel > 0 && idx < streakLives);
    });

    p1PiecesEl.textContent = String(players[1] ? players[1].piecesPlaced : 0);
    p2PiecesEl.textContent = String(players[2] ? players[2].piecesPlaced : 0);
    synergyCountEl.textContent = String(synergyLines);
    blastBonusCountEl.textContent = String(blastBonuses);
  }

  function startNewGame() {
    board = createEmptyBoard();
    score = 0;
    totalLines = 0;
    level = 1;
    comboLevel = 0;
    maxCombo = 1;
    streakLives = 0;
    synergyLines = 0;
    blastBonuses = 0;
    particles = [];
    floatingTexts = [];
    flashRows = [];
    shakeTime = 0;
    heldKeys.clear();
    keyTimers.clear();

    players = {
      1: createPlayerState(1, 2),
      2: createPlayerState(2, 9)
    };

    state = "playing";
    hideOverlays();
    updatePauseIcon();
    spawnPiece(players[1]);
    spawnPiece(players[2]);
    updateHud();
    drawPreviews();
  }

  function togglePause() {
    if (state === "playing") {
      state = "paused";
      heldKeys.clear();
      keyTimers.clear();
      showOverlay("pause");
      updatePauseIcon();
    } else if (state === "paused") {
      state = "playing";
      hideOverlays();
      updatePauseIcon();
    }
  }

  function triggerGameOver() {
    if (state === "gameover") return;
    state = "gameover";
    heldKeys.clear();
    keyTimers.clear();
    window.soundEngine.gameOver();

    finalScoreEl.textContent = formatNumber(score);
    finalComboEl.textContent = `x${maxCombo}`;
    finalLinesEl.textContent = String(totalLines);
    finalSynergyEl.textContent = String(synergyLines);
    gameoverBadgeEl.textContent = score >= bestScore && score > 0 ? "NUEVO RÉCORD" : "FIN DE PARTIDA";

    showOverlay("gameover");
    updatePauseIcon();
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

  // Dibujo del tablero y piezas
  function drawRoundedBlock(targetCtx, x, y, size, color, alpha = 1) {
    const pad = 1.5;
    const rx = x + pad;
    const ry = y + pad;
    const rw = size - pad * 2;
    const radius = 6;

    targetCtx.save();
    targetCtx.globalAlpha = alpha;
    targetCtx.fillStyle = color;

    targetCtx.beginPath();
    targetCtx.roundRect(rx, ry, rw, rw, radius);
    targetCtx.fill();

    // Brillo superior sutil tipo ficha táctil
    targetCtx.fillStyle = "rgba(255, 255, 255, 0.2)";
    targetCtx.beginPath();
    targetCtx.roundRect(rx + 2, ry + 2, rw - 4, Math.max(4, rw * 0.26), 3);
    targetCtx.fill();

    // Borde inferior suave
    targetCtx.strokeStyle = "rgba(15, 23, 42, 0.35)";
    targetCtx.lineWidth = 1;
    targetCtx.beginPath();
    targetCtx.roundRect(rx + 0.5, ry + 0.5, rw - 1, rw - 1, radius);
    targetCtx.stroke();
    targetCtx.restore();
  }

  function getGhostY(player) {
    const piece = player.active;
    if (!piece) return 0;
    const other = getOtherActive(player.id);
    let dy = 0;
    while (!collides(piece, 0, dy + 1, piece.matrix, other)) {
      dy += 1;
    }
    return piece.y + dy;
  }

  function drawBoard() {
    ctx.save();
    ctx.clearRect(0, 0, boardCanvas.width, boardCanvas.height);

    // Fondo del tablero
    ctx.fillStyle = "#080e1a";
    ctx.fillRect(0, 0, boardCanvas.width, boardCanvas.height);

    // Sacudida de cámara
    if (shakeTime > 0) {
      const mag = shakeIntensity * (shakeTime / 0.22);
      const sx = (Math.random() - 0.5) * mag * 2;
      const sy = (Math.random() - 0.5) * mag * 2;
      ctx.translate(sx, sy);
    }

    // Rejilla sutil
    ctx.strokeStyle = "rgba(148, 184, 255, 0.06)";
    ctx.lineWidth = 1;
    for (let c = 1; c < COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * CELL + 0.5, 0);
      ctx.lineTo(c * CELL + 0.5, ROWS * CELL);
      ctx.stroke();
    }
    for (let r = 1; r < ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * CELL + 0.5);
      ctx.lineTo(COLS * CELL, r * CELL + 0.5);
      ctx.stroke();
    }

    // Línea divisoria central de referencia (guía visual suave)
    ctx.strokeStyle = "rgba(56, 189, 248, 0.11)";
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo((COLS / 2) * CELL + 0.5, 0);
    ctx.lineTo((COLS / 2) * CELL + 0.5, ROWS * CELL);
    ctx.stroke();
    ctx.setLineDash([]);

    // Bloques fijos en el tablero
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = board[r][c];
        if (cell) {
          drawRoundedBlock(ctx, c * CELL, r * CELL, CELL, cell.color);
        }
      }
    }

    // Destello de filas limpiadas
    for (const f of flashRows) {
      ctx.fillStyle = `rgba(255, 255, 255, ${f.life * 0.55})`;
      ctx.fillRect(0, f.row * CELL, COLS * CELL, CELL);
    }

    // Sombras (Ghost) y piezas activas de ambos jugadores
    [1, 2].forEach((pid) => {
      const p = players[pid];
      if (!p || !p.active) return;

      const palette = PLAYER_PALETTES[pid];
      const ghostY = getGhostY(p);

      // Dibujar sombra
      for (let r = 0; r < p.active.matrix.length; r++) {
        for (let c = 0; c < p.active.matrix[r].length; c++) {
          if (!p.active.matrix[r][c]) continue;
          const gx = (p.active.x + c) * CELL + 2;
          const gy = (ghostY + r) * CELL + 2;
          if (ghostY + r >= 0) {
            ctx.fillStyle = palette.ghost;
            ctx.strokeStyle = palette.ghostStroke;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.roundRect(gx, gy, CELL - 4, CELL - 4, 5);
            ctx.fill();
            ctx.stroke();
          }
        }
      }

      // Dibujar pieza activa
      for (let r = 0; r < p.active.matrix.length; r++) {
        for (let c = 0; c < p.active.matrix[r].length; c++) {
          if (!p.active.matrix[r][c]) continue;
          const px = p.active.x + c;
          const py = p.active.y + r;
          if (py >= 0) {
            drawRoundedBlock(ctx, px * CELL, py * CELL, CELL, p.active.color);
          }
        }
      }

      // Pequeña etiqueta J1 / J2 sobre la pieza para distinguir rápido en el caos
      const labelX = (p.active.x + p.active.matrix[0].length / 2) * CELL;
      const labelY = Math.max(14, p.active.y * CELL - 4);
      ctx.fillStyle = palette.accent;
      ctx.font = "700 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`J${pid}`, labelX, labelY);
    });

    // Partículas
    for (const pt of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life));
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.roundRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size, 2);
      ctx.fill();
      ctx.restore();
    }

    // Textos flotantes de racha
    for (const ft of floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, ft.life));
      ctx.font = `800 ${Math.round(20 * ft.scale)}px Segoe UI, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(8, 14, 26, 0.9)";
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawMiniPiece(canvas, playerId, type) {
    const mctx = canvas.getContext("2d");
    mctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!type) return;

    const matrix = SHAPES[type];
    const color = PLAYER_PALETTES[playerId][type];
    const miniCell = 20;

    // Calcular caja real ocupada para centrar perfecto
    let minR = matrix.length, maxR = -1, minC = matrix[0].length, maxC = -1;
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (matrix[r][c]) {
          minR = Math.min(minR, r);
          maxR = Math.max(maxR, r);
          minC = Math.min(minC, c);
          maxC = Math.max(maxC, c);
        }
      }
    }

    const w = (maxC - minC + 1) * miniCell;
    const h = (maxR - minR + 1) * miniCell;
    const offsetX = Math.floor((canvas.width - w) / 2);
    const offsetY = Math.floor((canvas.height - h) / 2);

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (matrix[r][c]) {
          drawRoundedBlock(
            mctx,
            offsetX + (c - minC) * miniCell,
            offsetY + (r - minR) * miniCell,
            miniCell,
            color
          );
        }
      }
    }
  }

  function drawPreviews() {
    if (!players[1] || !players[2]) return;
    drawMiniPiece(p1NextCanvas, 1, players[1].nextType);
    drawMiniPiece(p1HoldCanvas, 1, players[1].holdType);
    drawMiniPiece(p2NextCanvas, 2, players[2].nextType);
    drawMiniPiece(p2HoldCanvas, 2, players[2].holdType);
  }

  // Bucle principal
  function update(dtMs) {
    const dtSec = dtMs / 1000;

    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dtSec);
    }

    // Actualizar animaciones visuales incluso si está pausado no, solo en juego o fin
    if (state === "playing" || state === "gameover") {
      flashRows = flashRows.filter((f) => {
        f.life -= dtSec * 3.8;
        return f.life > 0;
      });

      particles = particles.filter((pt) => {
        pt.x += pt.vx * dtSec;
        pt.y += pt.vy * dtSec;
        pt.vy += pt.gravity * dtSec;
        pt.life -= dtSec * 1.45;
        return pt.life > 0;
      });

      floatingTexts = floatingTexts.filter((ft) => {
        ft.y += ft.vy * dtSec;
        ft.life -= dtSec * 0.95;
        return ft.life > 0;
      });
    }

    if (state !== "playing") return;

    // Procesar teclas mantenidas (DAS / ARR suave para ambos jugadores)
    processHeldKeys(dtMs);

    const dropInterval = getDropInterval();
    [1, 2].forEach((pid) => {
      const p = players[pid];
      if (!p || !p.active) return;
      const other = getOtherActive(pid);

      const restingOnBoard = collidesWithBoard(p.active, 0, 1);
      const blockedBelow = collides(p.active, 0, 1, p.active.matrix, other);

      if (restingOnBoard) {
        p.lockTimer += dtMs;
        if (p.lockTimer >= LOCK_DELAY_MS) {
          lockPiece(p);
        }
      } else if (!blockedBelow) {
        p.lockTimer = 0;
        p.dropTimer += dtMs;
        if (p.dropTimer >= dropInterval) {
          p.dropTimer -= dropInterval;
          p.active.y += 1;
        }
      } else {
        // Descansa temporalmente sobre la pieza móvil del otro jugador (sin fijar en el aire)
        p.lockTimer = 0;
      }
    });
  }

  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(50, timestamp - lastTime);
    lastTime = timestamp;

    update(dt);
    drawBoard();
    requestAnimationFrame(loop);
  }

  // Manejo de teclado simultáneo para 2 jugadores
  const REPEAT_CODES = new Set([
    "KeyA", "KeyD", "KeyS",
    "ArrowLeft", "ArrowRight", "ArrowDown"
  ]);

  function triggerRepeatableAction(code) {
    switch (code) {
      case "KeyA": movePlayer(1, -1); break;
      case "KeyD": movePlayer(1, 1); break;
      case "KeyS": softDropPlayer(1, true); break;
      case "ArrowLeft": movePlayer(2, -1); break;
      case "ArrowRight": movePlayer(2, 1); break;
      case "ArrowDown": softDropPlayer(2, true); break;
    }
  }

  function processHeldKeys(dtMs) {
    for (const code of heldKeys) {
      const timer = keyTimers.get(code);
      if (!timer) continue;
      timer.elapsed += dtMs;
      if (!timer.repeating && timer.elapsed >= 150) {
        timer.repeating = true;
        timer.elapsed = 0;
        triggerRepeatableAction(code);
      } else if (timer.repeating && timer.elapsed >= 48) {
        timer.elapsed = 0;
        triggerRepeatableAction(code);
      }
    }
  }

  window.addEventListener("keydown", (e) => {
    const preventCodes = [
      "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"
    ];
    if (preventCodes.includes(e.code)) {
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

    if (state !== "playing") return;

    if (REPEAT_CODES.has(e.code)) {
      if (!e.repeat) {
        heldKeys.add(e.code);
        keyTimers.set(e.code, { elapsed: 0, repeating: false });
        triggerRepeatableAction(e.code);
      }
      return;
    }

    if (e.repeat) return;

    switch (e.code) {
      // Jugador 1
      case "KeyW":
        rotatePlayer(1);
        break;
      case "Space":
        hardDropPlayer(1);
        break;
      case "KeyQ":
      case "ShiftLeft":
        holdPlayer(1);
        break;

      // Jugador 2
      case "ArrowUp":
        rotatePlayer(2);
        break;
      case "Enter":
      case "NumpadEnter":
      case "Numpad0":
        hardDropPlayer(2);
        break;
      case "KeyM":
      case "ShiftRight":
        holdPlayer(2);
        break;
    }
  });

  window.addEventListener("keyup", (e) => {
    heldKeys.delete(e.code);
    keyTimers.delete(e.code);
  });

  window.addEventListener("blur", () => {
    heldKeys.clear();
    keyTimers.clear();
  });

  // Botones UI
  speedBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      speedBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedSpeed = btn.dataset.speed || "normal";
    });
  });

  btnStart.addEventListener("click", startNewGame);
  btnPlayAgain.addEventListener("click", startNewGame);
  btnPauseRestart.addEventListener("click", startNewGame);
  btnRestart.addEventListener("click", startNewGame);
  btnPause.addEventListener("click", togglePause);
  btnResume.addEventListener("click", togglePause);
  btnResumeX.addEventListener("click", togglePause);

  btnSound.addEventListener("click", () => {
    const muted = window.soundEngine.toggleMute();
    iconSoundOn.classList.toggle("hidden", muted);
    iconSoundOff.classList.toggle("hidden", !muted);
  });

  // Dibujo inicial
  showOverlay("start");
  requestAnimationFrame(loop);
})();
