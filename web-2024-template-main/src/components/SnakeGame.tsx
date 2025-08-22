import { useEffect, useMemo, useRef, useState } from "react";

type GridPoint = { x: number; y: number };

const CANVAS_SIZE = 400;
const GRID_SIZE = 20; // 20x20 grid
const CELL_SIZE = CANVAS_SIZE / GRID_SIZE; // 20px per cell

const INITIAL_SNAKE: GridPoint[] = [
  { x: 10, y: 10 },
  { x: 9, y: 10 },
  { x: 8, y: 10 },
];

const HIGH_SCORE_KEY = "snake_high_score";

type Direction = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";

function arePointsEqual(a: GridPoint, b: GridPoint): boolean {
  return a.x === b.x && a.y === b.y;
}

function getNextHead(head: GridPoint, direction: Direction): GridPoint {
  switch (direction) {
    case "ArrowUp":
      return { x: head.x, y: head.y - 1 };
    case "ArrowDown":
      return { x: head.x, y: head.y + 1 };
    case "ArrowLeft":
      return { x: head.x - 1, y: head.y };
    case "ArrowRight":
      return { x: head.x + 1, y: head.y };
    default:
      return head;
  }
}

function isOppositeDirection(a: Direction, b: Direction): boolean {
  return (
    (a === "ArrowUp" && b === "ArrowDown") ||
    (a === "ArrowDown" && b === "ArrowUp") ||
    (a === "ArrowLeft" && b === "ArrowRight") ||
    (a === "ArrowRight" && b === "ArrowLeft")
  );
}

function randomFood(exclude: GridPoint[]): GridPoint {
  // Avoid placing food on the snake
  const occupied = new Set(exclude.map((p) => `${p.x}:${p.y}`));
  while (true) {
    const x = Math.floor(Math.random() * GRID_SIZE);
    const y = Math.floor(Math.random() * GRID_SIZE);
    const key = `${x}:${y}`;
    if (!occupied.has(key)) return { x, y };
  }
}

export default function SnakeGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [snake, setSnake] = useState<GridPoint[]>(INITIAL_SNAKE);
  const [direction, setDirection] = useState<Direction>("ArrowRight");
  const directionRef = useRef<Direction>(direction);
  const [food, setFood] = useState<GridPoint>(() => randomFood(INITIAL_SNAKE));
  const [score, setScore] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(() => {
    const saved = localStorage.getItem(HIGH_SCORE_KEY);
    return saved ? Number(saved) : 0;
  });
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isGameOver, setIsGameOver] = useState<boolean>(false);

  // Speed increases every 5 points, min 80ms, base 160ms
  const speedMs = useMemo(() => {
    const step = Math.floor(score / 5);
    const value = Math.max(80, 160 - step * 10);
    return value;
  }, [score]);

  useEffect(() => {
    directionRef.current = direction;
  }, [direction]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const key = e.key as Direction | " " | "p" | "P" | string;

      if (key === " " || key === "p" || key === "P") {
        e.preventDefault();
        togglePause();
        return;
      }

      const allowed: Direction[] = [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
      ];
      if (!allowed.includes(key as Direction)) return;

      const nextDir = key as Direction;
      // Prevent reversing into itself
      if (isOppositeDirection(directionRef.current, nextDir)) return;
      setDirection(nextDir);
    };

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  // Game loop
  useEffect(() => {
    if (isPaused || isGameOver) return;

    const tick = () => {
      setSnake((prevSnake) => {
        const currentHead = prevSnake[0];
        const nextHead = getNextHead(currentHead, directionRef.current);

        // Wall collision
        if (
          nextHead.x < 0 ||
          nextHead.y < 0 ||
          nextHead.x >= GRID_SIZE ||
          nextHead.y >= GRID_SIZE
        ) {
          setIsGameOver(true);
          return prevSnake;
        }

        // Self collision
        for (let i = 0; i < prevSnake.length; i += 1) {
          if (arePointsEqual(prevSnake[i], nextHead)) {
            setIsGameOver(true);
            return prevSnake;
          }
        }

        const newSnake = [nextHead, ...prevSnake];
        const ateFood = arePointsEqual(nextHead, food);
        if (ateFood) {
          setFood((f) => randomFood(newSnake));
          setScore((s) => s + 1);
          return newSnake; // grow by not removing tail
        }

        newSnake.pop(); // move without growing
        return newSnake;
      });
    };

    const id = window.setInterval(tick, speedMs);
    return () => window.clearInterval(id);
  }, [speedMs, isPaused, isGameOver, food]);

  // Draw
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // background
    ctx.fillStyle = "#0b1021";
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // draw grid (subtle)
    ctx.strokeStyle = "#1c2447";
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_SIZE; i += 1) {
      const pos = Math.floor(i * CELL_SIZE) + 0.5;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, CANVAS_SIZE);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(CANVAS_SIZE, pos);
      ctx.stroke();
    }

    // food
    ctx.fillStyle = "#ff4d4f";
    ctx.fillRect(
      food.x * CELL_SIZE + 2,
      food.y * CELL_SIZE + 2,
      CELL_SIZE - 4,
      CELL_SIZE - 4
    );

    // snake
    ctx.fillStyle = "#35c46a";
    snake.forEach((segment, index) => {
      const isHead = index === 0;
      ctx.fillStyle = isHead ? "#52ffa8" : "#35c46a";
      ctx.fillRect(
        segment.x * CELL_SIZE + 1,
        segment.y * CELL_SIZE + 1,
        CELL_SIZE - 2,
        CELL_SIZE - 2
      );
    });

    if (isGameOver) {
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 28px system-ui, -apple-system, Segoe UI, Roboto";
      ctx.textAlign = "center";
      ctx.fillText("Игра окончена", CANVAS_SIZE / 2, CANVAS_SIZE / 2 - 10);
      ctx.font = "16px system-ui, -apple-system, Segoe UI, Roboto";
      ctx.fillText(
        "Нажмите R для рестарта",
        CANVAS_SIZE / 2,
        CANVAS_SIZE / 2 + 20
      );
    }
  }, [snake, food, isGameOver]);

  // Update high score
  useEffect(() => {
    if (score > highScore) {
      setHighScore(score);
      localStorage.setItem(HIGH_SCORE_KEY, String(score));
    }
  }, [score, highScore]);

  const resetGame = () => {
    setSnake(INITIAL_SNAKE);
    setDirection("ArrowRight");
    directionRef.current = "ArrowRight";
    setFood(randomFood(INITIAL_SNAKE));
    setScore(0);
    setIsGameOver(false);
    setIsPaused(false);
  };

  const togglePause = () => {
    if (isGameOver) return;
    setIsPaused((p) => !p);
  };

  // R to restart
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        resetGame();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#0a0f24",
        color: "#fff",
        fontFamily: "system-ui, -apple-system, Segoe UI, Roboto",
        padding: "24px",
        boxSizing: "border-box",
      }}
    >
      <div style={{ width: CANVAS_SIZE, textAlign: "center" }}>
        <h2 style={{ margin: 0, marginBottom: 12 }}>Змейка</h2>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 12,
            fontSize: 14,
          }}
        >
          <div>Счёт: <strong>{score}</strong></div>
          <div>Рекорд: <strong>{highScore}</strong></div>
        </div>
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          style={{
            width: CANVAS_SIZE,
            height: CANVAS_SIZE,
            background: "#0b1021",
            borderRadius: 8,
            boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
            display: "block",
          }}
        />
        <div style={{ display: "flex", gap: 8, marginTop: 12, justifyContent: "center" }}>
          <button
            onClick={resetGame}
            style={{
              background: "#2563eb",
              color: "#fff",
              border: "none",
              padding: "8px 12px",
              borderRadius: 6,
              cursor: "pointer",
            }}
          >
            Рестарт (R)
          </button>
          <button
            onClick={togglePause}
            disabled={isGameOver}
            style={{
              background: isPaused ? "#10b981" : "#334155",
              color: "#fff",
              border: "none",
              padding: "8px 12px",
              borderRadius: 6,
              cursor: isGameOver ? "not-allowed" : "pointer",
              opacity: isGameOver ? 0.6 : 1,
            }}
          >
            {isPaused ? "Продолжить (Space)" : "Пауза (Space)"}
          </button>
        </div>
        <div style={{ marginTop: 8, opacity: 0.8, fontSize: 13 }}>
          Управление: стрелки. Пауза: Space/P. Рестарт: R.
        </div>
      </div>
    </div>
  );
}

