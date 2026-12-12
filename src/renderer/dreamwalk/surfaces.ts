import { atmosphere, waterVertex } from './shaders'

// Use world-space coordinates on both the walking mesh and the architecture.
// The same pool of light lands on a wall, the tiles below it and the door jamb.
const surface =
    atmosphere +
    `
varying vec3 point;
float seam(float u,float width) {
    float px=clamp(fwidth(u)*.71,.001,.11);
    return 1.-smoothstep(width-px,width+px,abs(u));
}
float grid(vec2 uv,float width) {
    vec2 pin=abs(fract(uv+.5)-.5);
    return max(seam(pin.x,width),seam(pin.y,width));
}
float grainAt(vec2 p) {
    return .4*noise(floor(p*49.)+.5)+.32*noise(p*19.)+.28*noise(p*4.5);
}
float ceilingLight(vec3 p) {
    vec2 cell=vec2(abs(p.x)-3.15, mod(p.z+2.1,4.2)-2.1);
    float fall=length(cell*vec2(.69,.95));
    return .62+.54*exp(-fall*.64)+.14*cos(p.z*1.49);
}
float alternating(vec2 grid) {
    return mod(floor(grid.x)+floor(grid.y),2.);
}
`
export const groundVertex = waterVertex

export const groundFragment =
    surface +
    `
uniform vec3 pools[8];
void main() {
    vec2 p=point.xz;
    float dist=distance(cameraPosition,point);
    float x=abs(p.x);
    float z=p.y;
    float grit=grainAt(p);
    vec3 c;
    if(room==0.) {
        // Ribbed platform edge, glazed tiles, warning stripe and two white boundaries.
        vec2 uv = p*vec2(1.28,.94);
        float grout = grid(uv,.009);
        float shade = noise(floor(uv)+.5);
        float stain = clouds(p*1.9);
        c=mix(vec3(.172,.141,.212),vec3(.43,.36,.396),shade*.46+grit*.32+stain*.21);
        c *= 1.-grout*.58;
        if(x>3.27 && x<3.79) {
            vec2 v=fract((p-vec2(.022,.0))*11.5)-.5;
            float dotshade=1.-smoothstep(.213,.323,length(v));
            c=vec3(.83,.493,.15)*(.74+.24*grit+.38*dotshade);
        }
        c=mix(c,vec3(.81,.74,.62),seam(x-3.12,.043)*(.58+.3*grit));
        c=mix(c,vec3(.84,.22,.12),seam(x-3.99,.076)*(.7+.24*grit));
        if(x>4.14) c*=.51;
        float beam=exp(-pow(abs(x-1.93),2.)*.4)*(.52+.38*cos(z*.839));
        c+=vec3(.21,.119,.051)*beam;
        c*=.76+.26*smoothstep(-.6,.1,cos(z*.838));
        c+=.42*vec3(.88,.34,.29)*smoothstep(.62,.81,stain+.13*grit)*smoothstep(.5,5.,dist);
    } else if(room==1.) {
        vec2 uv=p/.568;
        vec2 q=abs(fract(uv)-.5);
        float stain=clouds(uv*.26);
        float wax=noise(floor(uv)+.5);
        c=mix(vec3(.605,.64,.491),vec3(.33,.516,.477),alternating(uv));
        float border=step(.29,max(q.x,q.y))*seam(max(q.x,q.y)-.41,.02);
        c*=.85+.18*wax-.47*grid(uv,.012)-.12*border;
        c*=ceilingLight(point)*(.72+.4*stain);
        if(abs(z+3.24)<.169 || abs(p.x+2.32)<.134 && z> -3.24) c=mix(c,vec3(.673,.266,.124),.68);
        vec2 mirrored=vec2(abs(p.x+cameraPosition.x)-6.3,abs(mod(z+cameraPosition.z+2.1,4.2)-2.1));
        c+=vec3(.51,.69,.61)*.42*exp(-length(mirrored*vec2(.42,1.6))*1.88);
        c*=.55+.45*smoothstep(0.,1.35,min(7.89-x,11.57-abs(z)));
    } else if(room==3.) {
        float mass=clouds(p*1.16);
        float trail=abs(p.x-2.83+2.98*sin(z*.182+.7));
        float earth=smoothstep(1.89,2.33,trail+mass*.83);
        c=mix(vec3(.738,.646,.521),vec3(.247,.059,.094),earth);
        c=mix(c,vec3(.96,.159,.105),smoothstep(.526,.637,mass*grit*2.)*.7);
        c*=.74+grit*.36;
        c=mix(c,horizon,smoothstep(6.,32.,dist));
    } else if(room==4.) {
        // Bent chessboard. Some ivory squares change places when you cross the seam.
        vec2 uv=p*.59;
        float check=alternating(uv);
        float vein=smoothstep(.62,.67,clouds(p*1.43+.21*grit));
        c=mix(vec3(.063,.026,.102),vec3(.679,.481,.474),check*(.8+.2*grit));
        c=mix(c,vec3(.64,.102,.086),vein*.54);
        c*=1.-.5*grid(uv,.0085);
        c+=vec3(.378,.018,.021)*exp(-abs(p.x)*.27)*smoothstep(.0,11.,dist);
        c=mix(c,horizon*.55,smoothstep(7.,30.,dist));
    } else if(room==5.) {
        vec2 uv=p*vec2(3.7,.53);
        uv.y+=noise(vec2(floor(uv.x)+.5,3.))*8.;
        float board=noise(floor(uv)+.5);
        float wood=clouds(p*vec2(22.,1.62));
        c=mix(vec3(.267,.123,.106),vec3(.563,.327,.217),.59*board+.41*wood);
        c*=1.-.52*grid(uv,.013);
        if (x<1.72||abs(x-5.53)<.89) {
            vec2 v=vec2(p.x,z)*1.64;
            vec2 a=abs(fract(v)-.5);
            float motif=seam(a.x+a.y-.36,.071);
            c=mix(vec3(.423,.049,.115),vec3(.73,.371,.151),motif*.34);
            float edge=min(abs(x-1.52),abs(abs(x-5.53)-.74));
            c=mix(c,vec3(.872,.554,.231),seam(edge,.025)+seam(edge-.08,.012));
            c*=.72+.36*grit;
        }
        c*=.44+.66*exp(-x*.45)+.64*exp(-abs(z+6.)*.66);
    } else {
        float pits=noise(p*49.);
        c=vec3(.21,.205,.329)*(.54+grit*.61+.39*pits);
        float crack=abs(clouds(p*.72)-.544);
        c*=.68+.36*smoothstep(.001,.019,crack);
        if(x>4.52) c=vec3(.416,.368,.474)*(.85+.29*grit-.37*grid(p*vec2(1.35,.74),.011));
        float stripe=max(seam(x-4.1,.064), step(.48,fract(z*.307))*seam(x,.077));
        float crossing=step(0.,sin(p.x*7.3))*step(abs(z+4.),1.13)*step(x,4.1);
        c=mix(c,vec3(.819,.76,.772),max(stripe,crossing)*smoothstep(.19,.59,grit));
        c+=vec3(.45,.18,.07)*exp(-abs(x-4.42)*.72)*pow(.5+.5*cos((z+.82)*.7854),4.);
        c=mix(c,horizon,smoothstep(10.,38.,dist)*.7);
    }
    for(int i=0;i<8;i++){
        vec2 d=p-pools[i].xy;
        float r=length(d);
        c+=moon*exp(-r*1.27)*pools[i].z;
        c*=.45+.55*smoothstep(.27,1.24,r);
    }
    gl_FragColor=vec4(c*(.87+.23*grit),1.);
}
`

export const masonryVertex = `
varying vec3 pigment;
varying vec3 point;
varying vec3 normalWorld;
void main(){
    point=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
    normalWorld=normalize(mat3(instanceMatrix)*normal);
    pigment=instanceColor;
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
}
`
export const masonryFragment =
    surface +
    `
varying vec3 pigment;
varying vec3 normalWorld;
void main(){
    vec3 n=normalWorld;
    vec2 uv=abs(n.y)>.9?point.xz:vec2(point.x+point.z,point.y);
    float d=distance(point,cameraPosition);
    float grain=grainAt(uv);
    vec3 c=pigment*(.96+.31*dot(n,normalize(vec3(-.64,.83,.49))));
    if(room==1.) {
        c*=ceilingLight(point);
        c*=1.-.27*grid(uv*vec2(2.,2.),.008)*step(.47,pigment.g);
        c*=.74+.26*smoothstep(.0,.56,point.y);
    }
    if(room==5.) c*=.74+.34*abs(cos((point.x+point.z)*1.42));
    c*=.79+.29*grain+.14*noise(uv*4.);
    if(pigment.r>.982) c=pigment;
    c=mix(c,mix(horizon,middle,.66),smoothstep(12.,room==1.?39.:72.,d)*.79);
    gl_FragColor=vec4(c,1.);
}`
