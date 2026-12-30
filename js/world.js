// Terrain, water, scenery, light and fog of war.
(function (G) {
  const { N, T, smooth } = G.map, S = 2, HN = N * S + 1, RIM = 56; // RIM: how many cells of land there are beyond the edge of the map, for the look of it only
  const turned = (a, b, k) => !b || a !== b && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > (Math.abs(a[0]) === 1 ? 0 : k); // has the view turned since b was noted? Exactly so once it is at rest
  const FOOT = 0.3, BANK = -0.2, KNEE = -0.65; // as high as open ground gets: anything above is cliff
  const THEMES = {
    temperate: { sun: 0xffe3b8, sunI: 3.2, sky: 0x9fb4c4, gnd: 0x5a4c36, hemi: 0.8, gA: 0x3f5227, gB: 0x6b6c36, dirt: 0x68543d, sand: 0x857551, rock: 0x6d6559, top: 0x5a6332, wS: 0x566f5c, wD: 0x23403f, foam: 0.4, sway: 0.03, blades: 1, ripple: 0, worn: 0.2, haze: 0xb4b9b0, zenith: 0x4d7196 },
    desert: { sun: 0xffdcaa, sunI: 3.3, sky: 0xb9c4c8, gnd: 0x7a5638, hemi: 0.6, gA: 0xa07549, gB: 0xb58d5b, dirt: 0x80552f, sand: 0xc09c6b, rock: 0x87492c, top: 0xa27747, wS: 0x4a8a80, wD: 0x1d4346, foam: 0.35, sway: 0, blades: 0.16, ripple: 1, worn: 0.2, haze: 0xd0b896, zenith: 0x5d83a0 },
    snow: { sun: 0xffe6cc, sunI: 2.6, sky: 0xa9bccf, gnd: 0x6d7482, hemi: 0.68, gA: 0xadb9c0, gB: 0xd3d9da, dirt: 0x756c5f, sand: 0x9fa7aa, rock: 0x565c63, top: 0xc6ced1, wS: 0x7ea9b5, wD: 0x33545f, foam: 0.55, sway: 0.012, blades: 0.12, ripple: 0.7, worn: 0.2, haze: 0xb9c4cc, zenith: 0x6b89a6 },
  };

  // uniforms shared by every material in the scene
  const U = { uFog: { value: null }, uFogOn: { value: 0 }, uRide: { value: 0 }, uTop: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uTime: { value: 0 }, uNear: { value: 0 }, uGrit: { value: 0 }, uPlain: { value: 0 }, uShad: { value: null }, uSoft: { value: 0 }, uDet: { value: null }, uBmp: { value: null }, uFine: { value: null }, uSun: { value: new THREE.Vector3(-0.5, 0.68, 0.42).normalize() }, uMud: { value: new THREE.Color(0x6f5539) }, uSky: { value: new THREE.Color() }, uLamps: { value: 0 }, uLamp: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 1)) }, uLit: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } };
  const FOG = `uniform sampler2D uFog; uniform float uFogOn; float shroud(vec2 p){ float f=texture2D(uFog,p/${N}.0).r; return mix(1.0, f, uFogOn); }
    // From a tank, what you can't see is lost in haze rather than black. clearness: 0 is all haze
    #ifdef RIDE
    uniform vec3 uHaze; float clearness(vec2 p){ float d=distance(cameraPosition.xz,p); return smoothstep(0.02,0.4,shroud(p))*exp(-d*d/1300.0); }
    uniform vec3 uTop; vec3 heaven(vec3 d){ return mix(uHaze,uTop,smoothstep(0.0,0.55,d.y)); } // the plain sky in a direction, for what mirrors it
    vec3 veil(vec3 c, vec2 p){ vec3 mist=uHaze*mix(vec3(0.66,0.73,0.76),vec3(0.95,0.97,0.98),smoothstep(12.0,85.0,distance(cameraPosition.xz,p))); return mix(mist,c*mix(0.74,1.0,smoothstep(0.5,0.95,shroud(p))),clearness(p)); } // what is hidden is a shape in the mist, paler the further off it is
    #else
    vec3 veil(vec3 c, vec2 p){ return c*shroud(p); }
    #endif
    vec3 grade(vec3 c){ float l=dot(c,vec3(0.3,0.59,0.11)); c=mix(vec3(l),c,0.86); return c*mix(vec3(0.9,0.94,1.0),vec3(1.05,1.0,0.93),smoothstep(0.02,0.5,l)); }`;

  // The haze is built into the shaders only while someone is in a tank (RIDE), so the ordinary view pays nothing for it.
  const hazy = m => { m.onBeforeRender = function () { const on = U.uRide.value > 0; if (on === !!(this.defines && this.defines.RIDE)) return; this.defines = Object.assign({}, this.defines); if (on) this.defines.RIDE = 1; else delete this.defines.RIDE; this.needsUpdate = true; }; return m; };
  const grain = () => { if (!U.uDet.value) { U.uDet.value = detail(); U.uBmp.value = slopes(U.uDet.value); U.uFine.value = fine(U.uDet.value); } }; // the surface pictures every material reads, made once
  function detail() { // tileable noise: grass, gravel, rock strata, blotches
    const n = 256, d = new Uint8Array(n * n * 4), r = G.map.rng(3);
    const oct = p => { const g = new Float32Array(p * p); for (let i = 0; i < g.length; i++) g[i] = r(); return (x, y) => { const X = x / n * p, Y = y / n * p, i = X | 0, j = Y | 0; let u = X - i, v = Y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = g[j % p * p + i % p], b = g[j % p * p + (i + 1) % p], c = g[(j + 1) % p * p + i % p], e = g[(j + 1) % p * p + (i + 1) % p]; return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v; }; };
    const o4 = oct(4), o8 = oct(8), o16 = oct(16), o32 = oct(32), o64 = oct(64), o128 = oct(128), q8 = oct(8), q16 = oct(16), q32 = oct(32), q64 = oct(64);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4, f = o128(x, y), m = o32(x, y);
      d[i] = 255 * (f * 0.42 + o64(x, y) * 0.3 + m * 0.18 + o16(x, y) * 0.1);
      const pe = q64(x, y); d[i + 1] = 255 * Math.min(1, (pe > 0.72 ? 0.35 : 0) + q32(x, y) * 0.35 + f * 0.25 + q16(x, y) * 0.2);
      d[i + 2] = 255 * (o16(x, (y * 4) % n) * 0.35 + o32(x, (y * 2) % n) * 0.35 + q64(x, y) * 0.3);
      d[i + 3] = 255 * (o4(x, y) * 0.45 + o8(x, y) * 0.3 + q8(x, y) * 0.1 + o32(x, y) * 0.15);
    }
    const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }

  // Slopes of the noise, worked out once: xy = gravel, zw = fine grain. One read instead of two per bump.
  function slopes(t) {
    const n = t.image.width, s = t.image.data, d = new Uint8Array(n * n * 4), q = (x, y, k) => s[((y & n - 1) * n + (x & n - 1)) * 4 + k];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 2; k++) { const i = (y * n + x) * 4 + k * 2, c = k ? 0 : 1; d[i] = 128 + (q(x + 1, y, c) - q(x - 1, y, c)) / 2; d[i + 1] = 128 + (q(x, y + 1, c) - q(x, y - 1, c)) / 2; }
    const b = new THREE.DataTexture(d, n, n); b.wrapS = b.wrapT = THREE.RepeatWrapping; b.magFilter = THREE.LinearFilter; b.minFilter = THREE.LinearMipmapLinearFilter; b.generateMipmaps = true; b.needsUpdate = true; return b;
  }

  function fine(t) { // the smallest grain, already lit from the side the sun is on; 0.5 changes nothing
    const n = t.image.width, s = t.image.data, d = new Uint8Array(n * n), q = (x, y) => s[((y & n - 1) * n + (x & n - 1)) * 4], u = U.uSun.value;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d[y * n + x] = Math.min(255, Math.max(0, 128 + (q(x, y) - 128) * 0.42 - ((q(x + 1, y) - q(x - 1, y)) * u.x + (q(x, y + 1) - q(x, y - 1)) * u.z) * 0.6));
    const f = new THREE.DataTexture(d, n, n, THREE.RedFormat); f.wrapS = f.wrapT = THREE.RepeatWrapping; f.magFilter = THREE.LinearFilter; f.minFilter = THREE.LinearMipmapLinearFilter; f.generateMipmaps = true; f.unpackAlignment = 1; f.needsUpdate = true; return f;
  }

  // Shadow edges are blended from four points of the shadow map. The graphics chip does that itself in one read when it is given the depth picture, where three.js uses seventeen.
  THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('float getShadow(', 'uniform highp sampler2DShadow uShad; uniform float uSoft;\n\tfloat getShadow(').replace('#if defined( SHADOWMAP_TYPE_PCF )', `#if defined( SHADOWMAP_TYPE_PCF )
      shadow=texture(uShad,shadowCoord.xyz);
      if(uSoft>0.0) shadow=shadow*0.4+0.3*(texture(uShad,shadowCoord.xyz+vec3(uSoft,uSoft*0.5,0.0))+texture(uShad,shadowCoord.xyz-vec3(uSoft,uSoft*0.5,0.0))); // a softer edge, left out from far away and when frames are slow
    #elif defined( SHADOWMAP_TYPE_PCF_OLD )`);

  // Ground and bridges leave a mark in the stencil where they show. Tyre tracks and rings (fx.js) are drawn after them and only there.
  const SHOWS = { stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp };

  // Damage as one number for iFx.y: kind (0 vehicle, 1 building, 2 wreck), how bad (0 to 1), and an id so that no two look alike
  G.scar = (kind, d, id) => d > 0.01 ? kind + 4 * (Math.floor(Math.abs(id || 0)) % 16) + Math.min(0.98, d) : 0;
  // The one material used by every unit, building and prop.
  function solid(o = {}) {
    const m = new THREE.MeshPhongMaterial(Object.assign({ vertexColors: true, specular: 0x242422, shininess: 18 }, o.mat));
    hazy(m).onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 aMask; varying vec3 vMask; varying vec3 vWp, vLp, vLn, vLit; varying vec3 vTeam; varying vec4 vFx; uniform float uTime; uniform int uLamps; uniform vec4 uLamp[4]; uniform vec3 uLit[4];
        #ifdef USE_INSTANCING
        attribute vec3 iTeam; attribute vec2 iFx;
        #endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
        vMask=aMask; vLp=position; vLn=normal; vTeam=vec3(1.0); vFx=vec4(0.0); vec4 wp=vec4(transformed,1.0);
        #ifdef USE_INSTANCING
        vTeam=iTeam; vFx.xy=iFx; if(vFx.y<0.0){ if(aMask.x<-0.5){ float tone=fract(-vFx.y*0.618); vColor.rgb*=mix(vec3(1.1),vec3(0.36,0.27,0.23),tone*tone); } vFx.y=0.0; }
        if(vFx.y>0.01){ float e=floor(vFx.y); vFx=vec4(vFx.x,vFx.y-e,mod(e,4.0),floor(e/4.0)); vec3 p=position; // crumpled plates on vehicles, a corner that has come down on buildings
          if(vFx.z>0.5&&vFx.z<1.5){ float a=vFx.w*1.57+0.785, k=smoothstep(0.35,1.5,dot(p.xz,vec2(cos(a),sin(a))))*smoothstep(0.35,0.95,vFx.y); transformed.y*=1.0-0.42*k; transformed.xz*=1.0-0.06*k; }
          else transformed+=sin(p.yzx*vec3(17.0,13.0,15.0)+p.zxy*9.0+vFx.w)*(vFx.z>1.5?0.028:0.016*vFx.y);
          wp=vec4(transformed,1.0); }
        wp=instanceMatrix*wp;
        ${o.sway ? `float sw=sin(uTime*1.3+wp.x*0.7+wp.z*0.5)*${o.sway.toFixed(3)}*position.y; transformed.x+=sw; transformed.z+=sw*0.6;` : ''}
        #endif
        ${o.vary ? 'vec2 kin=fract(instanceMatrix[3].xz*vec2(7.13,5.31)+instanceMatrix[3].zx*vec2(3.7,9.17)); vColor.rgb*=(0.8+0.4*kin.x)*vec3(0.88+0.28*kin.y,1.0,1.06-0.2*kin.y);' : '' /* no two trees quite alike */}
        vWp=(modelMatrix*wp).xyz; vLit=vec3(0.0);
        if(uLamps>0){ vec3 wn=normal; // light from explosions and big guns, worked out at the corners only. uLamp: where, and how far it reaches
          #ifdef USE_INSTANCING
          wn=normalize(mat3(instanceMatrix)*normal);
          #endif
          for(int i=0;i<4;i++){ if(i>=uLamps) break; vec3 to=uLamp[i].xyz-vWp; float r=length(to), k=max(0.0,1.0-r/uLamp[i].w); vLit+=uLit[i]*k*k*max(0.0,0.25+0.75*dot(wn,to/(r+0.01))); } }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vMask; varying vec3 vWp, vLp, vLn, vLit; varying vec3 vTeam; varying vec4 vFx; uniform sampler2D uDet; uniform vec3 uSky; uniform vec3 uMud; uniform float uGrit, uPlain; ${FOG}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 paint=mix(vec3(dot(vTeam,vec3(0.3,0.59,0.11))),vTeam,0.84)*0.92; diffuseColor.rgb=mix(diffuseColor.rgb, diffuseColor.rgb*paint, max(vMask.x,0.0)); float cloth=step(-0.5,vMask.x); // skin is marked -1 and stays clean
        float ga=texture2D(uDet, vec2(vLp.x+vLp.y*0.7, vLp.z-vLp.y*0.6)*0.45).a, gr=ga*0.5+0.25; vec4 ch=vec4(0.5); if(uPlain<0.5) gr=ga*0.5+texture2D(uDet, vec2(vLp.x-vLp.y, vLp.z+vLp.y)*0.9).r*0.5;
        diffuseColor.rgb*=mix(1.0,mix(0.7,1.2,gr),cloth)*mix(0.62,1.0,smoothstep(-0.15,0.4,vWp.y));
        float wall=1.0-smoothstep(0.35,0.75,abs(vLn.y));
        vec2 pc=vLp.xz/0.37+0.5, pd=abs(fract(pc)-0.5), pw=fwidth(pc)*0.8+0.02; // plate seams on painted roofs
        float seam=max(smoothstep(pw.x+0.015,0.015,pd.x),smoothstep(pw.y+0.015,0.015,pd.y));
        diffuseColor.rgb*=1.0-seam*0.24*max(vMask.x,0.0)*step(0.6,vLn.y)*(1.0-smoothstep(0.1,0.5,pw.x));
        if(uPlain<0.5){ // the finest wear, left out when it would be too small to see
        // wear: rain streaks down walls, paint chipped to primer, mud thrown up from the ground
        float al=vLp.x*vLn.z-vLp.z*vLn.x;
        vec4 dt=texture2D(uDet, vec2(al*0.8+vLp.x*0.15, vLp.y*0.12+al*0.06)); ch=texture2D(uDet, vLp.xz*1.35+vLp.y*vec2(0.9,-0.7));
        diffuseColor.rgb*=1.0-wall*smoothstep(0.3,0.8,dt.b)*0.34*(1.0-vMask.y)*cloth;
        diffuseColor.rgb*=1.0-(1.0-wall)*max(vMask.x,0.0)*(smoothstep(0.3,0.65,ch.g)*0.2+smoothstep(0.45,0.75,ga)*0.14); // soot and rain on painted roofs
        float weave=step(vMask.y,-0.001), chip=smoothstep(0.6,0.68,ch.r*0.62+gr*0.45)*(1.0-vMask.y)*cloth*(1.0-weave); diffuseColor.rgb=mix(diffuseColor.rgb, mix(vec3(0.1,0.085,0.07),vec3(0.2,0.19,0.18),ch.b), chip*mix(0.22,0.75,max(vMask.x,0.0)));
        } else diffuseColor.rgb*=(1.0-wall*0.1*(1.0-vMask.y))*(1.0-0.07*max(vMask.x,0.0)*(1.0-wall)); // on average the same
        ${o.bare ? '' : `if(vLn.y>0.9&&vLp.y<0.17&&vMask.x<0.05&&vMask.y<0.01){ // a concrete yard: slabs, each a little different, with dark joints, stained where things stand and leak
          vec2 sb=vLp.xz/0.56, sj=abs(fract(sb)-0.5); float jw=0.02+fwidth(sb.x)*0.7; diffuseColor.rgb*=(0.86+0.24*fract(sin(dot(floor(sb),vec2(12.9,78.2)))*437.5))*(1.0-0.5*smoothstep(jw,jw*0.3,0.5-max(sj.x,sj.y))*(1.0-smoothstep(0.15,0.4,jw)))*(1.0-0.45*smoothstep(0.5,0.68,texture2D(uDet,vLp.xz*0.31+0.2).a)); }`}
        diffuseColor.rgb=mix(diffuseColor.rgb, uMud*(0.45+0.6*ch.g), smoothstep(0.34,0.0,vMask.z+(gr-0.5)*0.4)*0.5*(1.0-vMask.y)*step(0.0,vLn.y+0.5));
        float ember=0.0; if(vFx.y>0.01){ // battle damage, see G.scar: vFx.y how bad, vFx.z what it is (0 vehicle, 1 building, 2 wreck), vFx.w makes each one different
          float d=vFx.y, bld=step(0.5,vFx.z)*step(vFx.z,1.5), wk=step(1.5,vFx.z); vec3 fa=abs(vLn); vec2 q=(fa.y>max(fa.x,fa.z)?vLp.xz:fa.x>fa.z?vLp.zy:vLp.xy)+vFx.w*vec2(3.7,1.9);
          vec2 g=q/mix(0.24,0.62,bld), id=floor(g); vec3 h=fract(sin(vec3(dot(id,vec2(12.9,78.2)),dot(id,vec2(39.3,11.1)),dot(id,vec2(73.1,52.2)))+vFx.w)*43758.5); // where shells struck: at most one in each square
          float R=mix(0.055,0.1,bld)+0.08*h.x*h.x, r=length(g-id-0.32-0.36*h.xy)+(ga-0.5)*0.16, on=step(h.z,d*mix(0.5,0.7,bld)), hole=on*smoothstep(R,R*0.75,r), rim=on*smoothstep(R*1.5,R*1.15,r)*(1.0-hole)*smoothstep(0.35,0.6,ch.r+0.15*h.y), soot=on*smoothstep(0.34,0.08,r);
          vec3 c=diffuseColor.rgb; float grey=dot(c,vec3(0.3,0.59,0.11));
          if(bld>0.5){ // plaster comes away from the bricks in walls, roofs show broken boards, the yard keeps its paving, and cracks run through what is left
            float lost=smoothstep(0.0,0.06,0.16+d*0.36-ga*0.8-ch.b*0.1), crack=smoothstep(0.022,0.008,abs(ga-0.47))*smoothstep(0.12,0.4,d);
            vec2 bk=vec2(q.x*7.0+floor(q.y*14.0)*0.5,q.y*14.0), jt=abs(fract(bk)-0.5); float flat_=smoothstep(0.5,0.8,fa.y); vec3 brick=mix(vec3(0.24,0.12,0.08),vec3(0.3,0.26,0.22),step(0.5,h.x)*0.6+ch.g*0.4)*(1.0-0.45*max(step(0.44,jt.x),step(0.4,jt.y)));
            brick=mix(brick,mix(vec3(0.07,0.06,0.05),vec3(0.2,0.17,0.14),smoothstep(0.35,0.65,ch.g)),flat_); c=mix(c,brick*(0.75+0.5*ch.r),lost*(1.0-vMask.y)*mix(1.0,0.85*smoothstep(0.1,0.3,vLp.y),flat_)); c*=1.0-crack*0.6; c=mix(c,vec3(0.34,0.31,0.27),rim*0.6); c*=1.0-soot*0.4-0.18*d; c=mix(c,vec3(0.02,0.018,0.016),hole);
          } else { // paint scraped down to primer and bare steel, holes with a bright torn edge
            float scr=smoothstep(0.62,0.7,ga*0.6+ch.g*0.3+d*0.2)*step(-0.5,vMask.x); c=mix(c,mix(vec3(0.17,0.12,0.09),vec3(0.3,0.29,0.27),smoothstep(0.4,0.6,ch.r)),scr*0.8);
            c=mix(c,vec3(grey)*vec3(1.05,1.0,0.92),0.2*d); c*=1.0-soot*0.5; c=mix(c,vec3(0.3,0.285,0.26),rim*0.8*(1.0-wk)); c=mix(c,vec3(0.012),hole);
            if(wk>0.5){ float bare=smoothstep(0.0,0.25,d*1.15-ga*0.75-ch.b*0.2); // a wreck: ash and rust where it burnt, its own paint, dulled, where it did not
              vec3 rust=mix(vec3(0.1,0.095,0.09),vec3(0.21,0.105,0.05),smoothstep(0.35,0.65,ch.g)); rust=mix(rust,vec3(0.24,0.23,0.22),smoothstep(0.6,0.75,ga)*0.6); c=mix(c*0.7,rust*(0.7+0.6*gr),bare); c=mix(c,vec3(0.01),hole); }
          }
          diffuseColor.rgb=c; ember=on*smoothstep(R*1.15,R*0.9,r)*smoothstep(R*0.6,R*0.9,r)*smoothstep(0.45,0.6,d)*(1.0-wk)*0.3; }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${o.thin ? 'normal=normalize(vNormal);' : '' /* leaves are lit from above on both sides */}
        if(uGrit>0.0){ // dents and grain, only worked out when the camera is close
          vec3 an=abs(vLn); vec2 q=an.y>max(an.x,an.z)?vLp.xz:an.x>an.z?vLp.zy:vLp.xy; vec4 m1=texture2D(uDet,q*3.6);
          float bh=m1.g*0.0021*uGrit*(1.0-vMask.y)*step(-0.5,vMask.x); vec3 sx=dFdx(vViewPosition), sy=dFdy(vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float de=dot(sx,r1);
          vec3 bn=abs(de)*normal+sign(de)*clamp(dFdx(bh),-0.004,0.004)*r1+sign(de)*clamp(dFdy(bh),-0.004,0.004)*r2; if(dot(bn,normal)>0.75*length(bn)&&abs(de)>1e-9) normal=normalize(bn); // left alone at the very edge of a shape, where the slope makes no sense
          diffuseColor.rgb*=1.0+(m1.r-0.5)*0.4*uGrit*(1.0-vMask.y)*step(-0.5,vMask.x);
          #ifdef RIDE
          if(vMask.y<-0.001){ vec2 th=q*420.0, fw=fwidth(th); diffuseColor.rgb*=1.0+0.22*sin(th.x)*sin(th.y)*(1.0-smoothstep(0.8,2.5,max(fw.x,fw.y))); diffuseColor.rgb*=0.8+0.45*texture2D(uDet,q*1.7).a; } // threads, and cloth worn unevenly
          #endif
        }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${o.vary ? '' : 'float rim=1.0-max(dot(normal,normalize(vViewPosition)),0.0); totalEmissiveRadiance+=uSky*rim*rim*rim*(0.04+0.3*diffuseColor.rgb)*max(0.0,0.35+0.65*vLn.y);' /* edges that turn away from the eye catch the sky */}
        totalEmissiveRadiance+=diffuseColor.rgb*vLit+diffuseColor.rgb*vMask.y*1.5*(1.0-vFx.y)+vec3(1.0,0.75,0.5)*vFx.x+vec3(0.9,0.22,0.03)*ember*0.7;`)
        .replace('#include <opaque_fragment>', `outgoingLight=veil(grade(outgoingLight),vWp.xz);
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'solid' + (o.sway || 0) + (o.vary ? 'v' : '') + (o.bare ? 'b' : '') + (o.thin ? 't' : '');
    return m;
  }

  class World {
    constructor(scene, sim, quality, renderer) {
      this.scene = scene; this.gl = renderer; this.map = sim.map; this.sim = sim; this.root = new THREE.Group(); scene.add(this.root);
      const th = this.th = THEMES[sim.map.theme]; U.uMud.value.set(th.dirt); U.uSky.value.set(th.sky); this.worn = new THREE.Color(th.dirt).multiplyScalar(th.worn); this.props = []; this.px = 1e9;
      grain();
      this.fog = new Float32Array(N * N); this.fogTex = new THREE.DataTexture(new Uint8Array(N * N), N, N, THREE.RedFormat);
      this.fogTex.magFilter = this.fogTex.minFilter = THREE.LinearFilter; this.fogTex.unpackAlignment = 1; this.fogTex.needsUpdate = true; U.uFog.value = this.fogTex;
      this.heights(); this.ground(th, renderer); this.water(th); this.scenery(th); this.oreMesh(th); this.light(th, quality);
    }

    heights() {
      const h = this.h = new Float32Array(HN * HN), m = this.map, rough = G.map.valueNoise(m.seed + 77), H = new Float32Array(HN * HN); for (let y = 0; y < HN; y++) for (let x = 0; x < HN; x++) H[y * HN + x] = m.height(x / S, y / S);
      for (let y = 0; y < HN; y++) for (let x = 0; x < HN; x++) {
        const wx = x / S, wy = y / S; let v = H[y * HN + x];
        if (v > FOOT) { // rock: as high as the lowest ground half a cell away, so that a cliff begins behind the line where vehicles must stop, and none of them stands half inside it
          const o = v, X = Math.min(HN - 1, x + 1), Y = Math.min(HN - 1, y + 1), P = Math.max(0, x - 1), Q = Math.max(0, y - 1); v = Math.min(v, H[y * HN + X], H[y * HN + P], H[Y * HN + x], H[Q * HN + x]); for (const q of [H[Y * HN + X], H[Y * HN + P], H[Q * HN + X], H[Q * HN + P]]) v = Math.min(v, o + (q - o) * 0.71);
          const [n, d] = this.inCliff(wx, wy), k = smooth(5, 13, n); if (k < 1) v = v * k + Math.min(d < 0.5 ? o : Math.max(o, 1.2), FOOT + d * 4) * (1 - k); // that would leave nothing of a small outcrop, so those are only cut off at the edge of their cells
          v = Math.max(v, Math.min(o, FOOT));
        }
        for (const b of m.bridges) {
          const [al, ac] = this.onBridge(b, wx, wy), e = Math.abs(al) - b.len / 2;
          if (Math.abs(ac) < b.w / 2 + 2 && e > -2.2 && e < 4) { const k = smooth(b.w / 2 + 2, b.w / 2 + 0.3, Math.abs(ac)) * (e < 0 ? smooth(-2.2, -0.8, e) : smooth(4, 0.8, e)); v = v * (1 - k) + (e < 0 ? -0.06 : 0.02) * k; }
        }
        if (v < BANK) { // The banks stay up a little further out, then drop: cells whose middle is dry can be driven on to their very corners, and nobody there should look as if they stood in the water, which lies at -0.34
          v = v > KNEE ? BANK + (v - BANK) * 0.2 : Math.max(-1.15, BANK + (KNEE - BANK) * 0.2 + (v - KNEE) * 2);
          if (v < BANK - 0.09) v = Math.max(v, BANK - 0.09 - this.offLand(wx, wy) * 1.7); // the odd corner that still sticks out
        }
        if (v > 0.35) { const k = smooth(0.35, 0.9, v), t = (v + rough(wx * 0.35, wy * 0.35) * 0.5) / 0.5, f = Math.floor(t), e = (f + smooth(0.25, 0.85, t - f)) * 0.5; v += ((e - v) * 0.7 + (rough(wx * 0.8 + 7, wy * 0.8) - 0.6) * 0.35) * k; } // cliffs climb in ledges
        h[y * HN + x] = v;
      }
    }
    // How far a point is from the nearest cell of dry ground, up to one cell
    offLand(x, y) {
      const t = this.map.type, cx = Math.floor(x), cy = Math.floor(y); let d = 1;
      for (let j = Math.max(0, cy - 1); j <= Math.min(N - 1, cy + 1); j++) for (let i = Math.max(0, cx - 1); i <= Math.min(N - 1, cx + 1); i++) if (t[j * N + i] === T.GROUND) d = Math.min(d, Math.hypot(Math.max(0, i - x, x - i - 1), Math.max(0, j - y, y - j - 1)));
      return d;
    }
    // How much cliff there is about a point (cells out of 25) and how far inside it the point lies, up to one cell
    inCliff(x, y) {
      const t = this.map.type, cx = Math.floor(x), cy = Math.floor(y); let n = 0, d = 1;
      for (let j = Math.max(0, cy - 2); j <= Math.min(N - 1, cy + 2); j++) for (let i = Math.max(0, cx - 2); i <= Math.min(N - 1, cx + 2); i++) if (t[j * N + i] === T.CLIFF) n++; else d = Math.min(d, Math.hypot(Math.max(0, i - x, x - i - 1), Math.max(0, j - y, y - j - 1)));
      return [n, d];
    }
    onBridge(b, x, y) { const dx = x - b.x, dy = y - b.y; return [G.map.along(b, dx, dy), G.map.across(b, dx, dy)]; }
    raw(x, y) {
      x = Math.min(N - 0.001, Math.max(0, x)) * S; y = Math.min(N - 0.001, Math.max(0, y)) * S;
      const i = x | 0, j = y | 0, u = x - i, v = y - j, h = this.h, k = j * HN + i;
      return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + HN] * (1 - u) + h[k + HN + 1] * u) * v;
    }
    at(x, y) { for (const b of this.sim.decks) { const [a, c] = this.onBridge(b, x, y); if (Math.abs(a) < b.len / 2 && Math.abs(c) < b.w / 2) return 0.07; } return this.raw(x, y); }

    ground(th, r) {
      const small = matchMedia('(pointer: coarse)').matches; // phones have less memory to spare
      const g = new THREE.PlaneGeometry(N, N, HN - 1, HN - 1); g.rotateX(-Math.PI / 2); g.translate(N / 2, 0, N / 2);
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, this.h[Math.round(p.getZ(i) * S) * HN + Math.round(p.getX(i) * S)]);
      g.computeVertexNormals();
      const m = this.map, K = 3, n = N * K, d = new Uint8Array(n * n * 4), wh = new Uint8Array(n * n), nz = G.map.valueNoise(m.seed + 31);
      const near = (x, y) => { let q = 0; for (const s of m.starts) q = Math.max(q, smooth(9, 3, Math.sqrt((x - s.x) ** 2 + (y - s.y) ** 2)) * 0.75); for (const s of m.derricks) q = Math.max(q, smooth(3.4, 1, Math.sqrt((x - s.x - 1) ** 2 + (y - s.y - 1) ** 2))); for (const s of m.decor) q = Math.max(q, smooth(2, 0, Math.sqrt(Math.max(0, Math.abs(x - s.x) - s.w / 2 + 0.2) ** 2 + Math.max(0, Math.abs(y - s.y) - s.h / 2 + 0.2) ** 2)) * 0.8); return q; };
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const wx = (x + 0.5) / K, wy = (y + 0.5) / K, i = (y * n + x), w = m.waterD(wx, wy), c = (wy | 0) * N + (wx | 0);
        const road = smooth(1.5, 0.7, m.roadD(wx, wy));
        d[i * 4] = 255 * Math.min(1, Math.max(road, near(wx, wy), m.ore[c] ? 0.62 : 0, nz(wx * 0.09, wy * 0.09) * 1.5 - 0.62));
        d[i * 4 + 1] = 255 * smooth(1.9, 0.3, w); d[i * 4 + 2] = 255 * road; d[i * 4 + 3] = 255 * nz(wx * 0.16 + 40, wy * 0.16);
        wh[i] = 255 * Math.min(1, Math.max(0, (this.raw(wx, wy) + 1.3) / 1.5));
      }
      const tex = (a, f) => { const t = new THREE.DataTexture(a, n, n, f); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
      const splat = { value: tex(d, THREE.RGBAFormat) }, lay = { value: tex(this.lie(n, K), THREE.RGBAFormat) }; this.wh = { value: tex(wh, THREE.RedFormat) };
      const col = k => ({ value: new THREE.Color(th[k]) });
      // The colour of the ground, bumps included, never changes during a battle. So the costly mixing is done once here, into one picture of the whole map.
      const size = Math.min(small ? 2048 : 4096, r.capabilities.maxTextureSize), rt = this.gnd = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping });
      const paint = new THREE.ShaderMaterial({
        depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: Object.assign({ uSplat: splat, uLie: lay, uRip: { value: th.ripple }, gA: col('gA'), gB: col('gB'), cD: col('dirt'), cS: col('sand'), cR: col('rock'), cT: col('top') }, U),
        vertexShader: `varying vec3 vWp, vWn; void main(){ vWp=position; vWn=normal; gl_Position=vec4(position.xz/${N}.0*2.0-1.0,0.0,1.0); }`,
        fragmentShader: `varying vec3 vWp, vWn; uniform sampler2D uDet, uBmp, uSplat, uLie; uniform float uRip; uniform vec3 gA,gB,cD,cS,cR,cT,uSun;
          void main(){
          vec2 p=vWp.xz; vec4 sp=texture2D(uSplat,(p+(texture2D(uDet,p*0.13).ag-0.5)*1.3)/${N}.0), li=texture2D(uLie,p/${N}.0);
          // li: shade, forest floor, distance from the middle of a road
          p+=(texture2D(uDet,p*0.05).ag-0.5)*2.2+(texture2D(uDet,p*0.19+0.4).ag-0.5)*0.7; // pulled about, so the noise never shows its grid
          vec4 a=texture2D(uDet,p*0.27), b=texture2D(uDet,p*0.071+0.3), c=texture2D(uDet,p*1.1);
          vec3 wn=normalize(vWn);
          vec3 grass=mix(gA,gB,smoothstep(0.28,0.72,b.a*0.55+sp.a*0.5))*(0.4+0.66*a.r+0.5*c.r); grass=mix(grass,cD*(0.5+0.5*c.g),smoothstep(0.55,0.8,b.g*0.6+a.a*0.45)*0.55);
          vec3 dirt=cD*(0.42+0.7*a.g+0.5*c.g); dirt=mix(dirt,vec3(dot(dirt,vec3(0.36)))*1.25,smoothstep(0.62,0.75,c.g)*0.6); dirt*=1.0-0.4*smoothstep(0.5,0.75,b.g*0.7+a.r*0.3);
          vec3 floor_=mix(cD*0.5,gA*0.62,smoothstep(0.3,0.6,a.a))*(0.55+0.6*c.g+0.4*a.r); grass=mix(grass,floor_,smoothstep(0.25,0.75,li.g+(a.r-0.5)*0.4)*0.8); // needles and leaves under trees
          vec3 sand=cS*(0.78+0.25*a.g+0.15*c.r);
          float wd=smoothstep(0.38,0.62,sp.r+(a.g-0.42)*0.3+(b.r-0.5)*0.25+(c.g-0.4)*0.08);
          float rd=li.b*2.0, rut=smoothstep(0.2,0.05,abs(rd-0.46+(c.a-0.5)*0.1))*smoothstep(0.25,0.55,a.a+c.r*0.25), mid=smoothstep(0.24,0.0,rd+(c.r-0.5)*0.3); // two wheel ruts, and a strip between them that nobody drives on
          dirt*=1.0-0.42*rut; dirt=mix(dirt,grass,mid*0.45);
          vec3 col=mix(grass,dirt,wd);
          col=mix(col,sand,smoothstep(0.3,0.7,sp.g+(a.r-0.5)*0.4));
          float hi=smoothstep(0.7,1.3,vWp.y); col=mix(col,cT*(0.6+0.7*a.r),hi*0.85);
          vec2 r1=vec2((p.x+p.y)*0.16,vWp.y*0.42), r2=vec2((p.x-p.y)*0.21,vWp.y*0.9+0.4); vec4 d1=vec4(dFdx(r1),dFdy(r1)), d2=vec4(dFdx(r2),dFdy(r2));
          if(wn.y<0.96){ float rs=textureGrad(uDet,r1,d1.xy,d1.zw).b, rt=textureGrad(uDet,r2,d2.xy,d2.zw).g, y=vWp.y+(b.a-0.5)*0.5+(c.g-0.4)*0.05, bed=textureLod(uDet,vec2(b.a*0.1,y*0.13),1.0).b, up=textureLod(uDet,vec2(b.a*0.1,y*0.13+0.012),1.0).b; // beds of rock, lit along their upper edges
            col=mix(col,cR*(0.3+0.5*c.r+0.5*a.g+0.7*smoothstep(0.35,0.62,bed)*(0.6+0.4*rt))*(1.0+clamp((bed-up)*2.5,-0.3,0.35))*(0.8+0.4*rs)*1.04,smoothstep(0.91,0.8,wn.y+(a.r-0.5)*0.16+(c.r-0.5)*0.26)); }
          col*=1.0-0.38*smoothstep(-0.12,-0.3,vWp.y)*smoothstep(0.2,0.6,sp.g); col=mix(col,cS*0.35,smoothstep(-0.25,-0.8,vWp.y)); // wet at the water's edge
          vec2 bump=(texture2D(uBmp,p*0.27).xy-0.5)*mix(0.9,1.1,wd)+(texture2D(uBmp,p*1.1).zw-0.5)*0.55;
          float open=(1.0-wd)*(1.0-smoothstep(0.1,0.5,sp.g))*(1.0-hi)*smoothstep(0.35,0.65,b.r+0.1); vec2 wd2=vec2(0.8,0.6); float ph=dot(vWp.xz,wd2)*7.5+(b.a+a.a*0.35)*16.0; bump+=wd2*cos(ph)*0.34*uRip*open; // ripples left by the wind in sand and snow
          vec3 nb=normalize(wn-vec3(bump.x,0.0,bump.y)*1.6); float lit=(max(dot(nb,uSun),0.0)+0.22)/(max(dot(wn,uSun),0.0)+0.22);
          gl_FragColor=vec4(sqrt(clamp(col*(0.7+0.55*b.a)*lit*(1.0-0.62*li.r)*0.5,0.0,1.0)),1.0); }`,
      });
      const flat = new THREE.Mesh(g, paint), room = new THREE.Scene(), eye = new THREE.Camera(); flat.frustumCulled = false; room.add(flat);
      this.bake = () => { const t = r.getRenderTarget(); r.setRenderTarget(rt); r.render(room, eye); r.setRenderTarget(t); }; this.bake(); this.trash = [rt, paint, g, splat.value, lay.value, this.wh.value]; this.sp = d;
      // Drawn after everything that stands on it, so hidden ground is never painted. Steep faces have a material of their own (STEEP), so flat ground, nearly every pixel, pays nothing for their rock.
      const cover = steep => { const mat = new THREE.MeshLambertMaterial(Object.assign({}, SHOWS)); mat.defines = Object.assign({}, steep & 1 ? { STEEP: 1 } : {}, steep & 2 ? { RIM: 1 } : {}); // 0 and 1 for the map, 2 and 3 for the land past its edge
      hazy(mat).onBeforeCompile = s => {
        Object.assign(s.uniforms, U, { uGnd: { value: rt.texture }, cR: col('rock'), cT: col('top') });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;\n#ifdef STEEP\nvarying vec3 vWn;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=transformed;\n#ifdef STEEP\nvWn=normal;\n#endif');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          #ifdef STEEP
          varying vec3 vWn;
          #endif
          varying vec3 vWp; uniform sampler2D uGnd, uFine, uBmp, uDet; uniform vec3 uSun; uniform float uGrit; ${FOG}
          #ifdef RIM
          uniform vec3 cR, cT;
          #endif`)
          .replace('#include <color_fragment>', `vec3 gc=texture2D(uGnd,vWp.xz/${N}.0).rgb; diffuseColor.rgb=gc*gc*2.0*(0.5+texture2D(uFine,vWp.xz*1.1).r); // the second read adds grain finer than the picture holds
          if(uGrit>0.0){ vec2 b1=texture2D(uBmp,vWp.xz*0.83).xy-0.5, b2=texture2D(uBmp,vWp.zx*2.9).zw-0.5; // clods and grit up close
            diffuseColor.rgb*=mix(1.0,clamp(1.0-(dot(b1,uSun.xz)*2.5+dot(b2,uSun.zx)*1.8),0.45,1.6),uGrit); }
          #ifdef RIM
          { // the land past the edge borrows the picture of the map turned over, so it needs its own high ground and rock, and it sinks into the dark further out
            vec4 b=texture2D(uDet,vWp.xz*0.071+0.3); diffuseColor.rgb=mix(diffuseColor.rgb,cT*(0.52+0.5*b.r)*(0.75+0.5*b.a),smoothstep(0.9,1.6,vWp.y+(b.g-0.5)*0.6)*0.7);
            #ifdef STEEP
            vec4 a=texture2D(uDet,vWp.xz*0.27); float y=vWp.y+(b.a-0.5)*0.5, bed=textureLod(uDet,vec2(b.a*0.1,y*0.13),1.0).b, up=textureLod(uDet,vec2(b.a*0.1,y*0.13+0.012),1.0).b;
            diffuseColor.rgb=mix(diffuseColor.rgb,cR*(0.36+0.5*a.g+0.75*smoothstep(0.35,0.62,bed))*(1.0+clamp((bed-up)*2.5,-0.3,0.35)),smoothstep(0.9,0.78,vWn.y+(a.r-0.5)*0.14));
            #endif
            #ifndef RIDE
            float od=length(max(abs(vWp.xz-${N / 2}.0)-${N / 2}.0,0.0)); diffuseColor.rgb*=1.0-0.3*smoothstep(1.5,6.0,od)-0.7*smoothstep(5.0,${RIM - 12}.0,od);
            #endif
          }
          #endif
          #ifdef STEEP
          { float st0=smoothstep(0.86,0.6,vWn.y); // the picture is painted from above, which smears it down a cliff, so steep faces get their own rock
            vec3 w=abs(vWn); vec2 q=vec2(w.x>w.z?vWp.z:vWp.x,vWp.y*1.25), k=fwidth(vWp.xz)+0.001; float gd=max(k.x,k.y); float lg=log2(gd*float(textureSize(uBmp,0).x)), ld=log2(gd*float(textureSize(uDet,0).x));
            vec2 f1=textureLod(uBmp,q*0.34,lg-1.56).xy-0.5, f2=textureLod(uBmp,q*1.15+0.3,lg+0.2).xy-0.5; float ck=textureLod(uDet,vec2(q.x*0.3,q.y*0.07+floor(q.y*1.7)*0.29),ld-1.74).a;
            diffuseColor.rgb*=mix(1.0,clamp(1.05+f1.y*2.6+f2.y*1.5+(f1.x+f2.x)*1.1,0.4,1.75)*(0.62+0.38*smoothstep(0.0,0.06,abs(ck-0.5))),st0); }
          #endif
          #ifdef RIDE
          { float by=distance(cameraPosition,vWp), nr=1.0-smoothstep(3.0,11.0,by); if(nr>0.0){ // at your feet: crumbs of earth, small stones that catch the light, and damp hollows
            vec4 e1=texture2D(uDet,vWp.xz*2.3), e2=texture2D(uDet,vWp.zx*6.1+0.3); vec2 s1=texture2D(uBmp,vWp.xz*2.3).xy-0.5, s2=texture2D(uBmp,vWp.zx*6.1+0.3).xy-0.5; float stone=smoothstep(0.62,0.72,e2.g+0.25*(e1.a-0.5));
            vec3 near=diffuseColor.rgb*(0.55+0.55*e1.r+0.4*e2.r)*clamp(1.0-dot(s1,uSun.xz)*2.4-dot(s2.yx,uSun.xz)*(1.6+3.0*stone),0.35,1.8); near=mix(near,vec3(dot(near,vec3(0.4)))*1.35,stone*0.55); diffuseColor.rgb=mix(diffuseColor.rgb,near*(0.8+0.4*e1.a),nr); } }
          { vec3 fn=normalize(cross(dFdx(vWp),dFdy(vWp))); float st=smoothstep(0.75,0.45,abs(fn.y)); // the ground is painted from above, which smears it down a cliff. From a tank the rock face gets its own grain
            vec4 k1=texture2D(uDet,vec2(vWp.x+vWp.z,vWp.y*1.6)*0.42), k2=texture2D(uDet,vec2(vWp.x-vWp.z,vWp.y*2.2)*1.3); diffuseColor.rgb*=mix(1.0,(0.45+0.75*k1.g+0.6*k2.r)*(0.75+0.5*smoothstep(0.35,0.6,texture2D(uDet,vec2((vWp.x+vWp.z)*0.02,vWp.y*0.4)).b)),st); }
          #endif`)
          .replace('#include <opaque_fragment>', 'outgoingLight=veil(grade(outgoingLight),vWp.xz);\n#include <opaque_fragment>');
      };
      return mat; }, mats = [cover(0), cover(1)], nm = g.attributes.normal;
      const C = 8, Q = (HN - 1) / C, ix = g.index.array; // 64 squares, so only the ones in view are drawn
      for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
        const q = new ix.constructor(Q * Q * 6), b = new THREE.Box3(), v = new THREE.Vector3(); for (let y = 0; y < Q; y++) { const f = ((j * Q + y) * (HN - 1) + i * Q) * 6; q.set(ix.subarray(f, f + Q * 6), y * Q * 6); }
        const part = [[], []]; for (let t = 0; t < q.length; t += 3) part[Math.min(nm.getY(q[t]), nm.getY(q[t + 1]), nm.getY(q[t + 2])) < 0.86 && Math.max(p.getY(q[t]), p.getY(q[t + 1]), p.getY(q[t + 2])) > 0.1 ? 1 : 0].push(q[t], q[t + 1], q[t + 2]);
        part.forEach((l, steep) => {
          if (!l.length) return; const k = new THREE.BufferGeometry(); b.makeEmpty(); k.setAttribute('position', p); k.setAttribute('normal', nm); k.setIndex(new THREE.BufferAttribute(new ix.constructor(l), 1)); for (const n of l) b.expandByPoint(v.fromBufferAttribute(p, n)); k.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
          const me = new THREE.Mesh(k, mats[steep]); me.receiveShadow = me.castShadow = true; me.renderOrder = 2; this.root.add(me);
        });
      }
      this.rimMats = [cover(2), cover(3)]; this.rims = []; this.face(0);
    }
    // Height of the land past the edge: the map's own ground turned over, so that it carries on without a seam, with a wall of rock raised out of it. Rivers keep a valley through the wall.
    // On the two sides nearest the camera the wall stands further back and is never high enough to hide ground that is played on. Which two depends on how the view is turned.
    fore(x, z, turn = this.turn) { return (turn < 2 ? x > N : x < 0) || (turn % 3 ? z < 0 : z > N); }
    face(turn) { // the land past the edge as it must be with the view turned this way. Made the first time it is needed
      turn = (turn % 4 + 4) % 4; if (turn === this.turn) return; this.turn = turn; this.px = 1e9; this.fresh = true; if (!this.rims[turn]) { this.root.add(this.rims[turn] = new THREE.Group()); this.edge(this.rims[turn]); } this.rims.forEach((g, i) => { g.visible = i === turn; });
    }
    beyond(x, z, near = this.fore(x, z)) {
      const e = this.en || (this.en = G.map.valueNoise(this.map.seed + 55)), dx = Math.max(-x, x - N, 0), dz = Math.max(-z, z - N, 0), d = Math.hypot(dx, dz), mx = x < 0 ? -x : x > N ? 2 * N - x : x, mz = z < 0 ? -z : z > N ? 2 * N - z : z, base = this.raw(mx, mz); if (!d) return base;
      const wet = smooth(0.7, 3.4, this.map.waterD(mx, mz)), at = (near ? 1 : 0.2) + e(x * 0.32 + 90, z * 0.32 + 90) * 1.7 + smooth(0.42, 0.75, e(x * 0.12 + 30, z * 0.12 + 30)) * 2.6, top = 1.9 + e(x * 0.11 + 9, z * 0.11 + 70) * 1.3 + Math.min(14, d) * (0.02 + e(x * 0.07 + 50, z * 0.07 + 50) * 0.16);
      let v = top * smooth(at, at + (near ? 1.7 : 1.1), d) * wet; if (near) v = Math.min(v, d * 0.95);
      if (v > 0.35) { const k = smooth(0.35, 0.9, v), t = (v + e(x * 0.35, z * 0.35) * 0.5) / 0.5, f = Math.floor(t), q = (f + smooth(0.25, 0.85, t - f)) * 0.5; v += ((q - v) * 0.6 + (e(x * 0.8 + 7, z * 0.8) - 0.6) * 0.4) * k; } // ledges, as on the map's own cliffs
      return base > 0 ? Math.max(base * smooth(9, 0, d), v) : base + v;
    }
    edge(to) {
      const line = [], out = []; for (let d = 0.5; d < 7; d += 0.5) out.push(d); for (let d = 7; d < 14; d++) out.push(d); for (let d = 14; d < RIM; d += 3) out.push(d); out.push(RIM);
      for (let i = out.length - 1; i >= 0; i--) line.push(-out[i]); const a = line.length; for (let i = 0; i < HN; i++) line.push(i / S); for (const d of out) line.push(N + d);
      const L = line.length, b = a + HN - 1, P = new Float32Array(L * L * 3), Q = new Float32Array(L * L * 3), H = new Float32Array(L * L), inside = (i, j) => i > a + 1 && i < b - 1 && j > a + 1 && j < b - 1; // lines a and b are the edges of the map
      for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) if (!inside(i, j)) H[j * L + i] = this.beyond(line[i], line[j]);
      const cl = k => Math.min(L - 1, Math.max(0, k));
      for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) {
        const k = j * L + i, o = k * 3; if (inside(i, j)) continue; P[o] = line[i]; P[o + 1] = H[k]; P[o + 2] = line[j];
        const l = cl(i - 1), r = cl(i + 1), u = cl(j - 1), w = cl(j + 1), nx = -(H[j * L + r] - H[j * L + l]) / (line[r] - line[l]), nz = -(H[w * L + i] - H[u * L + i]) / (line[w] - line[u]), q = Math.hypot(nx, 1, nz); Q[o] = nx / q; Q[o + 1] = 1 / q; Q[o + 2] = nz / q;
      }
      const p = new THREE.BufferAttribute(P, 3), n = new THREE.BufferAttribute(Q, 3), ring = 18, cuts = [0, a - ring, a]; for (let i = 1; i <= 8; i++) cuts.push(a + (HN - 1) / 8 * i); cuts.push(b + ring, L - 1); // in pieces, so only the ones in view are drawn
      for (let J = 0; J < cuts.length - 1; J++) for (let I = 0; I < cuts.length - 1; I++) {
        if (I > 1 && J > 1 && I < 10 && J < 10) continue; const part = [[], []], N1 = k => Q[k * 3 + 1];
        for (let j = cuts[J]; j < cuts[J + 1]; j++) for (let i = cuts[I]; i < cuts[I + 1]; i++) { const k = j * L + i; part[Math.min(N1(k), N1(k + 1), N1(k + L), N1(k + L + 1)) < 0.95 && Math.max(H[k], H[k + 1], H[k + L], H[k + L + 1]) > -0.3 ? 1 : 0].push(k, k + L, k + 1, k + 1, k + L, k + L + 1); }
        part.forEach((ix, steep) => {
          if (!ix.length) return; const box = new THREE.Box3(), v = new THREE.Vector3(); for (const k of ix) box.expandByPoint(v.fromBufferAttribute(p, k)); const g = new THREE.BufferGeometry(); g.setAttribute('position', p); g.setAttribute('normal', n); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1)); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
          const me = new THREE.Mesh(g, this.rimMats[steep]); me.receiveShadow = me.castShadow = true; me.renderOrder = 2; to.add(me);
        });
      }
    }

    // What the ground lies under, for the painted picture: r is soft shade at the foot of cliffs, trees and houses, g is forest floor, b is the distance to the middle of a road.
    lie(n, K) {
      const m = this.map, d = new Uint8Array(n * n * 4), sh = new Float32Array(n * n), wood = new Float32Array(n * n), R = 5, W = R * 2 + 1;
      const blur = a => { const t = new Float32Array(n * n), o = new Float32Array(n * n), c = v => Math.min(n - 1, Math.max(0, v)); for (const [s, q, A, B] of [[a, t, 1, n], [t, o, n, 1]]) for (let j = 0; j < n; j++) { let f = 0; for (let i = -R; i <= R; i++) f += s[c(i) * A + j * B]; for (let i = 0; i < n; i++) { q[i * A + j * B] = f / W; f += s[c(i + R + 1) * A + j * B] - s[c(i - R) * A + j * B]; } } return o; };
      const h = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; h[i] = Math.max(-0.1, this.raw((x + 0.5) / K, (y + 0.5) / K)); wood[i] = m.type[(y / K | 0) * N + (x / K | 0)] === T.TREE ? 1 : 0; }
      const hb = blur(h), wb = blur(blur(wood)); for (let i = 0; i < n * n; i++) sh[i] = Math.min(1, Math.max(0, (hb[i] - h[i]) * 1.5) + wb[i] * 0.5);
      for (const q of m.decor) { const w = q.w * K / 2, l = q.h * K / 2, X = q.x * K, Y = q.y * K; for (let y = Math.floor(Y - l - 3); y <= Y + l + 3; y++) for (let x = Math.floor(X - w - 3); x <= X + w + 3; x++) if (x >= 0 && y >= 0 && x < n && y < n) { const g = Math.sqrt(Math.max(0, Math.abs(x + 0.5 - X) - w + 1) ** 2 + Math.max(0, Math.abs(y + 0.5 - Y) - l + 1) ** 2); sh[y * n + x] = Math.max(sh[y * n + x], smooth(3.2, 0, g) * 0.8); } }
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; d[i * 4] = 255 * sh[i]; d[i * 4 + 1] = 255 * Math.min(1, wb[i] * 1.5); d[i * 4 + 2] = 255 * Math.min(1, m.roadD((x + 0.5) / K, (y + 0.5) / K) / 2); }
      return d;
    }

    water(th) {
      if (!this.map.type.includes(T.WATER)) return;
      const g = new THREE.PlaneGeometry(N + RIM * 2, N + RIM * 2); g.rotateX(-Math.PI / 2); g.translate(N / 2, -0.34, N / 2);
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: Object.assign({ uH: this.wh, cS: { value: new THREE.Color(th.wS) }, cD: { value: new THREE.Color(th.wD) }, uFoam: { value: th.foam } }, U),
        vertexShader: 'varying vec3 vWp; void main(){ vWp=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }',
        fragmentShader: `varying vec3 vWp; uniform sampler2D uH,uDet,uBmp; uniform vec3 cS,cD,uSun,uSky; uniform float uTime,uFoam; ${FOG}
          void main(){ vec2 p=vWp.xz; float h=texture2D(uH,p/${N}.0).r*1.5-1.3, d=max(0.0,-0.34-h);
          vec2 q=p*0.13; float t=uTime*0.02;
          vec4 w0=texture2D(uDet,q+vec2(t,t*0.6)); float a=w0.a, b=w0.g; // the slopes of the waves are ready made in uBmp: one read each
          vec2 s1=texture2D(uBmp,p*0.17+(a-0.5)*0.25+vec2(-t*1.5,t*2.2)).xy-0.5, s2=texture2D(uBmp,p*0.43-vec2(t*2.4,t*1.2)).xy-0.5;
          vec3 n=normalize(vec3(s1.x*1.5+s2.x*0.9,1.0,s1.y*1.5+s2.y*0.9));
          vec3 v=normalize(cameraPosition-vWp); vec3 hv=normalize(v+uSun);
          float sp=pow(max(dot(n,hv),0.0),55.0)*0.17*smoothstep(0.3,0.75,a), fr=pow(1.0-max(dot(n,v),0.0),3.0);
          vec3 c=mix(cS,cD,smoothstep(0.02,0.62,d))*(0.72+0.45*a)*(1.0+dot(n.xz,uSun.xz)*1.1);
          c=mix(c,uSky,fr*0.55)+sp;
          float wv=sin(d*26.0-uTime*1.4+a*7.0)*0.5+0.5, fo=smoothstep(0.17,0.02,d)*(0.45+0.55*wv)*smoothstep(0.25,0.6,b+0.25);
          c=mix(c,vec3(0.93,0.97,0.97),fo*uFoam);
          float al=smoothstep(0.0,0.05,d)*mix(0.72,0.96,smoothstep(0.0,0.4,d));
          #ifdef RIDE
          { vec3 wn=normalize(vec3(n.x*0.55,1.0,n.z*0.55)), rf=reflect(-v,wn); rf.y=abs(rf.y); float fk=0.04+0.9*pow(1.0-max(dot(wn,v),0.0),4.0); // from the bank, water is mostly sky
            c=mix(c,heaven(rf)*(1.0-0.35*(1.0-smoothstep(0.0,0.5,d))),fk*(1.0-fo*uFoam)); c+=vec3(1.0,0.85,0.6)*pow(max(dot(rf,uSun),0.0),180.0)*1.5; }
          al=mix(1.0,al,clearness(p));
          #endif
          gl_FragColor=vec4(veil(grade(c),p),al);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          }`,
      });
      const me = new THREE.Mesh(g, hazy(m)); me.renderOrder = -8; this.root.add(me);
    }

    // list of [x,y,z,scale,rot]. Only what is near the camera is sent to the graphics chip: see cull().
    inst(geo, list, mat, all) {
      if (!list.length) return null;
      const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), M = new Float32Array(list.length * 16);
      list.forEach((l, i) => { o.position.set(l[0], l[1], l[2]); o.scale.setScalar(l[3]); o.rotation.y = l[4]; o.updateMatrix(); o.matrix.toArray(M, i * 16); }); m.instanceMatrix.array.set(M);
      geo.setAttribute('iTeam', new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3).fill(1), 3)); geo.setAttribute('iFx', new THREE.InstancedBufferAttribute(new Float32Array(list.length * 2), 2));
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.root.add(m); if (!all) this.props.push({ m, list, M, lo: geo }); return m;
    }
    // Grass blades, drawn only close up and only on screen. Each takes its colour from the painted ground below, so it blends in.
    grass(x, z, b, on, ax = [1, 1]) { // ax: which way the screen lies on the map, see View.face()
      if (!on) { if (this.gr) this.gr.visible = false; return; }
      const nb = this.sim.blds.length; if (this.gr && this.gr.visible && nb === this.gb && Math.abs(x - this.gx) + Math.abs(z - this.gz) < 1 && Math.abs(b[1] - b[0] - this.gw) < 1.5 && !turned(ax, this.ga, 0.5)) return; this.ga = ax; this.gx = x; this.gz = z; this.gb = nb; this.gw = b[1] - b[0];
      const CAP = 6000, ride = U.uRide.value > 0; if (this.gr && ride !== this.gk) this.gr.visible = false; this.gk = ride; if (ride) { this.gr = this.meadow || (this.meadow = this.sward()); } else if (!(this.gr = this.lawn)) {
        const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), gnd = this.gnd;
        hazy(mat).onBeforeCompile = s => { Object.assign(s.uniforms, U, { uGnd: { value: gnd.texture } });
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aTip; varying vec3 vWp, vCol; uniform sampler2D uGnd; uniform float uTime, uNear;').replace('#include <begin_vertex>', `#include <begin_vertex>
            vec3 gp=(instanceMatrix*vec4(position.x,0.0,position.z,1.0)).xyz; vec3 gc=texture2D(uGnd,gp.xz/${N}.0).rgb; vCol=gc*gc*2.0*mix(0.55,1.5,aTip.x)*(0.8+0.45*aTip.y);
            transformed.y*=uNear;
            float sw=sin(uTime*1.7+gp.x*1.3+gp.z*0.9)*0.018*aTip.x; transformed.x+=sw; transformed.z+=sw*0.6; vWp=gp;`);
          s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp, vCol; ${FOG}`).replace('#include <color_fragment>', 'diffuseColor.rgb=vCol;').replace('#include <normal_fragment_begin>', 'float faceDirection=1.0; vec3 normal=normalize(vNormal), nonPerturbedNormal=normal;').replace('#include <opaque_fragment>', 'outgoingLight=veil(grade(outgoingLight),vWp.xz);\n#include <opaque_fragment>'); };
        this.gr = this.lawn = new THREE.InstancedMesh(G.models.blades(9), mat, CAP); this.gr.frustumCulled = false; this.gr.receiveShadow = true; this.root.add(this.gr);
      }
      const M = 1, [C, S] = ax, X = x * C - z * S, Z = x * S + z * C, u0 = X + b[0] - M, u1 = X + b[1] + M, v0 = Z + b[2] - M, v1 = Z + b[3] + M, across = [u0, u1].flatMap(u => [v0, v1].map(v => (u * C + v * S) / 2)), down = [u0, u1].flatMap(u => [v0, v1].map(v => (v * C - u * S) / 2)), a = this.gr.instanceMatrix.array, m = this.map, D = this.sp, K = 3, w = N * K, need = this.th.blades, F = 0.25; let n = 0;
      const built = new Set(); for (const e of this.sim.blds) if (Math.abs(e.x - x) + Math.abs(e.y - z) < 40) for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) built.add(Math.floor(e.y - e.h / 2 + j + 0.01) * N + Math.floor(e.x - e.w / 2 + i + 0.01));
      for (let j = Math.max(0, Math.floor(Math.min(...down) / F)), J = Math.min(N / F, Math.max(...down) / F), i0 = Math.max(0, Math.floor(Math.min(...across) / F)), I = Math.min(N / F, Math.max(...across) / F); j < J; j++) for (let i = i0; i < I && n < this.gr.instanceMatrix.count; i++) {
        const h = Math.imul(i * 7919 + j * 104729, 2654435761) >>> 0, px = (i + (h & 255) / 255) * F, pz = (j + (h >>> 8 & 255) / 255) * F, u = px * C - pz * S, v = px * S + pz * C; if (u < u0 || u > u1 || v < v0 || v > v1 || px >= N || pz >= N) continue;
        const c = (pz | 0) * N + (px | 0), q = ((pz * K | 0) * w + (px * K | 0)) * 4; if (m.type[c] !== T.GROUND && m.type[c] !== T.TREE || m.ore[c] || built.has(c)) continue;
        const k = need * (1 - D[q] / 110) * (1 - D[q + 1] / 90); if (k <= (h >>> 16 & 255) / 255) continue; // none on mud, sand or roads
        const s = 0.75 + (h >>> 24) / 255 * 0.7, r = h & 1023, cs = Math.cos(r) * s, sn = Math.sin(r) * s, f = n++ * 16; a[f] = cs; a[f + 1] = 0; a[f + 2] = -sn; a[f + 3] = 0; a[f + 4] = 0; a[f + 5] = s; a[f + 6] = 0; a[f + 7] = 0; a[f + 8] = sn; a[f + 9] = 0; a[f + 10] = cs; a[f + 11] = 0; a[f + 12] = px; a[f + 13] = this.raw(px, pz); a[f + 14] = pz; a[f + 15] = 1;
      }
      this.gr.count = n; this.gr.visible = n > 0; this.gr.instanceMatrix.needsUpdate = true;
    }
    sward() { const m = new THREE.InstancedMesh(G.leaves.clump(), G.leaves.skin({ grass: this.gnd.texture }), 9600); m.frustumCulled = false; m.receiveShadow = true; this.root.add(m); return m; } // the grass round someone at ground level
    // Swap in leafier trees while the camera is close.
    finer(on) {
      if (on === !!this.fin) return; this.fin = on; this.px = 1e9;
      for (const p of this.props) if (p.fine) { if (on && !p.hi) { p.hi = p.fine(); for (const k of ['iTeam', 'iFx']) p.hi.setAttribute(k, p.lo.attributes[k]); } p.m.geometry = on ? p.hi : p.lo; }
    }
    cull(x, z, b, ax) { // b: what the screen covers, see View.sees(). The margin holds tall things, their shadows, and the distance moved before the next update.
      const r = b[1] - b[0] + b[3] - b[2]; const nb = this.sim.blds.length; if (Math.abs(x - this.px) + Math.abs(z - this.pz) < 2 && Math.abs(r - this.pr) < 2 && !turned(ax, this.pt, 0.06) && nb === this.pb) return; this.pb = nb; /* undergrowth makes way for buildings */ this.pt = ax; this.px = x; this.pz = z; this.pr = r;
      const M = 9, [C, S] = ax, X = x * C - z * S, Z = x * S + z * C, wide = b[1] - b[0] > 42, u0 = X + b[0] - M, u1 = X + b[1] + M, v0 = Z + b[2] - M, v1 = Z + b[3] + M;
      for (const p of this.props) { if (p.extra && this.plain || p.tiny && wide) { p.m.visible = false; continue; } let n = 0; const a = p.m.instanceMatrix.array, L = p.list; for (let i = 0; i < L.length; i++) { const l = L[i], u = l[0] * C - l[2] * S, v = l[0] * S + l[2] * C; if (l[6] && !(l[6] >> this.turn & 1) || p.low && (l[5] && this.sim.occ[l[5]] || wide && i & 1)) continue; if (u > u0 && u < u1 && v > v0 && v < v1) { const f = i * 16, t = n++ * 16; for (let k = 0; k < 16; k++) a[t + k] = p.M[f + k]; } } p.m.count = n; p.m.visible = n > 0; p.m.instanceMatrix.needsUpdate = true; }
    }
    // Undergrowth: low bushes, flowers, reeds and stumps, mostly where nobody builds. Only a picture, and never as high as a soldier's belt, so that it can't be taken for something in the way. First to go when frames are slow.
    brush(mat, hard, th, r) {
      const m = this.map, M = G.models, k = m.theme, at = (x, y) => x < 0 || y < 0 || x >= N || y >= N ? -1 : m.type[(y | 0) * N + (x | 0)], by = (x, y, d, t) => at(x - d, y) === t || at(x + d, y) === t || at(x, y - d) === t || at(x, y + d) === t;
      const bush = [], bloom = [[], []], reed = [], log = [], n = G.map.valueNoise(m.seed + 47);
      for (let i = 0; i < N * N * 1.6; i++) {
        const x = r() * N, y = r() * N, q = r(), s = r(), a = r() * 6.3, c = (y | 0) * N + (x | 0), t = at(x, y); const road = m.roadD(x, y); if (m.ore[c] || road < 1.5 || m.bridges.some(b => Math.hypot(b.x - x, b.y - y) < 9 && road < 4)) continue;
        if (t === T.WATER) { const h = this.raw(x, y); if (h > -0.62 && h < -0.3 && n(x * 0.3, y * 0.3) > 0.5) reed.push([x, h - 0.02, y, 0.75 + s * 0.5, a]); continue; } // in the shallows, in beds
        if (t !== T.GROUND || m.starts.some(e => Math.hypot(x - e.x, y - e.y) < 7)) continue; const h = this.raw(x, y), wood = by(x, y, 1.3, T.TREE), edge = wood || by(x, y, 1.2, T.CLIFF);
        if (edge && q < 0.34 || !edge && q < 0.035) bush.push([x, h - 0.03, y, 0.55 + s * 0.55, a, c]);
        else if (k === 'temperate' && q > 0.72 && road > 3 && n(x * 0.16 + 9, y * 0.16) > 0.66) bloom[n(x * 0.07, y * 0.07 + 5) > 0.5 ? 1 : 0].push([x, h - 0.01, y, 0.8 + s * 0.5, a, c]);
        else if (wood && q > 0.94 && k !== 'desert') log.push([x, h - 0.02, y, 0.8 + s * 0.4, a, c]);
      }
      const thin = solid({ sway: th.sway, vary: 1, thin: 1, mat: { specular: 0x0a0a0a, shininess: 8, side: THREE.DoubleSide } }), put = (g, l, mt, sh) => { const q = this.inst(g, l, mt); if (!q) return; q.castShadow = !!sh; const p = this.props.find(e => e.m === q); p.extra = true; p.low = true; p.tiny = mt === thin; return p; };
      const scrub = put(M.bush(k), bush, mat, 1); if (scrub) scrub.real = () => G.leaves.scrub(k); put(M.log(k), log, hard, 1); put(M.reed(k), reed, thin); bloom.forEach((l, i) => put(M.bloom(i ? 0xd8c25a : 0xcfcfe0, i ? 0xc98a3a : 0x9a86c8), l, thin));
    }
    scenery(th) {
      const m = this.map, r = G.map.rng(m.seed + 5), M = G.models, tree = [[], [], []], rock = [], th_ = m.theme;
      const mat = solid({ sway: th.sway, vary: 1, mat: { specular: 0x0a0a0a, shininess: 8 } }), hard = solid({ bare: 1, mat: { specular: 0x101010, shininess: 10 } }), deck = solid({ bare: 1, mat: Object.assign({ specular: 0x101010, shininess: 10 }, SHOWS) });
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const t = m.type[y * N + x];
        if (t === T.TREE) { const n = 1 + (r() < 0.55); for (let k = 0; k < n; k++) { const px = x + 0.2 + r() * 0.6, py = y + 0.2 + r() * 0.6; const kind = th_ === 'temperate' ? (r() < 0.45 ? 0 : 1) : th_ === 'snow' ? 0 : r() < 0.5 ? 0 : 1; (kind ? tree[1 + (r() < 0.4)] : tree[0]).push([px, this.raw(px, py) - 0.04, py, (th_ === 'desert' ? 0.7 : 0.95) + r() * 0.5, r() * 6.3, y * N + x]); } }
        else if (t === T.CLIFF && r() < 0.14) { const px = x + r(), py = y + r(); rock.push([px, this.raw(px, py) - 0.12, py, 0.5 + r() * 0.8, r() * 6.3]); }
        else if (t === T.GROUND && r() < 0.012 && !m.ore[y * N + x]) { const px = x + r(), py = y + r(); rock.push([px, this.raw(px, py) - 0.06, py, 0.12 + r() * 0.22, r() * 6.3]); }
      }
      const en = G.map.valueNoise(m.seed + 91); for (let k = 0; k < 3800; k++) { // woods and boulders on the high ground past the edge, thinning out into the dark
        const side = r() * 4 | 0, d = 0.6 + r() * r() * 24, l = -d + r() * (N + 2 * d), x = side === 0 ? -d : side === 1 ? N + d : l, y = side === 2 ? -d : side === 3 ? N + d : l, q = r(), a = r(), b = r(), c = r();
        for (const near of [false, true]) { // the land there has two shapes, for when it is at the back and when it is at the front: see fore()
        let when = 0; for (let t = 0; t < 4; t++) if (this.fore(x, y, t) === near) when |= 1 << t; if (!when) continue; const h = this.beyond(x, y, near);
        if (h < 0.06) continue; const flat = Math.abs(this.beyond(x + 0.4, y, near) - h) + Math.abs(this.beyond(x, y + 0.4, near) - h) < 0.45;
        if (flat && d > (near ? 3.4 : 1.6) && en(x * 0.13, y * 0.13) > (th_ === 'desert' ? 0.72 : 0.44)) (th_ === 'snow' || q < 0.45 ? tree[0] : tree[1 + (a < 0.4)]).push([x, h - 0.04, y, (th_ === 'desert' ? 0.7 : 0.95) + b * 0.5, c * 6.3, -1, when]);
        else if (q < 0.12) rock.push([x, h - 0.1, y, 0.3 + b * b * 0.9, c * 6.3, -1, when]); }
      }
      const wood = (q, stone) => { if (q) { const p = this.props.find(e => e.m === q); p.wood = 1; p.stone = stone; return p; } }, grow = (f, list) => { const p = wood(this.inst(f(0), list, mat)); if (p) p.fine = () => f(1); return p; }, real = (p, f) => { if (p) p.real = f; }; /* real: the same thing with real leaves, for someone standing beside it (leaves.js) */ this.logs = []; this.cut = 0;
      if (th_ === 'temperate') { real(grow(k => M.pine(0, k), tree[0]), () => G.leaves.fir(0)); real(grow(k => M.leafy(0x3d5a2a, 0x52703a, k), tree[1]), () => G.leaves.broad(0x4a6a30, 0x5c7a3e)); real(grow(k => M.leafy(0x6a7033, 0x7f7a3c, k), tree[2]), () => G.leaves.broad(0x73783a, 0x88803f)); }
      else if (th_ === 'snow') real(grow(k => M.pine(1, k), tree[0]), () => G.leaves.fir(1));
      else { wood(this.inst(M.cactus(), tree[0], mat)); wood(this.inst(M.boulder(0xb06a42, 1), tree[1], hard), 1); real(grow(k => M.leafy(0x8c8a48, 0xa39a55, k), tree[2]), () => G.leaves.broad(0x8c8a48, 0xa39a55, 0x7a6248)); }
      this.inst(M.boulder(th.rock, 2), rock, hard);
      const tuft = [], bits = []; for (let k = 0; k < N * N; k++) { const x = r() * N, y = r() * N, c = (y | 0) * N + (x | 0); if (m.type[c] !== T.GROUND || m.ore[c]) continue; const road = m.roadD(x, y) < 1.7; if (k % 3 === 0) bits.push([x, this.raw(x, y) - 0.01, y, 0.05 + r() * 0.09, r() * 6.3]); else if (!road && !m.starts.some(s => Math.hypot(x - s.x, y - s.y) < 5)) tuft.push([x, this.raw(x, y) - 0.02, y, 0.6 + r() * 0.7, r() * 6.3]); }
      const tm = this.inst(M.tuft(th_), tuft, mat), bm = this.inst(M.pebble(th.rock), bits, hard); for (const q of [tm, bm]) if (q) { q.castShadow = false; this.props.find(e => e.m === q).extra = true; }
      this.brush(mat, hard, th, r);
      this.spans = this.sim.spans.map(b => ({ b, mat: deck, up: null, down: null })); this.syncSpans();
    }
    syncTrees() { // trees that tanks have knocked down leave the woods and lie on the ground (logs), where the view draws them
      const L = this.sim.felled; if (this.cut === L.length) return; for (; this.cut < L.length; this.cut++) { const q = L[this.cut]; for (const p of this.props) if (p.wood) for (let i = p.list.length - 1; i >= 0; i--) if (p.list[i][5] === q.i) { const [x, y, z, s, r] = p.list[i]; this.logs.push({ p, x, y, z, s, r, a: q.a + ((i * 7 % 5) - 2) * 0.12, t: q.t }); p.list.splice(i, 1); p.M.copyWithin(i * 16, i * 16 + 16); } } this.px = 1e9; this.fresh = true;
    }
    syncSpans() { // each bridge standing or broken. The broken one is made the first time it is needed
      for (const q of this.spans) { const k = q.b.dead ? 'down' : 'up', d = q.b.deck; if (q.on === k) continue; q.on = k; this.fresh = true; if (!q[k]) { q[k] = this.inst(G.models[k === 'up' ? 'bridge' : 'broken'](d.len, d.w), [[d.x, 0, d.y, 1, -G.map.angle(d)]], q.mat, true); q[k].renderOrder = 1; } for (const o of ['up', 'down']) if (q[o]) q[o].visible = o === k; }
    }
    oreMesh() {
      this.oreSets = [0, 1].map(k => {
        const cells = this.sim.oreCells.filter(i => (this.sim.gem[i] ? 1 : 0) === k); if (!cells.length) return null;
        const r = G.map.rng(9 + k), L = []; for (const i of cells) for (let q = 0; q < 2; q++) L.push([i % N + 0.25 + (q ? 0.5 : 0) * 1 + (r() - 0.5) * 0.35, 0, ((i / N) | 0) + 0.5 + (r() - 0.5) * 0.75, 1, r() * 6.3]);
        const m = this.inst(G.models.crystal(k), L, solid({ mat: { specular: 0x3a3428, shininess: 40 } })); m.castShadow = false; return { m, L, cells };
      });
      this.oreVer = 0; this.syncOre();
    }
    syncOre() {
      if (this.oreVer === this.sim.oreVer) return; this.oreVer = this.sim.oreVer; const o = new THREE.Object3D();
      this.px = 1e9; for (const s of this.oreSets) if (s) { const p = this.props.find(q => q.m === s.m);
        s.L.forEach((l, i) => { const a = this.sim.ore[s.cells[i >> 1]], k = a < 50 ? 0 : 0.42 + 0.62 * Math.min(1, a / 700); o.position.set(l[0], this.raw(l[0], l[2]), l[2]); o.rotation.y = l[4]; o.scale.setScalar(k * (i & 1 ? 0.8 : 1)); o.updateMatrix(); o.matrix.toArray(p.M, i * 16); });
      }
    }
    light(th, q) {
      this.hemi = new THREE.HemisphereLight(th.sky, th.gnd, th.hemi * 2.3); this.root.add(this.hemi);
      const s = this.sun = new THREE.DirectionalLight(th.sun, th.sunI); s.castShadow = true; this.shadows(q); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.03; this.root.add(s, s.target);
    }
    shadows(q) { // our own shadow map, so that its depth picture can be read directly
      const s = this.sun.shadow, d = new THREE.DepthTexture(q, q, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
      if (s.map) { s.map.depthTexture.dispose(); s.map.dispose(); } s.mapSize.set(q, q); s.map = new THREE.WebGLRenderTarget(q, q, { depthTexture: d, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); U.uShad.value = d; this.fresh = true;
    }
    // Fit the shadow map to what is on screen: turned the same way as the camera and no bigger than needed, so its squares are as fine as they can be.
    // Anything that throws a shadow into the picture lies on the same rays, so only what is seen has to be measured.
    fitSun(cam, yaw) {
      const s = this.sun, c = s.shadow.camera, d = U.uSun.value, q = s.shadow.mapSize.x, F = this.fv || (this.fv = { X: new THREE.Vector3(), Y: new THREE.Vector3(), v: new THREE.Vector3(), w: 0, h: 0 }), { X, Y, v } = F, o = cam.position;
      X.set(Math.cos(yaw), 0, -Math.sin(yaw)); X.addScaledVector(d, -X.dot(d)).normalize(); Y.crossVectors(d, X);
      let a = 1e9, b = -1e9, e = 1e9, f = -1e9, k = 0; for (const i of [-1, 1]) for (const j of [-1, 1]) for (const y of [-0.4, 3]) { v.set(i, j, 0.5).unproject(cam).sub(o); v.multiplyScalar((o.y - y) / Math.max(0.01, -v.y)).add(o); const m = v.dot(X), n = v.dot(Y); a = Math.min(a, m); b = Math.max(b, m); e = Math.min(e, n); f = Math.max(f, n); k += v.dot(d) / 8; }
      if (b - a > F.w || b - a < F.w * 0.9) F.w = (b - a) * 1.04; if (f - e > F.h || f - e < F.h * 0.9) F.h = (f - e) * 1.04; // sizes and places move in whole squares, or the edges would crawl
      const tx = F.w / q, ty = F.h / q, x = Math.round((a + b) / 2 / tx) * tx, y = Math.round((e + f) / 2 / ty) * ty, t = Math.max(tx, ty), far = 130;
      c.left = -F.w / 2; c.right = F.w / 2; c.bottom = -F.h / 2; c.top = F.h / 2; c.near = 1; c.far = far; c.up.copy(Y); c.updateProjectionMatrix(); s.shadow.normalBias = t * 1.3 + 0.004; s.shadow.bias = -(t * 1.1 + 0.012) / far;
      s.target.position.set(0, 0, 0).addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(d, k); s.position.copy(s.target.position).addScaledVector(d, 65);
    }
    aimSun(x, z, r) { // from a tank: a square round the driver
      const s = this.sun, c = s.shadow.camera, d = U.uSun.value; r = Math.ceil(r);
      if (c.right !== r || c.top !== r) { c.up.set(0, 1, 0); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.03; if (this.fv) this.fv.w = this.fv.h = 0; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 120; c.updateProjectionMatrix(); }
      const st = 2; x = Math.round(x / st) * st; z = Math.round(z / st) * st;
      s.target.position.set(x, 0, z); s.position.set(x + d.x * 50, d.y * 50, z + d.z * 50);
    }
    syncFog(P, dt) { // P = the player whose eyes we use, or null to see everything
      U.uFogOn.value = P ? 1 : 0; if (!P) return;
      const f = this.fog, d = this.fogTex.image.data, k = dt > 5 ? 1 : 1 - Math.exp(-dt * 7);
      for (let i = 0; i < N * N; i++) { const t = P.vis[i] ? 1 : P.expl[i] ? 0.46 : 0; f[i] += (t - f[i]) * k; d[i] = f[i] * 255; }
      this.fogTex.needsUpdate = true;
    }
    dispose() { this.scene.remove(this.root); for (const p of this.props) { p.lo.dispose(); if (p.hi) p.hi.dispose(); } this.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); this.sun.shadow.map.depthTexture.dispose(); this.sun.shadow.map.dispose(); this.fogTex.dispose(); for (const t of this.trash) t.dispose(); }
  }
  G.World = World; G.solid = solid; G.shared = U; G.FOG = FOG; G.THEMES = THEMES; G.grain = grain; G.hazy = hazy;
})(globalThis.G = globalThis.G || {});
