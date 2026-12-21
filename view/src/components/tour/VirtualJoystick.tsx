import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'

interface VirtualJoystickProps {
  /** Analog movement output: fwd in [-1, 1] (up = +1), right in [-1, 1] (right = +1). */
  onMove: (fwd: number, right: number) => void
  /** Base diameter in px (default 112). */
  size?: number
}

const DEADZONE = 0.12

/**
 * 360° analog thumb joystick for mobile / touch 3D walkthrough.
 * Captures its own pointerId so the user can move with the left thumb
 * while dragging the open screen with the right thumb to look around.
 */
export default function VirtualJoystick({ onMove, size = 112 }: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement>(null)
  const pointerIdRef = useRef<number | null>(null)
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })
  const onMoveRef = useRef(onMove)
  onMoveRef.current = onMove

  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [active, setActive] = useState(false)

  const maxRadius = size * 0.36

  const reset = () => {
    pointerIdRef.current = null
    setActive(false)
    setKnob({ x: 0, y: 0 })
    onMoveRef.current(0, 0)
  }

  useEffect(() => () => onMoveRef.current(0, 0), [])

  const updateFromClient = (clientX: number, clientY: number) => {
    const dx = clientX - centerRef.current.x
    const dy = clientY - centerRef.current.y
    const dist = Math.hypot(dx, dy)
    const clamped = Math.min(dist, maxRadius)
    const angle = Math.atan2(dy, dx)
    const kx = clamped * Math.cos(angle)
    const ky = clamped * Math.sin(angle)
    setKnob({ x: kx, y: ky })

    const norm = clamped / maxRadius
    if (norm < DEADZONE) {
      onMoveRef.current(0, 0)
      return
    }
    // Rescale [DEADZONE, 1] -> [0, 1] smoothly
    const scaled = (norm - DEADZONE) / (1 - DEADZONE)
    const right = Math.cos(angle) * scaled
    const fwd = -Math.sin(angle) * scaled
    onMoveRef.current(fwd, right)
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return
    e.stopPropagation()
    const el = baseRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    centerRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    pointerIdRef.current = e.pointerId
    el.setPointerCapture?.(e.pointerId)
    setActive(true)
    updateFromClient(e.clientX, e.clientY)
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return
    e.stopPropagation()
    updateFromClient(e.clientX, e.clientY)
  }

  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return
    e.stopPropagation()
    baseRef.current?.releasePointerCapture?.(e.pointerId)
    reset()
  }

  return (
    <div
      ref={baseRef}
      className={`tv-joystick${active ? ' is-active' : ''}`}
      style={{ width: size, height: size }}
      role="application"
      aria-label="虚拟摇杆移动"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={reset}
    >
      <div className="tv-joystick__ring" aria-hidden="true">
        <span className="tv-joystick__dir tv-joystick__dir--n" />
        <span className="tv-joystick__dir tv-joystick__dir--s" />
        <span className="tv-joystick__dir tv-joystick__dir--e" />
        <span className="tv-joystick__dir tv-joystick__dir--w" />
      </div>
      <div
        className="tv-joystick__knob"
        style={{ transform: `translate3d(${knob.x}px, ${knob.y}px, 0)` }}
        aria-hidden="true"
      />
    </div>
  )
}
