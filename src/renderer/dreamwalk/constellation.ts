import * as THREE from 'three'
import type { Journey } from './journey'
import { hash } from './seed'

interface Star {
    day: number
    slot: number
    home: THREE.Vector3
    chart: THREE.Vector2
}

// The lights overhead double as a navigable chart of this visit.
// One point buffer and a line through it in the order of discovery.
export function constellation(scene: THREE.Scene, journey: Journey, seen: ReadonlySet<string>) {
    const records: Star[] = []
    const geometry = new THREE.BufferGeometry()
    const positions = new THREE.BufferAttribute(new Float32Array(journey.total * 3), 3)
    positions.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('position', positions)
    const material = new THREE.ShaderMaterial({
        uniforms: { clock: { value: 0 }, chosen: { value: -1 } },
        vertexShader: `
            uniform float clock;
            uniform int chosen;
            varying float intensity;
            varying float selected;
            void main(){
                vec4 p = viewMatrix * vec4(position,1.);
                gl_Position=projectionMatrix*p;
                selected=gl_VertexID==chosen ? 1. : 0.;
                intensity=.84+.16*sin(clock*2.+position.x*49.);
                gl_PointSize=mix(clamp(930./-p.z,8.,40.)*intensity,67.,selected);
            }
        `,
        fragmentShader: `
            varying float intensity;
            varying float selected;
            void main(){
                vec2 q=abs(gl_PointCoord-.5)*2.;
                float r=length(q);
                float rays=exp(-min(q.x,q.y)*32.-r*2.);
                float halo=exp(-r*4.);
                float ring=selected*.55*(1.-smoothstep(.002,.04,abs(r-.5)));
                gl_FragColor=vec4(mix(vec3(1.,.92,.61),vec3(.59,1.,1.),selected),(rays+halo)*intensity+ring);
            }
        `,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false
    })
    const line = new THREE.Line(
        geometry,
        new THREE.LineBasicMaterial({
            color: 0xffe6c6,
            transparent: true,
            opacity: 0.25,
            depthWrite: false
        })
    )
    const stars = new THREE.Points(geometry, material)
    line.frustumCulled = stars.frustumCulled = false
    scene.add(stars, line)
    geometry.setDrawRange(0, 0)
    let flight: { start: number; origin: THREE.Vector3; end: THREE.Vector3 } | undefined
    const point = new THREE.Vector3()
    const overhead = new THREE.PerspectiveCamera(60, 1, 0.1, 90)
    overhead.position.y = 70
    overhead.rotation.x = Math.PI / 2
    overhead.updateMatrixWorld()
    function add(index: number, slot: number, time: number, origin?: THREE.Vector3) {
        if (flight) positions.setXYZ(records.length - 1, flight.end.x, flight.end.y, flight.end.z)
        const day = journey.days[index]
        // Horizontal position follows journal time, height is unique to the activity.
        const x = day.day + (slot + 0.5) / day.items.length
        const y = hash(day.items[slot].id) / 4294967296
        const home = new THREE.Vector3((x - 3.5) * 9.5, 11 + y * 21, -36)
        flight = origin ? { start: time, origin, end: home } : undefined
        positions.setXYZ(records.length, home.x, home.y, home.z)
        records.push({ day: index, slot, home, chart: new THREE.Vector2() })
        positions.needsUpdate = true
        geometry.setDrawRange(0, records.length)
    }
    // Restore visit order after a graphics context loss.
    if (seen.size) {
        const saved = new Map<string, { index: number; slot: number }>()
        journey.days.forEach((day, index) =>
            day.items.forEach((item, slot) => {
                if (seen.has(item.id)) saved.set(item.id, { index, slot })
            })
        )
        for (const id of seen) {
            const entry = saved.get(id)
            if (entry) add(entry.index, entry.slot, 0)
        }
    }
    return {
        add,
        overhead,
        records,
        layout(aspect: number) {
            flight = undefined
            overhead.aspect = aspect
            overhead.updateProjectionMatrix()
            const bounds = new THREE.Box3()
            for (const star of records) bounds.expandByPoint(star.home)
            const size = bounds.getSize(new THREE.Vector3())
            const center = bounds.getCenter(new THREE.Vector3())
            const scale = Math.min(1, Math.sqrt(records.length / 7))
            const height = 36 * Math.tan(Math.PI / 6)
            for (const [i, { home, chart }] of records.entries()) {
                chart.x = ((home.x - center.x) / Math.max(1, size.x)) * 1.54 * scale
                chart.y = ((home.y - center.y) / Math.max(2, size.y)) * 0.97 * scale + 0.05
                positions.setXYZ(i, chart.x * height * aspect, overhead.position.y + 36, chart.y * height)
            }
            positions.needsUpdate = true
        },
        close() {
            material.uniforms.chosen.value = -1
            records.forEach(({ home }, i) => positions.setXYZ(i, home.x, home.y, home.z))
            positions.needsUpdate = true
        },
        pick(mouse: { x: number; y: number }, width: number, height: number) {
            let best = 24,
                found = -1
            for (const [i, { chart }] of records.entries()) {
                const distance = Math.hypot(((mouse.x - chart.x) * width) / 2, ((mouse.y - chart.y) * height) / 2)
                if (distance < best) {
                    best = distance
                    found = i
                }
            }
            return found
        },
        update(time: number, reduced: boolean, selected = -1) {
            material.uniforms.clock.value = time
            material.uniforms.chosen.value = selected
            if (!flight) return
            const u = reduced ? 1 : Math.min(1, (time - flight.start) / 2.25)
            point.lerpVectors(flight.origin, flight.end, u * u * u)
            point.y += Math.sin(u * Math.PI) * 2.6
            positions.setXYZ(records.length - 1, point.x, point.y, point.z)
            positions.needsUpdate = true
            if (u === 1) flight = undefined
        },
        dispose() {
            scene.remove(stars, line)
            geometry.dispose()
            material.dispose()
            line.material.dispose()
        }
    }
}
