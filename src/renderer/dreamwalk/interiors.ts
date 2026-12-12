import * as THREE from 'three'
import { broadcast } from './printing'
import type { Inscription } from './records'
import type { Landscape } from './landscape'
import { clock, display, eye, sign } from './screens'

export function waitingRoom(set: Landscape, date: string) {
    const { place, group, block, panel, glow, figure, barrier, stage, updates } = set
    const wall = (x: number, z: number, w: number, d: number) => {
        block(x, 1.982, z, w, 3.99, d, 0xb5bc94)
        block(x, 0.73, z, w + 0.018, 1.46, d + 0.018, 0x538278)
        block(x, 1.49, z, w + 0.034, 0.092, d + 0.034, 0x2d4a45)
        block(x, 0.086, z, w + 0.035, 0.173, d + 0.035, 0x243139)
        block(x, 3.69, z, w + 0.046, 0.149, d + 0.046, 0x547171)
        barrier(x, z, w, d)
    }
    // A short corridor turns at the wall of clocks. A second aisle runs behind the observation room.
    wall(0, 11.78, 16.12, 0.2)
    wall(0, -11.69, 16.12, 0.2)
    for (const side of [-1, 1]) wall(8.08 * side, 0, 0.24, 24)
    wall(-5.67, -2.74, 4.69, 0.27)
    wall(3.79, -3.43, 8.54, 0.31)
    wall(0.7, 0.18, 0.32, 7.46)
    block(0, 3.98, 0, 16.26, 0.144, 23.83, 0x8f9c88)
    for (let j = -7; j <= 7; j++) {
        block(j * 1.36, 3.866, 0, 0.027, 0.046, 24, 0x334747)
        block(0, 3.865, j * 1.51, 16, 0.04, 0.028, 0x263a3b)
    }
    for (let i = -2; i <= 2; i++) {
        for (const s of [-1, 1]) {
            const x = s * 3.14,
                z = i * 4.2
            block(x, 3.79, z, 2.31, 0.12, 0.69, 0x40504d)
            for (const r of [-1, 1])
                block(x, 3.719, z + r * 0.163, 2.23, 0.046, 0.153, i === -1 && s > 0 ? 0x616962 : 0xffffda)
            glow(x, 3.61, z, 3.81, true)
        }
    }
    for (let i = 0; i < 6; i++) {
        const z = 6.68 - i * 1.021
        for (const x of [-7.37, 7.39]) {
            place('Chair', x, 0, z, 1.18, x > 0 ? -Math.PI * 0.5 : Math.PI * 0.5)
        }
        if (i < 4) place('Chair', -5.28 + i * 1.043, 0, -10.72, 1.23)
    }
    barrier(-7.37, 4.16, 0.92, 6.21)
    barrier(7.39, 4.16, 0.92, 6.21)
    barrier(-3.7, -10.72, 4.28, 0.97)
    block(-4.92, 2.37, -2.522, 4.44, 1.682, 0.233, 0x1c2528)
    const lens = eye(set, 0.3)
    lens.position.set(-4.92, 2.39, -2.397)
    lens.scale.set(4.25, 1.52, 1)
    group.add(lens)
    for (let i = 0; i < 11; i++) block(-4.92, 1.69 + i * 0.14, -2.35, 4.28, 0.033, 0.113, 0x354540)
    block(-4.92, 1.39, -2.316, 4.54, 0.113, 0.697, 0x22333a)
    panel(sign('Line 01  →', '#163e37', '#d8ffda'), -1.89, 3.054, -2.33, 2.05, 0.459)
    for (const x of [-2.84, -0.96]) block(x, 3.53, -2.34, 0.019, 0.81, 0.037, 0x252530)
    const clocks = Array.from({ length: 7 }, (_, i) =>
        panel(clock(6.37 + (i - 3) * 3.938), (i - 3) * 0.903, 2.557, -11.542, 0.747, 0.747)
    )
    panel(sign(date, '#0f2b26', '#e9fcdb'), 0, 1.79, -11.54, 1.71, 0.38)
    panel(sign('Exit →', '#006748', '#f4ffea'), 4.63, 2.994, -3.624, 1.899, 0.487, Math.PI)
    const board = panel(display('08', 'Please hold', '#91ffa9'), 0.492, 2.64, 1.01, 2.12, 0.94, -Math.PI / 2)
    for (let i = 0; i < 3; i++) {
        const x = 2.48 + i * 1.25
        const m = figure(x, -2.56, 0, 1.25)
        set.solids.push({ x, z: -2.56, radius: 0.5 })
        updates.push(() => {
            m.lookAt(stage.camera.position)
        })
    }
    // A silent switchboard disappearing behind the wall.
    for (let j = 0; j < 9; j++) {
        block(7.856, 1.47, -2 + j * 0.56, 0.19, 2.14, 0.528, 0x243940)
        for (let i = 0; i < 7; i++)
            block(7.735, 0.673 + i * 0.244, -2 + j * 0.56, 0.077, 0.045, 0.29, (i + j) % 4 === 1 ? 0xff7146 : 0x476560)
    }
    return (label: Inscription) => {
        set.reprint(board, display(label.time || '00', label.project, '#91ffa9'))
        if (!label.time) return
        const [hours, minutes] = label.time.split(':').map(Number)
        for (const dial of clocks) set.reprint(dial, clock(hours + minutes / 60))
    }
}

function projectionBeam({ own, group, updates }: Landscape) {
    const beam = own(new THREE.BufferGeometry())
    beam.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
            [0, 5.79, 12.52, -5.42, 1.71, -11.36, 5.42, 1.71, -11.36, 5.42, 7.41, -11.36, -5.42, 7.41, -11.36],
            3
        )
    )
    beam.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1])
    const light = own(
        new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            uniforms: { clock: { value: 0 } },
            vertexShader: `
            varying vec3 point;
            void main(){
                point=position;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }
        `,
            fragmentShader: `
            uniform float clock;
            varying vec3 point;
            void main(){
                vec3 ray=normalize(point-vec3(0.,5.79,12.52));
                float flicker=.88+.12*sin(floor(clock*16.)*13.);
                float dust=.87+.13*sin(ray.x*115.+clock*1.62+ray.y*48.);
                float strength=mix(.044,.19,pow(clamp((point.z+11.36)/23.88,0.,1.),2.));
                gl_FragColor=vec4(1.,.71,.45,strength*dust*flicker);
            }
        `
        })
    )
    group.add(new THREE.Mesh(beam, light))
    updates.push((t) => {
        light.uniforms.clock.value = t
    })
}

export function theatre(set: Landscape) {
    const { block, height, barrier, figure, place, glow, updates, group, stage, panel } = set
    block(0, 5.24, -12.89, 19.4, 10.59, 0.28, 0x180f23)
    block(0, 5.24, 12.91, 19.41, 10.59, 0.24, 0x231322)
    block(0, 10.48, 0, 19.4, 0.19, 26, 0x231122)
    for (const s of [-1, 1]) {
        block(s * 9.47, 5.24, 0, 0.32, 10.48, 26, 0x3b1922)
        for (let j = 0; j < 18; j++) {
            const z = -12.21 + 1.44 * j
            block(s * 9.24, 4.96, z, 0.18, 10.09, 0.78, 0x712532)
            if (j % 3 === 2) {
                block(s * 9.03, 4.55, z, 0.24, 0.76, 0.331, 0xffad54)
                glow(s * 8.806, 4.57, z, 4.19)
            }
        }
        for (let i = 0; i < 13; i++) {
            const x = (5.35 + i * 0.305) * s
            block(x, 5.96, -10.76 + 0.16 * Math.cos(i * 2.85), 0.39, 9.44, 0.46, i % 2 ? 0x56102c : 0x9c2336)
        }
        for (let i = 0; i < 6; i++) {
            const x = (5.759 + i * 0.196) * s
            block(x, 5.54, -10.12, 0.297, 8.72, 0.33, i % 2 ? 0x59162c : 0xba282b, 0, s * 0.132)
        }
        for (let i = 0; i < 3; i++) {
            block(s * 8.44, 6.97 + i * 0.18, 0.72, 0.32, 0.093, 22, 0xe6ad62)
        }
        for (let j = 0; j < 4; j++) {
            const z = -4.21 + j * 2.82
            for (let k = 0; k < 3; k++) {
                const x = s * (2.31 + 1.012 * k)
                place('Chair', x, height(x, z), z, 1.25, Math.PI)
                if ((k + j) % 2 === 0) {
                    const head = set.moving('Mask', x, height(x, z) + 1.55, z + 0.04, 0.74)
                    place('Passenger', x, height(x, z) + 0.064, z, 1.06, Math.PI)
                    head.rotation.y = Math.PI
                    // One audience member looks around only once the player passes.
                    updates.push(() => {
                        if (stage.camera.position.z < z - 0.9) head.lookAt(stage.camera.position)
                        else head.rotation.y = Math.PI
                    })
                }
            }
            barrier(s * 3.321, z, 2.913, 0.89)
            block(s * 1.811, height(1, z) + 0.16, z, 0.182, 0.161, 0.56, 0xffbc6c)
            glow(s * 1.821, height(1, z) + 0.23, z, 1.36)
        }
        for (let j = 0; j < 3; j++) place('Chair', s * 7.36, height(7.36, j), j * 1.71 - 1, 1.26, Math.PI)
        barrier(s * 7.36, 0.74, 1.11, 4.48)
    }
    for (let i = -11; i <= 11; i++) {
        const x = i * 0.77
        block(x, 8.279 + Math.abs(Math.sin(i * 0.47)) * 0.496, -10.147, 0.8, 1.39, 0.66, i % 2 ? 0x6e1329 : 0x911b30)
        block(x, 7.61 + Math.abs(Math.sin(i * 0.47)) * 0.496, -9.762, 0.8, 0.068, 0.081, 0xc98851)
    }
    block(0, 0.48, -9.993, 11.64, 0.961, 4.41, 0x512938)
    barrier(0, -9.993, 11.64, 4.41)
    for (let j = -5; j <= 5; j++) {
        block(j * 1.047, 1.08, -7.982, 0.256, 0.147, 0.204, 0xffbe65)
        glow(j * 1.047, 1.21, -7.89, 1.34)
    }
    block(0, 4.57, -11.64, 11.49, 6.17, 0.31, 0x1a101c)
    const frame = eye(set, 3, true)
    group.add(frame)
    frame.position.set(0, 4.55, -11.437)
    frame.scale.set(11.08, 6, 1)
    projectionBeam(set)
    block(0, 5.838, 12.626, 3.1, 1.384, 0.198, 0x150e21)
    block(0, 5.838, 12.507, 0.238, 0.225, 0.154, 0xffe6bf)
    glow(0, 5.806, 12.33, 5.19)
    panel(sign('Way out', '#871729', '#fff2aa'), 7.46, 2.907, -10.38, 1.873, 0.417)
    figure(7.47, -9.66, 0.03)
    return broadcast(set, [frame])
}
