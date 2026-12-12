import * as THREE from 'three'
import type { Stage } from './stage'
import { floorHeight, trainRoom } from './rooms'
import { makeScreen } from './screens'
import { hash, randomSource } from './seed'

function glowMap() {
    const { context, map } = makeScreen(128, 128)
    const light = context.createRadialGradient(64, 64, 0, 64, 64, 64)
    light.addColorStop(0, 'rgba(255,255,255,1)')
    light.addColorStop(0.13, 'rgba(255,255,255,.6)')
    light.addColorStop(0.38, 'rgba(255,255,255,.2)')
    light.addColorStop(1, 'rgba(255,255,255,0)')
    context.fillStyle = light
    context.fillRect(0, 0, 128, 128)
    map.magFilter = THREE.LinearFilter
    return map
}

export function landscape(stage: Stage, day: number, token: string) {
    const group = new THREE.Group()
    const updates: ((t: number) => void)[] = []
    const owned = new Set<{ dispose: () => void }>()
    const own = <T extends { dispose: () => void }>(value: T) => {
        owned.add(value)
        return value
    }
    const seed = hash(token)
    const random = randomSource(seed)
    const height = (x: number, z: number) => floorHeight(day, x, z)
    stage.sky(day, seed % 251)
    const solids: { x: number; z: number; radius: number }[] = []
    const walls: { x: number; z: number; dx: number; dz: number }[] = []
    const blockMatrices: [THREE.Matrix4, number][] = []
    const cables = new Map<number, THREE.Vector3[]>()
    const staticProps = new Map<string, THREE.Matrix4[]>()
    const stamp = new THREE.Object3D()
    function place(name: string, x: number, y: number, z: number, scale = 1, yaw = 0, tilt = 0) {
        const matrices = staticProps.get(name) ?? []
        stamp.position.set(x, y, z)
        stamp.rotation.set(0, yaw, tilt)
        stamp.scale.setScalar(scale)
        stamp.updateMatrix()
        matrices.push(stamp.matrix.clone())
        staticProps.set(name, matrices)
    }
    function moving(name: string, x: number, y: number, z: number, scale = 1) {
        const { geometry, material } = stage.prop(name)
        const mesh = new THREE.Mesh(geometry, material)
        mesh.position.set(x, y, z)
        mesh.scale.setScalar(scale)
        group.add(mesh)
        return mesh
    }

    const halo = own(glowMap())
    const warm = own(
        new THREE.SpriteMaterial({
            map: halo,
            color: 0xffa554,
            opacity: 0.49,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        })
    )
    const cool = own(
        new THREE.SpriteMaterial({
            map: halo,
            color: 0x9defff,
            opacity: 0.32,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        })
    )
    function glow(x: number, y: number, z: number, size: number, blue = false) {
        const sprite = new THREE.Sprite(blue ? cool : warm)
        sprite.scale.set(size, size, 1)
        sprite.position.set(x, y, z)
        group.add(sprite)
        return sprite
    }

    const unit = own(new THREE.PlaneGeometry(1, 1))
    const shade = own(
        new THREE.MeshBasicMaterial({ map: halo, color: 0x06020f, transparent: true, opacity: 0.89, depthWrite: false })
    )
    function shadow(x: number, z: number, size = 2.6) {
        const plane = new THREE.Mesh(unit, shade)
        plane.position.set(x, height(x, z) + 0.018, z)
        plane.rotation.set(-Math.PI / 2, 0, 0)
        plane.up.set(0, 1, 0)
        const n = new THREE.Vector3(
            height(x - 0.1, z) - height(x + 0.1, z),
            0.2,
            height(x, z - 0.1) - height(x, z + 0.1)
        ).normalize()
        plane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n)
        plane.scale.setScalar(size)
        group.add(plane)
    }
    function panel(map: THREE.Texture, x: number, y: number, z: number, w: number, h: number, yaw = 0) {
        const plane = new THREE.Mesh(
            unit,
            own(new THREE.MeshBasicMaterial({ map: own(map), transparent: true, alphaTest: 0.06 }))
        )
        plane.position.set(x, y, z)
        plane.scale.set(w, h, 1)
        plane.rotation.y = yaw
        group.add(plane)
        return plane
    }
    function reprint(plane: ReturnType<typeof panel>, map: THREE.Texture) {
        const previous = plane.material.map
        if (previous) {
            previous.dispose()
            owned.delete(previous)
        }
        plane.material.map = own(map)
    }
    function block(
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
        color: number,
        yaw = 0,
        slope = 0
    ) {
        stamp.position.set(x, y, z)
        stamp.rotation.set(0, yaw, slope)
        stamp.scale.set(w, h, d)
        stamp.updateMatrix()
        blockMatrices.push([stamp.matrix.clone(), color])
    }
    function barrier(x: number, z: number, w: number, d: number) {
        walls.push({ x, z, dx: w * 0.5 + 0.21, dz: d * 0.5 + 0.21 })
    }
    function wire(points: THREE.Vector3[], color = 0x171324) {
        const segments = cables.get(color) ?? []
        for (let i = 1; i < points.length; i++) segments.push(points[i - 1], points[i])
        cables.set(color, segments)
    }
    function line(from: THREE.Vector3, to: THREE.Vector3, sag = 0.78, color?: number) {
        wire(
            Array.from({ length: 17 }, (_, i) => {
                const p = from.clone().lerp(to, i / 16)
                p.y -= (sag * i * (16 - i)) / 64
                return p
            }),
            color
        )
    }
    function figure(x: number, z: number, yaw: number, size = 1, base = height(x, z)) {
        place('Usher', x, base, z, size, yaw)
        const mask = moving('Mask', x, base + 2.241 * size, z, size * 0.75)
        mask.rotation.y = yaw
        return mask
    }
    if (day !== 2 && day !== trainRoom) {
        const floor = stage.floor(day)
        own(floor.geometry)
        group.add(floor)
    }
    return {
        stage,
        day,
        height,
        random,
        group,
        solids,
        walls,
        barrier,
        block,
        wire,
        line,
        unit,
        panel,
        reprint,
        shadow,
        figure,
        own,
        glow,
        moving,
        place,
        updates,
        mount() {
            if (blockMatrices.length) {
                const blocks = own(
                    new THREE.InstancedMesh(own(new THREE.BoxGeometry()), stage.masonry, blockMatrices.length)
                )
                const tint = new THREE.Color()
                blockMatrices.forEach(([matrix, color], i) => {
                    blocks.setMatrixAt(i, matrix)
                    blocks.setColorAt(i, tint.setHex(color, THREE.LinearSRGBColorSpace))
                })
                group.add(blocks)
            }
            for (const [color, points] of cables) {
                group.add(
                    new THREE.LineSegments(
                        own(new THREE.BufferGeometry().setFromPoints(points)),
                        own(
                            new THREE.LineBasicMaterial({
                                color: new THREE.Color().setHex(color, THREE.LinearSRGBColorSpace)
                            })
                        )
                    )
                )
            }
            for (const [name, matrices] of staticProps) {
                const { geometry, material } = stage.prop(name)
                const batch = own(new THREE.InstancedMesh(geometry, material, matrices.length))
                matrices.forEach((matrix, i) => batch.setMatrixAt(i, matrix))
                group.add(batch)
            }
            stage.scene.add(group)
        },
        dispose() {
            stage.scene.remove(group)
            for (const resource of owned) resource.dispose()
        }
    }
}

export type Landscape = ReturnType<typeof landscape>
