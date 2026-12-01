import { Suspense, useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { FloorTable } from '../lib/menu'

interface FloorPlan3DProps {
  tables: FloorTable[]
  display?: boolean
  onSelect?: (table: FloorTable) => void
}

const STATUS_COLOR: Record<FloorTable['status'], string> = {
  available: '#4f9d69',
  occupied: '#d9a441',
  bill_printed: '#6b7c93',
  dirty: '#c0492f',
}

const STATUS_LABEL: Record<FloorTable['status'], string> = {
  available: 'Kosong',
  occupied: 'Terisi',
  bill_printed: 'Bill',
  dirty: 'Kotor',
}


function makeLabelTexture(lines: string[], accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 320
  canvas.height = 168
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = 'rgba(255,255,255,0.96)'
  ctx.beginPath()
  ctx.roundRect(6, 6, 308, 156, 22)
  ctx.fill()
  ctx.strokeStyle = accent
  ctx.lineWidth = 6
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.fillStyle = '#1a1f1c'
  ctx.font = 'bold 54px system-ui, sans-serif'
  ctx.fillText(lines[0], 160, 72)

  ctx.fillStyle = accent
  ctx.font = 'bold 26px system-ui, sans-serif'
  ctx.fillText(lines[1].toUpperCase(), 160, 108)

  ctx.fillStyle = '#6b7169'
  ctx.font = '24px system-ui, sans-serif'
  ctx.fillText(lines[2], 160, 142)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function SpriteLabel({ lines, accent, position, scale }: { lines: string[]; accent: string; position: [number, number, number]; scale: [number, number, number] }) {
  const texture = useMemo(() => makeLabelTexture(lines, accent), [lines, accent])
  return (
    <sprite position={position} scale={scale}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  )
}

const COLUMNS = 2
const SPACING = 3.1

function chairs(capacity: number) {
  const count = Math.min(6, Math.max(2, Math.ceil(capacity / 2)))
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2
    return [Math.cos(angle) * 1.45, Math.sin(angle) * 1.45] as const
  })
}

function TableMesh({
  table,
  x,
  z,
  display,
  onSelect,
}: {
  table: FloorTable
  x: number
  z: number
  display: boolean
  onSelect?: (table: FloorTable) => void
}) {
  const color = STATUS_COLOR[table.status]
  const round = table.capacity <= 4

  return (
    <group position={[x, 0, z]}>
      {chairs(table.capacity).map(([cx, cz], index) => (
        <mesh key={index} position={[cx, 0.28, cz]} castShadow>
          <boxGeometry args={[0.5, 0.12, 0.5]} />
          <meshStandardMaterial color="#cfc6b4" roughness={0.9} />
        </mesh>
      ))}

      <mesh
        position={[0, 0.32, 0]}
        castShadow
        receiveShadow
        onClick={(event) => {
          event.stopPropagation()
          if (!display) onSelect?.(table)
        }}
      >
        {round ? <cylinderGeometry args={[1.05, 1.05, 0.18, 40]} /> : <boxGeometry args={[2.1, 0.18, 2.1]} />}
        <meshStandardMaterial color={color} roughness={0.55} metalness={0.05} />
      </mesh>

      <SpriteLabel
        lines={[table.code, STATUS_LABEL[table.status], `${table.pax ?? 0}/${table.capacity} tamu`]}
        accent={color}
        position={[0, 1.5, 0]}
        scale={[2.3, 1.2, 1]}
      />
    </group>
  )
}

/**
 * Denah meja 3D (Three.js) — meja sebagai objek, warna mengikuti status.
 * Klik meja untuk memilih (panel aksi ditangani halaman).
 */
export default function FloorPlan3D({ tables, display = false, onSelect }: FloorPlan3DProps) {
  const rooms = useMemo(() => {
    const grouped = new Map<string, FloorTable[]>()
    for (const table of tables) {
      const key = table.area ?? 'Tanpa area'
      grouped.set(key, [...(grouped.get(key) ?? []), table])
    }
    return Array.from(grouped.entries())
  }, [tables])

  return (
    <div className={`fp3d ${display ? 'is-display' : ''}`}>
      <Canvas shadows camera={{ position: [0, 9, 12], fov: 45 }} dpr={[1, 1.75]}>
        <color attach="background" args={['#f4f6f9']} />
        <fog attach="fog" args={['#f4f6f9', 26, 44]} />

        <ambientLight intensity={0.85} />
        <directionalLight position={[8, 14, 6]} intensity={1.15} castShadow shadow-mapSize={[1024, 1024]} />

        <Suspense fallback={null}>
          {rooms.map(([area, rows], roomIndex) => {
            const offsetX = roomIndex * (COLUMNS * SPACING + 4)
            const rowsCount = Math.ceil(rows.length / COLUMNS)
            const depth = Math.max(6, rowsCount * SPACING + 2.5)

            return (
              <group key={area} position={[offsetX, 0, 0]}>
                <mesh position={[0, -0.12, (depth - 2.5) / 2 - 1]} receiveShadow>
                  <boxGeometry args={[COLUMNS * SPACING + 2.6, 0.24, depth]} />
                  <meshStandardMaterial color="#efe9dc" roughness={0.95} />
                </mesh>

                <SpriteLabel
                  lines={[area, 'Area', '']}
                  accent="#d8b25a"
                  position={[0, 1.4, -2.4]}
                  scale={[2.6, 1.35, 1]}
                />

                {rows.map((table, index) => {
                  const col = index % COLUMNS
                  const row = Math.floor(index / COLUMNS)
                  const x = (col - (COLUMNS - 1) / 2) * SPACING
                  const z = row * SPACING - 1
                  return (
                    <TableMesh
                      key={table.id}
                      table={table}
                      x={x}
                      z={z}
                      display={display}
                      onSelect={onSelect}
                    />
                  )
                })}
              </group>
            )
          })}
        </Suspense>

        <ContactShadows position={[0, 0, 0]} opacity={0.28} scale={60} blur={2.4} far={12} />
        <OrbitControls
          makeDefault
          enablePan={false}
          minDistance={8}
          maxDistance={26}
          maxPolarAngle={Math.PI / 2.15}
          autoRotate={display}
          autoRotateSpeed={0.35}
        />
      </Canvas>
    </div>
  )
}
