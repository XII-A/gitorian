import * as THREE from 'three'
import { activityLabel } from '../activity-label'
import { formatDay } from '../workspace-model'
import { landscape } from './landscape'
import { places, trainName, type Journey } from './journey'
import { trainRoom } from './rooms'
import { display, makeScreen, mono, sign } from './screens'
import type { Inscription } from './records'
import type { Stage } from './stage'
import type { Encounter, World } from './world'

// The first record *the player chose* on each day is the one that appears
// above its seat. Quiet dates get a window too, with no invented work.
function souvenirs(journey: Journey, seen: ReadonlySet<string>) {
    const order = new Map(Array.from(seen, (id, i) => [id, i]))
    return journey.days.map(({ date, items, day }) => {
        let slot = -1,
            earliest = Infinity
        for (let i = 0; i < items.length; i++) {
            const rank = order.get(items[i].id)
            if (rank !== undefined && rank < earliest) {
                earliest = rank
                slot = i
            }
        }
        const title = slot >= 0 ? activityLabel(items[slot]).title : places[day]
        return { date, title, day, slot }
    })
}

export function returnTicket(
    journey: Journey,
    seen: ReadonlySet<string>,
    repository: (id: string) => string
): Inscription {
    const { days, total } = journey
    const memories = souvenirs(journey, seen)
    const projects = new Set(days.flatMap((day) => day.items.map((item) => item.repositoryId)))
    const text = memories.map(({ date, day, slot, title }) => {
        const name = formatDay(date, { weekday: 'long' })
        return slot < 0
            ? name + '  ·  No activity'
            : `${name}  ·  ${repository(days[day].items[slot].repositoryId)}\n${title}`
    })
    return {
        id: 'return-' + days[0].date,
        date: formatDay(days[0].date) + ' to ' + formatDay(days[6].date),
        project: trainName,
        time: '00:00',
        kind: 'Return passage',
        author: 'Seat 07',
        message: {
            title: total ? `Seven days, ${total} ${total === 1 ? 'record' : 'records'}` : 'Seven quiet days',
            text: [
                total
                    ? `You stopped at ${seen.size} of them. Your week touched ${projects.size} ${projects.size === 1 ? 'project' : 'projects'}.`
                    : 'The passenger has been keeping your seat warm.',
                '',
                'The windows remember what you picked up first.',
                '',
                ...text
            ].join('\n')
        }
    }
}

function route(day: number) {
    const { map, context: c } = makeScreen(800, 122)
    c.fillStyle = '#252336'
    c.fillRect(0, 0, 800, 122)
    c.fillStyle = '#cca36b'
    c.fillRect(61, 38, 671, 5)
    c.textAlign = 'center'
    c.font = '500 29px ' + mono
    for (let i = 0; i < 7; i++) {
        const x = 64 + i * 111
        c.fillStyle = i === day ? '#ff7553' : '#fff1bc'
        c.beginPath()
        c.arc(x, 41, i === day ? 18 : 12, 0, Math.PI * 2)
        c.fill()
        c.fillText('0' + String(i + 1), x, 99)
    }
    return map
}

export function createCarriage(stage: Stage, journey: Journey, seen: ReadonlySet<string>): World {
    const set = landscape(stage, trainRoom, journey.days[0].date)
    const { group, block, own, solids, walls, glow, place, figure, panel, updates } = set
    const encounters: Encounter[] = []
    const gates: Encounter[] = []
    const metal = 0x383345,
        brass = 0xc3894e,
        gold = 0xffd387
    // Swaying strap handles. Close poles travel faster than the distant skyline.
    const strap = own(new THREE.TorusGeometry(0.087, 0.014, 6, 14))
    const enamel = own(new THREE.MeshBasicMaterial({ color: 0xffd99d }))
    const pole = own(new THREE.BoxGeometry(0.146, 14, 0.146))
    const iron = own(new THREE.MeshBasicMaterial({ color: 0x0e1325 }))
    for (const side of [-1, 1]) {
        block(side * 2.24, 0.536, 0, 0.18, 1.122, 21.66, 0x8e4234)
        block(side * 2.24, 3.08, 0, 0.18, 1.03, 21.66, 0xcb9966)
        block(side * 2.141, 1.067, 0, 0.192, 0.068, 21.41, brass)
        block(side * 1.32, 2.99, 0, 0.044, 0.049, 21.41, brass)
        for (let i = 0; i <= 7; i++) {
            const z = -10.5 + 3 * i
            block(side * 2.24, 1.8, z, 0.296, 3.497, 0.223, 0x7a4339)
            block(side * 1.416, 1.546, z, 0.055, 3.088, 0.055, brass)
            block(side * 1.755, 2.926, z, 0.88, 0.06, 0.061, brass)
            if (i === 7) continue
            for (const k of [-1, 0, 1]) {
                place('Chair', side * 1.78, 0.0, z + 1.51 + k * 0.873, 1.092, (-side * Math.PI) / 2)
                const loop = new THREE.Mesh(strap, enamel)
                group.add(loop)
                loop.position.set(side * 1.32, 2.68, z + 1.51 + k * 0.873)
                block(side * 1.32, 2.873, loop.position.z, 0.026, 0.218, 0.045, 0x70291d)
                updates.push((t) => {
                    loop.rotation.set(0.0, 0.49 * Math.sin(0.91 * t + i), 0.1 * Math.cos(t * 2.4))
                    loop.position.x = side * 1.32 + 0.034 * Math.sin(2.64 * t + 0.51 * i)
                })
            }
            const mast = new THREE.Mesh(pole, iron)
            mast.position.set(side * 4.3, 0, 0)
            group.add(mast)
            updates.push((t) => {
                mast.position.z = ((t * 9.26 + i * 6) % 42) - 21
            })
            if (i % 2 === (side === 1 ? 0 : 1)) continue
            const x = side * 1.79
            const mask = set.moving('Mask', x, 1.517, z + 1.52, 0.689)
            place('Passenger', x, 0.021, z + 1.52, 1.036, -side * Math.PI * 0.5)
            updates.push(() => mask.lookAt(stage.camera.position))
        }
    }
    for (const { day, slot, date, title } of souvenirs(journey, seen)) {
        const s = day % 2 === 0 ? 1 : -1
        const z = 9 - day * 3,
            yaw = -s * Math.PI * 0.5
        const when = formatDay(date, { weekday: 'long', day: 'numeric', month: 'short' })
        panel(display(when, title, '#ffcb73', 850), s * 2.12, 2.946, z, 2.69, 0.651, yaw)
        panel(route(day), -s * 2.12, 2.935, z, 2.48, 0.394, -yaw)
        encounters.push({
            target: { kind: 'return', day, slot },
            center: new THREE.Vector3(s * 1.866, 1.756, z),
            yaw,
            radius: 1.137
        })
        const lantern = set.moving('Lantern', s * 1.76, 1.71, z, 0.59)
        updates.push((t) => {
            lantern.position.y = 1.674 + 0.078 * Math.sin(t * 1.17 + day)
        })
        glow(s * 1.76, 1.678, z, 1.41)
    }
    block(0, -0.063, 0, 4.62, 0.116, 21.62, 0x40282d)
    block(0, 3.606, 0, 4.66, 0.154, 21.62, 0x68424a)
    for (let i = -35; i <= 35; i++) {
        block(0, 0, i * 0.302, 2.69, 0.025, 0.277, i % 3 === 0 ? 0x4b2935 : 0x512f38)
    }
    for (const s of [-1, 1]) {
        block(s * 1.222, 0.018, 0, 0.084, 0.017, 21.43, brass)
        block(s * 0.926, 3.46, 0, 0.124, 0.104, 21.39, brass)
    }
    for (let i = -3; i <= 3; i++) {
        const z = i * 3
        block(0, 3.392, z, 0.774, 0.181, 2.415, metal)
        block(0, 3.286, z, 0.629, 0.06, 2.287, gold)
        glow(0, 3.129, z, 2.68)
    }

    // The view repeats along the track. All three stretches are drawn in one batch,
    // with the offset resetting when the next stretch is in the same place.
    const skyline: [number, number, number, number, number, number, number][] = []
    for (const side of [-1, 1]) {
        for (let i = 0; i < 24; i++) {
            const x = side * (14 + set.random() * 7)
            const z = i * 3 - 36
            const y = set.random() * 9 - 0.8
            skyline.push([x, y - 6, z, 2, 12, 2.89, 0x211e3d])
            for (let j = 0; j < 8; j++)
                for (let k = -1; k <= 1; k++) {
                    if (set.random() < 0.72) continue
                    skyline.push([x - side * 1.04, y - 0.8 - j * 1.18, z + k * 0.78, 0.06, 0.46, 0.37, 0xf79362])
                }
        }
    }
    const city = own(new THREE.InstancedMesh(own(new THREE.BoxGeometry()), stage.masonry, skyline.length * 3))
    const matrix = new THREE.Matrix4(),
        color = new THREE.Color()
    let piece = 0
    for (const offset of [-72, 0, 72])
        for (const [x, y, z, w, h, d, tint] of skyline) {
            city.setMatrixAt(piece, matrix.makeScale(w, h, d).setPosition(x, y, z + offset))
            city.setColorAt(piece++, color.setHex(tint, THREE.LinearSRGBColorSpace))
        }
    group.add(city)
    updates.push((t) => {
        city.position.z = ((t * 5.6) % 72) - 36
    })

    for (const side of [-1, 1]) {
        const z = side * 10.39,
            yaw = side === 1 ? Math.PI : 0,
            day = side === 1 ? 6 : 0
        block(0, 1.73, z, 4.514, 3.6, 0.167, metal)
        block(0, 1.521, z - side * 0.136, 1.7, 3.06, 0.13, 0x906745)
        block(0, 1.74, z - side * 0.224, 1.29, 1.73, 0.066, gold)
        block(0, 1.57, z - side * 0.286, 0.054, 3.06, 0.034, brass)
        panel(sign(places[day]), 0, 3.212, z - side * 0.221, 1.77, 0.404, yaw)
        glow(0, 1.76, z - side * 0.4, 3.42)
        gates.push({
            target: { kind: 'door', day },
            center: new THREE.Vector3(0, 1.6, z - side * 0.31),
            yaw,
            radius: 1.11
        })
    }
    const x = -0.29,
        z = 3.64
    const visitor: Encounter = {
        target: { kind: 'visitor' },
        center: new THREE.Vector3(x, 1.881, z),
        yaw: 0,
        radius: 0.562
    }
    const mask = figure(x, z, 0)
    set.shadow(x, z)
    glow(x, 2.356, z - 0.29, 2.4)
    solids.push({ x, z, radius: 0.55 })
    set.mount()
    return {
        encounters: [visitor, ...encounters, ...gates],
        gates,
        solids,
        walls,
        visitor,
        remember: undefined,
        animate(time) {
            mask.lookAt(stage.camera.position)
            for (const update of updates) update(time)
        },
        dispose: set.dispose
    }
}
