// A listing's photos as the boards draw them: a 66px tile for each, with its × to take it out, and a
// dashed tile with the camera that picks more from the device. A photo the listing has already is
// shown from its folder's hosts (flows/listings.ts); a new one from the file picked, until it is made
// ready and sent with the listing.

import { useEffect, useState } from 'react'

import type { FileName } from '../../../inside/index.ts'
import { photoUrl } from '../../flows/listings.ts'
import { Icon } from '../../icons.tsx'

/** A photo in the form: one the listing has, by its name at the hosts, or one picked now. */
export type Photo = { kept: FileName } | { picked: File }

/** The address an img shows a photo from. */
function useUrl(photo: Photo, hosts: readonly string[]): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if ('picked' in photo) {
      const u = URL.createObjectURL(photo.picked)
      setUrl(u)
      return () => URL.revokeObjectURL(u)
    }
    let live = true
    void photoUrl(hosts, photo.kept).then((u) => live && setUrl(u))
    return () => void (live = false)
  }, [photo, hosts])
  return url
}

function Tile({ photo, hosts, n, onRemove }: { photo: Photo; hosts: readonly string[]; n: number; onRemove: () => void }) {
  const url = useUrl(photo, hosts)
  return (
    <li className="photo">
      {url && <img src={url} alt={`Photo ${n}`} />}
      <button type="button" aria-label={`Remove photo ${n}`} onClick={onRemove}>
        <Icon name="x" size={12} bold />
      </button>
    </li>
  )
}

export function Photos({ label, several, photos, hosts, onChange }: { label: string; several: boolean; photos: Photo[]; hosts: readonly string[]; onChange: (p: Photo[]) => void }) {
  return (
    <ul className="photos" aria-label={label}>
      {photos.map((p, i) => (
        <Tile key={'kept' in p ? p.kept.sha256 : `${p.picked.name}-${i}`} photo={p} hosts={hosts} n={i + 1} onRemove={() => onChange(photos.filter((x) => x !== p))} />
      ))}
      {(several || photos.length === 0) && (
        <li>
          <label className="add-photo">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple={several}
              aria-label={photos.length ? 'Add photos' : label}
              onChange={(e) => {
                const picked = [...(e.target.files ?? [])].map((file): Photo => ({ picked: file }))
                onChange(several ? [...photos, ...picked] : picked.slice(0, 1))
                e.target.value = ''
              }}
            />
            <Icon name="camera" size={22} />
          </label>
        </li>
      )}
    </ul>
  )
}
