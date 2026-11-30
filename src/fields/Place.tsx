// A place (the pieces page's place): a circle, its centre and its radius, and no name; one per
// listing. In the form, its box: a map pin, then the caption the app's place names give its centre
// and its size (Lavapiés, Madrid · 2 km), or its size alone until they say. Tapped, it opens the
// place's own screen: full screen on a phone, a centred window on a laptop. The map fills it, with
// the circle fixed in its middle, which the person moves under it (PlaceMap.tsx, loaded with it
// alone); at its top a back arrow and a search for a place by its name, on the device
// (places/ask.ts), those nearest the circle, else the device's spot, first, the loader showing
// while the names first download; at its right, the device's own spot. At its foot, a sheet: the
// caption and size, the slider for the circle's size (all the way left an exact spot, then 1 km up
// to 100 km, starting where the market starts the field for the role), and Done, which keeps it;
// the back arrow keeps what was there. The device's location is asked for as the screen opens,
// where the browser hasn't been told no and there is no place yet: a circle drops round it, so
// nothing needs typing; an exact spot is never set from the location alone, since it would be the
// door the person posts from, so the map goes there and waits to be moved to the spot, which anyone
// can then see. The circle set here is posted with its centre moved by up to a tenth of its radius
// (near.ts); one an edit keeps stays where it was posted.

import { Suspense, lazy, useEffect, useRef, useState } from 'react'

import { useCaptions } from '../hooks.ts'
import { Icon } from '../icons.tsx'
import { Loader } from '../mark.tsx'
import type { Asked, PlaceValue } from '../markets.ts'
import { type Spot, placeAt, spotOf } from '../near.ts'
import { type Found, captionOf, find, namesRead } from '../places/ask.ts'
import { isPlace, placeBox } from '../show.ts'

const PlaceMap = lazy(() => import('./PlaceMap.tsx'))

/** What the place screen says. */
export const PLACE_SAYS = {
  search: 'Search a place',
  size: 'Size',
  exact: 'Exact spot',
  seen: 'Anyone can see this exact spot.',
  toSpot: 'Move the map to the spot.',
  move: 'Move the map, or search a place.',
  noMap: "The map isn't available right now.",
}

/** What the person is told when the location can't be had: they said no, or it isn't there now. */
export const NO_LOCATION = { refused: "Your location isn't allowed.", unavailable: "Your location isn't available right now." }

/** How long the search waits after the last key, in milliseconds. */
const TYPED_MS = 250

/** The sizes the slider stops at, in kilometres: 0, an exact spot, then 1 to 100, closer together where a few kilometres matter, so a finger can pick 1 km as easily as 100. */
export const SIZES = [0, 1, 2, 3, 5, 7, 10, 15, 20, 30, 50, 75, 100]

/** The slider's stops: its sizes, with the field's own and the places' own where they are not among them. */
export const sizesFor = (...more: number[]) => [...new Set([...SIZES, ...more])].sort((a, b) => a - b)

/** A size as the slider says it: Exact spot, 10 km. */
export const sizeWords = (km: number) => (km === 0 ? PLACE_SAYS.exact : `${km} km`)

type Props = { field: Asked; value: unknown; onChange: (v: unknown) => void; labelId: string }

/** The place's box in the form: a map pin, its caption and size; a tap opens its screen. */
export function PlaceField({ field, value, onChange, labelId }: Props) {
  const place = (Array.isArray(value) ? value[0] : value) as unknown
  const held = isPlace(place) ? place : undefined
  const caption = useCaptions(held ? [held] : [])
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="fbox place-box" aria-labelledby={`${labelId} ${labelId}-place`} onClick={() => setOpen(true)}>
        <Icon name="map-pin" />
        <span className="box-words" id={`${labelId}-place`}>
          {held ? placeBox(held, caption(held)) : ''}
        </span>
      </button>
      {open && (
        <PlaceScreen
          field={field}
          held={held}
          onBack={() => setOpen(false)}
          onDone={(p) => {
            setOpen(false)
            onChange(p === undefined ? undefined : field.several ? [p] : p)
          }}
        />
      )}
    </>
  )
}

/** The place's own screen: the map, its search, the device's spot, and the sheet at its foot with the caption, the size and Done. */
function PlaceScreen({ field, held, onBack, onDone }: { field: Asked; held: PlaceValue | undefined; onBack: () => void; onDone: (p: PlaceValue | undefined) => void }) {
  const [place, setPlace] = useState<PlaceValue | undefined>(held)
  const start = field.start?.radiusKm ?? 5
  const [radius, setRadius] = useState(held?.radiusKm ?? start)
  const [goTo, setGoTo] = useState<{ spot: Spot; radiusKm: number; sets?: false } | null>(null)
  // Where the device said it is, when it is not yet the place: an exact spot waits to be moved.
  const [located, setLocated] = useState<Spot | null>(null)
  const [noMap, setNoMap] = useState(false)

  const radiusNow = useRef(radius)
  radiusNow.current = radius
  // Whether the place came from the device's location alone, never moved or searched for.
  const fromDevice = useRef(false)
  const sentBy = useRef<'location' | 'search' | null>(null)
  const locator = useLocate((spot) => {
    const exact = radiusNow.current === 0
    sentBy.current = 'location'
    setLocated(exact ? spot : null)
    setGoTo({ spot, radiusKm: radiusNow.current, ...(exact && { sets: false as const }) })
  })
  useEffect(() => {
    if (!held) locator.unlessRefused()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onBack()
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  /**
   * The circle's size, from the slider: the place there now, or where the device said it is, at that
   * size. An exact spot never from the location alone: the place goes, and the map waits there.
   */
  const size = (r: number) => {
    setRadius(r)
    if (place && r === 0 && fromDevice.current) {
      setPlace(undefined)
      setLocated(spotOf(place))
    } else if (place) setPlace(placeAt(spotOf(place), r))
    else if (located && r > 0) (setPlace(placeAt(located, r)), setLocated(null))
  }
  const sizes = sizesFor(start, ...(held ? [held.radiusKm] : []))
  const [opensAt] = useState<Spot | null>(() => (held ? spotOf(held) : null))
  return (
    <div className="place-shade">
      <div className="place-screen" role="dialog" aria-modal="true" aria-label={field.label}>
        <div className="map-box">
          {noMap ? (
            <p className="line">{PLACE_SAYS.noMap}</p>
          ) : (
            <Suspense fallback={null}>
              <PlaceMap
                opensAt={opensAt}
                radiusKm={radius}
                goTo={goTo}
                onMiddle={(spot, byPerson) => {
                  // Waiting for an exact spot: only the person's move, or a place searched for, sets it.
                  if (located && !byPerson && sentBy.current !== 'search') return
                  fromDevice.current = !byPerson && sentBy.current === 'location'
                  setLocated(null)
                  setPlace(placeAt(spot, radius))
                }}
                onFail={() => setNoMap(true)}
              />
            </Suspense>
          )}
          <div className="place-top">
            <button type="button" className="round" aria-label="Back" onClick={onBack}>
              <Icon name="arrow-left" />
            </button>
            <Search near={place ? spotOf(place) : located} onPick={(f) => ((sentBy.current = 'search'), setGoTo({ spot: { lat: f.lat, lon: f.lon }, radiusKm: radius }))} />
          </div>
          {!noMap && locator.can && (
            <button type="button" className="round locate" aria-label="Your location" disabled={locator.asking} onClick={locator.locate}>
              {locator.asking ? <Loader /> : <Icon name="crosshair" />}
            </button>
          )}
        </div>
        <div className="place-sheet">
          {locator.failed && <p className="line">{NO_LOCATION[locator.failed]}</p>}
          <Caption place={place} waiting={located !== null || (!place && radius === 0)} />
          <div className="size">
            <span aria-hidden>{PLACE_SAYS.exact}</span>
            <input
              type="range"
              aria-label={PLACE_SAYS.size}
              aria-valuetext={sizeWords(radius)}
              min={0}
              max={sizes.length - 1}
              step={1}
              value={Math.max(0, sizes.indexOf(radius))}
              onChange={(e) => size(sizes[Number(e.target.value)]!)}
            />
            <span aria-hidden>{sizeWords(sizes.at(-1)!)}</span>
          </div>
          <button type="button" className="primary" onClick={() => onDone(place)}>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

/** The sheet's first line: the place's caption and size, by the place names' caption for its middle; what to do while there is none; for an exact spot, that anyone can see it. */
function Caption({ place, waiting }: { place: PlaceValue | undefined; waiting: boolean }) {
  const [caption, setCaption] = useState<string | undefined>()
  useEffect(() => {
    setCaption(undefined)
    if (!place) return
    let live = true
    void captionOf(place).then((c) => live && setCaption(c))
    return () => void (live = false)
  }, [place?.lat, place?.lon, place?.radiusKm])
  if (!place) return <p className="place-caption muted">{waiting ? PLACE_SAYS.toSpot : PLACE_SAYS.move}</p>
  return (
    <>
      <p className="place-caption">{placeBox(place, caption)}</p>
      {place.radiusKm === 0 && <p className="xs muted">{PLACE_SAYS.seen}</p>}
    </>
  )
}

/** The search for a place by name: the places it finds, those nearest `near` first where there is one; one picked sends the map there. The loader shows while the names first download. */
function Search({ near, onPick }: { near: Spot | null; onPick: (f: Found) => void }) {
  const [words, setWords] = useState('')
  const [found, setFound] = useState<Found[]>([])
  const [loading, setLoading] = useState(false)
  const asked = useRef(0)
  // The words of a place just picked, which its name fills the box with: nothing to search for.
  const picked = useRef<string | null>(null)
  useEffect(() => {
    const n = ++asked.current
    setLoading(false)
    if (!words.trim() || words === picked.current) return setFound([])
    const t = setTimeout(() => {
      setLoading(!namesRead())
      void find(words, near ?? undefined).then((f) => n === asked.current && (setFound(f), setLoading(false)))
    }, TYPED_MS)
    return () => clearTimeout(t)
  }, [words])
  return (
    <div className="place-search">
      <input type="search" aria-label={PLACE_SAYS.search} placeholder={PLACE_SAYS.search} autoComplete="off" value={words} onChange={(e) => setWords(e.target.value)} />
      {loading && found.length === 0 && (
        <div className="rows found loading">
          <Loader />
        </div>
      )}
      {found.length > 0 && (
        <div className="rows found" role="listbox" aria-label="Places found">
          {found.map((f, i) => (
            <button
              key={i}
              type="button"
              role="option"
              aria-selected={false}
              className="row two"
              onClick={() => {
                asked.current++
                picked.current = f.name
                setWords(f.name)
                setFound([])
                onPick(f)
              }}
            >
              <strong>{f.name}</strong>
              <span>{f.context}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** The device's spot: whether it can be had, whether it is being, what went wrong; asked for as the screen opens, or by the map's button. */
function useLocate(onSpot: (spot: Spot) => void) {
  const [allowed, setAllowed] = useState<PermissionState | null>(null)
  const [asking, setAsking] = useState(false)
  const [failed, setFailed] = useState<keyof typeof NO_LOCATION | null>(null)
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => void (live.current = false)
  }, [])
  const locate = () => {
    if (!navigator.geolocation) return setFailed('unavailable')
    setAsking(true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (!live.current) return
        setAsking(false)
        setFailed(null)
        onSpot({ lat: p.coords.latitude, lon: p.coords.longitude })
      },
      (err) => {
        if (!live.current) return
        setAsking(false)
        const refused = err.code === err.PERMISSION_DENIED
        setFailed(refused ? 'refused' : 'unavailable')
        if (refused) setAllowed('denied')
      },
      { maximumAge: 600_000, timeout: 20_000 },
    )
  }
  /** The location asked for at once, the browser's own prompt where it asks, unless the browser was told no before. */
  const unlessRefused = () => {
    if (!navigator.permissions) return locate()
    navigator.permissions.query({ name: 'geolocation' }).then(
      (s) => {
        if (!live.current) return
        setAllowed(s.state)
        if (s.state !== 'denied') locate()
      },
      () => locate(),
    )
  }
  return { can: !!navigator.geolocation && allowed !== 'denied', asking, failed, locate, unlessRefused }
}
