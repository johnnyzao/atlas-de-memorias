import {bindings,defineConfig,triggers} from 'cf/config';

export default defineConfig(({mode})=>({
  worker:{
    name:'atlas-de-memorias',
    compatibilityDate:'2026-11-27',
    entrypoint:'./worker/index.js',
    workersDev:true,
    previewUrls:false,
    assets:{runWorkerFirst:true},
    env:{
      ASSETS:bindings.assets(),
      ATLAS_DB:bindings.d1({name:'atlas-de-memorias',id:mode==='development'?'00000000-0000-4000-8000-000000000001':process.env.ATLAS_D1_ID||undefined}),
      ATLAS_PHOTOS:bindings.r2({name:'atlas-memorias-photos'}),
      ATLAS_EDITOR_EMAIL:bindings.text(mode==='development'?'editor@example.test':process.env.ATLAS_EDITOR_EMAIL||''),
      ATLAS_ACCESS_ISSUER:bindings.text(process.env.ATLAS_ACCESS_ISSUER||''),
      ATLAS_ACCESS_AUDIENCE:bindings.text(process.env.ATLAS_ACCESS_AUDIENCE||''),
      ATLAS_LOCAL_AUTH:mode==='development'?bindings.text('1'):undefined,
      ATLAS_STORAGE_LIMIT_BYTES:bindings.text(process.env.ATLAS_STORAGE_LIMIT_BYTES||'9000000000')
    },
    access:mode==='development'?{dev:{aud:'atlas-local',identity:{email:'editor@example.test'}}}:undefined,
    triggers:[triggers.scheduled({schedule:'17 3 * * *'})]
  }
}));
