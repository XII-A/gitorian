import * as THREE from 'three'
import { hash } from './seed'
import type { Landscape } from './landscape'

export function makeScreen(width: number, height: number) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')!
    const map = new THREE.CanvasTexture(canvas)
    map.magFilter = THREE.NearestFilter
    map.generateMipmaps = false
    map.minFilter = THREE.LinearFilter
    return { context, map }
}

export const mono = '"Geist Mono Variable",Consolas,monospace'
export const sans = '"Geist Variable",sans-serif'

// These canvases are painted onto objects in the world, including their dirt,
// screw heads and enamelled edges. The player can walk up to both sides.
export function sign(label: string, background = '#141723', color = '#ffdfac', tracking = 2) {
    const { context: c, map } = makeScreen(640, 148)
    c.fillStyle = background
    c.fillRect(0, 0, 640, 148)
    c.strokeStyle = color
    c.lineWidth = 3
    c.strokeRect(9, 9, 622, 130)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '500 84px ' + mono
    c.letterSpacing = `${tracking}px`
    c.fillStyle = color
    c.fillText(label, 320, 76, 558)
    for (const x of [22, 616])
        for (const y of [23, 125]) {
            c.beginPath()
            c.arc(x, y, 4, 0, Math.PI * 2)
            c.fill()
        }
    return map
}

export function clock(time: number) {
    const { context: c, map } = makeScreen(384, 384)
    c.translate(192, 192)
    for (const [fill, radius] of [
        ['#101722', 190],
        ['#938960', 180],
        ['#eee6bd', 171]
    ] as const) {
        c.fillStyle = fill
        c.beginPath()
        c.arc(0, 0, radius, 0, Math.PI * 2)
        c.fill()
    }
    c.fillStyle = '#22242c'
    for (let i = 0; i < 60; i++) {
        c.fillRect(i % 5 === 0 ? -5 : -2, 130, i % 5 === 0 ? 10 : 4, i % 5 === 0 ? 31 : 16)
        c.rotate(Math.PI / 30)
    }
    c.rotate((time * Math.PI) / 6)
    c.fillRect(-8, -101, 16, 125)
    c.rotate(time * Math.PI * (2 - 1 / 6))
    c.fillRect(-5, -139, 10, 161)
    c.fillStyle = '#ba3327'
    c.rotate(2.3)
    c.fillRect(-2, -159, 4, 183)
    return map
}

export function display(text: string, lower: string, color: string, width = 512) {
    const { context: c, map } = makeScreen(width, 208)
    c.fillStyle = '#0c0d1a'
    c.fillRect(0, 0, width, 208)
    c.fillStyle = color
    c.shadowBlur = 11
    c.shadowColor = color
    c.font = '500 87px ' + mono
    c.textAlign = 'center'
    c.fillText(text, width / 2, 93, width - 52)
    c.font = '500 46px ' + mono
    c.fillText(lower, width / 2, 179, width - 42)
    c.shadowBlur = 0
    c.fillStyle = 'rgba(3,1,22,.28)'
    for (let i = 0; i < 208; i += 5) c.fillRect(0, i, width, 2)
    for (let i = 0; i < width; i += 7) c.fillRect(i, 0, 1, 208)
    return map
}

export function eye(set: Landscape, seed: number, cinema = false) {
    const lens = new THREE.Mesh(
        set.unit,
        set.own(
            new THREE.ShaderMaterial({
                uniforms: {
                    clock: { value: 0 },
                    seed: { value: seed },
                    playing: { value: false },
                    picture: { value: null },
                    cinema: { value: cinema },
                    tint: {
                        value:
                            set.day === 1
                                ? new THREE.Vector3(0.83, 1, 0.79)
                                : set.day === 5
                                  ? new THREE.Vector3(1, 0.83, 0.65)
                                  : new THREE.Vector3(1, 0.32, 0.18)
                    }
                },
                vertexShader: `
        varying vec2 uv0;
        void main(){
            uv0=uv;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
                fragmentShader: `
        varying vec2 uv0;
        uniform float clock;
        uniform bool cinema;
        uniform bool playing;
        uniform sampler2D picture;
        uniform float seed;
        uniform vec3 tint;
        float rand(vec2 p) { return fract(sin(dot(p,vec2(172.31,71.89)))*4761.2); }
        void main(){
            vec2 p=(uv0-.5)*vec2(1.34,.87);
            float t=clock+seed;
            float grain=rand(floor(uv0*vec2(466.,295.))+floor(clock*14.));
            float blink=smoothstep(.0,.13,abs(sin(t*.59+1.31)));
            float lid=blink*(.24-.79*p.x*p.x);
            vec2 offset=p-vec2(.097*sin(floor(t*.56)+.36),.037*sin(t*.41));
            float r=length(offset);
            float ang=atan(offset.y,offset.x);
            float iris=.46+.29*rand(vec2(floor(ang*69.),floor(3.*r)));
            float veins=sin(ang*38.+sin(r*84.)*.74);
            float pupil=smoothstep(.059,.071,r);
            float ball=mix(iris*pupil,.98-.18*r-.086*veins,smoothstep(.157,.168,r));
            ball+=.97*(1.-smoothstep(.019,.031,length(offset+vec2(.039,-.062))));
            float sclera=1.-smoothstep(lid,lid+.009,abs(p.y));
            float luminance=mix(.024,ball,sclera)+.48*exp(-abs(lid-abs(p.y))*76.);
            luminance+=.13*(grain-.48)+.1*sin(uv0.y*480.+clock*.97);
            if(cinema){
                float reel=floor(mod(clock/3.2,4.));
                if (reel==1. || reel==3.) {
                    float u=p.x*2.2+clock*.1;
                    vec2 q=vec2(fract(u)-.5,p.y+.01*sin(clock*3.2));
                    float head=length((q-vec2(.0,.058))*vec2(1.,1.4));
                    float shape=min(head-.19,length(vec2(q.x*.87,max(.0,q.y+.25)))-.19);
                    luminance=.74*smoothstep(-.004,.002,shape)+.11*grain;
                    luminance+=.94*(1.-smoothstep(.021,.033,length(vec2(abs(q.x)-.067,q.y-.063))));
                }
                luminance+=.26*(1.-smoothstep(.0,.002,abs(fract(p.x+sin(floor(clock*8.)))-.5)));
                luminance*=1.-.59*dot(p,p);
                if(abs(p.y)>.371) luminance*=.08;
            }
            if (playing) {
                vec2 sampleAt=uv0;
                float roll=fract(t*.134);
                if (!cinema) sampleAt.x+=.015*exp(-abs(roll-uv0.y)*212.);
                else sampleAt.y+=.003*sin(floor(clock*12.)*12.);
                vec3 card=texture2D(picture,sampleAt).rgb;
                card*=.96+.115*grain+.042*sin(uv0.y*677.-t);
                if(cinema)card+=.11*(1.-smoothstep(.0,.003,abs(fract(p.x+sin(floor(t*2.)))-.5)));
                else card+=.11*exp(-abs(roll-uv0.y)*73.);
                gl_FragColor=vec4(card,1.);
            }else gl_FragColor=vec4(vec3(.028,.021,.041)+luminance*tint,1.);
        }`
            })
        )
    )
    set.updates.push((t) => {
        lens.material.uniforms.clock.value = t
    })
    return lens
}

// A tiny cutout pattern on the ticket slot, pendant, phone and letter.
// Colour is tied to the project, the pattern to this particular record.
export function seal(id: string, ink: string) {
    const { context: c, map } = makeScreen(96, 96)
    const bits = hash(id)
    c.fillStyle = ink
    c.translate(48, 48)
    c.rotate(Math.PI / 4)
    c.fillRect(-31, -31, 62, 62)
    c.fillStyle = '#1e1622'
    for (let i = 0; i < 5; i++)
        for (let j = 0; j < 3; j++) {
            if ((bits >> (i * 3 + j)) & 1) for (const side of [-1, 1]) c.fillRect(side * j * 10 - 4, i * 10 - 24, 8, 8)
        }
    return map
}
