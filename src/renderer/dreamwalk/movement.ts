import * as THREE from 'three'
import { carriage, floorHeight, rooms, trainRoom } from './rooms'
import type { Encounter, World } from './world'

const eyeHeight = 1.58
type Camera = THREE.PerspectiveCamera

function blocked(world: World, origin: THREE.Vector3, point: THREE.Vector3) {
    for (const { x, z, dx, dz } of world.walls) {
        const sx = point.x - origin.x || 1e-8
        const sz = point.z - origin.z || 1e-8
        const a = (x - dx - origin.x) / sx,
            b = (x + dx - origin.x) / sx
        const c = (z - dz - origin.z) / sz,
            d = (z + dz - origin.z) / sz
        if (Math.max(0, Math.min(a, b), Math.min(c, d)) < Math.min(1, Math.max(a, b), Math.max(c, d))) return true
    }
    return false
}

export function traveller(camera: Camera) {
    const player = camera.position
    const delta = new THREE.Vector3()
    const forward = new THREE.Vector3()
    let yaw = 0,
        pitch = 0,
        stride = 0
    function orient() {
        camera.rotation.set(pitch, yaw, 0, 'YXZ')
        camera.updateMatrixWorld()
    }
    function look(dx: number, dy: number) {
        yaw += dx
        pitch = THREE.MathUtils.clamp(pitch + dy, -1.34, 1.34)
        orient()
    }
    function aim(world: World) {
        camera.getWorldDirection(forward)
        let match: Encounter | undefined
        let best = Infinity
        for (const encounter of world.encounters) {
            delta.subVectors(encounter.center, player)
            const depth = delta.dot(forward)
            if (depth <= 0 || depth > 5.14) continue
            const miss = Math.sqrt(Math.max(0, delta.lengthSq() - depth * depth))
            const tolerance = encounter.radius + 0.04 * depth
            const score = miss / tolerance + depth * 0.059
            if (miss > tolerance || score >= best || blocked(world, player, encounter.center)) continue
            best = score
            match = encounter
        }
        return match
    }
    function confine(day: number, world: World) {
        const [w, h] = (day === trainRoom ? carriage : rooms[day]).bounds
        player.x = THREE.MathUtils.clamp(player.x, -w, w)
        player.z = THREE.MathUtils.clamp(player.z, -h, h)
        for (const { x, z, radius } of world.solids) {
            const gap = Math.hypot(player.x - x, player.z - z)
            if (gap >= radius) continue
            player.x = x + (gap ? (player.x - x) / gap : 1) * radius
            player.z = z + (gap ? (player.z - z) / gap : 0) * radius
        }
        for (const { x, z, dx, dz } of world.walls) {
            const a = dx - Math.abs(player.x - x),
                b = dz - Math.abs(player.z - z)
            if (a <= 0 || b <= 0) continue
            if (a < b) player.x = x + (player.x < x ? -dx : dx)
            else player.z = z + (player.z < z ? -dz : dz)
        }
    }
    function arrive(day: number, world: World, anchor?: Encounter) {
        const [x, z, heading, tilt] = (day === trainRoom ? carriage : rooms[day]).arrival
        stride = 0
        yaw = heading
        pitch = tilt
        player.set(x, 0, z)
        if (anchor) {
            player.x = anchor.center.x + Math.sin(anchor.yaw) * 2.31
            player.z = anchor.center.z + Math.cos(anchor.yaw) * 2.31
            confine(day, world)
        }
        player.y = floorHeight(day, player.x, player.z) + eyeHeight
        const frame = anchor ?? world.encounters[0]
        const pull = anchor || camera.aspect < 0.93 ? 1 : 0.67
        delta.subVectors(player, frame.center)
        yaw += (Math.atan2(delta.x, delta.z) - yaw) * pull
        pitch += (-Math.atan2(delta.y, Math.hypot(delta.x, delta.z)) - pitch) * pull
        orient()
    }
    function move(
        day: number,
        world: World,
        keys: ReadonlySet<string>,
        dt: number,
        reduced: boolean,
        footstep: () => void
    ) {
        const held = (a: string, b?: string) => Number(keys.has(a) || !!(b && keys.has(b)))
        const turn = held('ArrowLeft') - held('ArrowRight')
        const tilt = held('PageUp') - held('PageDown')
        if (turn || tilt) look(turn * dt * 1.94, tilt * dt * 1.43)
        const walk = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown')
        const side = held('KeyD') - held('KeyA')
        let travelled = 0
        if (walk || side) {
            const speed = held('ShiftLeft', 'ShiftRight') ? 6.56 : 3.61
            const x = player.x,
                z = player.z
            delta.set(side * Math.cos(yaw) - walk * Math.sin(yaw), 0, -walk * Math.cos(yaw) - side * Math.sin(yaw))
            player.addScaledVector(delta.normalize(), speed * dt)
            confine(day, world)
            travelled = Math.hypot(x - player.x, z - player.z)
            stride += travelled
            if (stride > 1.46) {
                stride -= 1.46
                footstep()
            }
            for (const { center, yaw: direction, target } of world.gates) {
                const dx = player.x - center.x,
                    dz = player.z - center.z
                const lateral = dx * Math.cos(direction) - dz * Math.sin(direction)
                const depth = dx * Math.sin(direction) + dz * Math.cos(direction)
                if (target.kind === 'door' && Math.abs(lateral) < 0.787 && Math.abs(depth) < 0.295) return target.day
            }
        }
        const bob = !reduced && travelled > 0 ? 0.018 * Math.sin(stride * 4.303) : 0
        player.y = eyeHeight + floorHeight(day, player.x, player.z) + bob
    }
    return { aim, arrive, move, look }
}
