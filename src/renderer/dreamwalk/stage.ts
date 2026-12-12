import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import modelUrl from './keepsakes.glb?url'
import * as shaders from './shaders'
import * as surfaces from './surfaces'
import { rooms, floorHeight } from './rooms'
import { randomSource } from './seed'

const effects = new Map([
    ['Carp', 'SWIM'],
    ['Crane', 'FLY'],
    ['Reeds', 'SWAY'],
    ['Medusa', 'PULSE']
])

const palette = [
    // Zenith, mid-sky, horizon, moon
    ['100b22', '5f2549', 'ff693d', 'ffc877'],
    ['081821', '477976', '94b799', 'eeffcc'],
    ['02102a', '023766', '228088', '65f9ff'],
    ['b9ab9c', 'd6cbbb', 'efebdf', 'fffffa'],
    ['10041e', '600d21', 'ee261c', 'ff5244'],
    ['0e0915', '442132', '9c3839', 'ffbc65'],
    ['141337', '474090', 'e593ae', 'fff6c7'],
    ['050819', '322b66', '775383', 'ffb864']
]

function noiseTexture() {
    const data = new Uint8Array(256 * 256)
    const random = randomSource(1977)
    for (let i = 0; i < data.length; i++) data[i] = random() * 256
    const noise = new THREE.DataTexture(data, 256, 256, THREE.RedFormat)
    noise.wrapS = noise.wrapT = THREE.RepeatWrapping
    noise.magFilter = noise.minFilter = THREE.LinearFilter
    noise.needsUpdate = true
    return noise
}

export async function loadModels(signal: AbortSignal) {
    const response = await fetch(modelUrl, { signal })
    if (!response.ok) throw new Error('Could not read the prop library')
    const gltf = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '')
    const models = new Map<string, THREE.BufferGeometry>()
    for (const mesh of gltf.scene.children) {
        if (mesh instanceof THREE.Mesh) models.set(mesh.name, mesh.geometry)
    }
    return models
}

/** One renderer per visit. The world runs at a low, fixed pixel budget.
 * Held objects render at reading resolution in the foreground. */
export function createStage(canvas: HTMLCanvasElement, models: Awaited<ReturnType<typeof loadModels>>) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' })
    renderer.debug.onShaderError = () => {
        throw new Error('Could not draw the landscape')
    }
    const camera = new THREE.PerspectiveCamera(64, 1, 0.045, 180)
    const mirror = camera.clone()
    const lens = new THREE.PerspectiveCamera(45, 1, 0.01, 30)
    const hands = new THREE.Scene()
    const scene = new THREE.Scene()
    const reflection = new THREE.WebGLRenderTarget(1, 1)
    const frame = new THREE.WebGLRenderTarget(1, 1, {
        generateMipmaps: true,
        minFilter: THREE.LinearMipMapLinearFilter
    })
    const noise = noiseTexture()
    const time = { value: 0 }
    const common = {
        time,
        noiseMap: { value: noise },
        seed: { value: 0 },
        room: { value: 0 },
        rings: { value: 0 },
        zenith: { value: new THREE.Color() },
        middle: { value: new THREE.Color() },
        horizon: { value: new THREE.Color() },
        moon: { value: new THREE.Color() }
    }
    const pools = Array.from({ length: 8 }, () => new THREE.Vector3(100, 100, 0))
    const surface = new THREE.ShaderMaterial({
        uniforms: { ...common, pools: { value: pools } },
        vertexShader: surfaces.groundVertex,
        fragmentShader: surfaces.groundFragment
    })
    const masonry = new THREE.ShaderMaterial({
        uniforms: common,
        vertexShader: surfaces.masonryVertex,
        fragmentShader: surfaces.masonryFragment
    })
    const sky = new THREE.Mesh(
        new THREE.BoxGeometry(2, 2, 2),
        new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            uniforms: common,
            vertexShader: shaders.skyVertex,
            fragmentShader: shaders.skyFragment
        })
    )
    sky.frustumCulled = false
    sky.renderOrder = 1
    const resolution = new THREE.Vector2()
    const steps = Array.from({ length: 5 }, () => new THREE.Vector3(0, 0, -10))
    let step = 0
    const water = new THREE.Mesh(
        new THREE.PlaneGeometry(234, 234),
        new THREE.ShaderMaterial({
            uniforms: {
                ...common,
                resolution: { value: resolution },
                steps: { value: steps },
                reflection: { value: reflection.texture }
            },
            vertexShader: shaders.waterVertex,
            fragmentShader: shaders.waterFragment
        })
    )
    water.rotation.x = -Math.PI / 2
    scene.add(water, sky)
    const film = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
            uniforms: {
                time,
                room: common.room,
                frame: { value: frame.texture },
                fade: { value: 1 },
                reading: { value: 0 }
            },
            vertexShader: shaders.screenVertex,
            fragmentShader: shaders.filmFragment,
            depthTest: false,
            depthWrite: false
        })
    )
    film.frustumCulled = false
    const materials = new Map<string, THREE.ShaderMaterial>()
    function prop(name: string) {
        const geometry = models.get(name)
        if (!geometry) throw new Error('Missing prop')
        const effect = effects.get(name) ?? ''
        let material = materials.get(effect)
        if (!material) {
            material = new THREE.ShaderMaterial({
                uniforms: common,
                vertexColors: true,
                side: THREE.DoubleSide,
                defines: effect ? { [effect]: 1 } : {},
                vertexShader: shaders.propVertex,
                fragmentShader: shaders.propFragment
            })
            materials.set(effect, material)
        }
        return { geometry, material }
    }

    function resize() {
        const { clientWidth: w, clientHeight: h } = canvas
        if (!w || !h) return
        const scale = Math.min(1, 1024 / w, 576 / h)
        resolution.set(Math.round(w * scale), Math.round(h * scale))
        const detail = Math.min(window.devicePixelRatio, 1920 / w, 1240 / h)
        renderer.setSize(Math.round(w * detail), Math.round(h * detail), false)
        frame.texture.magFilter = THREE.NearestFilter
        frame.setSize(resolution.x, resolution.y)
        reflection.setSize(Math.ceil(resolution.x * 0.56), Math.ceil(resolution.y * 0.56))
        camera.aspect = w / h
        camera.fov = THREE.MathUtils.clamp(72 / camera.aspect, 62, 83)
        camera.updateProjectionMatrix()
        mirror.projectionMatrix.copy(camera.projectionMatrix)
        lens.aspect = camera.aspect
        lens.updateProjectionMatrix()
    }

    return {
        scene,
        camera,
        hands,
        lens,
        pools,
        masonry,
        floor(day: number) {
            const [x, z] = rooms[day].bounds
            const ground = new THREE.PlaneGeometry(
                day === 3 || day === 4 ? 94 : (x + 0.22) * 2,
                day === 3 || day === 4 ? 94 : day === 6 ? 88 : (z + 0.22) * 2,
                136,
                156
            )
            ground.rotateX(-Math.PI / 2)
            const pos = ground.getAttribute('position')
            for (let i = 0; i < pos.count; i++) pos.setY(i, floorHeight(day, pos.getX(i), pos.getZ(i)))
            return new THREE.Mesh(ground, surface)
        },
        prop,
        resize,
        sky(day: number, seed: number) {
            common.seed.value = seed
            common.room.value = day
            water.visible = day === 2
            for (const light of pools) light.set(100, 100, 0)
            common.rings.value = day === 6 ? 1 : 0
            const colors = [common.zenith, common.middle, common.horizon, common.moon]
            colors.forEach((uniform, i) =>
                uniform.value.setHex(parseInt(palette[day][i], 16), THREE.LinearSRGBColorSpace)
            )
            for (const mark of steps) mark.z = -10
        },
        ripple(x: number, z: number) {
            steps[step].set(x, z, time.value)
            step = (step + 1) % steps.length
        },
        render(seconds: number, fade: number, overhead?: THREE.PerspectiveCamera, reading = 0) {
            time.value = seconds
            if (!overhead && water.visible) {
                mirror.position.copy(camera.position)
                mirror.position.y *= -1
                mirror.rotation.set(-camera.rotation.x, camera.rotation.y, 0, 'YXZ')
                water.visible = false
                renderer.setRenderTarget(reflection)
                renderer.render(scene, mirror)
                water.visible = true
            }
            renderer.setRenderTarget(frame)
            renderer.render(scene, overhead ?? camera)
            film.material.uniforms.fade.value = fade
            film.material.uniforms.reading.value = reading
            renderer.setRenderTarget(null)
            renderer.render(film, camera)
            if (reading > 0) {
                renderer.autoClear = false
                renderer.clearDepth()
                renderer.render(hands, lens)
                renderer.autoClear = true
            }
        },
        dispose() {
            for (const mesh of [sky, water, film]) {
                mesh.geometry.dispose()
                mesh.material.dispose()
            }
            for (const model of models.values()) model.dispose()
            for (const material of materials.values()) material.dispose()
            surface.dispose()
            masonry.dispose()
            frame.dispose()
            reflection.dispose()
            noise.dispose()
            renderer.dispose()
            if (!renderer.getContext().isContextLost()) renderer.forceContextLoss()
        }
    }
}

export type Stage = ReturnType<typeof createStage>
