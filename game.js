const game = document.querySelector(".grid-game");
const boardCanvas = game.querySelector(".game-board");
const pen = boardCanvas.getContext("2d");

if (pen) {
  const columns = 9;
  const rows = 15;
  const cell = 24;
  const unlockCode = ["ArrowUp", "ArrowDown", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
  const keys = new Map([
    ["arrowleft", "left"], ["arrowright", "right"], ["arrowdown", "down"],
    ["arrowup", "rotate"], [" ", "drop"], ["p", "pause"], ["x", "pulse"],
  ]);
  const recentKeys = [];
  const patterns = [
    ["111"],
    ["11", "10"],
    ["111", "010"],
    ["111", "100", "100"],
    ["110", "011", "001"],
    ["101", "111"],
  ];
  const colors = ["#577d50", "#a9e473", "#718761", "#80d9a8", "#688eaa", "#c5e488"];
  const scoreOutput = game.querySelector("#game-score");
  const rowsOutput = game.querySelector("#game-rows");
  const levelOutput = game.querySelector("#game-level");
  const status = game.querySelector(".game-status");
  const closeButton = game.querySelector(".game-close");
  const pauseButton = game.querySelector('[data-action="pause"]');
  const pulseButton = game.querySelector('[data-action="pulse"]');
  const movementButtons = game.querySelectorAll(".game-actions button");
  const emptyRow = () => Array(columns).fill(0);

  let board;
  let piece;
  let bag;
  let score;
  let cleared;
  let charge;
  let paused;
  let ended;
  let timer;
  let previousFocus;
  pen.scale(2, 2);

  function drawCell(x, y, color, ghost = false) {
    const left = x * cell + 2;
    const top = y * cell + 2;
    if (ghost) {
      pen.strokeStyle = "#6b875f";
      pen.strokeRect(left + 0.5, top + 0.5, cell - 5, cell - 5);
      return;
    }
    pen.fillStyle = color;
    pen.fillRect(left, top, cell - 4, cell - 4);
    pen.fillStyle = "#f4ffe54d";
    pen.fillRect(left + 2, top + 2, cell - 8, 2);
    pen.fillStyle = "#1424114d";
    pen.fillRect(left + 2, top + cell - 8, cell - 8, 2);
  }

  function fits(shape, left, top) {
    return shape.every((line, y) => line.every((value, x) => (
      !value || (left + x >= 0 && left + x < columns && top + y >= 0
        && top + y < rows && !board[top + y][left + x])
    )));
  }

  function landingRow() {
    let y = piece.y;
    while (fits(piece.shape, piece.x, y + 1)) y += 1;
    return y;
  }

  function render() {
    pen.fillStyle = "#0a110c";
    pen.fillRect(0, 0, columns * cell, rows * cell);
    pen.fillStyle = "#30422c";
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < columns; x += 1) {
        pen.fillRect(x * cell + 11, y * cell + 11, 2, 2);
      }
    }
    for (const [y, line] of board.entries()) {
      line.forEach((value, x) => { if (value) drawCell(x, y, colors[value - 1]); });
    }
    if (!ended) {
      const landing = landingRow();
      if (landing > piece.y) {
        piece.shape.forEach((line, y) => line.forEach((value, x) => {
          if (value) drawCell(piece.x + x, landing + y, null, true);
        }));
      }
      piece.shape.forEach((line, y) => line.forEach((value, x) => {
        if (value) drawCell(piece.x + x, piece.y + y, colors[piece.type]);
      }));
    }

    scoreOutput.textContent = score;
    rowsOutput.textContent = cleared;
    levelOutput.textContent = 1 + Math.floor(cleared / 5);
    status.hidden = !paused && !ended;
    status.textContent = ended ? "Grid full. Restart to play again." : "Paused";
    pauseButton.disabled = ended;
    pauseButton.textContent = paused ? "Resume" : "Pause";
    pulseButton.disabled = paused || ended || charge < 2 || !board[rows - 1].some(Boolean);
    pulseButton.textContent = charge === 2 ? "Pulse ready" : `Pulse ${charge}/2`;
    for (const button of movementButtons) button.disabled = paused || ended;
  }

  function spawn() {
    if (!bag.length) {
      bag = patterns.map((_, index) => index);
      for (let i = bag.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    const type = bag.pop();
    const shape = patterns[type].map((line) => Array.from(line, Number));
    piece = { type, shape, x: Math.floor((columns - shape[0].length) / 2), y: 0 };
    ended = !fits(shape, piece.x, piece.y);
  }

  function lock() {
    const { shape, x, y, type } = piece;
    shape.forEach((line, dy) => line.forEach((occupied, dx) => {
      if (occupied) board[y + dy][x + dx] = type + 1;
    }));
    const kept = board.filter((row) => row.includes(0));
    const removed = rows - kept.length;
    if (removed) {
      board = Array.from({ length: removed }, emptyRow).concat(kept);
      score += 100 * removed ** 2;
      cleared += removed;
      charge = Math.min(2, charge + removed);
    }
    spawn();
  }

  function scheduleFall() {
    clearTimeout(timer);
    if (game.hidden || paused || ended || document.hidden) return;
    timer = setTimeout(() => {
      if (fits(piece.shape, piece.x, piece.y + 1)) piece.y += 1;
      else lock();
      render();
      scheduleFall();
    }, Math.max(130, 760 - Math.floor(cleared / 5) * 70));
  }

  function restart() {
    board = Array.from({ length: rows }, emptyRow);
    bag = [];
    score = 0;
    cleared = 0;
    charge = 0;
    paused = false;
    ended = false;
    spawn();
    render();
    scheduleFall();
  }

  function rotate() {
    const turned = piece.shape[0].map((_, x) => piece.shape.map((line) => line[x]).reverse());
    const shift = [0, -1, 1, -2, 2].find((offset) => fits(turned, piece.x + offset, piece.y));
    if (shift === undefined) return;
    piece.x += shift;
    piece.shape = turned;
  }

  function run(action) {
    if (action === "reset") {
      restart();
      return;
    }
    if (action === "pause" && !ended) {
      paused = !paused;
      render();
      scheduleFall();
      return;
    }
    if (paused || ended) return;

    switch (action) {
      case "left":
      case "right": {
        const next = piece.x + (action === "left" ? -1 : 1);
        if (fits(piece.shape, next, piece.y)) piece.x = next;
        break;
      }
      case "rotate":
        rotate();
        break;
      case "down":
        if (fits(piece.shape, piece.x, piece.y + 1)) {
          piece.y += 1;
          score += 1;
        } else {
          lock();
          scheduleFall();
        }
        break;
      case "drop": {
        const landing = landingRow();
        score += (landing - piece.y) * 2;
        piece.y = landing;
        lock();
        scheduleFall();
        break;
      }
      case "pulse":
        if (pulseButton.disabled) return;
        board[rows - 1] = emptyRow();
        charge = 0;
        score += 25;
        break;
    }
    render();
  }

  function openGame() {
    previousFocus = document.activeElement;
    game.hidden = false;
    restart();
    game.focus();
  }

  function closeGame() {
    game.hidden = true;
    clearTimeout(timer);
    recentKeys.length = 0;
    const returnTo = previousFocus && previousFocus !== document.body && previousFocus.isConnected
      ? previousFocus : document.querySelector(".intro h1");
    returnTo.focus();
  }

  closeButton.addEventListener("click", closeGame);
  game.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    run(button.dataset.action);
    if (button.disabled) game.focus({ preventScroll: true });
  });
  document.addEventListener("visibilitychange", scheduleFall);

  document.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing || event.defaultPrevented) return;
    if (event.target.closest?.("input, textarea, select, [contenteditable]")) return;
    if (game.hidden) {
      if (event.repeat) return;
      recentKeys.push(event.key);
      if (recentKeys.length > unlockCode.length) recentKeys.shift();
      if (unlockCode.every((key, index) => recentKeys[index] === key)) {
        event.preventDefault();
        openGame();
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closeGame();
      return;
    }
    if (!game.contains(document.activeElement) && event.target.closest?.("a, button")) return;
    if (event.key === " " && event.target.closest?.("button")) return;
    const action = keys.get(event.key.toLowerCase());
    if (!action) return;
    event.preventDefault();
    if (!event.repeat || (action !== "pause" && action !== "pulse" && action !== "drop")) run(action);
  });
}
