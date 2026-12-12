import * as THREE from 'three'
import type { Landscape } from './landscape'
import { clock, display, eye, sign } from './screens'
import { skyline } from './weather'
import { rooms } from './rooms'
import { broadcast } from './printing'
import type { Inscription } from './records'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

function powerLines({ place, line, height, glow }: Landscape, x: number) {
    for (let i = 0; i < 8; i++) {
        const z = 28 - i * 9
        const low = height(x, z)
        place('Pole', x, low, z)
        glow(x + 1.14, low + 4.6, z, 2.7)
        if (i === 7) continue
        for (const dx of [-1.076, -0.57, 0.57, 1.076]) {
            line(v(x + dx, low + 7.72, z), v(x + dx, height(x, z - 9) + 7.72, z - 9), 0.76)
        }
    }
}

// The roof covers only half the island. The train passes close enough to see
// the passengers, but the rails end in mid-air just outside the station.
export function platform(set: Landscape, date: string) {
    const { place, block, moving, updates, glow, panel, figure, solids, line, shadow } = set
    skyline(set)
    powerLines(set, -8.91)
    block(0, -0.465, 0, 9.1, 0.86, 29.42, 0x26212e)
    for (const s of [-1, 1]) {
        for (const side of [-1, 1]) block(s * 6.7 + side * 0.91, -0.57, 0, 0.105, 0.243, 82, 0x8b6874)
        for (let i = 0; i < 88; i++) block(s * 6.7, -0.74, -40 + i * 0.935, 3.4, 0.16, 0.28, 0x312234)
        for (let j = 0; j < 4; j++) {
            const tram = moving('Tram', s * 6.7, -0.51, -24 + j * 9.84)
            tram.rotation.y = -Math.PI * 0.5
            updates.push((t) => {
                const u = (t + (s === 1 ? 16.1 : 8.78)) % 24
                tram.position.z = s * (u * 7.05 - 83) + j * 9.84
            })
        }
        const z = s === 1 ? 7.8 : -14.1
        place('Beacon', s * 17, -1, z, 0.92)
        block(s * 17, -1.23, z, 3.47, 0.61, 3.41, 0x482938)
        block(s * 17, -14, z, 2.72, 25.76, 2.48, 0x2c1e38)
        glow(s * 17, 5.53, z, 6.7)
        for (let i = -3; i <= 3; i++) {
            block(s * 6.7, -10.91, 11 * i, 0.68, 20.21, 0.73, 0x1b182a)
            block(s * 6.7, -1.08, 11 * i, 3.62, 0.46, 0.65, 0x421a29)
        }
    }
    for (let j = 0; j < 3; j++) {
        const z = -7.5 + j * 7.5
        block(-2.18, 2.31, z, 0.231, 4.65, 0.3, 0x473443)
        block(-2.18, 1.02, z, 0.292, 0.112, 0.34, 0xff973e)
        block(-2.18, 0.248, z, 0.468, 0.496, 0.51, 0x24202b)
        block(-2.17, 3.817, z, 2.724, 0.116, 0.17, 0x654953, 0.0, 0.48)
        block(-0.3, 4.044, z, 4.553, 0.159, 0.24, 0x342034)
        block(-0.65, 3.903, z, 2.29, 0.066, 0.2, 0xffdda2)
        glow(-0.66, 3.739, z, 3.59)
        solids.push({ x: -2.18, z, radius: 0.45 })
        shadow(-2.18, z)
        if (j !== 2) line(v(-2.04, 3.86, z), v(-2.04, 3.86, z + 7.5), 0.62)
    }
    block(-1.86, 4.535, 0, 5.84, 0.117, 18.4, 0x782b38, 0, 0.074)
    for (let i = -4; i <= 4; i++) block(-1.87, 4.23, i * 2.13, 5.85, 0.154, 0.087, 0x3a2131, 0, 0.074)
    for (let i = -1; i <= 1; i++) block(-1.87 + 2.7 * i, 4.25 + i * 0.19, 0, 0.116, 0.276, 18.4, 0x28202a)
    for (const x of [-1.23, 0.77]) block(x, 3.631, 0.342, 0.037, 0.91, 0.052, 0x101124)
    block(-0.23, 3.168, 0.342, 3.04, 0.95, 0.122, 0x241c28)
    const board = panel(display('00  /  ' + date, 'No return service', '#ffaa54'), -0.23, 3.164, 0.411, 2.939, 0.837)
    const watch = panel(clock(11.95), -2.14, 2.829, 0.32, 0.947, 0.947)
    panel(sign('Platform 0', '#eee3bd', '#441e29'), -2.184, 2.019, 7.686, 2.05, 0.48)
    for (let i = 0; i < 3; i++) {
        place('Chair', -3.45, 0, -2.58 + i * 0.873, 1, Math.PI / 2)
        solids.push({ x: -3.45, z: -2.58 + i * 0.873, radius: 0.64 })
    }
    for (let i = 0; i < 8; i++) {
        const x = 14 + i * 2.62
        figure(x, -5 - i * 1.48, -1.06, 1.62, -1.17)
        block(x, -1.266, -5 - i * 1.48, 1.21, 0.165, 1.1, 0x190e23)
    }
    for (let i = 0; i < 4; i++) {
        const fish = moving('Carp', 0, 0, 0, i === 0 ? 2.9 : 0.97)
        updates.push((t) => {
            const a = t * 0.097 + i * 0.63 - 0.81
            fish.position.set(
                9.26 + 5.89 * Math.sin(a),
                5.78 + 1.95 * Math.sin(a * 1.5 + i),
                -9.17 - 4.73 * Math.cos(a)
            )
            fish.rotation.set(0.14 * Math.sin(t * 0.73 + i), -a, 0.091 * Math.cos(2 * a), 'YXZ')
        })
    }
    return (label: Inscription) => {
        set.reprint(board, display(label.time || date, label.project, '#ffb557', 712))
        if (label.time) {
            const [hours, minutes] = label.time.split(':').map(Number)
            set.reprint(watch, clock(hours + minutes / 60))
        }
    }
}

// Keep randomly scattered scenery out of doorways and the two metres
// leading up to them, including when a different week changes the seed.
function nearDoor(day: number, x: number, z: number) {
    return rooms[day].exits.some(([dx, dz, yaw]) => {
        const lateral = (x - dx) * Math.cos(yaw) - (z - dz) * Math.sin(yaw)
        const depth = (x - dx) * Math.sin(yaw) + (z - dz) * Math.cos(yaw)
        return Math.abs(lateral) < 1.86 && depth > -1.17 && depth < 3.19
    })
}

export function reservoir(set: Landscape) {
    const { moving, glow, updates, place, random, solids, figure, panel, block, line } = set
    skyline(set)
    for (let i = 0; i < 17; i++) {
        const x = i === 0 ? -6.34 : random() * 53 - 26,
            z = i === 0 ? -10.13 : random() * 48 - 24
        const y = i === 0 ? 6.39 : random() * 10 + 6.8,
            scale = i === 0 ? 2.62 : 0.35 + random() * 1.25
        const jelly = moving('Medusa', x, y, z, scale)
        const halo = glow(x, y, z, 5 * scale, true)
        updates.push((t) => {
            jelly.position.y = halo.position.y = y + 0.57 * Math.sin(t * 0.73 + i)
            jelly.position.x = halo.position.x = x + 1.95 * Math.sin(t * 0.22 + i)
            jelly.rotation.z = 0.205 * Math.sin(t * 0.32 + i)
        })
    }
    // The streetlights still work under the city. Several hang from nowhere.
    for (let i = 0; i < 17; i++) {
        const a = i * 2.399,
            r = 10 + random() * 12
        const x = Math.cos(a) * r,
            z = Math.sin(a) * r
        const { visitor, objects, arrival } = rooms[set.day]
        if (nearDoor(set.day, x, z) || [visitor, ...objects, arrival].some(([a, b]) => Math.hypot(a - x, b - z) < 2.33))
            continue
        const inverted = i % 3 === 0
        place('Lamp', x, inverted ? 8.37 : -0.28, z, 1.29, 0, inverted ? Math.PI : 0)
        glow(x, inverted ? 4.72 : 3.32, z, 3.27, true)
        if (!inverted) solids.push({ x, z, radius: 0.39 })
        else line(v(x, 8.37, z), v(x, 28, z), 0)
    }
    for (let i = 0; i < 38; i++) {
        const a = i * 2.4,
            r = 8.5 + random() * 15
        const x = Math.sin(a) * r,
            z = Math.cos(a) * r
        const scale = 0.54 + random() * 0.82
        if (nearDoor(set.day, x, z)) continue
        place('Lily', x, 0.018, z, scale, a)
        if (i % 3 === 0) place('Reeds', x - 0.5, 0, z + 0.2, 1.41, a)
    }
    for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
            const x = 8.9 * s + i * 0.56,
                z = -6.44 + i * 5.33
            block(x, 2.54, z, 0.58, 5.07, 0.51, 0x203252)
            block(x, 4.37, z, 0.59, 0.33, 0.52, 0xffaf45)
            solids.push({ x, z, radius: 0.62 })
            if (i < 2) line(v(x, 5, z), v(x + 0.56, 5, z + 5.33), 2, 0x122435)
        }
    }
    const mask = figure(2.5, -17, -0.11, 4.2, -6.29)
    updates.push((t) => {
        mask.position.y = 3.1 + 0.235 * Math.sin(t * 0.65)
        mask.lookAt(set.stage.camera.position)
    })
    panel(sign('− 14 m', '#122035', '#88f8fc'), 8.9, 2.5, -6.1, 1.66, 0.42)
}

export function orchard(set: Landscape) {
    const { place, random, height, moving, updates, solids, shadow, stage, line } = set
    for (let i = 0; i < 71; i++) {
        const a = i * 2.399,
            r = 16 + random() * 22
        const x = r * Math.cos(a),
            z = r * Math.sin(a)
        place('Tree', x, height(x, z), z, 0.66 + random() * 1.71, a)
    }
    for (const [x, z, scale] of [
        [-4, 1, 1.42],
        [6, -4.57, 1.62],
        [9.64, 5.72, 1.43],
        [-7.81, -2.41, 1.07],
        [-9, 8.81, 1.24],
        [-3.3, 11.43, 1.44],
        [3.64, 7.86, 1.26],
        [-1.98, -9.69, 1.69]
    ]) {
        const y = height(x, z)
        place('Tree', x, y, z, scale)
        shadow(x, z, 3.13)
        solids.push({ x, z, radius: 0.57 })
        for (let i = 0; i < 3; i++) {
            const angle = i * 2.43
            const a = x + Math.sin(angle) * 1.57,
                b = z + Math.cos(angle) * 1.57,
                h = y + 1.43 + random() * 2.34
            line(v(a, h, b), v(a, h + 2.42, b), 0, 0x981b21)
            const mask = moving('Mask', a, h, b, 0.72)
            mask.rotation.set(0.16, random() * 6, 0.21)
            updates.push((t) => {
                mask.rotation.y = angle + t * 0.23
            })
        }
    }
    // Taut red thread, leading from one orchard to the next.
    for (let i = 0; i < 16; i++) {
        const h = 3.4 + random() * 4.39
        line(v(-24, h, i * 2.71 - 22), v(22, h + random() * 3, i * 1.97 - 16), 1.56, 0xb31d21)
    }
    for (let i = 0; i < 730; i++) {
        const x = random() * 41 - 20.5,
            z = random() * 41 - 20.5
        if (Math.abs(x - 2.83 + 2.98 * Math.sin(z * 0.182 + 0.7)) < 1.43) continue
        const scale = 1 + random() * 1.12
        if (!nearDoor(set.day, x, z)) place('Poppies', x, height(x, z) - 0.04, z, scale, i)
    }
    const face = moving('Mask', -4.8, 4.87, -16, 13.77)
    updates.push((t) => {
        face.lookAt(stage.camera.position)
        face.rotation.z -= 0.21
        face.position.y = 4.81 + Math.sin(t * 0.48) * 0.37
    })
    for (let i = 0; i < 9; i++) {
        const bird = moving('Crane', 0, 5 + random() * 3, 0, random() + 0.51)
        updates.push((t) => {
            const a = i * 1.61 + t * 0.29
            bird.position.x = 10.18 * Math.sin(a)
            bird.position.z = 12.7 * Math.cos(a) - 3.15
            bird.rotation.y = a
        })
    }
}

export function channel(set: Landscape) {
    const { moving, random, updates, glow, stage, own, group, height, wire } = set
    const screens: ReturnType<typeof eye>[] = []
    // Towering monitors on the horizon. Their blank backs are visible from the other side.
    for (let i = 0; i < 13; i++) {
        const a = ((i + 0.5) / 13) * 2 * Math.PI
        const x = Math.sin(a) * 19.57,
            z = -Math.cos(a) * 19.57
        const body = moving('Receiver', x, -4.3, z, 4.3 + random() * 4.7)
        body.rotation.set((random() - 0.5) * 0.38, -a, (random() - 0.5) * 0.34)
        const lens = eye(set, i)
        if (i % 3 === 0) screens.push(lens)
        lens.position.set(-0.115, 1.31, 0.443)
        lens.scale.set(1.02, 0.69, 1)
        body.add(lens)
        glow(x * 0.8, 3, z * 0.8, 6.55)
        for (let j = 0; j < 3; j++) {
            const r = 1.49 + random() * 3.9
            wire(
                Array.from({ length: 33 }, (_, k) => {
                    const u = k / 32,
                        px = x * u + Math.sin(u * 5 + j) * r,
                        pz = z * u + Math.cos(u * 5 + j) * r
                    return v(px, height(px, pz) + 0.045, pz)
                }),
                0x1b1227
            )
        }
    }
    // The cable coils climb all the way up into the eclipse.
    const cable = own(new THREE.MeshBasicMaterial({ color: 0x180f27 }))
    for (let i = 0; i < 3; i++) {
        const angle = i * 2.09
        const path = Array.from({ length: 92 }, (_, k) => {
            const t = k / 91,
                r = 2.1 + t * 3
            return v(Math.cos(angle + t * 27) * r + 6.9, 0.1 + 20 * t, -3.93 + Math.sin(angle + t * 27) * r)
        })
        group.add(new THREE.Mesh(own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 142, 0.087, 5)), cable))
    }
    const blind = moving('Mask', -8, 4.2, -8, 3.06)
    updates.push((t) => {
        blind.lookAt(stage.camera.position)
        blind.position.y = 4.26 + 0.64 * Math.cos(t * 0.68)
    })
    return broadcast(set, screens)
}

export function road(set: Landscape) {
    const { place, block, line, height, glow, figure, updates, random } = set
    powerLines(set, -5.66)
    for (const s of [-1, 1]) {
        for (let i = -5; i <= 5; i++) {
            const z = i * 7.43
            // One side of the street, along with all its inhabitants, fell up.
            if (s === -1) {
                place('House', -10.39, 8.94 + Math.sin(i) * 2.46, z, 1, Math.PI / 2, Math.PI)
                line(v(-10.39, 8.74, z), v(-8.89, 20, z - 3), 0)
                if (i % 2 === 0) place('House', -9.92, -2.09 + height(-10, z), z, 1, Math.PI / 2)
            } else {
                place('House', 10.79, height(10, z), z, 1.09, -Math.PI / 2)
                for (let j = -4; j <= 4; j++) {
                    const d = z + j * 0.84
                    block(6.93, height(7, d) + 0.54, d, 0.11, 1.14, 0.65, 0xba9093)
                }
            }
            if (i % 2 === 0) {
                place('Lamp', s * 4.91, height(5, z), z)
                glow(s * 4.91, 2.82 + height(5, z), z, 3.74)
                set.solids.push({ x: s * 4.91, z, radius: 0.32 })
            }
        }
        for (let i = 0; i < 4; i++) place('Stair', s * 7.41, 7.23 * i - 4.57, -24.39, 0.9, -5.47 * i)
        for (let i = 0; i < 8; i++)
            place('House', s * (15 + random() * 15), 8 + random() * 17, 2.86 - i * 6, 1.45, random() * 6, Math.PI)
    }
    for (let i = 0; i < 5; i++) {
        const face = figure(5.87, -7.4 + i * 1.33, -1.47, 1, height(5.87, -7.4 + i * 1.33))
        updates.push(() => {
            face.lookAt(set.stage.camera.position)
        })
    }
    for (let i = 0; i < 7; i++) {
        const envelope = set.moving('Crane', 0, 0, 0, 0.29 + random() * 0.53)
        updates.push((t) => {
            const angle = t * 0.12 + i
            envelope.position.set(
                Math.cos(angle) * 4.43,
                5 + 0.69 * Math.sin(angle * 2.11),
                -9.2 - Math.sin(angle) * 5.81
            )
            envelope.rotation.y = angle + Math.PI * 0.5
        })
    }
}
