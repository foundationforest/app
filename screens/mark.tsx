// The mark: three chevrons over a short trunk, one drawing, never redrawn, taken from the old app
// (src/mark.tsx at b8a018307287970b32e8725de5e735e0330a3379). Every screen that shows it draws this
// component, in the color of the text around it. The loader is the same drawing, whole: it breathes
// as one shape, slowly, never stroke by stroke, and only once a wait passes 0.6 s, so a short one
// shows no motion at all (look/pieces.css).

const BOX = { viewBox: '0 0 40 40', fill: 'none', stroke: 'currentColor', strokeWidth: '4', strokeLinecap: 'butt', strokeLinejoin: 'miter' } as const

/** The shapes: the trunk, and each chevron from the bottom up. */
const TRUNK = { x1: '20', y1: '24', x2: '20', y2: '38' }
const CHEVRONS = ['8,32 20,23 32,32', '8,22 20,13 32,22', '8,12 20,3 32,12']

/** The strokes, the chevrons from the top down, then the trunk. */
const Strokes = () => (
  <>
    {[...CHEVRONS].reverse().map((points) => (
      <polyline key={points} points={points} />
    ))}
    <line {...TRUNK} />
  </>
)

export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg className="mark" width={size} height={size} {...BOX} aria-hidden="true">
      <Strokes />
    </svg>
  )
}

/** Something loading: the whole mark breathing, about 2.4 s a breath, from 0.6 s on; still when motion is reduced. Small in a button or a line, in its text's color, a button's own busy; `big` only for a wait the screen stands on, and drawn only once it passes 0.6 s (look/pieces.css). */
export function Loader({ big = false }: { big?: boolean }) {
  const size = big ? 72 : 20
  return (
    <svg className={big ? 'loader big' : 'loader'} width={size} height={size} {...BOX} role="status" aria-label="Working">
      <Strokes />
    </svg>
  )
}
