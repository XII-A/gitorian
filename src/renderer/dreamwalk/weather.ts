import * as THREE from 'three'
import type { Landscape } from './landscape'

export function weather({ own, group, day, random, updates }: Landscape) {
    const sparks = own(new THREE.BufferGeometry())
    const positions = new Float32Array(3 * (day === 3 ? 850 : 420))
    for (let i = 0; i < positions.length; i += 3) {
        positions[i] = random() * 39 - 19.5
        positions[i + 1] = random() ** 2 * 9 + 0.21
        positions[i + 2] = random() * 39 - 19.5
    }
    sparks.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const dust = own(
        new THREE.ShaderMaterial({
            uniforms: { clock: { value: 0 } },
            defines: day === 3 ? { PETALS: 1 } : day === 2 || day === 6 ? { RAIN: 1 } : {},
            transparent: true,
            depthWrite: false,
            blending: day === 3 ? THREE.NormalBlending : THREE.AdditiveBlending,
            vertexShader: `
            uniform float clock;
            varying float alpha;
            void main(){
                vec3 p=position;
                float phase=clock*.66+p.x*7.;
                #ifdef PETALS
                    p.y=mod(p.y+clock*.47,9.);
                    p.x+=1.7*sin(phase);
                #elif defined(RAIN)
                    p.y=mod(p.y-clock*6.,9.);
                #else
                p.y+=.16*sin(phase);
                p.x+=.3*cos(phase);
                #endif
                vec4 projected=projectionMatrix*viewMatrix*vec4(p,1.);
                gl_Position=projected;
                gl_PointSize=clamp(23./projected.w,1.,5.);
                alpha=.45+.44*sin(phase+p.z*4.);
                #if defined(PETALS) || defined(RAIN)
                    gl_PointSize*=2.6;
                #endif
            }
        `,
            fragmentShader: `
            varying float alpha;
            void main(){
                vec2 p=gl_PointCoord-.5;
                #ifdef PETALS
                    gl_FragColor=vec4(.85,.135,.089,alpha*(1.-smoothstep(.2,.46,length(vec2(p.x,p.y*2.+p.x)))));
                #elif defined(RAIN)
                    gl_FragColor=vec4(.53,.88,1.,alpha*.56*(1.-smoothstep(.04,.12,abs(p.x))));
                #else
                    gl_FragColor=vec4(1.,.86,.59,alpha*(1.-smoothstep(.15,.5,length(p))));
                #endif
            }
        `
        })
    )
    group.add(new THREE.Points(sparks, dust))
    updates.push((t) => {
        dust.uniforms.clock.value = t
    })
}

export function skyline({ own, group, day, random }: Landscape) {
    const stamp = new THREE.Object3D()
    const geometry = own(new THREE.BoxGeometry(1, 1, 1))
    const material = own(
        new THREE.ShaderMaterial({
            uniforms: { submerged: { value: day === 2 } },
            vertexShader: `
                varying vec3 point;
                void main(){
                    point=(instanceMatrix*vec4(position,1.)).xyz;
                    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
                }`,
            fragmentShader: `
                uniform bool submerged;
                varying vec3 point;
                void main(){
                    vec2 uv=vec2(point.x+point.z,point.y)*vec2(1.1,.77);
                    float lamp=fract(sin(dot(floor(uv),vec2(73.,17.3)))*5178.);
                    vec2 pane=abs(fract(uv)-.5);
                    float line=step(max(pane.x,pane.y),.309)*step(.78,lamp);
                    float d=distance(cameraPosition,point);
                    vec3 c=mix(vec3(.03,.038,.124),submerged?vec3(.19,.82,.79):vec3(1.,.64,.35),line);
                    if(!submerged)c=mix(c,vec3(.15,.08,.19),smoothstep(.0,14.,-point.y));
                    gl_FragColor=vec4(mix(c,submerged?vec3(.086,.435,.56):vec3(.49,.21,.33),smoothstep(17.,65.,d)*.78),1.);
                }`
        })
    )
    const towers = own(new THREE.InstancedMesh(geometry, material, 74))
    for (let i = 0; i < 74; i++) {
        const a = i * 2.4,
            r = 24 + random() * 30
        const h = 1 + random() ** 2 * (day === 2 ? 24 : 12)
        const upsideDown = day === 2 && i % 3 !== 0
        const depth = day === 0 ? 29 : 0
        stamp.scale.set(2 + random() * 4, h + depth, 2 + random() * 4)
        stamp.position.set(Math.cos(a) * r, upsideDown ? 31 - h / 2 : (h - depth) / 2, Math.sin(a) * r)
        stamp.rotation.set(0, 0, 0)
        stamp.updateMatrix()
        towers.setMatrixAt(i, stamp.matrix)
    }
    group.add(towers)
}
