import * as THREE from 'three'
import { formatDay } from '../workspace-model'
import type { Day } from './journey'
import type { Landscape } from './landscape'
import { rooms } from './rooms'
import { sign } from './screens'
import type { Encounter } from './world'

// Glimpses of the next place without keeping a second world or camera alive.
const glimpse = `
varying vec2 v;
uniform vec3 tint;
uniform float clock;
uniform float pass;
uniform float parallax;
const vec3 ink=vec3(.032,.014,.065);

float disk(float r,float radius){ return 1.-smoothstep(radius,radius+.005,r); }
float stroke(vec2 p, vec2 a, vec2 b,float w){
    vec2 ab=b-a;
    float k=clamp(dot(p-a,ab)/dot(ab,ab),0.,1.);
    return disk(length(p-a-k*ab),w);
}
float grain(vec2 uv){ return fract(sin(dot(floor(uv),vec2(173.145,67.447)))*7611.); }

vec3 beyond(vec2 p){
    float t=clock;
    vec2 q=p-vec2(.0,.352);
    float r=length(q);
    float azimuth=atan(q.y,q.x);
    vec3 sun=vec3(1.,.844,.473);
    vec3 c;
    if(pass==0.){
        // A platform where the same carriage is always passing by.
        c=mix(vec3(.94,.28,.21),vec3(.152,.036,.153),smoothstep(-.13,.87,p.y));
        c+=sun*.31*exp(-abs(r-.244)*8.);
        c=mix(c,sun,disk(r,.239)*smoothstep(.05,.19,fract(q.y*23.)));
        if(p.y<.113){
            c=ink;
            float x=p.x*6.+t*.77;
            vec2 pane=vec2(fract(x)-.5,p.y-.019);
            if(abs(pane.x)<.394 && abs(pane.y)<.071){
                c=sun;
                if(mod(floor(x),3.)<1.5 && length(pane*vec2(.27,1.))<.045)c=ink;
            }
        }
    }else if(pass==1.){
        // The clock turns backwards. Its minute hand casts no shadow.
        c=tint*(.34+.2*sin(p.y*18.))+.1;
        c=mix(c,ink,disk(r,.301));
        c=mix(c,vec3(1.,.964,.714),disk(r,.278));
        if(r>.222&&r<.272&&abs(sin(azimuth*6.))<.14)c=ink;
        vec2 a=vec2(sin(-t*.718),cos(-t*.718));
        vec2 b=vec2(sin(1.88-t*.059),cos(1.88-t*.059));
        c=mix(c,ink,max(stroke(q,vec2(0.),.217*a,.01),stroke(q,vec2(0.),.142*b,.022)));
        c=mix(c,vec3(.92,.12,.013),disk(r,.021));
    }else if(pass==2.){
        q.y-=.034*sin(t*1.41);
        c=vec3(.03,.26,.53)+tint*(.23+.14*sin(p.x*51.+p.y*3.+t));
        vec3 light=vec3(.37,1.,1.);
        float cap=length(q*vec2(1.,1.32));
        if(q.y>.0)c=mix(c,light,disk(cap,.225)*(.62+.28*sin(azimuth*9.)));
        c+=.59*light*exp(-abs(q.y)*91.)*disk(abs(q.x),.21);
        if(q.y<.0&&q.y>-.36){
            float tail=q.x+.039*sin(q.y*17.+q.x*6.+t);
            if(abs(tail)<.18)c+=light*(1.+q.y*2.51)*exp(-abs(sin(tail*54.))*4.6);
        }
        float bubble=length(fract((p-vec2(.0,t*.038))*vec2(7.,4.))-.5);
        c+=.24*light*exp(-abs(bubble-.051)*61.);
    }else if(pass==3.){
        c=vec3(1.,.921,.814);
        c=mix(c,vec3(.86,.051,.076),disk(r,.224));
        vec2 b=vec2(abs(p.x),p.y);
        float limb=stroke(b,vec2(.304,-.26),vec2(.47,.932),.025);
        limb=max(limb,stroke(b,vec2(.38,.217),vec2(.118,.54),.012));
        limb=max(limb,stroke(b,vec2(.257,.362),vec2(.287,.702),.009));
        limb=max(limb,stroke(b,vec2(.31,.299),vec2(.066,.346),.005));
        c=mix(c,ink,limb);
        vec2 f=p*vec2(9.,15.)-vec2(sin(t*.61+p.y*2.),t*.32);
        if(grain(f)>.69&&length(fract(f)-.5)<.105)c=vec3(.92,.05,.088);
    }else if(pass==4.){
        c=ink+tint*(.17+.094*sin(t*.7+p.y*74.));
        float lid=max(0.,.147-1.11*q.x*q.x)*smoothstep(.0,.18,abs(cos(t*.8)));
        float iris=length(q-vec2(.117*sin(floor(t*.61)),.0));
        if(abs(q.y)<lid){
            c=mix(tint,sun,smoothstep(.077,.102,iris));
            c=mix(c,ink,disk(iris,.059));
        }
        c+=tint*exp(-abs(lid-abs(q.y))*65.)*disk(abs(q.x),.379);
        c*=.89+.11*sin(p.y*536.+clock*.76);
    }else if(pass==5.){
        c=sun*(.91-.39*r);
        vec2 shadow=vec2(abs(p.x)-.21,p.y-.28);
        if(length(shadow*vec2(1.,.73))<.091||(abs(shadow.x)<.087&&shadow.y<-.066)){
            c=ink+sun*disk(length(vec2(abs(shadow.x)-.036,shadow.y)),.014);
        }
        if(abs(p.x)>.348) c=vec3(.53,.05,.118)*(.69+.29*sin(p.x*92.));
        if(abs(p.x)>.418&&abs(p.x)<.467&&fract(p.y*10.-t*.69)<.59)c=sun;
    }else{
        vec2 ring=mat2(.94,-.342,.342,.94)*q;
        c=vec3(.078,.058,.234)+.63*tint*(.97-p.y);
        c=mix(c,vec3(1.,.93,.74),disk(r,.165));
        float band=length(ring*vec2(1.,4.37));
        c+=sun*disk(abs(band-.31),.047)*(.51+.38*cos(band*193.));
        vec2 block=vec2(abs(p.x)*5.-.27,p.y);
        float roof=.37*abs(fract(block.x)-.5)-.28;
        if(block.x>.39&&block.y+roof>-.21&&block.y+roof<.0)c=ink;
        if(block.x>.39&&block.y<.113) c=fract(block.x*4.)>.42 && fract(block.y*13.)>.49?sun:ink;
    }
    return c;
}

void main(){
    vec2 p=(v-.5)*vec2(1.,1.92);
    vec2 shift=vec2(parallax,0.);
    vec3 scene=beyond(p+shift);
    float depth=-p.y-.099;
    if(depth>0.){
        float runway=abs(p.x+parallax*.48)-.082-depth*.39;
        float tie=fract(1.74/(depth+.13)+clock*.42);
        vec3 ground=mix(.19*tint,ink,.34+.26*sin(p.y*52.));
        if(runway<0.)ground=.116*tint+ink+.146*tint*step(.866,tie);
        if(pass==2.){
            ground+=.37*vec3(.21,.89,.98)*sin(clock+p.y*44.+sin(p.x*6.));
        }
        if(pass==4.)ground+=tint*mod(floor(p.x/(.14+depth*.25))+floor(1.72/(depth+.16)),2.)*.39;
        ground+=.78*exp(-abs(runway)*91.)*tint;
        scene=mix(scene,ground,smoothstep(.0,.04,depth));
    }
    vec2 door=abs(p+shift*.48-vec2(.0,-.068));
    float distanceToFrame=max(door.x-.071,door.y-.148);
    if(distanceToFrame<.0)scene=tint+.44;
    scene+=.34*exp(-abs(distanceToFrame)*25.)*tint;

    // Bands of light travel out from the next stop.
    float edge=max(abs(p.x)*2.,abs(p.y)*1.04);
    float band=abs(fract(log(.005+edge)*1.65-clock*.154)-.5);
    scene=mix(scene,ink,.65*smoothstep(.684,.986,edge));
    scene+=tint*(.44*exp(-band*31.)+.71*exp(-abs(1.-edge)*36.));
    scene+=.072*(grain(v*vec2(276.,494.)+floor(clock*6.))-.5);
    gl_FragColor=vec4(scene,1.);
}
`

const destinations = [0xf85b29, 0x83ca89, 0x239edd, 0xffe4ce, 0xea1534, 0xfba84e, 0xba8dda]

// Each threshold contains a shifting view in the colours of its destination.
export function passage(set: Landscape, exit: number, destination: Day): Encounter {
    const { unit, own, height, day, group, glow, solids, stage, updates } = set
    const [x, z, yaw] = rooms[day].exits[exit]
    const y = height(x, z)
    const arch = new THREE.Group()
    arch.position.set(x, y, z)
    arch.rotation.y = yaw
    group.add(arch)
    const inside = destinations[destination.day]
    const portal = new THREE.Mesh(
        unit,
        own(
            new THREE.ShaderMaterial({
                side: THREE.DoubleSide,
                uniforms: {
                    clock: { value: 0 },
                    tint: { value: new THREE.Color().setHex(inside, THREE.LinearSRGBColorSpace) },
                    pass: { value: destination.day },
                    parallax: { value: 0 }
                },
                vertexShader: `
            varying vec2 v;
            void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
        `,
                fragmentShader: glimpse
            })
        )
    )
    portal.position.y = 1.579
    portal.scale.set(1.658, 3.26, 1)
    arch.add(portal)
    const frame = set.moving('Threshold', 0, 0, 0)
    arch.add(frame)
    const plate = new THREE.Mesh(
        unit,
        own(
            new THREE.MeshBasicMaterial({
                map: own(
                    sign(
                        formatDay(destination.date, { weekday: 'short' }) + ' ' + destination.date.slice(-2),
                        '#0c0e16',
                        '#ffe5ba'
                    )
                )
            })
        )
    )
    plate.position.set(0, 3.78, 0.231)
    plate.scale.set(1.66, 0.47, 1)
    arch.add(plate)
    if (day === 2 || day === 4) {
        // No jambs in the flooded city or the broadcast. The doorway is a suspended aperture.
        frame.visible = false
        const hoop = new THREE.Mesh(
            own(new THREE.TorusGeometry(1.28, 0.054, 7, 49)),
            own(new THREE.MeshBasicMaterial({ color: day === 2 ? 0x50ffff : 0xff6531 }))
        )
        hoop.position.y = 1.65
        hoop.scale.y = 1.37
        arch.add(hoop)
        const small = hoop.clone()
        small.scale.multiplyScalar(0.94)
        arch.add(small)
        plate.position.y = 3.813
    }
    function beam(dx: number, dy: number, w: number, h: number, d: number, tint: number, lean = 0) {
        set.block(x + dx * Math.cos(yaw), y + dy, z - dx * Math.sin(yaw), w, h, d, tint, yaw, lean)
    }
    // The same light leaks through a different structure on either side.
    if (day === 1) {
        frame.visible = false
        for (const s of [-1, 1]) {
            beam(0.93 * s, 1.611, 0.229, 3.32, 0.38, 0x689188)
            beam(1.06 * s, 1.588, 0.056, 3.34, 0.42, 0x283d42)
            beam(1.24 * s, 1.524, 0.244, 0.493, 0.31, 0x293434)
            beam(1.24 * s, 1.55, 0.101, 0.11, 0.369, 0xa2ff98)
        }
        beam(0, 3.287, 2.17, 0.24, 0.392, 0x446662)
        beam(0, 3.453, 2.17, 0.086, 0.416, 0xc1ffb1)
        plate.position.y = 3.77
        arch.scale.set(1, 0.907, 1)
    } else if (day === 3) {
        frame.visible = false
        for (const s of [-1, 1]) {
            beam(0.989 * s, 1.887, 0.318, 4.041, 0.372, 0xa51b20)
            beam(0.989 * s, 0.368, 0.402, 0.924, 0.422, 0x291521)
            beam(0.989 * s, 3.864, 0.437, 0.261, 0.526, 0x211320)
            beam(1.575 * s, 4.036, 0.89, 0.246, 0.528, 0x230f12, s * 0.193)
            const lantern = set.moving('Lantern', 1.43 * s, 2.671, 0, 0.819)
            arch.add(lantern)
            updates.push((t) => {
                lantern.rotation.z = 0.057 * Math.sin(t + s)
            })
        }
        beam(0, 3.832, 3.714, 0.372, 0.521, 0xbf261c)
        beam(0, 4.033, 2.69, 0.231, 0.57, 0x26141e)
        beam(0, 3.228, 3.26, 0.199, 0.416, 0xad1e1b)
        plate.position.set(0, 3.5, 0.29)
        plate.scale.set(1.34, 0.344, 1)
    } else if (day === 5) {
        for (const s of [-1, 1])
            for (let j = 0; j < 3; j++) {
                beam(s * (1.142 + j * 0.143), 1.815, 0.196, 3.73, 0.639, j % 2 === 0 ? 0xa12729 : 0x480f27, -s * 0.084)
            }
        beam(0, 3.743, 3.467, 0.67, 0.58, 0x8c1a2a)
        for (let j = -7; j < 8; j++) beam(j * 0.214, 4.089, 0.081, 0.1, 0.589, 0xffc264)
        plate.position.z = 0.328
    } else if (day === 6) {
        for (const s of [-1, 1]) beam(s * 0.767, 4.105, 2.07, 0.23, 0.89, 0x392941, -s * 0.529)
    }
    const lamp = glow(x + Math.sin(yaw) * 0.4, y + 1.583, z + Math.cos(yaw) * 0.4, 4.2, day === 1 || day === 2)
    updates.push((t) => {
        const camera = stage.camera.position
        const lateral = (camera.x - x) * Math.cos(yaw) - (camera.z - z) * Math.sin(yaw)
        portal.material.uniforms.parallax.value = THREE.MathUtils.clamp(lateral * 0.031, -0.082, 0.082)
        portal.material.uniforms.clock.value = t
        lamp.scale.setScalar(4.32 + 0.11 * Math.sin(t))
    })
    for (const s of [-1, 1])
        solids.push({ x: x + s * 0.996 * Math.cos(yaw), z: z - s * 0.996 * Math.sin(yaw), radius: 0.268 })
    stage.pools[6 + exit].set(x, z, 0.8)
    return {
        target: { kind: 'door', day: destination.day },
        center: new THREE.Vector3(x, y + 1.59, z),
        yaw,
        radius: 1.14
    }
}
