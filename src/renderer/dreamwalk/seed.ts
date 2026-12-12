// Give each date, repository and activity a stable appearance across visits.
export function hash(text: string) {
    let value = 2166136261
    for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619)
    value = Math.imul(value ^ (value >>> 16), 0x7feb352d)
    value = Math.imul(value ^ (value >>> 15), 0x846ca68b)
    return (value ^ (value >>> 16)) >>> 0
}

export function randomSource(seed: number) {
    let value = seed
    return () => {
        value = (Math.imul(1664525, value) + 1013904223) >>> 0
        return value / 4294967296
    }
}
