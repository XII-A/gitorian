// All passes work in the same hand-picked display palette, including the
// vertex colors from Blender. Only the last pass quantizes the picture.
export const atmosphere = `
uniform float time;
uniform float room;
uniform vec3 zenith;
uniform vec3 middle;
uniform vec3 horizon;
uniform vec3 moon;
uniform sampler2D noiseMap;
float noise(vec2 p) { return texture2D(noiseMap, p / 256.).r; }
float clouds(vec2 p) {
    return noise(p)*.55 + noise(p*2.17)*.26 + noise(p*4.37)*.13 + noise(p*8.97)*.06;
}
`

export const skyVertex = `
varying vec3 ray;
void main(){
    ray = position;
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
    gl_Position = clip.xyww;
}
`

export const skyFragment =
    atmosphere +
    `
varying vec3 ray;
uniform float seed;
uniform float rings;
void main(){
    vec3 dir = normalize(ray);
    float h = max(0., dir.y);
    bool chart=cameraPosition.y>50.;
    // The orchard has almost no depth cues. The sun is a hole punched in the mist.
    if (room==3. && !chart) {
        vec2 projected = dir.xy+dir.z*vec2(-.19,.265);
        float r=length(projected);
        float white=clouds(dir.xy*6.+vec2(time*.041,dir.z));
        vec3 fog=mix(horizon,moon,.62*white+.17*h);
        if (dir.z<0.) {
            fog=mix(fog,vec3(.76,.06,.073),1.-smoothstep(.158,.16,r));
            fog-=.15*(1.-smoothstep(.0,.0019,abs(r-.184)));
        }
        gl_FragColor=vec4(fog,1.);
        return;
    }
    if (room==4. && !chart) {
        float a=atan(dir.x,-dir.z);
        float roll=clouds(dir.xz*5.+dir.y*2.+time*.033);
        vec3 c=mix(horizon,zenith,smoothstep(.01,.72,abs(dir.y)+roll*.24));
        c*=.77+.29*roll+.19*sin(144.*dir.y+roll*11.+time*.64);
        vec2 uv=dir.xy+dir.z*vec2(.02,.34);
        if (dir.z<0.) {
            float r=length(uv);
            float flare=noise(vec2(atan(uv.y,uv.x)*68.,time*.07));
            c+=vec3(1.,.41,.24)*exp(-abs(r-.205)*43.)*(.49+flare);
            c=mix(vec3(.029,.012,.061),c,smoothstep(.2,.203,r));
        }
        c+=.048*vec3(1.,.28,.2)*sin(a*11.+time*.21);
        gl_FragColor=vec4(c,1.);
        return;
    }
    if (room==2. && !chart) {
        float caustic=clouds(dir.xz*22.+dir.y*2.+time*.16);
        float light=distance(dir,normalize(vec3(-.35,.65,-1.)));
        float ray=clouds(vec2(atan(dir.x+.42,dir.z)*53.,dir.y+time*.04));
        vec3 sea=mix(horizon,middle,smoothstep(-.01,.35,h));
        sea=mix(sea,zenith,h*.81);
        sea+=moon*(.33+caustic*.66+ray*.34)*exp(-light*2.9);
        sea+=vec3(.04,.38,.43)*pow(ray,2.)*smoothstep(.0,.17,h);
        gl_FragColor=vec4(sea,1.);
        return;
    }
    vec3 sky = mix(horizon, middle, smoothstep(.0, .32, h));
    sky = mix(sky, zenith, smoothstep(.15, .78, h));
    // Fold a slow aurora across the ceiling, above the lower cloud layer.
    if (h>.54) {
        vec2 p=dir.xz/h;
        vec2 field=p*vec2(1.8,3.6)+seed;
        float dust=clouds(field+time*.017);
        float wave=p.y+.17*sin(p.x*3.6+time*.15)+.39*p.x-.26;
        float curtain=abs(wave+(dust-.5)*.32);
        float fibers=noise(vec2(p.x*121.+dust*20.,time*.25));
        vec3 gas=mix(vec3(.18,.13,.37),vec3(.16,.53,.55),smoothstep(-.53,.43,p.x));
        float band=exp(-curtain*7.)*(.41+.18*fibers+.47*dust);
        float edge=exp(-curtain*57.)*smoothstep(.28,.85,dust);
        sky+=smoothstep(.54,.82,h)*(gas*(band+.36*dust*dust)+vec3(.36,.67,.74)*edge*.5);
    }
    vec2 stars = dir.xz / (.78 + dir.y) * 107.;
    vec2 cell = floor(stars);
    float spark = noise(cell + .5);
    vec2 star = abs(fract(stars) - .5);
    float size = spark > .991 ? .19 : .10;
    float glow = (1. - smoothstep(.0, size, length(star))) * step(.951, spark);
    if (spark > .998) glow += exp(-min(star.x,star.y)*47.-length(star)*4.);
    sky += glow * (.79 + .21*sin(time*1.3+cell.x)) * smoothstep(.1,.42,h);

    vec3 sun = normalize(room==0. ? vec3(.39,.245,-1.) : vec3(.25,.333,-1.));
    float d = distance(dir, sun);
    float radius=room==0. ? .159 : .124;
    float disc = 1. - smoothstep(radius,radius+.002, d);
    sky += moon * (.3*exp(-d*5.) + .16*exp(-abs(d-radius)*23.));
    float crater = clouds(dir.xy*32.);
    vec3 face = mix(moon, vec3(1.), .35) - .09 * smoothstep(.46,.61,crater);
    if (room==0.) {
        face = mix(vec3(1.,.21,.14), vec3(1.,.82,.51),smoothstep(.09,.39,h));
        face *= .72+.28*smoothstep(.0,.08,abs(fract(dir.y*53.)-.5));
    }
    sky = mix(sky, face, disc);
    if (rings>0. && d<.42) {
        vec2 uv = mat2(.958,-.287,.287,.958) * (dir.xy-sun.xy);
        float r = length(uv*vec2(1.,4.7));
        float bands = smoothstep(.136,.16,r)*(1.-smoothstep(.22,.276,r));
        bands += .58*(1.-smoothstep(.001,.004,abs(r-.284)));
        if (d>.124 || uv.y<0.) sky = mix(sky,moon,bands*(.41+.22*sin(r*218.)));
    }

    vec2 uv = dir.xz / (.085 + h) * 2.45 + seed;
    float plume = clouds(uv + vec2(time*.021,0.));
    float edge = clouds(uv + vec2(time*.021, .119));
    float density = smoothstep(.476,.678,plume) * (1.-smoothstep(.26,.69,h));
    vec3 underside = mix(middle*.57, horizon, .32);
    vec3 rim = mix(horizon, moon, .42);
    sky = mix(sky, mix(underside, rim, clamp((plume-edge)*11.+.28, .0,1.)), density*.88);
    sky = mix(sky, horizon, 1. - smoothstep(.0,.093,h));

    // Layered mountain silhouettes keep the horizon unbroken as the player turns.
    for (int i=0; i<3; i++) {
        float j = float(i);
        float ridge = clouds(dir.xz * (3.+j*2.) + vec2(37.*j,seed));
        float peak = max(.005, (ridge-.27)*(.38-j*.081));
        vec3 land = mix(horizon, zenith, .22+j*.224);
        sky = mix(sky, land, 1. - smoothstep(peak,peak+.002,h));
    }
    if ((room==0. || room==7.) && dir.y<0.) {
        vec2 river = dir.xz/(.065-dir.y)*5.+vec2(seed,time*.09);
        float fog = clouds(river);
        float haze = smoothstep(.31,.71,fog);
        vec3 deep = mix(vec3(.084,.062,.178), vec3(.326,.142,.257), haze);
        deep += vec3(.35,.094,.055)*smoothstep(.61,.75,fog);
        sky = mix(sky,deep,smoothstep(.0,.19,-dir.y));
    }
    if (room==6. && dir.y<0.)
        sky=mix(horizon,zenith,smoothstep(.0,.89,-dir.y))+.18*clouds(dir.xz*7.-time*.047);
    gl_FragColor = vec4(sky,1.);
}
`

export const propVertex = `
uniform float time;
varying vec3 pigment;
varying vec3 point;
varying vec3 face;
void main(){
    vec3 p = position;
    mat4 world = modelMatrix;
    #ifdef USE_INSTANCING
        world *= instanceMatrix;
    #endif
    #ifdef SWIM
        float wave = sin(time*1.48 + p.x*1.58 + world[3].x*.098);
        p.z += wave*.142*pow(max(0.,.99-p.x),1.57);
        p.y += sin(time*1.7 + p.x) * (.054 + abs(position.z)*.139);
    #endif
    #ifdef FLY
        p.y += sin(time*1.1 + world[3].x)*abs(p.z)*.38;
    #endif
    #ifdef SWAY
        p.x += .12 * p.y*p.y * sin(time*1.09+world[3].x);
    #endif
    #ifdef PULSE
        float pulse = time*1.68+world[3].x;
        p.xz *= 1.+.11*cos(pulse+p.y);
        p.x += max(0.,-p.y)*.2*sin(pulse+p.y*3.);
        p.y *= 1.+.09*sin(pulse);
    #endif
    point = (world*vec4(p,1.)).xyz;
    face = normalize(mat3(world)*normal);
    pigment = color.rgb;
    gl_Position = projectionMatrix * viewMatrix * vec4(point,1.);
}
`

export const propFragment =
    atmosphere +
    `
varying vec3 pigment;
varying vec3 point;
varying vec3 face;
void main(){
    vec3 n = gl_FrontFacing ? face : -face;
    float dist = distance(cameraPosition, point);
    float light = dot(n,normalize(vec3(-.6,.85,.48)))*.37+.63;
    vec3 ambient = vec3(.38,.36,.49) + middle*.41;
    vec3 c = pigment * (light*ambient + .20);
    float rim = pow(1.-abs(dot(n,normalize(cameraPosition-point))),3.);
    c += rim * moon * .138;
    c += horizon * .118 * max(0.,dot(n, vec3(.3,.3,-.9)));
    c *= .66 + .34*smoothstep(0.,.54,point.y);
    float shine = smoothstep(.965,.99,pigment.r);
    #ifdef SWIM
        c += .31*pigment;
    #endif
    #ifdef PULSE
        c += pigment*(.36+.14*sin(time*1.72+point.y)) + .15*rim;
    #endif
    c = mix(c, pigment, shine);
    if(room==3.) {
        c = mix(c, pigment, .28);
        c = mix(c, horizon, smoothstep(4.,41.,dist)*.92);
    } else if(room==1.) {
        c *= vec3(.87,1.22,1.)*(.84+.21*cos(point.z*1.49));
    } else if(room==4.) {
        c += vec3(.31,.013,.01)*smoothstep(.24,.99,dot(n,vec3(.2,.49,-.85)));
    } else if(room==5.) {
        c += vec3(.072,.032,.01)*smoothstep(-1.,3.,point.y);
    }
    float grain = noise((point.xy+point.z*vec2(.6,.2))*55.);
    c *= 1.+.09*(grain-.5);
    c = mix(c, mix(horizon, middle, .34), smoothstep(8.,67.,dist)*.79);
    gl_FragColor = vec4(c,1.);
}
`

export const waterVertex = `
varying vec3 point;
void main() {
    point = (modelMatrix * vec4(position,1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(point,1.);
}
`

export const waterFragment =
    atmosphere +
    `
varying vec3 point;
uniform sampler2D reflection;
uniform vec2 resolution;
uniform vec3 steps[5];
void main(){
    vec2 p = point.xz;
    float dist = distance(point,cameraPosition);
    vec2 uv = gl_FragCoord.xy / resolution;
    vec2 waves = vec2(noise(p*vec2(2.,12.)+time*.53), noise(p*vec2(3.,15.)-time*.74))-.5;
    waves += .48*(noise(p*vec2(9.,55.)-time*1.7)-.5);
    float ring = 0.;
    for (int i=0;i<5;i++) {
        float age = time - steps[i].z;
        float r = length(p-steps[i].xy);
        float wave = r-age*1.32;
        ring += (1.-smoothstep(.0,1.62,age))*exp(-abs(wave)*7.)*sin(wave*26.);
    }
    waves.y += ring*.65;
    vec2 shift = waves*vec2(.021,.042)*clamp(7./dist,.12,1.);
    vec3 mirror = texture2D(reflection, vec2(uv.x,1.-uv.y)+shift).rgb;
    vec3 deep = mix(zenith, middle, .30+noise(p*.54+time*.068)*.18);
    vec3 c = mix(deep,mirror,.48 + .46*smoothstep(.0,12.,dist));
    c += max(0.,ring)*.29*moon;
    c += .08*waves.y + .12*smoothstep(.46,.65,waves.y)*moon;
    gl_FragColor = vec4(c,1.);
}
`

export const screenVertex = `
varying vec2 vUv;
void main(){
    vUv = uv;
    gl_Position = vec4(position.xy,0.,1.);
}
`

export const filmFragment = `
uniform sampler2D frame;
uniform float time;
uniform float fade;
uniform float reading;
uniform float room;
varying vec2 vUv;
void main(){
    vec2 v = vUv-.5;
    vec3 c = texture2D(frame, vUv).rgb;
    vec3 soft = textureLod(frame, vUv, 3.).rgb;
    c += max(soft-.57,0.)*.44;
    c = mix(c, mix(soft,c,.53)*.57,reading);
    if(room==4. && reading<.5){
        c.r=texture2D(frame,vUv+vec2(.002*v.y,.002)).r;
        c*=.95+.05*sin(gl_FragCoord.y*3.);
    }
    c = (c-.5)*1.08+.5;
    c *= 1. - .71*dot(v,v);
    vec2 pixel = gl_FragCoord.xy;
    float grain = fract(52.982 * fract(dot(pixel + floor(time*12.), vec2(.06711056,.00583715))));
    c = floor(clamp(c,0.,1.)*51.+grain)/51.;
    gl_FragColor = vec4(c*fade,1.);
}
`
