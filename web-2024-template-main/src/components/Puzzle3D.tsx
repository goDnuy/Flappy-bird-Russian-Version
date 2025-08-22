import { Canvas, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styled from "styled-components";

type Cell = "floor" | "wall" | "target";

type Grid = Cell[][];

type Position = { x: number; z: number };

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

const UI = styled.div`
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: 12px;
  align-items: center;
  flex-wrap: wrap;
`;

const Button = styled.button`
  background: #334155;
  color: #e5e7eb;
  border: 1px solid #1f2937;
  border-radius: 8px;
  padding: 8px 12px;
  cursor: pointer;
`;

const Info = styled.span`
  background: #111827;
  border: 1px solid #1f2937;
  color: #e5e7eb;
  border-radius: 8px;
  padding: 8px 12px;
`;

function keyFrom(x: number, z: number): string {
  return `${x},${z}`;
}

function fromKey(key: string): Position {
  const [x, z] = key.split(",").map((v) => parseInt(v, 10));
  return { x, z };
}

const LEVELS: string[][] = [
  [
    "########",
    "#   T  #",
    "#  B   #",
    "#   P  #",
    "#   T  #",
    "#  B   #",
    "#      #",
    "########",
  ],
  [
    "#########",
    "#   #   #",
    "# B   T #",
    "#   ##  #",
    "#  P    #",
    "#  ##   #",
    "# T   B #",
    "#   #   #",
    "#########",
  ],
  [
    "#########",
    "#   T   #",
    "#  B B  #",
    "#   #   #",
    "# P   T #",
    "#   #   #",
    "#  B    #",
    "#   T   #",
    "#########",
  ],
  [
    "###########",
    "#   T   T #",
    "#  #      #",
    "# B   B   #",
    "#   #     #",
    "#   P     #",
    "#   #     #",
    "#   T   B #",
    "#   B   T #",
    "###########",
  ],
  [
    "##########",
    "#   T    #",
    "# #  #   #",
    "# B   B  #",
    "#   P    #",
    "#  T   T #",
    "#      B #",
    "##########",
  ],
  [
    "###########",
    "#   T  T  #",
    "#  B   ## #",
    "# ##  B   #",
    "#    P    #",
    "#   ##    #",
    "#  T   B  #",
    "#   #     #",
    "###########",
  ],
  [
    "###########",
    "#   T   T #",
    "#  B   B  #",
    "#   #     #",
    "#   P     #",
    "#         #",
    "#  T   T  #",
    "#   B   B #",
    "###########",
  ],
  [
    "##########",
    "#  T  T  #",
    "# B   B  #",
    "#   P    #",
    "# B   B  #",
    "#  T  T  #",
    "##########",
  ],
];

type ParsedLevel = {
  grid: Grid;
  player: Position;
  boxes: Set<string>;
  targets: Set<string>;
  width: number;
  height: number;
};

function parseLevel(lines: string[]): ParsedLevel {
  const height = lines.length;
  const width = Math.max(...lines.map((l) => l.length));
  const grid: Grid = Array.from({ length: height }, () => Array<Cell>(width).fill("floor"));
  let player: Position = { x: 1, z: 1 };
  const boxes = new Set<string>();
  const targets = new Set<string>();

  for (let z = 0; z < height; z += 1) {
    const row = lines[z];
    for (let x = 0; x < width; x += 1) {
      const ch = row[x] ?? " ";
      if (ch === "#") grid[z][x] = "wall";
      else if (ch === "T") {
        grid[z][x] = "target";
        targets.add(keyFrom(x, z));
      } else grid[z][x] = "floor";

      if (ch === "B") boxes.add(keyFrom(x, z));
      if (ch === "P") player = { x, z };
    }
  }

  return { grid, player, boxes, targets, width, height };
}

function isInside({ x, z }: Position, width: number, height: number): boolean {
  return x >= 0 && z >= 0 && x < width && z < height;
}

function useKeyPress(handler: (code: string) => void) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = (e as any).code || e.key;
      if (
        code === "ArrowUp" ||
        code === "ArrowDown" ||
        code === "ArrowLeft" ||
        code === "ArrowRight" ||
        code === "Space"
      ) {
        e.preventDefault();
      }
      handler(code);
    };
    window.addEventListener("keydown", onKeyDown, { passive: false });
    return () => window.removeEventListener("keydown", onKeyDown as any);
  }, [handler]);
}

function Tile({ x, z, cell }: { x: number; z: number; cell: Cell }) {
  const color = cell === "wall" ? "#ffffff" : cell === "target" ? "#1d4ed8" : "#cbd5e1";
  const isWall = cell === "wall";
  return isWall ? (
    <mesh position={[x, 0.75, z]} castShadow receiveShadow>
      <boxGeometry args={[1, 1.5, 1]} />
      <meshStandardMaterial color={color as any} />
    </mesh>
  ) : (
    <mesh position={[x, 0, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[1, 1]} />
      <meshStandardMaterial color={color as any} />
    </mesh>
  );
}

function Box({ x, z, solved }: { x: number; z: number; solved: boolean }) {
  return (
    <mesh position={[x, 0.5, z]} castShadow>
      <boxGeometry args={[0.9, 0.9, 0.9]} />
      <meshStandardMaterial color={solved ? "#10b981" : "#ef4444" as any} />
    </mesh>
  );
}

function PlayerMesh({ x, z }: { x: number; z: number }) {
  return (
    <mesh position={[x, 0.5, z]} castShadow>
      <sphereGeometry args={[0.45, 24, 24]} />
      <meshStandardMaterial color="#f59e0b" />
    </mesh>
  );
}

export default function Puzzle3D() {
  const [levelIndex, setLevelIndex] = useState(0);
  const base = useMemo(() => parseLevel(LEVELS[levelIndex]), [levelIndex]);
  const [player, setPlayer] = useState<Position>(base.player);
  const [boxes, setBoxes] = useState<Set<string>>(new Set(base.boxes));
  const [moves, setMoves] = useState(0);
  const [audioOn, setAudioOn] = useState(false);
  const [volume, setVolume] = useState(0.5);

  // Web Audio simple synth
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const musicIntervalRef = useRef<number | null>(null);

  const ensureAudio = useCallback(async () => {
    if (!audioCtxRef.current) {
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      gain.connect(ctx.destination);
      gainRef.current = gain;
    }
    if (audioCtxRef.current?.state === "suspended") await audioCtxRef.current.resume();
  }, [volume]);

  const playBeep = useCallback((freq: number, durationMs: number, type: OscillatorType = "sine") => {
    const ctx = audioCtxRef.current;
    const dest = gainRef.current;
    if (!ctx || !dest) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(dest);
    const now = ctx.currentTime;
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume * 0.6), now + 0.01);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
    osc.stop(now + durationMs / 1000 + 0.02);
  }, [volume]);

  const sfxMove = useCallback(() => {
    if (!audioOn) return;
    playBeep(660, 40, "square");
  }, [audioOn, playBeep]);

  const sfxPush = useCallback(() => {
    if (!audioOn) return;
    playBeep(440, 90, "sawtooth");
  }, [audioOn, playBeep]);

  const sfxWin = useCallback(() => {
    if (!audioOn) return;
    const seq = [523, 659, 784, 1046];
    seq.forEach((f, i) => setTimeout(() => playBeep(f, 100, "triangle"), i * 110));
  }, [audioOn, playBeep]);

  const startMusic = useCallback(async () => {
    if (!audioOn) return;
    await ensureAudio();
    if (!audioCtxRef.current || !gainRef.current) return;
    if (musicIntervalRef.current) return;
    const pattern = [261.6, 329.6, 392.0, 329.6];
    let idx = 0;
    musicIntervalRef.current = window.setInterval(() => {
      if (!audioOn) return;
      playBeep(pattern[idx % pattern.length], 180, "sine");
      idx += 1;
    }, 480);
  }, [audioOn, ensureAudio, playBeep]);

  const stopMusic = useCallback(() => {
    if (musicIntervalRef.current) {
      window.clearInterval(musicIntervalRef.current);
      musicIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (gainRef.current) gainRef.current.gain.value = audioOn ? volume : 0;
  }, [audioOn, volume]);

  useEffect(() => {
    if (audioOn) startMusic();
    else stopMusic();
    return () => stopMusic();
  }, [audioOn, startMusic, stopMusic]);

  // recompute when level changes
  useEffect(() => {
    setPlayer(base.player);
    setBoxes(new Set(base.boxes));
    setMoves(0);
  }, [base]);

  const worldCenter = useMemo(() => {
    // center grid around origin
    const cx = -(base.width / 2) + 0.5;
    const cz = -(base.height / 2) + 0.5;
    return { cx, cz };
  }, [base.width, base.height]);

  const toWorldX = useCallback((gx: number) => gx + worldCenter.cx, [worldCenter.cx]);
  const toWorldZ = useCallback((gz: number) => gz + worldCenter.cz, [worldCenter.cz]);

  const isSolved = useMemo(() => {
    for (const t of base.targets) {
      if (!boxes.has(t)) return false;
    }
    return base.targets.size > 0;
  }, [boxes, base.targets]);

  useEffect(() => {
    if (isSolved) sfxWin();
  }, [isSolved, sfxWin]);

  const tryMove = useCallback(
    (dx: number, dz: number) => {
      const next: Position = { x: player.x + dx, z: player.z + dz };
      if (!isInside(next, base.width, base.height)) return;
      const tile = base.grid[next.z][next.x];
      if (tile === "wall") return;

      const nextKey = keyFrom(next.x, next.z);
      // if box ahead, attempt push
      let didPush = false;
      if (boxes.has(nextKey)) {
        const beyond: Position = { x: next.x + dx, z: next.z + dz };
        if (!isInside(beyond, base.width, base.height)) return;
        const beyondTile = base.grid[beyond.z][beyond.x];
        const beyondKey = keyFrom(beyond.x, beyond.z);
        if (beyondTile === "wall" || boxes.has(beyondKey)) return;

        setBoxes((prev) => {
          const updated = new Set(prev);
          updated.delete(nextKey);
          updated.add(beyondKey);
          return updated;
        });
        didPush = true;
      }

      setPlayer(next);
      setMoves((m) => m + 1);
      if (didPush) sfxPush(); else sfxMove();
    },
    [player, base, boxes, sfxMove, sfxPush]
  );

  const onKey = useCallback(
    (code: string) => {
      if (code === "ArrowUp" || code === "KeyW") tryMove(0, -1);
      if (code === "ArrowDown" || code === "KeyS") tryMove(0, 1);
      if (code === "ArrowLeft" || code === "KeyA") tryMove(-1, 0);
      if (code === "ArrowRight" || code === "KeyD") tryMove(1, 0);
    },
    [tryMove]
  );

  useKeyPress(onKey);

  const tiles = useMemo(() => {
    const arr: { x: number; z: number; cell: Cell }[] = [];
    for (let z = 0; z < base.height; z += 1) {
      for (let x = 0; x < base.width; x += 1) {
        const cell = base.grid[z][x];
        arr.push({ x: toWorldX(x), z: toWorldZ(z), cell });
      }
    }
    return arr;
  }, [base, toWorldX, toWorldZ]);

  const boxesArray = useMemo(() => Array.from(boxes).map(fromKey), [boxes]);

  function TopDownCamera({ gridWidth, gridHeight }: { gridWidth: number; gridHeight: number }) {
    const { camera, size } = useThree();
    useEffect(() => {
      const aspect = size.width / Math.max(1, size.height);
      const margin = 12.8; // increased borders around the grid
      const halfW = gridWidth / 2 + margin;
      const halfH = gridHeight / 2 + margin;
      // camera.fov is vertical FOV in degrees
      const fovRad = ((camera as any).fov * Math.PI) / 180;
      const tan = Math.tan(fovRad / 2);
      // required height so both width and height fit
      const requiredForHeight = halfH / tan;
      const requiredForWidth = halfW / (tan * aspect);
             const height = Math.max(requiredForHeight, requiredForWidth, 8) * (0.5 / 1.2 / 1.2 / 1.2); // additional 1.2x lower

      camera.position.set(0, height, 0);
      camera.near = 0.1;
      camera.far = Math.max(100, height * 5);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
    }, [camera, size.width, size.height, gridWidth, gridHeight]);
    return null;
  }

  return (
    <Page>
             <UI>
         <Info>Уровень: {levelIndex + 1}/{LEVELS.length}</Info>
         <Info>Управление: WASD/Стрелки</Info>
         <Info>Ходы: {moves}</Info>
         <Info>
           Цель: толкните все коробки на синие клетки
           {isSolved ? " (Решено!)" : ""}
         </Info>
         <Button onClick={async () => {
           if (!audioOn) await ensureAudio();
           setAudioOn((v) => !v);
         }}>{audioOn ? "Звук: Вкл" : "Звук: Выкл"}</Button>
         <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
           <span>Громк.:</span>
           <input
             type="range"
             min={0}
             max={1}
             step={0.01}
             value={volume}
             onChange={(e) => setVolume(parseFloat(e.target.value))}
             style={{ width: 100 }}
           />
         </label>
         <Button onClick={() => {
           setPlayer(base.player);
           setBoxes(new Set(base.boxes));
           setMoves(0);
         }}>Сброс</Button>
         <Button onClick={() => setLevelIndex((i) => (i - 1 + LEVELS.length) % LEVELS.length)}>←</Button>
         <Button onClick={() => setLevelIndex((i) => (i + 1) % LEVELS.length)}>→</Button>
         <select 
           value={levelIndex} 
           onChange={(e) => setLevelIndex(parseInt(e.target.value))}
           style={{ background: "#334155", color: "#e5e7eb", border: "1px solid #1f2937", borderRadius: "8px", padding: "8px 12px" }}
         >
           {LEVELS.map((_, i) => (
             <option key={i} value={i}>Уровень {i + 1}</option>
           ))}
         </select>
       </UI>
      <Canvas shadows camera={{ fov: 20 }}>
        <TopDownCamera gridWidth={base.width} gridHeight={base.height} />
        <ambientLight intensity={1.2} />
        <directionalLight position={[10, 15, 10]} castShadow intensity={2.0} />
        <fog attach="fog" args={["#e5e7eb", 20, 80]} />

        {/* Ground shadow catcher */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]} receiveShadow>
          <planeGeometry args={[64, 64]} />
          <meshStandardMaterial color="#e5e7eb" />
        </mesh>

        {/* Grid */}
        {tiles.map((t) => (
          <Tile key={`${t.x}:${t.z}`} x={t.x} z={t.z} cell={t.cell} />
        ))}

        {/* Targets highlight ring */}
        {Array.from(base.targets).map((k) => {
          const { x, z } = fromKey(k);
          const wx = toWorldX(x);
          const wz = toWorldZ(z);
          return (
            <mesh key={`ring-${k}`} position={[wx, 0.02, wz]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.2, 0.45, 24]} />
              <meshBasicMaterial color="#60a5fa" />
            </mesh>
          );
        })}

        {/* Boxes */}
        {boxesArray.map(({ x, z }) => {
          const k = keyFrom(x, z);
          const solved = base.targets.has(k);
          return <Box key={`b-${k}`} x={toWorldX(x)} z={toWorldZ(z)} solved={solved} />;
        })}

        {/* Player */}
        <PlayerMesh x={toWorldX(player.x)} z={toWorldZ(player.z)} />
      </Canvas>
    </Page>
  );
}

