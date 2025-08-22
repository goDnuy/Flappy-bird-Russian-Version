import { Canvas, useFrame } from "@react-three/fiber";
import type { Group, Mesh } from "three";
import { useMemo, useRef, useState } from "react";
import styled from "styled-components";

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
`;

const Button = styled.button`
  background: #334155;
  color: #e5e7eb;
  border: 1px solid #1f2937;
  border-radius: 8px;
  padding: 8px 12px;
  cursor: pointer;
`;

function Ground() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]} receiveShadow>
      <planeGeometry args={[200, 200, 1, 1]} />
      <meshStandardMaterial color="#1f2937" />
    </mesh>
  );
}

function Player({ x }: { x: number }) {
  const ref = useRef<Mesh>(null!);
  useFrame((_, dt) => {
    // subtle bobbing
    ref.current.position.y = 0.5 + Math.sin(performance.now() / 200) * 0.05;
  });
  return (
    <mesh ref={ref} position={[x, 0.5, 0]} castShadow>
      <boxGeometry args={[0.8, 0.8, 0.8]} />
      <meshStandardMaterial color="#10b981" />
    </mesh>
  );
}

type Obstacle = { id: string; x: number; z: number };

function Obstacles({ items }: { items: Obstacle[] }) {
  return (
    <group>
      {items.map((o) => (
        <mesh key={o.id} position={[o.x, 0.5, o.z]} castShadow>
          <boxGeometry args={[0.8, 1, 0.8]} />
          <meshStandardMaterial color="#ef4444" />
        </mesh>
      ))}
    </group>
  );
}

export default function ThreeRunner() {
  const [lane, setLane] = useState<number>(0); // -1, 0, 1
  const x = useMemo(() => lane * 1.6, [lane]);
  const [obstacles, setObstacles] = useState<Obstacle[]>(() => {
    const arr: Obstacle[] = [];
    for (let i = 0; i < 12; i += 1) {
      const laneIndex = [-1, 0, 1][Math.floor(Math.random() * 3)];
      arr.push({ id: Math.random().toString(36).slice(2), x: laneIndex * 1.6, z: -i * 5 - 10 });
    }
    return arr;
  });

  const [paused, setPaused] = useState(false);
  const [score, setScore] = useState(0);

  const groupRef = useRef<Group>(null!);
  useFrame((_, dt) => {
    if (paused) return;
    const speed = 6;
    // move obstacles towards camera
    setObstacles((prev) => {
      const updated = prev.map((o) => ({ ...o, z: o.z + speed * dt }));
      // recycle obstacles that passed camera
      const kept: Obstacle[] = [];
      updated.forEach((o) => {
        if (o.z > 2) {
          const laneIndex = [-1, 0, 1][Math.floor(Math.random() * 3)];
          kept.push({ id: Math.random().toString(36).slice(2), x: laneIndex * 1.6, z: -Math.random() * 20 - 20 });
          setScore((s) => s + 1);
        } else {
          kept.push(o);
        }
      });
      return kept;
    });

    // collision (simple): same lane and close z
    const near = obstacles.find((o) => Math.abs(o.x - x) < 0.8 && o.z > -0.5 && o.z < 0.5);
    if (near) setPaused(true);
  });

  return (
    <Page>
      <UI>
        <Button onClick={() => setLane((l) => Math.max(-1, l - 1))}>←</Button>
        <div>Счёт: {score}</div>
        <Button onClick={() => setLane((l) => Math.min(1, l + 1))}>→</Button>
        <Button onClick={() => setPaused((p) => !p)}>{paused ? "Продолжить" : "Пауза"}</Button>
        <Button
          onClick={() => {
            setScore(0);
            setPaused(false);
            setObstacles((_) => []);
          }}
        >
          Рестарт
        </Button>
      </UI>
      <Canvas shadows camera={{ position: [0, 3.5, 6], fov: 55 }}>
        <ambientLight intensity={0.5} />
        <directionalLight position={[5, 8, 5]} castShadow intensity={1.2} />
        <fog attach="fog" args={["#0a0f24", 8, 24]} />

        <Ground />
        <Player x={x} />
        <Obstacles items={obstacles} />
      </Canvas>
    </Page>
  );
}

