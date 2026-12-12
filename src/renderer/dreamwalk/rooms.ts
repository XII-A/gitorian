// Position in metres, with local +Z facing the visitor. Exits face into the room.
type Position = [x: number, z: number, yaw: number]

interface Room {
    bounds: [number, number]
    arrival: [x: number, z: number, yaw: number, pitch: number]
    exits: [Position, Position]
    objects: [Position, Position, Position, Position, Position, Position]
    action: string
    // A second, impossible object lives here even on a date without records.
    visitor: Position
    whisper: string
}

const left = Math.PI / 2
const back = Math.PI

export const rooms: Room[] = [
    {
        bounds: [4.35, 14.5],
        arrival: [0, 6.6, 0, -0.055],
        exits: [
            [0, -12.7, 0],
            [0, 12.9, back]
        ],
        objects: [
            [-1.32, 2.68, 0.36],
            [2.58, -2.8, -0.92],
            [-2.7, -6.45, 0.82],
            [2.57, 8.1, -1.96],
            [-2.1, 10.22, 2.61],
            [2.33, -9.11, -0.67]
        ],
        action: 'Take a ticket',
        visitor: [-2.92, -10.35, 0.54],
        whisper: 'I counted you twice on the train. Which of you got off?'
    },
    {
        bounds: [7.8, 11.45],
        arrival: [-2.35, 8.1, -0.09, -0.115],
        exits: [
            [6.87, -7.31, -left],
            [-2.4, 10.9, back]
        ],
        objects: [
            [-1.25, 4.32, -0.28],
            [-5.66, 1.51, 0.96],
            [4.43, 6.3, -0.94],
            [5.86, 0.42, -1.17],
            [-4.67, -6.95, 0.82],
            [2.2, -8.55, -0.46]
        ],
        action: 'Pick up',
        visitor: [0.06, -4.28, -1.34],
        whisper: 'The other end of the line is in this room. Please let it ring.'
    },
    {
        bounds: [16.4, 16.4],
        arrival: [2.6, 7.9, 0.32, 0.037],
        exits: [
            [-5.72, -10.44, 0.46],
            [5.99, 11.72, -2.47]
        ],
        objects: [
            [0.11, 4.75, 0.71],
            [4.26, -1.1, -0.51],
            [-4.42, 1.75, 1.26],
            [-8.44, -4.27, 1.06],
            [6.68, -8.58, -0.75],
            [-5.76, 9.81, 2.1]
        ],
        action: 'Listen through the glass',
        visitor: [-9.49, 4.56, 1.56],
        whisper: 'When the water went down we found the lamps still burning.'
    },
    {
        bounds: [15.6, 15.6],
        arrival: [0, 6.1, 0.02, 0.011],
        exits: [
            [8.83, -7.96, -0.88],
            [-6.97, 11.12, 2.25]
        ],
        objects: [
            [1.09, 2.35, -0.32],
            [-2.99, -2.04, 1.08],
            [6.86, 1.94, -1.06],
            [-8.45, 4.33, 1.44],
            [1.29, -8.48, 0.2],
            [6.44, 9.35, -2.21]
        ],
        action: 'Unfold the offering',
        visitor: [-8.8, -7.55, 0.84],
        whisper: 'When I was small, this was a forest of coats. The faces grew in later.'
    },
    {
        bounds: [13.6, 13.6],
        arrival: [0, 7, 0, -0.04],
        exits: [
            [0, -11.4, 0],
            [0, 12.42, back]
        ],
        objects: [
            [-1.13, 3.38, 0.27],
            [2.13, 0.92, -0.51],
            [-4.01, -3.09, 1.02],
            [5.18, -5.52, -1.06],
            [-7.88, 4.55, 1.49],
            [7.5, 7.67, -2.43]
        ],
        action: 'Tune in',
        visitor: [-1.86, -7.51, 0.38],
        whisper: 'I have been on this channel for a long time. Today you looked back.'
    },
    {
        bounds: [9.22, 12.62],
        arrival: [0, 9.66, 0, -0.131],
        exits: [
            [-7.81, -9.42, 0.61],
            [0, 12.06, back]
        ],
        objects: [
            [1.82, 5.97, -0.46],
            [-5.54, 5.99, 0.64],
            [5.39, 0.39, 0.13],
            [-5.51, -2.46, -0.09],
            [1, -5.39, -0.36],
            [7.81, 9.15, -1.96]
        ],
        action: 'Run the film',
        visitor: [-3.23, 0.27, 1.59],
        whisper: 'You were in the front row when the lights went down. Look at you now.'
    },
    {
        bounds: [6.4, 18.85],
        arrival: [-1.33, 7.2, -0.07, -0.007],
        exits: [
            [0, -16.14, 0],
            [0, 16.64, back]
        ],
        objects: [
            [-2.24, 3.53, 0.48],
            [3.69, -1.08, -0.95],
            [-3.46, -5.8, 1.02],
            [3.68, -11.6, -0.84],
            [4.09, 9.81, -2.32],
            [-3.7, 13.49, 2.43]
        ],
        action: 'Collect the mail',
        visitor: [1.76, -7.81, -0.49],
        whisper: 'Every house on this street has your key. None of them have your number.'
    }
]

export const trainRoom = rooms.length
export const carriage: Pick<Room, 'bounds' | 'arrival'> = {
    bounds: [1.46, 10.24],
    arrival: [0.08, 7.13, 0.04, 0.01]
}

export function floorHeight(day: number, x: number, z: number) {
    if (day === 3) return 0.27 * Math.sin(x * 0.46 + 0.68) * Math.cos(z * 0.4) + 0.14 * Math.cos(z * 0.81)
    if (day === 4) return -0.54 * Math.cos(z * 0.39) + 0.23 * Math.sin(x * 0.5)
    if (day === 5) return Math.max(0, Math.min(z + 6, 14)) * 0.114
    if (day === 6) return 0.71 * Math.sin(z * 0.26) - 0.25 * Math.cos(z * 0.4)
    return 0
}
