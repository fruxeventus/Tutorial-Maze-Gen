const Direction = Object.freeze({
  North: { name: "North", dx: 0, dy: -1, opposite: "South" },
  East: { name: "East", dx: 1, dy: 0, opposite: "West" },
  South: { name: "South", dx: 0, dy: 1, opposite: "North" },
  West: { name: "West", dx: -1, dy: 0, opposite: "East" },
});

const Directions = [Direction.North, Direction.East, Direction.South, Direction.West];

class SeededRandom {
  constructor(seedText) {
    this.state = SeededRandom.hash(seedText);
  }

  next() {
    this.state = (this.state * 1664525 + 1013904223) >>> 0;
    return this.state / 4294967296;
  }

  static hash(text) {
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0 || 1;
  }
}

class MazeCell {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.visited = false;
    this.walls = {
      North: true,
      East: true,
      South: true,
      West: true,
    };
  }
}

class Maze {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.cells = [];

    for (let y = 0; y < height; y += 1) {
      const row = [];
      for (let x = 0; x < width; x += 1) row.push(new MazeCell(x, y));
      this.cells.push(row);
    }
  }

  getCell(x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return null;
    return this.cells[y][x];
  }

  canMove(fromX, fromY, directionName) {
    const cell = this.getCell(fromX, fromY);
    if (!cell || cell.walls[directionName]) return false;
    const direction = Direction[directionName];
    return Boolean(this.getCell(fromX + direction.dx, fromY + direction.dy));
  }

  removeWall(x, y, direction) {
    const current = this.getCell(x, y);
    const next = this.getCell(x + direction.dx, y + direction.dy);
    if (!current || !next) return;
    current.walls[direction.name] = false;
    next.walls[direction.opposite] = false;
  }
}

class MazeGenerator {
  static generate(width, height, random = Math.random) {
    const maze = new Maze(width, height);
    const start = maze.getCell(0, Math.floor(height / 2));
    const stack = [start];
    start.visited = true;

    while (stack.length > 0) {
      const current = stack[stack.length - 1];
      const neighbors = MazeGenerator.getUnvisitedNeighbors(maze, current);

      if (neighbors.length === 0) {
        stack.pop();
        continue;
      }

      const nextStep = neighbors[Math.floor(random() * neighbors.length)];
      maze.removeWall(current.x, current.y, nextStep.direction);
      nextStep.cell.visited = true;
      stack.push(nextStep.cell);
    }

    maze.getCell(0, Math.floor(height / 2)).walls.West = false;
    maze.getCell(width - 1, Math.floor(height / 2)).walls.East = false;
    return maze;
  }

  static getUnvisitedNeighbors(maze, cell) {
    const neighbors = [];

    for (const direction of Directions) {
      const next = maze.getCell(cell.x + direction.dx, cell.y + direction.dy);
      if (next && !next.visited) neighbors.push({ cell: next, direction });
    }

    return neighbors;
  }
}

class MazePathfinder {
  static findShortestPath(maze, startX, startY, endX, endY) {
    const startKey = MazePathfinder.key(startX, startY);
    const endKey = MazePathfinder.key(endX, endY);
    const queue = [{ x: startX, y: startY }];
    const visited = new Set([startKey]);
    const cameFrom = new Map();

    while (queue.length > 0) {
      const current = queue.shift();
      const currentKey = MazePathfinder.key(current.x, current.y);
      if (currentKey === endKey) return MazePathfinder.rebuildPath(cameFrom, current);

      for (const direction of Directions) {
        if (!maze.canMove(current.x, current.y, direction.name)) continue;

        const next = {
          x: current.x + direction.dx,
          y: current.y + direction.dy,
        };
        const nextKey = MazePathfinder.key(next.x, next.y);
        if (visited.has(nextKey)) continue;

        visited.add(nextKey);
        cameFrom.set(nextKey, current);
        queue.push(next);
      }
    }

    return [];
  }

  static rebuildPath(cameFrom, end) {
    const path = [end];
    let current = end;

    while (cameFrom.has(MazePathfinder.key(current.x, current.y))) {
      current = cameFrom.get(MazePathfinder.key(current.x, current.y));
      path.push(current);
    }

    return path.reverse();
  }

  static key(x, y) {
    return `${x},${y}`;
  }
}

class Player {
  constructor(startX, startY) {
    this.startX = startX;
    this.startY = startY;
    this.x = startX;
    this.y = startY;
    this.moveProgress = 1;
    this.fromX = startX;
    this.fromY = startY;
    this.targetX = startX;
    this.targetY = startY;
    this.queuedDirection = null;
  }

  reset() {
    this.x = this.startX;
    this.y = this.startY;
    this.fromX = this.startX;
    this.fromY = this.startY;
    this.targetX = this.startX;
    this.targetY = this.startY;
    this.moveProgress = 1;
    this.queuedDirection = null;
  }

  get isMoving() {
    return this.moveProgress < 1;
  }

  queueMove(directionName) {
    this.queuedDirection = directionName;
  }

  update(deltaSeconds, maze, moveSpeed) {
    if (!this.isMoving && this.queuedDirection) {
      const didMove = this.tryStartMove(this.queuedDirection, maze);
      this.queuedDirection = null;
      return didMove;
    }

    if (!this.isMoving) return false;

    this.moveProgress = Math.min(1, this.moveProgress + deltaSeconds * moveSpeed);
    if (this.moveProgress >= 1) {
      this.x = this.targetX;
      this.y = this.targetY;
      this.fromX = this.x;
      this.fromY = this.y;
    }
    return false;
  }

  tryStartMove(directionName, maze) {
    if (!maze.canMove(this.x, this.y, directionName)) return false;

    const direction = Direction[directionName];
    this.fromX = this.x;
    this.fromY = this.y;
    this.targetX = this.x + direction.dx;
    this.targetY = this.y + direction.dy;
    this.moveProgress = 0;
    return true;
  }

  getRenderPosition() {
    if (!this.isMoving) return { x: this.x, y: this.y };
    return {
      x: this.fromX + (this.targetX - this.fromX) * this.moveProgress,
      y: this.fromY + (this.targetY - this.fromY) * this.moveProgress,
    };
  }
}

class MazeSpeedrunGame {
  constructor(size, seed) {
    this.size = size;
    this.seed = seed;
    this.maze = null;
    this.player = null;
    this.startedAt = 0;
    this.finishedTime = null;
    this.running = false;
    this.hasStarted = false;
    this.status = "Ready";
    this.optimalPath = [];
    this.generate(size, seed);
  }

  generate(size, seed) {
    this.size = size;
    this.seed = seed;
    const random = new SeededRandom(`${seed}:${size}`);
    this.maze = MazeGenerator.generate(size, size, () => random.next());
    this.player = new Player(0, Math.floor(size / 2));
    this.optimalPath = MazePathfinder.findShortestPath(
      this.maze,
      0,
      Math.floor(size / 2),
      size - 1,
      Math.floor(size / 2),
    );
    this.startedAt = 0;
    this.finishedTime = null;
    this.running = false;
    this.hasStarted = false;
    this.status = "Ready";
  }

  restart() {
    this.player.reset();
    this.startedAt = 0;
    this.finishedTime = null;
    this.running = false;
    this.hasStarted = false;
    this.status = "Ready";
  }

  handleInput(directionName) {
    if (this.finishedTime !== null) return;
    this.player.queueMove(directionName);
  }

  update(deltaSeconds) {
    if (this.finishedTime !== null) return;

    const didStartMove = this.player.update(deltaSeconds, this.maze, 8.5);
    if (didStartMove && !this.hasStarted) {
      this.startedAt = performance.now();
      this.running = true;
      this.hasStarted = true;
      this.status = "Running";
    }

    const exitY = Math.floor(this.size / 2);
    if (!this.player.isMoving && this.player.x === this.size - 1 && this.player.y === exitY) {
      this.finishedTime = this.elapsedSeconds;
      this.running = false;
      this.status = "Finished";
    }
  }

  get elapsedSeconds() {
    if (this.finishedTime !== null) return this.finishedTime;
    if (!this.hasStarted) return 0;
    return (performance.now() - this.startedAt) / 1000;
  }
}

class CanvasMazeRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
  }

  render(game, showPracticePath) {
    const ctx = this.context;
    const canvasSize = this.canvas.width;
    const padding = 28;
    const mazePixels = canvasSize - padding * 2;
    const cellSize = mazePixels / game.maze.width;

    ctx.clearRect(0, 0, canvasSize, canvasSize);
    ctx.fillStyle = "#101314";
    ctx.fillRect(0, 0, canvasSize, canvasSize);

    this.drawGates(ctx, game, padding, cellSize, mazePixels);
    if (showPracticePath) this.drawPracticePath(ctx, game.optimalPath, padding, cellSize);
    this.drawMaze(ctx, game.maze, padding, cellSize);
    this.drawPlayer(ctx, game.player, padding, cellSize);
  }

  drawPracticePath(ctx, path, padding, cellSize) {
    if (path.length < 2) return;

    ctx.save();
    ctx.beginPath();
    for (let index = 0; index < path.length; index += 1) {
      const point = path[index];
      const x = padding + point.x * cellSize + cellSize / 2;
      const y = padding + point.y * cellSize + cellSize / 2;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineWidth = Math.max(4, cellSize * 0.18);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(255, 209, 102, 0.7)";
    ctx.shadowColor = "rgba(255, 209, 102, 0.75)";
    ctx.shadowBlur = Math.max(8, cellSize * 0.25);
    ctx.stroke();
    ctx.restore();
  }

  drawGates(ctx, game, padding, cellSize, mazePixels) {
    const gateY = Math.floor(game.size / 2);
    const y = padding + gateY * cellSize;

    ctx.fillStyle = "#49e67d";
    ctx.fillRect(padding - 12, y + cellSize * 0.22, 12, cellSize * 0.56);

    ctx.fillStyle = "#ff5c6c";
    ctx.fillRect(padding + mazePixels, y + cellSize * 0.22, 12, cellSize * 0.56);
  }

  drawMaze(ctx, maze, padding, cellSize) {
    ctx.strokeStyle = "#e8eef1";
    ctx.lineWidth = Math.max(2, cellSize * 0.08);
    ctx.lineCap = "square";

    for (let y = 0; y < maze.height; y += 1) {
      for (let x = 0; x < maze.width; x += 1) {
        const cell = maze.getCell(x, y);
        const left = padding + x * cellSize;
        const top = padding + y * cellSize;
        const right = left + cellSize;
        const bottom = top + cellSize;

        ctx.beginPath();
        if (cell.walls.North) {
          ctx.moveTo(left, top);
          ctx.lineTo(right, top);
        }
        if (cell.walls.East) {
          ctx.moveTo(right, top);
          ctx.lineTo(right, bottom);
        }
        if (cell.walls.South) {
          ctx.moveTo(right, bottom);
          ctx.lineTo(left, bottom);
        }
        if (cell.walls.West) {
          ctx.moveTo(left, bottom);
          ctx.lineTo(left, top);
        }
        ctx.stroke();
      }
    }
  }

  drawPlayer(ctx, player, padding, cellSize) {
    const position = player.getRenderPosition();
    const centerX = padding + position.x * cellSize + cellSize / 2;
    const centerY = padding + position.y * cellSize + cellSize / 2;
    const radius = Math.max(5, cellSize * 0.26);

    ctx.beginPath();
    ctx.fillStyle = "#56b6ff";
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = Math.max(2, cellSize * 0.05);
    ctx.strokeStyle = "#dff3ff";
    ctx.stroke();
  }
}

class AlgorithmDemo {
  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.size = 6;
    this.timer = null;
    this.reset();
  }

  reset() {
    this.cells = [];
    for (let y = 0; y < this.size; y += 1) {
      const row = [];
      for (let x = 0; x < this.size; x += 1) row.push(new MazeCell(x, y));
      this.cells.push(row);
    }
    this.stack = [this.getCell(0, 0)];
    this.stack[0].visited = true;
    this.current = this.stack[0];
    this.finished = false;
    this.render();
  }

  getCell(x, y) {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return null;
    return this.cells[y][x];
  }

  step() {
    if (this.finished) return;

    while (this.stack.length > 0) {
      this.current = this.stack[this.stack.length - 1];
      const neighbors = [];

      for (const direction of Directions) {
        const next = this.getCell(this.current.x + direction.dx, this.current.y + direction.dy);
        if (next && !next.visited) neighbors.push({ cell: next, direction });
      }

      if (neighbors.length === 0) {
        this.stack.pop();
        continue;
      }

      const nextStep = neighbors[Math.floor(Math.random() * neighbors.length)];
      this.current.walls[nextStep.direction.name] = false;
      nextStep.cell.walls[nextStep.direction.opposite] = false;
      nextStep.cell.visited = true;
      this.stack.push(nextStep.cell);
      this.current = nextStep.cell;
      this.render();
      return;
    }

    this.finished = true;
    this.render();
  }

  toggleAuto(button) {
    if (this.timer) {
      window.clearInterval(this.timer);
      this.timer = null;
      button.textContent = "Auto";
      return;
    }

    button.textContent = "Pause";
    this.timer = window.setInterval(() => {
      this.step();
      if (this.finished) this.toggleAuto(button);
    }, 180);
  }

  render() {
    const ctx = this.context;
    const canvasSize = Math.min(this.canvas.width, this.canvas.height);
    const padding = 28;
    const cellSize = (canvasSize - padding * 2) / this.size;
    const offsetX = (this.canvas.width - canvasSize) / 2;

    ctx.clearRect(0, 0, canvasSize, this.canvas.height);
    ctx.fillStyle = "#132027";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    for (let y = 0; y < this.size; y += 1) {
      for (let x = 0; x < this.size; x += 1) {
        const cell = this.getCell(x, y);
        const left = offsetX + padding + x * cellSize;
        const top = padding + y * cellSize;

        ctx.fillStyle = cell.visited ? "#d8f5e6" : "#27343c";
        ctx.fillRect(left + 2, top + 2, cellSize - 4, cellSize - 4);

        if (this.stack.includes(cell)) {
          ctx.fillStyle = "rgba(246, 184, 75, 0.55)";
          ctx.fillRect(left + 5, top + 5, cellSize - 10, cellSize - 10);
        }

        if (cell === this.current) {
          ctx.fillStyle = "#f26457";
          ctx.beginPath();
          ctx.arc(left + cellSize / 2, top + cellSize / 2, cellSize * 0.22, 0, Math.PI * 2);
          ctx.fill();
        }

        const right = left + cellSize;
        const bottom = top + cellSize;
        ctx.strokeStyle = "#f8f5ee";
        ctx.lineWidth = 4;
        ctx.beginPath();
        if (cell.walls.North) {
          ctx.moveTo(left, top);
          ctx.lineTo(right, top);
        }
        if (cell.walls.East) {
          ctx.moveTo(right, top);
          ctx.lineTo(right, bottom);
        }
        if (cell.walls.South) {
          ctx.moveTo(right, bottom);
          ctx.lineTo(left, bottom);
        }
        if (cell.walls.West) {
          ctx.moveTo(left, bottom);
          ctx.lineTo(left, top);
        }
        ctx.stroke();
      }
    }

    ctx.fillStyle = "#f8f5ee";
    ctx.font = "700 18px system-ui";
    ctx.fillText(this.finished ? "Maze complete" : `Stack size: ${this.stack.length}`, offsetX + 28, 398);
  }
}

const codeLessons = {
  cell: {
    title: "A cell is one room.",
    text:
      "Each room remembers its position and which walls are still standing. At the start, every wall is closed.",
    code: `class MazeCell {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.visited = false;
    this.walls = {
      North: true,
      East: true,
      South: true,
      West: true,
    };
  }
}`,
  },
  directions: {
    title: "Directions are tiny coordinate changes.",
    text:
      "A direction tells the player how x and y should change. It also knows the opposite wall to open in the next room.",
    code: `const Direction = Object.freeze({
  North: { dx: 0, dy: -1, opposite: "South" },
  East: { dx: 1, dy: 0, opposite: "West" },
  South: { dx: 0, dy: 1, opposite: "North" },
  West: { dx: -1, dy: 0, opposite: "East" },
});`,
  },
  generator: {
    title: "The generator carves until the stack is empty.",
    text:
      "The stack is the trail of rooms we can backtrack through. When the current room has no fresh neighbors, we step backward.",
    code: `while (stack.length > 0) {
  const current = stack[stack.length - 1];
  const neighbors = getUnvisitedNeighbors(current);

  if (neighbors.length === 0) {
    stack.pop();
    continue;
  }

  const next = chooseRandom(neighbors);
  removeWallBetween(current, next);
  next.cell.visited = true;
  stack.push(next.cell);
}`,
  },
  path: {
    title: "The shortest path uses a queue.",
    text:
      "Breadth-first search checks nearby rooms first. The first time it reaches the exit, it has found the shortest route.",
    code: `const queue = [start];
const visited = new Set([startKey]);

while (queue.length > 0) {
  const current = queue.shift();
  if (current === exit) return rebuildPath();

  for (const neighbor of openNeighbors(current)) {
    if (visited.has(neighbor.key)) continue;
    visited.add(neighbor.key);
    cameFrom.set(neighbor.key, current);
    queue.push(neighbor);
  }
}`,
  },
};

function initializeLessonTools() {
  initializeGridInspector();
  initializeMathLab();
  initializeCodeTabs();
  initializeAlgorithmDemo();
  initializeHeroPreview();
}

function initializeGridInspector() {
  const grid = document.querySelector("#gridInspector");
  const readout = document.querySelector("#gridReadout");
  if (!grid || !readout) return;

  for (let y = 0; y < 5; y += 1) {
    for (let x = 0; x < 5; x += 1) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "grid-cell";
      button.textContent = `${x},${y}`;
      button.addEventListener("click", () => {
        grid.querySelectorAll(".grid-cell").forEach((cell) => cell.classList.remove("active"));
        button.classList.add("active");
        readout.textContent = `Room address: x = ${x}, y = ${y}`;
      });
      grid.appendChild(button);
      if (x === 0 && y === 0) button.classList.add("active");
    }
  }
}

function initializeMathLab() {
  const slider = document.querySelector("#mathSize");
  const roomCount = document.querySelector("#roomCount");
  const doorCount = document.querySelector("#doorCount");
  const wallSwitchCount = document.querySelector("#wallSwitchCount");
  if (!slider || !roomCount || !doorCount || !wallSwitchCount) return;

  const update = () => {
    const size = Number(slider.value);
    const rooms = size * size;
    roomCount.textContent = rooms.toString();
    doorCount.textContent = (rooms - 1).toString();
    wallSwitchCount.textContent = (rooms * 4).toString();
  };

  slider.addEventListener("input", update);
  update();
}

function initializeCodeTabs() {
  const buttons = document.querySelectorAll(".tab-button");
  const text = document.querySelector("#codeLessonText");
  const block = document.querySelector("#codeBlock");
  if (!buttons.length || !text || !block) return;

  const showLesson = (name) => {
    const lesson = codeLessons[name];
    text.innerHTML = `<strong>${lesson.title}</strong>${lesson.text}`;
    block.textContent = lesson.code;
    buttons.forEach((button) => button.classList.toggle("active", button.dataset.tab === name));
  };

  buttons.forEach((button) => {
    button.addEventListener("click", () => showLesson(button.dataset.tab));
  });

  showLesson("cell");
}

function initializeAlgorithmDemo() {
  const canvas = document.querySelector("#algorithmCanvas");
  const stepButton = document.querySelector("#algoStepButton");
  const autoButton = document.querySelector("#algoAutoButton");
  const resetButton = document.querySelector("#algoResetButton");
  if (!canvas || !stepButton || !autoButton || !resetButton) return;

  const demo = new AlgorithmDemo(canvas);
  stepButton.addEventListener("click", () => demo.step());
  autoButton.addEventListener("click", () => demo.toggleAuto(autoButton));
  resetButton.addEventListener("click", () => {
    if (demo.timer) demo.toggleAuto(autoButton);
    demo.reset();
  });
}

function initializeHeroPreview() {
  const canvas = document.querySelector("#heroCanvas");
  if (!canvas) return;

  const previewRandom = new SeededRandom("academy-preview");
  const previewMaze = MazeGenerator.generate(12, 12, () => previewRandom.next());
  const previewPath = MazePathfinder.findShortestPath(previewMaze, 0, 6, 11, 6);
  const ctx = canvas.getContext("2d");
  let pulse = 0;

  const draw = () => {
    const canvasSize = canvas.width;
    const padding = 26;
    const cellSize = (canvasSize - padding * 2) / previewMaze.width;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#132027";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.beginPath();
    previewPath.forEach((point, index) => {
      const x = padding + point.x * cellSize + cellSize / 2;
      const y = padding + point.y * cellSize + cellSize / 2;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineWidth = 9 + Math.sin(pulse) * 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(246, 184, 75, 0.76)";
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = "#f8f5ee";
    ctx.lineWidth = 3;
    for (let y = 0; y < previewMaze.height; y += 1) {
      for (let x = 0; x < previewMaze.width; x += 1) {
        const cell = previewMaze.getCell(x, y);
        const left = padding + x * cellSize;
        const top = padding + y * cellSize;
        const right = left + cellSize;
        const bottom = top + cellSize;
        ctx.beginPath();
        if (cell.walls.North) {
          ctx.moveTo(left, top);
          ctx.lineTo(right, top);
        }
        if (cell.walls.East) {
          ctx.moveTo(right, top);
          ctx.lineTo(right, bottom);
        }
        if (cell.walls.South) {
          ctx.moveTo(right, bottom);
          ctx.lineTo(left, bottom);
        }
        if (cell.walls.West) {
          ctx.moveTo(left, bottom);
          ctx.lineTo(left, top);
        }
        ctx.stroke();
      }
    }

    const runner = previewPath[Math.floor(((Math.sin(pulse * 0.55) + 1) / 2) * (previewPath.length - 1))];
    ctx.fillStyle = "#3777ff";
    ctx.beginPath();
    ctx.arc(
      padding + runner.x * cellSize + cellSize / 2,
      padding + runner.y * cellSize + cellSize / 2,
      cellSize * 0.28,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    pulse += 0.035;
    requestAnimationFrame(draw);
  };

  draw();
}

const canvas = document.querySelector("#mazeCanvas");
const sizeSlider = document.querySelector("#mazeSize");
const sizeValue = document.querySelector("#mazeSizeValue");
const generateButton = document.querySelector("#generateButton");
const restartButton = document.querySelector("#restartButton");
const sideCurrentTime = document.querySelector("#sideCurrentTime");
const sideBestTime = document.querySelector("#sideBestTime");
const timerText = document.querySelector("#timer") || sideCurrentTime;
const bestTimeText = document.querySelector("#bestTime") || sideBestTime;
const movementText = document.querySelector("#movementText");
const movementModeInputs = document.querySelectorAll("input[name='movementMode']");
const seedModeInputs = document.querySelectorAll("input[name='seedMode']");
const seedInput = document.querySelector("#seedInput");
const practicePathToggle = document.querySelector("#practicePathToggle");
const newBestText = document.querySelector("#newBestText");

const inputMap = {
  ArrowUp: "North",
  KeyW: "North",
  ArrowRight: "East",
  KeyD: "East",
  ArrowDown: "South",
  KeyS: "South",
  ArrowLeft: "West",
  KeyA: "West",
};

const restartKey = "KeyR";

let currentSeed = makeSeed();
let game = new MazeSpeedrunGame(Number(sizeSlider.value), currentSeed);
let renderer = new CanvasMazeRenderer(canvas);
let lastFrame = performance.now();
let bestTime = 0;
let movementMode = document.querySelector("input[name='movementMode']:checked").value;
let seedMode = document.querySelector("input[name='seedMode']:checked").value;
let showPracticePath = practicePathToggle.checked;
let currentRunKey = "";
let nextSeedTimer = null;
let heldDirection = null;
let finishHandled = false;
const heldKeys = new Map();
const bestTimesByRun = new Map();

function formatTime(seconds) {
  if (!seconds) return "--";
  return `${seconds.toFixed(2)}s`;
}

function formatTimer(seconds) {
  return `${seconds.toFixed(2)}s`;
}

function makeSeed() {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

function runKey(size, seed) {
  return `${size}:${seed}`;
}

function syncControls() {
  const size = Number(sizeSlider.value);
  sizeValue.textContent = `${size} x ${size}`;
  updateBestDisplays();
  movementText.textContent = "Use WASD or arrow keys to move";
  practicePathToggle.disabled = seedMode !== "fixed";
  if (seedMode !== "fixed" && practicePathToggle.checked) {
    practicePathToggle.checked = false;
    showPracticePath = false;
  }
}

function resizeCanvasForDisplay() {
  const rect = canvas.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;
  const nextSize = Math.max(420, Math.floor(rect.width * pixelRatio));
  if (canvas.width !== nextSize || canvas.height !== nextSize) {
    canvas.width = nextSize;
    canvas.height = nextSize;
  }
}

function generateMaze() {
  const size = Number(sizeSlider.value);
  const seed = makeSeed();
  startMaze(size, seed);
}

function startMaze(size, seed) {
  const nextRunKey = runKey(size, seed);
  if (currentRunKey) bestTimesByRun.set(currentRunKey, bestTime);
  if (nextRunKey !== currentRunKey) bestTime = bestTimesByRun.get(nextRunKey) || 0;

  currentSeed = seed;
  currentRunKey = nextRunKey;
  seedInput.value = seed;
  game.generate(size, seed);
  finishHandled = false;
  heldDirection = null;
  heldKeys.clear();
  clearNextSeedTimer();
  hideNewBestText();
  timerText.textContent = formatTimer(0);
  sideCurrentTime.textContent = formatTimer(0);
  updateBestDisplays();
}

function cleanSeed(seed) {
  const cleaned = seed.trim().toUpperCase();
  return cleaned || makeSeed();
}

function handleFinishedRun() {
  if (game.finishedTime === null || finishHandled) return;

  const hadPreviousBest = bestTime > 0;
  const beatPreviousBest = hadPreviousBest && game.finishedTime < bestTime;

  if (beatPreviousBest) showNewBestText();
  if (!hadPreviousBest || game.finishedTime < bestTime) bestTime = game.finishedTime;
  bestTimesByRun.set(currentRunKey, bestTime);

  finishHandled = true;
  if (seedMode === "fresh") scheduleFreshSeed();
}

function updateBestDisplays() {
  const bestText = formatTime(bestTime);
  bestTimeText.textContent = bestText;
  sideBestTime.textContent = bestText;

  const isAheadOfBest = bestTime > 0 && game.hasStarted && game.finishedTime === null && game.elapsedSeconds < bestTime;
  timerText.classList.toggle("pace-ahead", isAheadOfBest);
  sideCurrentTime.classList.toggle("pace-ahead", isAheadOfBest);
  sideBestTime.classList.toggle("pace-ahead", isAheadOfBest);
}

function showNewBestText() {
  newBestText.classList.remove("hidden");
  newBestText.style.animation = "none";
  newBestText.offsetHeight;
  newBestText.style.animation = "";
}

function hideNewBestText() {
  newBestText.classList.add("hidden");
  newBestText.style.animation = "";
}

newBestText.addEventListener("animationend", () => {
  hideNewBestText();
});

function updateFinishedRun() {
  if (!finishHandled && game.finishedTime !== null) {
    handleFinishedRun();
  }
}

function updateHeldMovement() {
  if (movementMode !== "hold" || !heldDirection || game.player.isMoving) return;
  game.handleInput(heldDirection);
}

function scheduleFreshSeed() {
  clearNextSeedTimer();
  nextSeedTimer = window.setTimeout(() => {
    startMaze(Number(sizeSlider.value), makeSeed());
  }, 1300);
}

function clearNextSeedTimer() {
  if (!nextSeedTimer) return;
  window.clearTimeout(nextSeedTimer);
  nextSeedTimer = null;
}

function animationLoop(now) {
  const deltaSeconds = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  resizeCanvasForDisplay();
  updateHeldMovement();
  game.update(deltaSeconds);
  updateFinishedRun();

  const currentTimeText = formatTimer(game.elapsedSeconds);
  timerText.textContent = currentTimeText;
  sideCurrentTime.textContent = currentTimeText;
  updateBestDisplays();
  renderer.render(game, showPracticePath);

  requestAnimationFrame(animationLoop);
}

sizeSlider.addEventListener("input", syncControls);
generateButton.addEventListener("click", generateMaze);
restartButton.addEventListener("click", () => {
  restartRun();
});

function restartRun() {
  if (seedMode === "fresh") {
    startMaze(Number(sizeSlider.value), makeSeed());
    return;
  }

  startMaze(Number(sizeSlider.value), cleanSeed(seedInput.value));
}

movementModeInputs.forEach((input) => {
  input.addEventListener("change", () => {
    movementMode = document.querySelector("input[name='movementMode']:checked").value;
    heldDirection = null;
    heldKeys.clear();
    syncControls();
  });
});

seedModeInputs.forEach((input) => {
  input.addEventListener("change", () => {
    seedMode = document.querySelector("input[name='seedMode']:checked").value;
    if (seedMode === "fresh") startMaze(Number(sizeSlider.value), makeSeed());
    else startMaze(Number(sizeSlider.value), cleanSeed(seedInput.value));
    syncControls();
  });
});

practicePathToggle.addEventListener("change", () => {
  showPracticePath = practicePathToggle.checked && seedMode === "fixed";
});

seedInput.addEventListener("change", () => {
  if (seedMode !== "fixed") return;
  startMaze(Number(sizeSlider.value), cleanSeed(seedInput.value));
});

window.addEventListener("keydown", (event) => {
  if (isTypingInControl(event.target)) return;

  if (event.code === restartKey) {
    event.preventDefault();
    restartRun();
    return;
  }

  const direction = inputMap[event.code];
  if (!direction) return;

  event.preventDefault();
  heldKeys.set(event.code, direction);
  heldDirection = direction;

  if (movementMode === "tap") {
    if (event.repeat) return;
    game.handleInput(direction);
  } else if (!game.player.isMoving) {
    game.handleInput(direction);
  }
});

window.addEventListener("keyup", (event) => {
  if (isTypingInControl(event.target)) return;

  if (!inputMap[event.code]) return;

  event.preventDefault();
  heldKeys.delete(event.code);
  const remainingDirections = Array.from(heldKeys.values());
  heldDirection = remainingDirections.length > 0 ? remainingDirections[remainingDirections.length - 1] : null;
});

window.addEventListener("resize", resizeCanvasForDisplay);

function isTypingInControl(target) {
  return (target instanceof HTMLInputElement && target.type === "text") || target instanceof HTMLTextAreaElement;
}

const classroomSteps = [
  {
    title: "Code warm-up",
    file: "notes",
    goal:
      "Before the game, type a tiny JavaScript sentence. This teaches the punctuation you will see everywhere: parentheses, braces, commas, colons, and semicolons.",
    symbols: [
      ["const", "Creates a named value. We use it when we do not plan to replace that value later."],
      ["()", "Parentheses hold information we give to something, like the text going into console.log()."],
      ["{}", "Braces group related pieces together. In objects, they hold name/value pairs."],
      [":", "A colon means the name on the left gets the value on the right inside an object."],
      [",", "A comma separates items in a list or object so JavaScript knows where one item ends."],
      [";", "A semicolon is a full stop for a code sentence. JavaScript often guesses it, but we write it to be clear."],
    ],
    code: `const hero = {
  name: "Maze Runner",
  speed: 8,
};

console.log(hero.name);`,
  },
  {
    title: "Make the page",
    file: "html",
    goal:
      "Create the visible parts of the game: a title, a status line, the drawing canvas, and a button for a fresh maze.",
    symbols: [
      ["<div>", "HTML tags are boxes on the page. This div groups the whole game."],
      ["id", "An id gives one element a unique name so JavaScript can find it later."],
      ["canvas", "A canvas is a drawing board. JavaScript will draw the maze on it."],
    ],
    code: `<div class="app">
  <h1>Maze Speedrun</h1>
  <p id="status">Reach the red exit.</p>
  <canvas id="maze" width="600" height="600"></canvas>
  <button id="newMaze">New maze</button>
</div>`,
  },
  {
    title: "Dress the game",
    file: "css",
    goal:
      "Add enough CSS to make the project feel like a real game screen. CSS uses braces too, but here they hold visual rules.",
    symbols: [
      ["body", "This selector means the rules apply to the whole page."],
      [".app", "A dot means class. This targets the element with class=\"app\"."],
      ["property: value;", "CSS rules use a colon between the thing you change and the value you choose."],
    ],
    code: `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #101820;
  color: #f8f5ee;
  font-family: system-ui, sans-serif;
}

.app {
  width: min(92vw, 720px);
  display: grid;
  gap: 12px;
  text-align: center;
}

canvas {
  width: 100%;
  border: 3px solid #f8f5ee;
  background: #172026;
}

button {
  padding: 12px 16px;
  border: 0;
  border-radius: 6px;
  background: #28b67a;
  font-weight: 900;
}`,
  },
  {
    title: "Find the tools",
    file: "js",
    goal:
      "Ask JavaScript to grab the HTML pieces. Then create a few numbers that every drawing step will reuse.",
    symbols: [
      ["document.querySelector", "Searches the page for one matching element."],
      ["#maze", "The # means id, so this finds the element with id=\"maze\"."],
      ["getContext(\"2d\")", "Turns the canvas into a 2D drawing surface."],
    ],
    code: `const canvas = document.querySelector("#maze");
const ctx = canvas.getContext("2d");
const statusText = document.querySelector("#status");
const newMazeButton = document.querySelector("#newMaze");

const size = 10;
const cellSize = canvas.width / size;`,
  },
  {
    title: "Teach directions",
    file: "js",
    goal:
      "Make a list of movement directions. Each direction says how x and y change, and which wall is opposite.",
    symbols: [
      ["[]", "Square brackets make a list. We will loop through this list later."],
      ["dx and dy", "These are small movement numbers. East is x + 1, north is y - 1."],
      ["opposite", "When we open one wall, the neighboring cell must open the matching opposite wall."],
    ],
    code: `const directions = [
  { name: "North", dx: 0, dy: -1, opposite: "South" },
  { name: "East", dx: 1, dy: 0, opposite: "West" },
  { name: "South", dx: 0, dy: 1, opposite: "North" },
  { name: "West", dx: -1, dy: 0, opposite: "East" },
];`,
  },
  {
    title: "Create rooms",
    file: "js",
    goal:
      "Build the maze out of cells. A cell is one room with four walls and a visited flag for the algorithm.",
    symbols: [
      ["function", "A reusable recipe. We give it x and y, and it returns a new room object."],
      ["return", "Sends a value back out of the function."],
      ["true and false", "Boolean values. They mean yes and no."],
    ],
    code: `function makeCell(x, y) {
  return {
    x: x,
    y: y,
    visited: false,
    walls: {
      North: true,
      East: true,
      South: true,
      West: true,
    },
  };
}

let maze = [];

function buildGrid() {
  maze = [];
  for (let y = 0; y < size; y += 1) {
    const row = [];
    for (let x = 0; x < size; x += 1) {
      row.push(makeCell(x, y));
    }
    maze.push(row);
  }
}`,
  },
  {
    title: "Look up neighbors",
    file: "js",
    goal:
      "Write helper functions. One safely gets a cell. One opens the wall between two cells. One finds fresh neighbors.",
    symbols: [
      ["if", "A decision. If the condition is true, the code inside the braces runs."],
      ["||", "Means OR. If any part is true, the whole check is true."],
      ["push", "Adds a new item to the end of a list."],
    ],
    code: `function getCell(x, y) {
  if (x < 0 || y < 0 || x >= size || y >= size) {
    return null;
  }
  return maze[y][x];
}

function removeWall(current, next, direction) {
  current.walls[direction.name] = false;
  next.walls[direction.opposite] = false;
}

function unvisitedNeighbors(cell) {
  const neighbors = [];
  for (const direction of directions) {
    const next = getCell(cell.x + direction.dx, cell.y + direction.dy);
    if (next && !next.visited) {
      neighbors.push({ cell: next, direction: direction });
    }
  }
  return neighbors;
}`,
  },
  {
    title: "Carve the maze",
    file: "js",
    goal:
      "Use depth-first search. The stack remembers the path. If we get stuck, pop means step backward.",
    symbols: [
      ["while", "Repeats while a condition stays true."],
      ["length", "How many items are in a list."],
      ["Math.random()", "Gives a random number from 0 up to, but not including, 1."],
    ],
    code: `function generateMaze() {
  buildGrid();
  const start = getCell(0, Math.floor(size / 2));
  const stack = [start];
  start.visited = true;

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const neighbors = unvisitedNeighbors(current);

    if (neighbors.length === 0) {
      stack.pop();
      continue;
    }

    const choice = neighbors[Math.floor(Math.random() * neighbors.length)];
    removeWall(current, choice.cell, choice.direction);
    choice.cell.visited = true;
    stack.push(choice.cell);
  }

  getCell(0, Math.floor(size / 2)).walls.West = false;
  getCell(size - 1, Math.floor(size / 2)).walls.East = false;
}`,
  },
  {
    title: "Draw the maze",
    file: "js",
    goal:
      "Turn the room data into lines on the canvas. If a wall is true, draw that wall.",
    symbols: [
      ["ctx.beginPath()", "Starts a fresh drawing path."],
      ["moveTo and lineTo", "Move the pen, then draw a line to a point."],
      ["stroke()", "Actually paints the lines onto the canvas."],
    ],
    code: `function drawMaze() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#f8f5ee";

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const cell = getCell(x, y);
      const left = x * cellSize;
      const top = y * cellSize;
      const right = left + cellSize;
      const bottom = top + cellSize;

      ctx.beginPath();
      if (cell.walls.North) {
        ctx.moveTo(left, top);
        ctx.lineTo(right, top);
      }
      if (cell.walls.East) {
        ctx.moveTo(right, top);
        ctx.lineTo(right, bottom);
      }
      if (cell.walls.South) {
        ctx.moveTo(right, bottom);
        ctx.lineTo(left, bottom);
      }
      if (cell.walls.West) {
        ctx.moveTo(left, bottom);
        ctx.lineTo(left, top);
      }
      ctx.stroke();
    }
  }
}`,
  },
  {
    title: "Add the player",
    file: "js",
    goal:
      "Create the player, draw the green start and red exit, and render the whole game in the right order.",
    symbols: [
      ["let", "Creates a value we are allowed to replace later, like the player's position."],
      ["arc", "Draws a circle. The final Math.PI * 2 means go all the way around."],
      ["render", "A common name for drawing the current state of the game."],
    ],
    code: `let player = { x: 0, y: Math.floor(size / 2) };
let startedAt = 0;
let finished = false;

function resetPlayer() {
  player = { x: 0, y: Math.floor(size / 2) };
  startedAt = 0;
  finished = false;
  statusText.textContent = "Reach the red exit.";
}

function drawPlayer() {
  const centerX = player.x * cellSize + cellSize / 2;
  const centerY = player.y * cellSize + cellSize / 2;

  ctx.fillStyle = "#28b67a";
  ctx.fillRect(0, player.y * cellSize + cellSize * 0.25, 12, cellSize * 0.5);
  ctx.fillStyle = "#f26457";
  ctx.fillRect(canvas.width - 12, player.y * cellSize + cellSize * 0.25, 12, cellSize * 0.5);

  ctx.fillStyle = "#3777ff";
  ctx.beginPath();
  ctx.arc(centerX, centerY, cellSize * 0.25, 0, Math.PI * 2);
  ctx.fill();
}

function render() {
  drawMaze();
  drawPlayer();
}`,
  },
  {
    title: "Move and finish",
    file: "js",
    goal:
      "Read the keyboard, check walls before moving, start the timer, and celebrate when the player reaches the exit.",
    symbols: [
      ["event", "Information about what just happened, like which key was pressed."],
      ["switch", "A tidy way to choose different code for different values."],
      ["toFixed(2)", "Formats a number with two digits after the decimal point."],
    ],
    code: `function canMove(direction) {
  const cell = getCell(player.x, player.y);
  return cell && !cell.walls[direction.name];
}

function tryMove(direction) {
  if (!canMove(direction) || finished) {
    return;
  }

  if (startedAt === 0) {
    startedAt = Date.now();
  }

  player.x += direction.dx;
  player.y += direction.dy;

  if (player.x === size - 1 && player.y === Math.floor(size / 2)) {
    finished = true;
    const seconds = (Date.now() - startedAt) / 1000;
    statusText.textContent = "Finished in " + seconds.toFixed(2) + "s!";
  }

  render();
}

window.addEventListener("keydown", (event) => {
  const keyMap = {
    ArrowUp: "North",
    KeyW: "North",
    ArrowRight: "East",
    KeyD: "East",
    ArrowDown: "South",
    KeyS: "South",
    ArrowLeft: "West",
    KeyA: "West",
  };

  const directionName = keyMap[event.code];
  if (!directionName) {
    return;
  }

  event.preventDefault();
  const direction = directions.find((item) => item.name === directionName);
  tryMove(direction);
});`,
  },
  {
    title: "Start and restart",
    file: "js",
    goal:
      "Write the final starter function. It generates the maze, resets the player, draws everything, and connects the button.",
    symbols: [
      ["addEventListener", "Connects a function to something the user does."],
      ["startGame();", "The parentheses run the function right now."],
      ["You did it", "After this room, the preview is your finished game."],
    ],
    code: `function startGame() {
  generateMaze();
  resetPlayer();
  render();
}

newMazeButton.addEventListener("click", startGame);

startGame();`,
  },
];

const snakeClassroomSteps = [
  {
    title: "Snake warm-up",
    file: "notes",
    goal:
      "Snake is about a moving list. The head moves first, the body follows, and food makes the list longer.",
    symbols: [
      ["array", "An array is a list. Snake uses an array because the body has many squares."],
      ["object", "Each body square is an object with x and y positions."],
      ["loop", "A loop lets the game update again and again."],
    ],
    code: `const snakeIdea = {
  head: { x: 5, y: 5 },
  food: { x: 8, y: 5 },
  goal: "eat food and grow",
};

console.log(snakeIdea.goal);`,
  },
  {
    title: "Make the page",
    file: "html",
    goal:
      "Create the Snake game screen: title, score, canvas, and a restart button.",
    symbols: [
      ["h1", "A big heading. It tells the player what game they are playing."],
      ["span", "A small inline piece of text. We use it for the changing score number."],
      ["canvas", "The drawing board for the grid, snake, and food."],
    ],
    code: `<div class="app">
  <h1>Snake</h1>
  <p>Score: <span id="score">0</span></p>
  <canvas id="game" width="600" height="600"></canvas>
  <button id="restart">Restart</button>
</div>`,
  },
  {
    title: "Style the board",
    file: "css",
    goal:
      "Make a simple arcade screen. The canvas stays square, and the button is easy to spot.",
    symbols: [
      ["place-items", "Centers the game on the page."],
      ["min()", "Chooses the smaller value. This helps the board fit on different screens."],
      ["border-radius", "Rounds corners by a little bit."],
    ],
    code: `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #111820;
  color: #f7fff9;
  font-family: system-ui, sans-serif;
}

.app {
  width: min(92vw, 720px);
  display: grid;
  gap: 12px;
  text-align: center;
}

canvas {
  width: 100%;
  border: 3px solid #f7fff9;
  background: #17242c;
}

button {
  padding: 12px 16px;
  border: 0;
  border-radius: 6px;
  background: #7ee081;
  font-weight: 900;
}`,
  },
  {
    title: "Grab the pieces",
    file: "js",
    goal:
      "Connect JavaScript to the canvas, score text, and restart button. Then set up the grid size.",
    symbols: [
      ["const", "A value we do not plan to replace."],
      ["querySelector", "Finds an HTML element so JavaScript can use it."],
      ["tileSize", "One square on the Snake board."],
    ],
    code: `const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const scoreText = document.querySelector("#score");
const restartButton = document.querySelector("#restart");

const tileCount = 20;
const tileSize = canvas.width / tileCount;`,
  },
  {
    title: "Create game state",
    file: "js",
    goal:
      "Store everything that changes: the snake body, direction, food, score, and whether the game is over.",
    symbols: [
      ["let", "A value we are allowed to replace later."],
      ["[]", "An array. The snake body is a list of squares."],
      ["{ x: 10, y: 10 }", "An object holding one grid position."],
    ],
    code: `let snake = [{ x: 10, y: 10 }];
let direction = { x: 1, y: 0 };
let nextDirection = { x: 1, y: 0 };
let food = { x: 14, y: 10 };
let score = 0;
let gameOver = false;`,
  },
  {
    title: "Draw squares",
    file: "js",
    goal:
      "Write reusable drawing code. Snake is drawn from many grid squares.",
    symbols: [
      ["function", "A named recipe that can be reused."],
      ["fillRect", "Draws a filled rectangle on the canvas."],
      ["*", "Multiplication. Grid x becomes pixel x by multiplying by tile size."],
    ],
    code: `function drawSquare(square, color) {
  ctx.fillStyle = color;
  ctx.fillRect(
    square.x * tileSize,
    square.y * tileSize,
    tileSize - 2,
    tileSize - 2,
  );
}

function drawGame() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawSquare(food, "#ff5c6c");
  snake.forEach((part, index) => {
    drawSquare(part, index === 0 ? "#7ee081" : "#28b67a");
  });
}`,
  },
  {
    title: "Move the snake",
    file: "js",
    goal:
      "Move by making a new head. If no food was eaten, remove the tail so the snake stays the same length.",
    symbols: [
      ["...", "Spread copies the old head object before we change its x and y."],
      ["unshift", "Adds a new item to the front of an array."],
      ["pop", "Removes the last item from an array."],
    ],
    code: `function moveSnake() {
  direction = nextDirection;
  const head = { ...snake[0] };
  head.x += direction.x;
  head.y += direction.y;
  snake.unshift(head);

  const ateFood = head.x === food.x && head.y === food.y;
  if (ateFood) {
    score += 1;
    scoreText.textContent = score;
    placeFood();
  } else {
    snake.pop();
  }
}`,
  },
  {
    title: "Place food",
    file: "js",
    goal:
      "Put food in a random grid square. If it appears inside the snake, try again.",
    symbols: [
      ["Math.floor", "Rounds a number down to a whole number."],
      ["Math.random", "Creates a random decimal from 0 up to 1."],
      ["some", "Checks whether at least one item in an array matches a condition."],
    ],
    code: `function placeFood() {
  food = {
    x: Math.floor(Math.random() * tileCount),
    y: Math.floor(Math.random() * tileCount),
  };

  const foodInsideSnake = snake.some((part) => part.x === food.x && part.y === food.y);
  if (foodInsideSnake) {
    placeFood();
  }
}`,
  },
  {
    title: "Detect crashes",
    file: "js",
    goal:
      "End the game if the snake hits a wall or runs into its own body.",
    symbols: [
      ["||", "OR. One true crash condition is enough to end the game."],
      ["slice(1)", "Gets the body without the head."],
      ["return", "Stops the function and sends back a result."],
    ],
    code: `function didCrash() {
  const head = snake[0];
  const hitWall =
    head.x < 0 ||
    head.y < 0 ||
    head.x >= tileCount ||
    head.y >= tileCount;

  const hitBody = snake.slice(1).some((part) => part.x === head.x && part.y === head.y);
  return hitWall || hitBody;
}`,
  },
  {
    title: "Build the game loop",
    file: "js",
    goal:
      "The game loop updates the world, draws the result, and schedules itself to run again.",
    symbols: [
      ["setTimeout", "Runs code after a short delay."],
      ["if (gameOver)", "A guard that stops the loop when the game ends."],
      ["textContent", "Changes visible text on the page."],
    ],
    code: `function gameLoop() {
  if (gameOver) {
    return;
  }

  moveSnake();
  if (didCrash()) {
    gameOver = true;
    scoreText.textContent = score + " - Game over";
    return;
  }

  drawGame();
  setTimeout(gameLoop, 120);
}`,
  },
  {
    title: "Read arrow keys",
    file: "js",
    goal:
      "Use keyboard input to change direction. The snake is not allowed to reverse directly into itself.",
    symbols: [
      ["event.code", "The physical key that was pressed."],
      ["!==", "Means not equal."],
      ["preventDefault", "Stops arrow keys from scrolling the page."],
    ],
    code: `window.addEventListener("keydown", (event) => {
  if (event.code === "ArrowUp" && direction.y !== 1) {
    nextDirection = { x: 0, y: -1 };
  } else if (event.code === "ArrowRight" && direction.x !== -1) {
    nextDirection = { x: 1, y: 0 };
  } else if (event.code === "ArrowDown" && direction.y !== -1) {
    nextDirection = { x: 0, y: 1 };
  } else if (event.code === "ArrowLeft" && direction.x !== 1) {
    nextDirection = { x: -1, y: 0 };
  } else {
    return;
  }

  event.preventDefault();
});`,
  },
  {
    title: "Start and restart",
    file: "js",
    goal:
      "Reset every changing value, draw the first frame, and start the loop.",
    symbols: [
      ["restartButton", "The button from the HTML page."],
      ["addEventListener", "Connects the click to startGame."],
      ["startGame()", "Runs the function so the game begins immediately."],
    ],
    code: `function startGame() {
  snake = [{ x: 10, y: 10 }];
  direction = { x: 1, y: 0 };
  nextDirection = { x: 1, y: 0 };
  score = 0;
  gameOver = false;
  scoreText.textContent = score;
  placeFood();
  drawGame();
  gameLoop();
}

restartButton.addEventListener("click", startGame);

startGame();`,
  },
];

const classroomCourses = {
  maze: {
    title: "Build your maze game",
    progressName: "Maze",
    downloadName: "my-maze-speedrun.html",
    steps: classroomSteps,
  },
  snake: {
    title: "Build your snake game",
    progressName: "Snake",
    downloadName: "my-snake-game.html",
    steps: snakeClassroomSteps,
  },
};

let classroomIndex = 0;
let activeCourseKey = "maze";
const completedClassroomSteps = {
  maze: new Set(),
  snake: new Set(),
};

function activeCourse() {
  return classroomCourses[activeCourseKey];
}

function activeSteps() {
  return activeCourse().steps;
}

function activeCompletedSteps() {
  return completedClassroomSteps[activeCourseKey];
}

function normalizeLessonCode(code) {
  return code.replace(/\s+/g, " ").trim();
}

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function initializeCodingClassroom() {
  const room = document.querySelector("#learningRoom");
  const startButton = document.querySelector("#startLearningButton");
  const closeButton = document.querySelector("#closeLearningRoom");
  const stepsList = document.querySelector("#lessonSteps");
  const courseButtons = document.querySelectorAll(".course-picker button");
  const editor = document.querySelector("#codeEditor");
  const checkButton = document.querySelector("#checkCodeButton");
  const resetButton = document.querySelector("#resetStepButton");
  const nextButton = document.querySelector("#nextLessonButton");
  const hintButton = document.querySelector("#showHintButton");
  const previewButton = document.querySelector("#previewProjectButton");
  const downloadButton = document.querySelector("#downloadProjectButton");

  if (!room || !startButton || !stepsList || !editor) return;

  const openRoom = () => {
    room.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    renderClassroomStep();
    editor.focus();
  };

  const closeRoom = () => {
    room.classList.add("hidden");
    document.body.style.overflow = "";
  };

  startButton.addEventListener("click", openRoom);
  closeButton.addEventListener("click", closeRoom);

  courseButtons.forEach((button) => {
    button.addEventListener("click", () => {
      activeCourseKey = button.dataset.course;
      classroomIndex = 0;
      renderLessonStepButtons();
      renderClassroomStep();
      editor.focus();
    });
  });

  room.addEventListener("click", (event) => {
    const action = event.target;
    if (!(action instanceof HTMLElement)) return;

    if (action.id === "checkCodeButton") {
      checkCurrentStep();
    } else if (action.id === "resetStepButton") {
      editor.value = "";
      updateCheckMessage("Cleared. Type this room again when you are ready.", "");
      editor.focus();
    } else if (action.id === "nextLessonButton") {
      if (classroomIndex < activeSteps().length - 1) {
        classroomIndex += 1;
        renderClassroomStep();
        editor.focus();
      }
    } else if (action.id === "showHintButton") {
      showStepHint();
    } else if (action.id === "previewProjectButton") {
      updateStudentPreview();
    } else if (action.id === "downloadProjectButton" && !downloadButton.disabled) {
      downloadStudentProject();
    }
  });

  editor.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    event.preventDefault();
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    editor.value = `${editor.value.slice(0, start)}  ${editor.value.slice(end)}`;
    editor.selectionStart = start + 2;
    editor.selectionEnd = start + 2;
  });

  renderLessonStepButtons();
  initializeHelperChat();
  renderClassroomStep();
}

function renderLessonStepButtons() {
  const stepsList = document.querySelector("#lessonSteps");
  const editor = document.querySelector("#codeEditor");
  stepsList.innerHTML = "";

  activeSteps().forEach((step, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = `${index + 1}. ${step.title}`;
    button.addEventListener("click", () => {
      classroomIndex = index;
      renderClassroomStep();
      editor.focus();
    });
    item.appendChild(button);
    stepsList.appendChild(item);
  });
}

function renderClassroomStep() {
  const step = activeSteps()[classroomIndex];
  const course = activeCourse();
  const completedSteps = activeCompletedSteps();
  const editor = document.querySelector("#codeEditor");
  const nextButton = document.querySelector("#nextLessonButton");
  const buttons = document.querySelectorAll("#lessonSteps button");
  const courseButtons = document.querySelectorAll(".course-picker button");

  document.querySelector("#courseSidebarTitle").textContent = course.title;
  document.querySelector("#roomProgressText").textContent =
    `${course.progressName} room ${classroomIndex + 1} of ${activeSteps().length}`;
  document.querySelector("#roomTitle").textContent = step.title;
  document.querySelector("#roomGoal").textContent = step.goal;
  document.querySelector("#targetCode").textContent = step.code;
  document.querySelector("#symbolExplainer").innerHTML = step.symbols
    .map(
      ([symbol, explanation]) =>
        `<div class="symbol-note"><strong>${escapeHtml(symbol)}</strong>: ${escapeHtml(explanation)}</div>`,
    )
    .join("");

  editor.value = completedSteps.has(classroomIndex) ? step.code : "";
  nextButton.disabled = !completedSteps.has(classroomIndex) || classroomIndex === activeSteps().length - 1;
  updateCheckMessage(
    completedSteps.has(classroomIndex)
      ? "This room is complete. You can move on or edit it again."
      : "Type the code for this room, then run the check.",
    completedSteps.has(classroomIndex) ? "success" : "",
  );

  buttons.forEach((button, index) => {
    button.classList.toggle("active", index === classroomIndex);
    button.classList.toggle("done", completedSteps.has(index));
  });
  courseButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.course === activeCourseKey);
  });

  updateDownloadState();
  updateStudentPreview();
}

function checkCurrentStep() {
  const editor = document.querySelector("#codeEditor");
  const step = activeSteps()[classroomIndex];
  const typed = normalizeLessonCode(editor.value);
  const target = normalizeLessonCode(step.code);

  if (typed !== target) {
    updateCheckMessage("Almost. Compare punctuation, spelling, and missing lines, then try again.", "error");
    return;
  }

  activeCompletedSteps().add(classroomIndex);
  updateCheckMessage("Nice. This room works and has been added to your game.", "success");
  renderClassroomStep();
}

function showStepHint() {
  const step = activeSteps()[classroomIndex];
  const lines = step.code.split("\n");
  const hint = lines.slice(0, Math.min(3, lines.length)).join(" / ");
  updateCheckMessage(`Hint: start with ${hint}`, "");
}

function updateCheckMessage(message, type) {
  const checkMessage = document.querySelector("#checkMessage");
  checkMessage.textContent = message;
  checkMessage.classList.toggle("success", type === "success");
  checkMessage.classList.toggle("error", type === "error");
}

function updateDownloadState() {
  const downloadButton = document.querySelector("#downloadProjectButton");
  const downloadHint = document.querySelector("#downloadHint");
  const completedSteps = activeCompletedSteps();
  const isFinished = completedSteps.size === activeSteps().length;
  downloadButton.disabled = !isFinished;
  downloadHint.textContent = isFinished
    ? "All rooms complete. Download the game you typed."
    : `${completedSteps.size} of ${activeSteps().length} rooms complete.`;
}

function buildStudentFiles(includeCurrent = false) {
  const htmlParts = [];
  const cssParts = [];
  const jsParts = [];

  activeSteps().forEach((step, index) => {
    const shouldUseStep = activeCompletedSteps().has(index) || (includeCurrent && index === classroomIndex);
    if (!shouldUseStep || step.file === "notes") return;
    if (step.file === "html") htmlParts.push(step.code);
    if (step.file === "css") cssParts.push(step.code);
    if (step.file === "js") jsParts.push(step.code);
  });

  return {
    html: htmlParts.join("\n\n"),
    css: cssParts.join("\n\n"),
    js: jsParts.join("\n\n"),
  };
}

function buildStudentDocument() {
  const files = buildStudentFiles();
  const title = activeCourseKey === "snake" ? "My Snake Game" : "My Maze Speedrun";
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <style>
${files.css}
    </style>
  </head>
  <body>
${files.html}
    <script>
${files.js}
    </script>
  </body>
</html>`;
}

function updateStudentPreview() {
  const preview = document.querySelector("#studentPreview");
  const previewStatus = document.querySelector("#previewStatus");
  if (!preview) return;

  preview.srcdoc = buildStudentDocument();
  previewStatus.textContent =
    activeCompletedSteps().size === activeSteps().length ? "Finished game" : "Preview updates as rooms complete";
}

function downloadStudentProject() {
  const blob = new Blob([buildStudentDocument()], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = activeCourse().downloadName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function initializeHelperChat() {
  const form = document.querySelector("#helperChatForm");
  const input = document.querySelector("#helperChatInput");
  const messages = document.querySelector("#chatMessages");
  if (!form || !input || !messages) return;

  messages.innerHTML = "";
  addChatMessage(
    "helper",
    "Hi. Ask me things like \"what does const mean?\", \"why use an array?\", \"what is this room doing?\", or \"I got an error\".",
  );

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question) return;

    addChatMessage("user", question);
    input.value = "";
    addChatMessage("helper", answerHelperQuestion(question));
  });
}

function addChatMessage(type, text) {
  const messages = document.querySelector("#chatMessages");
  const bubble = document.createElement("div");
  bubble.className = `chat-bubble ${type === "user" ? "user" : "helper"}`;
  bubble.textContent = text;
  messages.appendChild(bubble);
  messages.scrollTop = messages.scrollHeight;
}

function answerHelperQuestion(question) {
  const lower = question.toLowerCase();
  const step = activeSteps()[classroomIndex];
  const courseName = activeCourse().progressName;

  if (lower.includes("this room") || lower.includes("what do i do") || lower.includes("next")) {
    return `This ${courseName} room is about: ${step.goal} Type the target code exactly, then press Run check.`;
  }

  if (lower.includes("const")) {
    return "const creates a named value that you do not plan to replace. Example: const size = 10; means size should stay 10.";
  }

  if (lower.includes("let")) {
    return "let creates a named value you can change later. Games use let for score, player position, direction, and gameOver.";
  }

  if (lower.includes("function")) {
    return "A function is a reusable recipe. You write it once, then run it by typing its name with parentheses, like drawGame();";
  }

  if (lower.includes("array") || lower.includes("list") || lower.includes("[]")) {
    return "An array is a list. Snake uses an array for body parts. Maze uses arrays for rows and cells. Items are separated by commas.";
  }

  if (lower.includes("object") || lower.includes("{}") || lower.includes("brace")) {
    return "An object groups related values inside braces. Example: { x: 5, y: 2 }. The colon connects each name to its value.";
  }

  if (lower.includes("semicolon") || lower.includes(";")) {
    return "A semicolon is like a period at the end of a code sentence. JavaScript can sometimes guess it, but writing it keeps your code clearer.";
  }

  if (lower.includes("colon") || lower.includes(":")) {
    return "A colon is used inside objects and CSS. In JavaScript objects, x: 5 means the x property has the value 5.";
  }

  if (lower.includes("comma") || lower.includes(",")) {
    return "A comma separates items. In { x: 5, y: 2 }, the comma tells JavaScript that x and y are two different properties.";
  }

  if (lower.includes("canvas")) {
    return "Canvas is a drawing board in HTML. JavaScript gets a 2D drawing tool from it with canvas.getContext(\"2d\").";
  }

  if (lower.includes("loop")) {
    return "A game loop repeats: update the game state, draw the result, then run again. Snake uses this so the snake keeps moving.";
  }

  if (lower.includes("collision") || lower.includes("crash")) {
    return "Collision means checking whether two things are in the same place. Snake checks whether the head hits a wall or a body part.";
  }

  if (lower.includes("maze")) {
    return "The Maze course teaches grids, cells, walls, coordinates, drawing lines, movement checks, and a maze-generating algorithm.";
  }

  if (lower.includes("snake")) {
    return "The Snake course teaches arrays, the game loop, keyboard direction, food, growth, and collision detection.";
  }

  if (lower.includes("error") || lower.includes("wrong") || lower.includes("not work")) {
    return "Most beginner errors are tiny punctuation issues. Check spelling, matching braces, commas between object properties, and parentheses after function calls.";
  }

  return `Good question. In this room, focus on this idea: ${step.goal} If you ask about a specific word like function, array, canvas, colon, or semicolon, I can explain it directly.`;
}

initializeLessonTools();
initializeCodingClassroom();
startMaze(Number(sizeSlider.value), currentSeed);
syncControls();
requestAnimationFrame(animationLoop);
