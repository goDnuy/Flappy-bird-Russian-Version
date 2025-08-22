import { useEffect, useMemo, useRef, useState } from "react";
import styled from "styled-components";

// Canvas dimensions
const WIDTH = 420;
const HEIGHT = 600;

// Bird
const BIRD_X = 90;
const BIRD_RADIUS = 12;
const FLAP_VELOCITY = -8.0;
const MAX_FALL_SPEED = 12;

// Pipes
const PIPE_WIDTH = 64;
const MIN_GAP_CENTER = 150;
const MAX_GAP_CENTER = HEIGHT - 150;

// Difficulties
type Difficulty = "Easy" | "Normal" | "Hard";
const DIFFICULTY_PRESETS: Record<Difficulty, { gap: number; speed: number; gravity: number; spawnDistance: number }> = {
  Easy: { gap: 180, speed: 2.2, gravity: 0.40, spawnDistance: 240 },
  Normal: { gap: 150, speed: 2.6, gravity: 0.45, spawnDistance: 220 },
  Hard: { gap: 125, speed: 3.1, gravity: 0.5, spawnDistance: 210 },
};

// Storage keys
const HIGH_SCORE_KEY = "flappy_high_score";
const LEADERBOARD_KEY = "flappy_leaderboard";
const PLAYER_NAME_KEY = "flappy_player_name";

type Pipe = {
  id: string;
  x: number;
  gapCenterY: number;
  passed: boolean; // to count score once
};

type LeaderboardEntry = {
  name: string;
  score: number;
  dateIso: string;
};

const Page = styled.div`
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #0a0f24;
  color: #e5e7eb;
  padding: 24px;
  box-sizing: border-box;
  font-family: system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial,
    "Apple Color Emoji", "Segoe UI Emoji";
`;

const Wrapper = styled.div`
  width: 100%;
  max-width: ${WIDTH}px;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
`;

const Title = styled.h2`
  margin: 0;
  font-size: 18px;
  color: #f8fafc;
`;

const Controls = styled.div`
  display: flex;
  gap: 8px;
`;

const Select = styled.select`
  background: #0b1021;
  color: #e5e7eb;
  border: 1px solid #1f2937;
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 12px;
`;

const SmallButton = styled.button`
  background: #334155;
  color: #e5e7eb;
  border: 1px solid #1f2937;
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 12px;
  cursor: pointer;
  transition: background 0.2s ease;
  &:hover {
    background: #3b425a;
  }
  &:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
`;

const Canvas = styled.canvas`
  display: block;
  width: ${WIDTH}px;
  height: ${HEIGHT}px;
  background: linear-gradient(180deg, #0b1021 0%, #0d1633 100%);
  border-radius: 10px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
  border: 1px solid #1c2447;
`;

const ScoreBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 8px 2px 12px 2px;
  font-size: 14px;
`;

const Leaderboard = styled.div`
  margin-top: 12px;
  background: #0b1021;
  border: 1px solid #1c2447;
  border-radius: 10px;
  padding: 12px;
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  color: #e5e7eb;
  th, td {
    text-align: left;
    padding: 6px 8px;
    border-bottom: 1px solid #172142;
  }
  th {
    color: #cbd5e1;
    font-weight: 600;
  }
`;

const NameForm = styled.form`
  display: flex;
  gap: 8px;
  margin-top: 10px;
`;

const NameInput = styled.input`
  flex: 1;
  background: #0b1021;
  color: #e5e7eb;
  border: 1px solid #1f2937;
  border-radius: 8px;
  padding: 8px 10px;
`;

function rand(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

function generatePipe(spawnDistance: number, prevX?: number): Pipe {
  const x = typeof prevX === "number" ? prevX + spawnDistance : WIDTH + 100;
  const gapCenterY = rand(MIN_GAP_CENTER, MAX_GAP_CENTER);
  return { id: Math.random().toString(36).slice(2), x, gapCenterY, passed: false };
}

function FlappyBird() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [birdY, setBirdY] = useState<number>(HEIGHT / 2);
  const birdVelRef = useRef<number>(0);
  const [difficulty, setDifficulty] = useState<Difficulty>(() => (localStorage.getItem("flappy_difficulty") as Difficulty) || "Normal");
  const config = useMemo(() => DIFFICULTY_PRESETS[difficulty], [difficulty]);
  const [pipes, setPipes] = useState<Pipe[]>([generatePipe(config.spawnDistance)]);
  const [score, setScore] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(() => {
    const saved = localStorage.getItem(HIGH_SCORE_KEY);
    return saved ? Number(saved) : 0;
  });
  const [isGameOver, setIsGameOver] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [started, setStarted] = useState<boolean>(false);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() => {
    const saved = localStorage.getItem(LEADERBOARD_KEY);
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved) as LeaderboardEntry[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [playerName, setPlayerName] = useState<string>(() => localStorage.getItem(PLAYER_NAME_KEY) || "Игрок");
  const [wantsSave, setWantsSave] = useState<boolean>(false);

  // Background elements (parallax clouds, ground offset, wing phase)
  const cloudsRef = useRef<{ x: number; y: number; r: number; layer: 1 | 2 }[]>([]);
  const groundOffsetRef = useRef<number>(0);
  const wingPhaseRef = useRef<number>(0);

  // Persist leaderboard and high score
  useEffect(() => {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(leaderboard.slice(0, 10)));
  }, [leaderboard]);

  useEffect(() => {
    if (score > highScore) {
      setHighScore(score);
      localStorage.setItem(HIGH_SCORE_KEY, String(score));
    }
  }, [score, highScore]);

  useEffect(() => {
    localStorage.setItem(PLAYER_NAME_KEY, playerName);
  }, [playerName]);

  useEffect(() => {
    localStorage.setItem("flappy_difficulty", difficulty);
  }, [difficulty]);

  const resetGame = () => {
    setBirdY(HEIGHT / 2);
    birdVelRef.current = 0;
    setPipes([generatePipe(config.spawnDistance)]);
    setScore(0);
    setIsGameOver(false);
    setIsPaused(false);
    setStarted(false);
    setWantsSave(false);

    // regenerate background
    const clouds: { x: number; y: number; r: number; layer: 1 | 2 }[] = [];
    for (let i = 0; i < 12; i += 1) {
      clouds.push({
        x: rand(0, WIDTH),
        y: rand(40, HEIGHT * 0.5),
        r: rand(10, 28),
        layer: Math.random() > 0.5 ? 1 : 2,
      });
    }
    cloudsRef.current = clouds;
    groundOffsetRef.current = 0;
    wingPhaseRef.current = 0;
  };

  const flap = () => {
    if (isGameOver) return;
    if (!started) setStarted(true);
    birdVelRef.current = FLAP_VELOCITY;
  };

  const togglePause = () => {
    if (isGameOver || !started) return;
    setIsPaused((p) => !p);
  };

  // Input handlers
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        flap();
      } else if (e.key === "p" || e.key === "P") {
        e.preventDefault();
        togglePause();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        resetGame();
      }
    };
    const onClick = () => flap();
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [isGameOver, started, config.spawnDistance]);

  // Game loop
  useEffect(() => {
    let raf = 0;
    let lastTime = performance.now();

    const step = () => {
      const now = performance.now();
      const dt = Math.min(32, now - lastTime); // cap delta
      lastTime = now;

      if (started && !isPaused && !isGameOver) {
        // Bird physics
        let vy = birdVelRef.current + config.gravity * (dt / 16.67);
        if (vy > MAX_FALL_SPEED) vy = MAX_FALL_SPEED;
        birdVelRef.current = vy;
        setBirdY((prev) => Math.max(BIRD_RADIUS, Math.min(HEIGHT - BIRD_RADIUS, prev + vy)));

        // Pipes movement and spawn
        setPipes((prevPipes) => {
          let updated = prevPipes.map((p) => ({ ...p, x: p.x - config.speed * (dt / 16.67) }));
          // Remove off-screen pipes
          updated = updated.filter((p) => p.x + PIPE_WIDTH > 0);
          // Spawn new pipe
          if (updated.length === 0 || WIDTH - (updated[updated.length - 1].x + PIPE_WIDTH) > config.spawnDistance - 1) {
            const lastX = updated.length ? updated[updated.length - 1].x : undefined;
            updated.push(generatePipe(config.spawnDistance, lastX));
          }
          return updated;
        });

        // Scoring and collisions
        setPipes((curr) => {
          let collided = false;
          let gained = 0;
          const newArr = curr.map((p) => {
            const hasPassed = !p.passed && p.x + PIPE_WIDTH < BIRD_X;
            if (hasPassed) gained += 1;

            // Collision check
            const topPipeBottom = p.gapCenterY - config.gap / 2;
            const bottomPipeTop = p.gapCenterY + config.gap / 2;
            const withinX = BIRD_X + BIRD_RADIUS > p.x && BIRD_X - BIRD_RADIUS < p.x + PIPE_WIDTH;
            const hitTop = withinX && (birdY - BIRD_RADIUS) < topPipeBottom;
            const hitBottom = withinX && (birdY + BIRD_RADIUS) > bottomPipeTop;
            if (hitTop || hitBottom) collided = true;

            return { ...p, passed: p.passed || hasPassed };
          });

          if (gained) setScore((s) => s + gained);
          if (collided || birdY + BIRD_RADIUS >= HEIGHT || birdY - BIRD_RADIUS <= 0) {
            setIsGameOver(true);
            setWantsSave(true);
          }
          return newArr;
        });

        // Background animate
        groundOffsetRef.current = (groundOffsetRef.current + config.speed * (dt / 16.67)) % 40;
        wingPhaseRef.current = (wingPhaseRef.current + 0.22 * (dt / 16.67)) % (Math.PI * 2);
        // move clouds
        cloudsRef.current = cloudsRef.current.map((c) => {
          const v = c.layer === 1 ? config.speed * 0.3 : config.speed * 0.6;
          let nx = c.x - v * (dt / 16.67);
          if (nx < -40) nx = WIDTH + rand(0, 80);
          return { ...c, x: nx };
        });
      }

      draw();
      raf = requestAnimationFrame(step);
    };

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Sky gradient (day sky)
      const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
      grad.addColorStop(0, "#79c6ff");
      grad.addColorStop(1, "#d7f0ff");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      // Clouds (parallax)
      cloudsRef.current.forEach((c) => {
        ctx.fillStyle = c.layer === 1 ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.8)";
        for (let i = -1; i <= 1; i += 1) {
          ctx.beginPath();
          ctx.ellipse(c.x + i * c.r * 0.8, c.y + (i === 0 ? 0 : -c.r * 0.1), c.r, c.r * 0.6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Grass field
      const grassH = 90;
      const grassTop = HEIGHT - grassH;
      const grassGrad = ctx.createLinearGradient(0, grassTop, 0, HEIGHT);
      grassGrad.addColorStop(0, "#3fbf6b");
      grassGrad.addColorStop(1, "#2f9f57");
      ctx.fillStyle = grassGrad;
      ctx.fillRect(0, grassTop, WIDTH, grassH);

      // Hills silhouette
      ctx.fillStyle = "#269455";
      ctx.beginPath();
      ctx.moveTo(-40, HEIGHT);
      const hillBaseY = grassTop + 30;
      for (let x = -40; x <= WIDTH + 40; x += 40) {
        const y = hillBaseY + Math.sin((x + groundOffsetRef.current) * 0.03) * 10;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(WIDTH + 40, HEIGHT);
      ctx.closePath();
      ctx.fill();

      // Grass blades (two layers)
      const offset = groundOffsetRef.current * 1.2;
      // back layer, taller and sparser
      ctx.fillStyle = "#2b8e52";
      for (let x = -30; x < WIDTH + 30; x += 10) {
        const px = Math.floor(x - offset) % (WIDTH + 60);
        const h = 18 + 6 * Math.sin((x + 40) * 0.2);
        ctx.beginPath();
        ctx.moveTo(px, HEIGHT - 8);
        ctx.lineTo(px - 3, HEIGHT - 8 - h);
        ctx.lineTo(px + 3, HEIGHT - 8 - h);
        ctx.closePath();
        ctx.fill();
      }
      // front layer, shorter but denser
      ctx.fillStyle = "#37a45f";
      for (let x = -20; x < WIDTH + 20; x += 6) {
        const px = Math.floor(x - offset * 1.2) % (WIDTH + 40);
        const h = 10 + 6 * Math.sin((x + 10) * 0.35);
        ctx.beginPath();
        ctx.moveTo(px, HEIGHT - 4);
        ctx.lineTo(px - 2, HEIGHT - 4 - h);
        ctx.lineTo(px + 2, HEIGHT - 4 - h);
        ctx.closePath();
        ctx.fill();
      }

      // Pipes
      pipes.forEach((p) => {
        const gap = config.gap;
        const topPipeBottom = p.gapCenterY - gap / 2;
        const bottomPipeTop = p.gapCenterY + gap / 2;

        // Pipe gradient
        const pipeGrad = ctx.createLinearGradient(p.x, 0, p.x + PIPE_WIDTH, 0);
        pipeGrad.addColorStop(0, "#2aa857");
        pipeGrad.addColorStop(0.5, "#36c66d");
        pipeGrad.addColorStop(1, "#2aa857");
        ctx.fillStyle = pipeGrad;

        // Top pipe body
        ctx.fillRect(p.x, 0, PIPE_WIDTH, topPipeBottom);
        // Bottom pipe body
        ctx.fillRect(p.x, bottomPipeTop, PIPE_WIDTH, HEIGHT - bottomPipeTop);

        // Cap decorations near the gap
        const capH = 14;
        ctx.fillStyle = "#2aa857";
        // Bottom of top pipe cap (extends a bit wider)
        ctx.fillRect(p.x - 4, topPipeBottom - capH, PIPE_WIDTH + 8, capH);
        // Top of bottom pipe cap
        ctx.fillRect(p.x - 4, bottomPipeTop, PIPE_WIDTH + 8, capH);

        // Vertical stripes for detail
        ctx.strokeStyle = "rgba(0,0,0,0.15)";
        ctx.lineWidth = 2;
        for (let sx = p.x + 8; sx < p.x + PIPE_WIDTH; sx += 10) {
          ctx.beginPath();
          ctx.moveTo(sx + 0.5, 0);
          ctx.lineTo(sx + 0.5, topPipeBottom - capH);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(sx + 0.5, bottomPipeTop + capH);
          ctx.lineTo(sx + 0.5, HEIGHT);
          ctx.stroke();
        }

        // Borders
        ctx.strokeStyle = "#1f8a49";
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x + 0.5, 0.5, PIPE_WIDTH - 1, topPipeBottom - 1);
        ctx.strokeRect(p.x + 0.5, bottomPipeTop + 0.5, PIPE_WIDTH - 1, HEIGHT - bottomPipeTop - 1);
      });

      // Bird
      const angle = Math.max(-0.6, Math.min(0.7, birdVelRef.current / 12));
      ctx.save();
      ctx.translate(BIRD_X, birdY);
      ctx.rotate(angle);
      // Body with radial gradient
      const bodyGrad = ctx.createRadialGradient(-4, -4, 4, 0, 0, BIRD_RADIUS + 4);
      bodyGrad.addColorStop(0, "#ffe08a");
      bodyGrad.addColorStop(1, "#ffcb55");
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, BIRD_RADIUS + 2, BIRD_RADIUS, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#d3a742";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Wing (flapping)
      const wingPhase = Math.sin(wingPhaseRef.current);
      ctx.save();
      ctx.translate(-4, 2);
      ctx.rotate(-0.6 + wingPhase * 0.5);
      ctx.fillStyle = "#f7b94a";
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Beak
      ctx.fillStyle = "#ff9f1c";
      ctx.beginPath();
      ctx.moveTo(BIRD_RADIUS - 2, -2);
      ctx.lineTo(BIRD_RADIUS + 8, 0);
      ctx.lineTo(BIRD_RADIUS - 2, 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#cc7f16";
      ctx.stroke();

      // Eye
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(4, -4, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1f2937";
      ctx.beginPath();
      ctx.arc(5, -4, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Score overlay
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 24px system-ui, -apple-system, Segoe UI, Roboto";
      ctx.textAlign = "center";
      if (!started && !isGameOver) {
        ctx.fillText("Flappy Bird", WIDTH / 2, HEIGHT / 2 - 20);
        ctx.font = "14px system-ui, -apple-system, Segoe UI, Roboto";
        ctx.fillText("Пробел/клик — взмах", WIDTH / 2, HEIGHT / 2 + 10);
        ctx.fillText("P — пауза, R — рестарт", WIDTH / 2, HEIGHT / 2 + 30);
      }

      if (isPaused) {
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 26px system-ui, -apple-system, Segoe UI, Roboto";
        ctx.fillText("Пауза", WIDTH / 2, HEIGHT / 2);
      }

      if (isGameOver) {
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 26px system-ui, -apple-system, Segoe UI, Roboto";
        ctx.fillText("Игра окончена", WIDTH / 2, HEIGHT / 2 - 20);
        ctx.font = "14px system-ui, -apple-system, Segoe UI, Roboto";
        ctx.fillText("R — рестарт", WIDTH / 2, HEIGHT / 2 + 10);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [started, isPaused, isGameOver, pipes, birdY, config.gap, config.speed, config.gravity, config.spawnDistance]);

  // Save score to leaderboard
  const saveToLeaderboard = () => {
    if (!wantsSave || score <= 0) return;
    const entry: LeaderboardEntry = {
      name: playerName.trim() || "Игрок",
      score,
      dateIso: new Date().toISOString(),
    };
    const newBoard = [...leaderboard, entry]
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
    setLeaderboard(newBoard);
    setWantsSave(false);
  };

  const clearLeaderboard = () => setLeaderboard([]);

  const bestScore = useMemo(() => (leaderboard[0]?.score ?? 0), [leaderboard]);

  return (
    <Page>
      <Wrapper>
        <Header>
          <Title>Flappy Bird</Title>
          <Controls>
            <Select
              value={difficulty}
              onChange={(e) => {
                const d = e.target.value as Difficulty;
                setDifficulty(d);
                resetGame();
              }}
            >
              <option value="Easy">Easy</option>
              <option value="Normal">Normal</option>
              <option value="Hard">Hard</option>
            </Select>
            <SmallButton onClick={resetGame} type="button">Рестарт (R)</SmallButton>
            <SmallButton onClick={togglePause} type="button" disabled={!started || isGameOver}>
              {isPaused ? "Продолжить (P)" : "Пауза (P)"}
            </SmallButton>
          </Controls>
        </Header>

        <ScoreBar>
          <div>Счёт: <strong>{score}</strong></div>
          <div>Рекорд: <strong>{Math.max(highScore, bestScore)}</strong></div>
        </ScoreBar>

        <Canvas ref={canvasRef} width={WIDTH} height={HEIGHT} />

        {isGameOver && wantsSave && (
          <NameForm
            onSubmit={(e) => {
              e.preventDefault();
              saveToLeaderboard();
            }}
          >
            <NameInput
              placeholder="Ваше имя для таблицы лидеров"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
            />
            <SmallButton type="submit">Сохранить результат</SmallButton>
          </NameForm>
        )}

        <Leaderboard>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <div style={{ fontWeight: 600, color: "#cbd5e1" }}>Таблица лидеров (локально)</div>
            <SmallButton type="button" onClick={clearLeaderboard}>Очистить</SmallButton>
          </div>
          {leaderboard.length === 0 ? (
            <div style={{ opacity: 0.8, fontSize: 13 }}>Пока пусто. Сыграйте и сохраните результат!</div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Имя</th>
                  <th>Счёт</th>
                  <th>Дата</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((e, idx) => (
                  <tr key={`${e.name}-${e.dateIso}-${idx}`}>
                    <td>{idx + 1}</td>
                    <td>{e.name}</td>
                    <td>{e.score}</td>
                    <td>{new Date(e.dateIso).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Leaderboard>

        <div style={{ marginTop: 8, opacity: 0.8, fontSize: 12 }}>
          Управление: Пробел/клик — взмах. P — пауза. R — рестарт.
        </div>
      </Wrapper>
    </Page>
  );
}

export default FlappyBird;

 