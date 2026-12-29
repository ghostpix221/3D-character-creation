import * as T from 'three'
import {soften} from '../ranges'

// Linear relief and sRGB albedo are separate so the same strand detail works
// with any root, mid-length and tip dye (including in the exported GLB).
const maps: Record<string,T.Texture>={}
export async function loadKeratin(){
  const loader=new T.TextureLoader()
  await Promise.all(['silk','silk-n','velvet','coils','coils-n'].map(async key=>{
    const tex=await loader.loadAsync('/data/groom/'+key+'.webp')
    if(!key.endsWith('-n'))tex.colorSpace=T.SRGBColorSpace
    tex.name='Fibre · '+key;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=key==='silk'?2:1
    maps[key]=tex
  }))
}
export type Finish='roots'|'locks'|'strands'|'curls'
export function keratin(kind:Finish,rough:number,sheen:number,pigment:T.Color,clipped=false){
  const strand=kind==='strands',coil=kind==='curls',root=kind==='roots'
  const key=coil?'coils':root&&clipped?'velvet':'silk'
  const mat=new T.MeshPhysicalMaterial({
    vertexColors:true,side:T.DoubleSide,map:strand?null:maps[key]??null,
    normalMap:root||strand?null:maps[coil?'coils-n':'silk-n']??null,
    roughness:root?.812:soften(rough+.08-.0021*sheen+(coil?.034:0),.299,.065),
    // U runs across the clump. The broad specular axis is across the fibres,
    // not down the length of each lock as it would be on a plastic cylinder.
    anisotropy:root?0:coil?.383+.0017*(sheen-42):soften(.581+.00248*sheen,.817,1),anisotropyRotation:0,
    specularIntensity:root?.064:soften(.18+.00343*sheen,.756,1),
    sheen:root?0:.071+.00123*sheen,sheenRoughness:.69,
    sheenColor:pigment.clone().lerp(new T.Color('#f7e9d8'),.154),
    transparent:root||strand,alphaTest:root?.025:0,
    forceSinglePass:true,depthWrite:true,
  })
  mat.normalScale.setScalar(coil?.674:.158)
  const height={value:900}
  if(strand)mat.onBeforeRender=renderer=>{height.value=renderer.domElement.height}
  // Use the local fibre frame for scattering. The broad coloured lobe is
  // shifted across the cuticle, not centred on the clump's surface normal.
  // Keep the PBR map, roughness and anisotropy as the portable glTF material.
  if(!root)mat.onBeforeCompile=shader=>{
    if(strand){
      // UV.x is signed radius in bind units. Transform the real strip with
      // the rig, then turn its edges around the skinned fibre tangent so that
      // grazing strands do not vanish. Conserve coverage below one pixel.
      shader.uniforms.hairHeight=height
      shader.vertexShader='uniform float hairHeight; varying vec2 fibre;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
        vec3 centre = mvPosition.xyz - transformedTangent * uv.x;
        vec3 edge = cross(vBitangent, -centre);
        edge *= inversesqrt(max(dot(edge,edge),1.e-12));
        float halfPixel = -centre.z / (hairHeight * projectionMatrix[1][1]);
        float radius = abs(uv.x)*length(transformedTangent);
        float footprint = max(radius,halfPixel*1.13);
        fibre = vec2(sign(uv.x),radius / max(footprint,1.e-8));
        mvPosition.xyz = centre + edge * (fibre.x * footprint);
        gl_Position = projectionMatrix * mvPosition;`)
      shader.fragmentShader='#define STRAND_PASS\nvarying vec2 fibre;\n'+shader.fragmentShader
    }
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>','#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
      .replace(/#include <lights_physical_fragment>[\s\S]*?#include <opaque_fragment>/,`
        vec3 v = normalize(vViewPosition);
        vec3 axis = tbn[1] * inversesqrt(max(1.e-7, dot(tbn[1],tbn[1])));
        vec3 pigment = diffuseColor.rgb;
        vec3 light = vec3(.067);
        #if NUM_HEMI_LIGHTS > 0
          light += getHemisphereLightIrradiance(hemisphereLights[0],normal) * RECIPROCAL_PI;
        #endif
        float shadow=1.0;
        #ifdef STRAND_PASS
          diffuseColor.a *= pow(saturate(fibre.y),.77)*(1.-.48*smoothstep(.52,1.,abs(fibre.x)));
          if(diffuseColor.a<.018)discard;
          float striation=.79;
          shadow=mix(.39,1.,getShadowMask());
        #else
          float striation=sampledDiffuseColor.r;
          shadow=mix(.12,1.0,getShadowMask());
        #endif
        vec3 reflection=vec3(0.);
        float polish=1.-roughnessFactor;
        float gloss=specularIntensity*(.201+.962*striation)*(.37+polish);
        float width=34.+187.*polish*polish;
        vec3 transmit=sqrt(max(vec3(0.),pigment)) * vec3(.098,.083,.072);
        for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
          vec3 L=directionalLights[i].direction;
          vec3 irradiance=directionalLights[i].color;
          if(i==0)irradiance *= shadow;
          vec3 H=normalize(v+L);
          float facing=dot(normal,L);
          float wrap=saturate((facing+.16)*.85);
          #ifdef STRAND_PASS
            wrap=mix(wrap,sqrt(saturate(1.-pow2(dot(axis,L)))),.22);
          #endif
          light+=irradiance*RECIPROCAL_PI*(wrap*.85+.139*saturate(facing));
          float alignment=dot(axis,H);
          float nh=saturate(dot(normal,H));
          float fresnel=pow2(1.-saturate(dot(normal,v)));
          float glint=exp2(-width*pow2(alignment-(.039+.049*striation)*nh));
          float halo=exp2(-.405*width*pow2(alignment+(.068+.037*striation)*nh));
          vec3 spec=glint*vec3(.037+.023*fresnel)+halo*transmit;
          reflection+=irradiance*(gloss*wrap*(.208+.792*pow2(nh)))*spec;
        }
        // Sky and multiple scattering keep dark fibres legible at grazing angles.
        vec3 scatter=vec3(.002+.008*striation)+.027*sqrt(pigment);
        vec3 outgoingLight=(pigment+scatter)*light+reflection*1.68;
        #include <opaque_fragment>`)
  }
  mat.name='Keratin · '+kind
  return mat
}
