import { describe, expect, it } from 'vitest'
import { check, type Schema } from './jsonSchema'

const schema: Schema = {
  type: 'object',
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 3 },
    kind: { type: 'string', enum: ['a', 'b'] },
    day: { type: 'string', pattern: '^\\d+$' },
    size: { type: 'integer', minimum: 1, maximum: 5 },
    ratio: { type: 'number' },
    end: { type: ['number', 'null'] },
    on: { type: 'boolean' },
    tags: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 2 },
    inner: { type: 'object', properties: { x: { type: 'number' } }, required: ['x'], additionalProperties: false },
  },
  required: ['name'],
  additionalProperties: false,
}

const problem = (extra: object) => check(schema, { name: 'ab', ...extra })

describe('check', () => {
  it('accepts a fitting value', () => {
    expect(
      problem({ kind: 'a', day: '12', size: 5, ratio: 2, end: null, on: false, tags: ['x'], inner: { x: 1.5 } }),
    ).toBeNull()
  })

  it.each([
    [{ name: 1 }, 'input.name must be of type string'],
    [{ name: '' }, 'at least 1 characters'],
    [{ name: 'abcd' }, 'the limit is 3'],
    [{ kind: 'c' }, 'must be one of: "a", "b"'],
    [{ day: 'x' }, 'must match'],
    [{ size: 0 }, 'at least 1'],
    [{ size: 6 }, 'at most 5'],
    [{ size: 1.5 }, 'of type integer'],
    [{ ratio: Number.NaN }, 'of type number'],
    [{ ratio: Infinity }, 'of type number'],
    [{ end: 'x' }, 'number or null'],
    [{ on: 'yes' }, 'of type boolean'],
    [{ tags: [] }, 'at least 1 items'],
    [{ tags: ['a', 'b', 'c'] }, 'in several calls'],
    [{ tags: [1] }, 'input.tags[0] must be of type string'],
    [{ inner: {} }, 'input.inner.x is required'],
    [{ inner: { x: 1, y: 2 } }, 'input.inner.y is not a known property; the properties are: x'],
    [{ other: 1 }, 'input.other is not a known property'],
    [{ name: undefined }, 'input.name must be of type string'],
  ])('refuses %o', (extra, message) => {
    expect(problem(extra)).toContain(message)
  })

  it('refuses a missing property, a wrong root and inherited names', () => {
    expect(check(schema, {})).toBe('input.name is required')
    expect(check(schema, [])).toBe('input must be of type object')
    expect(check(schema, null)).toBe('input must be of type object')
    expect(problem({ constructor: 1 })).toContain('input.constructor is not a known property')
    expect(check(schema, JSON.parse('{"name":"a","__proto__":{}}'))).toContain('__proto__ is not a known property')
  })
})
