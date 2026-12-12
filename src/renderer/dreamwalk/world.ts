import * as THREE from 'three'
import { formatDay } from '../workspace-model'
import { channel, orchard, platform, reservoir, road } from './exteriors'
import { theatre, waitingRoom } from './interiors'
import { landscape, type Landscape } from './landscape'
import { rooms } from './rooms'
import { passage } from './passage'
import { display, eye, seal, sign } from './screens'
import { hash } from './seed'
import { weather } from './weather'
import type { Stage } from './stage'
import type { Day, Journey } from './journey'

export type Target =
    | { kind: 'object'; index: number }
    | { kind: 'door'; day: number }
    | { kind: 'return'; day: number; slot: number }
    | { kind: 'visitor' }

export interface Encounter {
    target: Target
    center: THREE.Vector3
    yaw: number
    radius: number
}

const locations = [platform, waitingRoom, reservoir, orchard, channel, theatre, road]
const tints = ['#ffcc6b', '#8bffb1', '#87ffed', '#ffb7c5', '#ff925a', '#97cbff']
const centerY = [1.42, 1.21, 1.51, 1.41, 1.31, 1.44, 1.26]

function keepsake(set: Landscape, date: Day, index: number, repository: (id: string) => string) {
    const { own, stage, height, day, moving, glow, unit, updates, solids, group } = set
    const [x, z, yaw] = rooms[day].objects[index]
    const y = height(x, z)
    const parent = new THREE.Group()
    parent.position.set(x, y, z)
    parent.rotation.y = yaw
    group.add(parent)
    const range = date.objects[index]
    const item = range && date.items[range.first]
    const ink = item ? tints[hash(item.repositoryId) % tints.length] : '#fae2cb'
    const project = item ? repository(item.repositoryId) : 'No service'
    const number = String(index + 1).padStart(2, '0')
    const prop = (name: string, dx = 0, dy = 0, dz = 0, scale = 1) => {
        const mesh = moving(name, dx, dy, dz, scale)
        parent.add(mesh)
        return mesh
    }
    const face = (map: THREE.Texture, w: number, h: number, dx: number, dy: number, dz: number) => {
        const panel = new THREE.Mesh(
            unit,
            own(new THREE.MeshBasicMaterial({ map: own(map), transparent: true, alphaTest: 0.1 }))
        )
        panel.scale.set(w, h, 1)
        panel.position.set(dx, dy, dz)
        parent.add(panel)
        return panel
    }
    const target: Target = { kind: 'object', index }
    const heightAt = centerY[day]
    const center = new THREE.Vector3(x, y + heightAt, z)
    const spot = parent.localToWorld(new THREE.Vector3(0, heightAt, 0.61))
    const lamp = glow(spot.x, spot.y, spot.z, 2, day === 2 || day === 1)
    stage.pools[index].set(x, z, 0.48)
    solids.push({ x, z, radius: day === 2 ? 0.68 : 0.89 })
    if (day !== 2) set.shadow(x, z)
    let read = false
    let observed = -1
    let lifted = false
    switch (day) {
        case 0: {
            prop('TicketMachine')
            face(display('N° ' + number, project, ink), 0.929, 0.431, 0, 1.53, 0.462)
            break
        }
        case 1: {
            prop('Telephone')
            const receiver = prop('Handset', 0, 1.557, -0.126)
            updates.push((t) => {
                receiver.visible = !lifted
                receiver.position.y =
                    1.557 +
                    (read ? 0.0 : 0.027 * Math.max(0, Math.sin(t * 13)) * Math.max(0, Math.sin(t * 1.3 + index)))
            })
            face(sign('Ext. ' + number, '#163531', '#eaffcd'), 0.481, 0.116, 0, 0.863, 0.369)
            break
        }
        case 2: {
            const jelly = prop('Medusa', 0, 1.92, 0, 0.742)
            const globe = new THREE.Mesh(
                own(new THREE.SphereGeometry(0.426, 24, 16)),
                own(new THREE.MeshBasicMaterial({ wireframe: true, color: 0x49d8e1, transparent: true, opacity: 0.16 }))
            )
            globe.position.y = 1.47
            parent.add(globe)
            face(seal(item?.id ?? date.date, ink), 0.484, 0.484, 0, 1.49, 0.043)
            let released: number | undefined
            updates.push((t) => {
                parent.position.y = y + 0.12 * Math.sin(t * 1.09 + index)
                globe.rotation.y = t * 0.47
                if (read) {
                    released ??= t
                    const rise = t === 0 ? 1 : Math.min(1, (t - released) / 2.4)
                    jelly.position.y = 1.92 + rise * 2.49
                    jelly.position.x = 0.66 * rise * Math.sin(t * 0.58)
                }
                jelly.rotation.z = Math.sin(t * 0.67 + index) * 0.087
            })
            break
        }
        case 3: {
            prop('Tree', 0, 0, -0.268, 0.49)
            const head = prop('Mask', 0, 1.665, 0.126, 1.131)
            const bird = prop('Crane', 0.0, 0.927, 0.18, 0.366)
            bird.rotation.y = 0.34
            prop('Lantern', 0, 0.59, 0, 0.78)
            updates.push((t) => {
                head.rotation.set(0.096 * Math.sin(t + index), 0.37 * Math.sin(t * 0.4 - index), 0.054)
                if (read) {
                    head.rotation.y += Math.PI
                    bird.position.set(0.56, 0.982 + 0.121 * Math.sin(t * 1.37 + index), 0.464)
                    bird.rotation.y = t * 0.64
                }
            })
            break
        }
        case 4: {
            prop('Receiver')
            const lens = eye(set, index + 0.28)
            lens.position.set(-0.115, 1.31, 0.444)
            lens.scale.set(1.028, 0.711, 1)
            parent.add(lens)
            const screen = face(display('Ch. ' + number, project, ink), 1.023, 0.7, -0.115, 1.31, 0.446)
            updates.push(() => {
                screen.visible = read
            })
            break
        }
        case 5: {
            prop('Projector')
            for (const s of [-1, 1]) {
                const reel = prop('Reel', 0.35 * s, 1.954, 0.046)
                updates.push((t) => {
                    reel.rotation.z = (read ? 0.551 : 1.98) * t * s
                })
            }
            break
        }
        case 6: {
            prop('Postbox')
            const letter = face(sign('✉ ' + number, '#ece3ce', '#841912'), 0.35, 0.163, 0, 1.319, 0.438)
            updates.push((t) => {
                letter.visible = !lifted && !read
                letter.rotation.z = 0.061
                letter.position.y = 1.296 + (read ? 0 : 0.018 * Math.cos(1.7 * t))
            })
        }
    }
    return {
        encounter: { target, center, yaw, radius: day === 1 ? 0.523 : 0.74 },
        update(focus: Target | undefined, seen: ReadonlySet<string>, quiet: boolean, holding: boolean) {
            lifted = holding && focus === target
            if (!range) read = quiet
            else if (observed !== seen.size) {
                observed = seen.size
                read = true
                for (let i = 0; i < range.count; i++) {
                    if (!seen.has(date.items[range.first + i].id)) {
                        read = false
                        break
                    }
                }
            }
            lamp.visible = !read || focus === target
            lamp.scale.setScalar(focus === target ? 2.01 : 1.46)
        }
    }
}

export function createWorld(stage: Stage, journey: Journey, index: number, repository: (id: string) => string) {
    const date = journey.days[index]
    const set = landscape(stage, index, date.date + (date.items[0]?.id ?? ''))
    const { height, updates, figure, solids, walls } = set
    const remember = locations[index](set, formatDay(date.date, { month: 'short', day: 'numeric' }))
    weather(set)
    const objects = Array.from({ length: Math.max(date.objects.length, 1) }, (_, i) =>
        keepsake(set, date, i, repository)
    )
    const gates = [1, -1].map((dir, i) => passage(set, i, journey.days[(index + 7 + dir) % 7]))
    const [x, z, yaw] = rooms[index].visitor
    const y = height(x, z)
    const mask = figure(x, z, yaw)
    set.shadow(x, z)
    solids.push({ x, z, radius: 0.55 })
    const visitor: Encounter = {
        target: { kind: 'visitor' },
        center: new THREE.Vector3(x, y + 1.82, z),
        yaw,
        radius: 0.49
    }
    const light = set.glow(x, y + 1.86, z, 0.57)
    const handX = x + 0.489 * Math.cos(yaw) + 0.29 * Math.sin(yaw)
    const handZ = z - 0.489 * Math.sin(yaw) + 0.29 * Math.cos(yaw)
    const lantern = set.moving('Lantern', handX, y + 1.081, handZ, 0.81)
    const signal = set.glow(handX, y + 1.081, handZ, 3.11)
    const encounters = [...objects.map((o) => o.encounter), ...gates, visitor]
    set.mount()
    return {
        encounters,
        gates,
        solids,
        walls,
        visitor,
        remember,
        animate(
            time: number,
            focus: Target | undefined,
            seen: ReadonlySet<string>,
            found: ReadonlySet<number>,
            holding: boolean
        ) {
            lantern.visible = signal.visible = found.size === journey.days.length
            lantern.position.y = signal.position.y = y + 1.078 + 0.071 * Math.sin(time * 1.092)
            signal.scale.setScalar(3.11 + 0.48 * Math.cos(time * 1.82))
            mask.lookAt(stage.camera.position)
            mask.rotateZ(0.116 * Math.cos(time * 0.483))
            light.scale.setScalar(focus === visitor.target ? 1.67 : 0.73)
            for (const object of objects) object.update(focus, seen, found.has(index), holding)
            for (const update of updates) update(time)
        },
        dispose: set.dispose
    }
}
export type World = ReturnType<typeof createWorld>
