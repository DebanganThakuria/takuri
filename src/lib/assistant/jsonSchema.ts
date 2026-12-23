// The part of JSON Schema that the tool definitions use, and a check of a value against it. Pure: the bridge
// bundles the tool definitions, and these types with them.

type JsonType = 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null'

/** A schema written with the supported keywords only. */
export interface Schema {
  type: JsonType | readonly JsonType[]
  description?: string
  properties?: Readonly<Record<string, Schema>>
  required?: readonly string[]
  /** Objects list every property they take. */
  additionalProperties?: false
  items?: Schema
  minItems?: number
  maxItems?: number
  enum?: readonly string[]
  minLength?: number
  maxLength?: number
  pattern?: string
  minimum?: number
  maximum?: number
}

/** The schema of a tool's input. */
export interface ObjectSchema extends Schema {
  type: 'object'
  properties: Readonly<Record<string, Schema>>
  required: readonly string[]
  additionalProperties: false
}

function typeOf(value: unknown): JsonType | 'other' {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  if (typeof value === 'number')
    return Number.isInteger(value) ? 'integer' : Number.isFinite(value) ? 'number' : 'other'
  const type = typeof value
  return type === 'object' || type === 'string' || type === 'boolean' ? type : 'other'
}

function checkString(schema: Schema, value: string, at: string): string | null {
  if (schema.enum && !schema.enum.includes(value))
    return `${at} must be one of: ${schema.enum.map((v) => JSON.stringify(v)).join(', ')}`
  if (value.length < (schema.minLength ?? 0)) return `${at} must have at least ${schema.minLength} characters`
  if (schema.maxLength !== undefined && value.length > schema.maxLength)
    return `${at} is ${value.length} characters long; the limit is ${schema.maxLength}`
  if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) return `${at} must match ${schema.pattern}`
  return null
}

function checkNumber(schema: Schema, value: number, at: string): string | null {
  if (schema.minimum !== undefined && value < schema.minimum) return `${at} must be at least ${schema.minimum}`
  if (schema.maximum !== undefined && value > schema.maximum) return `${at} must be at most ${schema.maximum}`
  return null
}

function checkArray(schema: Schema, value: unknown[], at: string): string | null {
  if (value.length < (schema.minItems ?? 0)) return `${at} needs at least ${schema.minItems} items`
  if (schema.maxItems !== undefined && value.length > schema.maxItems)
    return `${at} has ${value.length} items; the limit is ${schema.maxItems}, so send them in several calls`
  for (const [i, item] of value.entries()) {
    const problem = schema.items && check(schema.items, item, `${at}[${i}]`)
    if (problem) return problem
  }
  return null
}

function checkObject(schema: Schema, value: object, at: string): string | null {
  const properties = schema.properties ?? {}
  const missing = schema.required?.find((k) => !Object.hasOwn(value, k))
  if (missing) return `${at}.${missing} is required`
  for (const [key, item] of Object.entries(value)) {
    if (!Object.hasOwn(properties, key))
      return `${at}.${key} is not a known property; the properties are: ${Object.keys(properties).join(', ') || 'none'}`
    const problem = check(properties[key], item, `${at}.${key}`)
    if (problem) return problem
  }
  return null
}

/** The first way `value` breaks `schema`, as a sentence saying how to fix it, or null when it fits. */
export function check(schema: Schema, value: unknown, at = 'input'): string | null {
  const types: readonly string[] = typeof schema.type === 'string' ? [schema.type] : schema.type
  const type = typeOf(value)
  if (!types.includes(type) && !(type === 'integer' && types.includes('number')))
    return `${at} must be of type ${types.join(' or ')}`
  if (typeof value === 'string') return checkString(schema, value, at)
  if (typeof value === 'number') return checkNumber(schema, value, at)
  if (Array.isArray(value)) return checkArray(schema, value, at)
  return type === 'object' ? checkObject(schema, value as object, at) : null
}
