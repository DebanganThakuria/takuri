import type { Entity } from '../../lib/types'
import { initials } from '../../lib/util'

/** An entity's picture, or its initials on a tint of its colour. */
export function Avatar({
  entity,
  size = 36,
  radius,
}: {
  entity: Pick<Entity, 'name' | 'color' | 'image'>
  size?: number
  radius?: number
}) {
  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        borderRadius: radius ?? Math.round(size / 3),
        background: `linear-gradient(140deg, ${entity.color}, color-mix(in srgb, ${entity.color} 60%, #3a1d2a))`,
        fontSize: size * 0.36,
      }}
    >
      {entity.image ? <img src={entity.image} alt="" /> : initials(entity.name)}
    </span>
  )
}
