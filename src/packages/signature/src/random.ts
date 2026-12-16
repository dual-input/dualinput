/** Numbers from 0 to 1 that the same text always gives. */
export function random(text: string): () => number {
  let state = 2166136261
  for (let i = 0; i < text.length; i++) state = Math.imul(state ^ text.charCodeAt(i), 16777619)
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822519) + 1013904223
    return ((state >>> 8) & 0xffff) / 0xffff
  }
}
