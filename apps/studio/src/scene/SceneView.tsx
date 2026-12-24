import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import type { Room } from '@studio/design';
import { toMetres } from '@studio/units';
import { useMemo } from 'react';
import { catalog, useDesign, useMessages, useStudio } from '../store';
import { buildScene, type PartKind, type SceneCabinet } from './build-scene';

const TOE_KICK_COLOR = '#3b3a38';
const COUNTERTOP_COLOR = '#d9d6cf';
const SELECTED_GLOW = '#1f6feb';

export function SceneView() {
  const design = useDesign();
  const t = useMessages();
  const select = useStudio((state) => state.select);
  const selectedId = useStudio((state) => state.selectedId);
  const cabinets = useMemo(() => buildScene(design, catalog), [design]);
  const finish = catalog.finishes.find(({ id }) => id === design.finishId)?.color ?? '#ffffff';

  const width = toMetres(design.room.width);
  const depth = toMetres(design.room.depth);
  const height = toMetres(design.room.height);

  return (
    <div className="scene" role="img" aria-label={t.view3d}>
      <Canvas
        shadows
        frameloop="demand"
        camera={{ position: [width / 2, height * 1.1, depth * 2.1], fov: 45 }}
        onPointerMissed={() => {
          select(undefined);
        }}
      >
        <color attach="background" args={['#e9edf1']} />
        <hemisphereLight args={['#ffffff', '#b9b2a6', 1.6]} />
        <directionalLight
          castShadow
          position={[width * 0.8, height * 2, depth * 1.4]}
          intensity={1.8}
          shadow-mapSize={[2048, 2048]}
          shadow-normalBias={0.02}
        />
        <RoomShell room={design.room} />
        {cabinets.map((cabinet) => (
          <Cabinet
            key={cabinet.id}
            cabinet={cabinet}
            finish={finish}
            selected={cabinet.id === selectedId}
            onSelect={select}
          />
        ))}
        <OrbitControls makeDefault target={[width / 2, height * 0.4, depth / 2]} />
      </Canvas>
    </div>
  );
}

interface CabinetProps {
  readonly cabinet: SceneCabinet;
  readonly finish: string;
  readonly selected: boolean;
  readonly onSelect: (id: string) => void;
}

function Cabinet({ cabinet, finish, selected, onSelect }: CabinetProps) {
  const colors: Record<PartKind, string> = {
    carcass: finish,
    front: finish,
    'toe-kick': TOE_KICK_COLOR,
    countertop: COUNTERTOP_COLOR,
  };
  return (
    <group
      position={[...cabinet.position]}
      rotation-y={cabinet.rotationY}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(cabinet.id);
      }}
    >
      {cabinet.parts.map((part, index) => (
        <mesh key={index} position={[...part.center]} castShadow receiveShadow>
          <boxGeometry args={[...part.size]} />
          <meshStandardMaterial
            color={colors[part.kind]}
            roughness={0.7}
            emissive={SELECTED_GLOW}
            emissiveIntensity={selected ? 0.35 : 0}
          />
        </mesh>
      ))}
    </group>
  );
}

/** Walls are single-sided and face inwards, so the ones between the camera and the room vanish. */
function RoomShell({ room }: { readonly room: Room }) {
  const width = toMetres(room.width);
  const depth = toMetres(room.depth);
  const height = toMetres(room.height);
  const walls = [
    { size: [width, height], position: [width / 2, height / 2, 0], turn: 0 },
    { size: [depth, height], position: [width, height / 2, depth / 2], turn: -Math.PI / 2 },
    { size: [width, height], position: [width / 2, height / 2, depth], turn: Math.PI },
    { size: [depth, height], position: [0, height / 2, depth / 2], turn: Math.PI / 2 },
  ] as const;

  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[width / 2, 0, depth / 2]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial color="#b89b78" roughness={0.9} />
      </mesh>
      {walls.map(({ size, position, turn }) => (
        <mesh key={turn} position={[...position]} rotation-y={turn} receiveShadow>
          <planeGeometry args={[...size]} />
          <meshStandardMaterial color="#f7f5f0" roughness={1} />
        </mesh>
      ))}
    </>
  );
}
