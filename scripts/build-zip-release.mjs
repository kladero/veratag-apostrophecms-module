import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readVersion, runtimeEntries, zipEntries } from './package-module.mjs'
const root=fileURLToPath(new URL('..',import.meta.url))
const p=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8')), version=readVersion(root)
if(!/^[a-z0-9-]+$/.test(p.name))throw Error('Invalid repository package name')
const output=resolve(root,'dist',`${p.name}-${version}.zip`)
function run(command,args){const r=spawnSync(command,args,{cwd:root,stdio:'inherit',env:{...process.env,MSYS_NO_PATHCONV:'1',MSYS2_ARG_CONV_EXCL:'*'}});if(r.error)throw r.error;if(r.status!==0)throw Error(`${command} exited ${r.status}`)}
if(process.argv.length!==2)throw Error('Unexpected arguments')
if(process.env.VERATAG_BUILD_CONTAINER==='1') {
  if(!existsSync('/.dockerenv'))throw Error('Internal release runner requires a Docker container')
  if(process.versions.node.split('.')[0]!=='24')throw Error('Node 24 required')
  const npm=process.env.npm_execpath??resolve(dirname(process.execPath),'../lib/node_modules/npm/bin/npm-cli.js')
  run(process.execPath,[npm,'ci']);rmSync(resolve(root,'lib'),{recursive:true,force:true});run(process.execPath,[npm,'run','build:ui']);run(process.execPath,[npm,'run','build:server'])
  zipEntries(runtimeEntries(root),output);console.log(output)
} else {
  const image='veratag-apostrophecms-public-build';mkdirSync(resolve(root,'dist'),{recursive:true})
  run('docker',['build','-t',image,'-f',resolve(root,'scripts/Dockerfile'),root])
  run('docker',['run','--rm','--mount',`type=bind,source=${root},target=/src,readonly`,'--mount',`type=bind,source=${resolve(root,'dist')},target=/work/dist`,'-e','VERATAG_BUILD_CONTAINER=1',image,'sh','-ec','tar -C /src --exclude=node_modules --exclude=dist --exclude=.git -cf - . | tar -C /work -xf -; node scripts/build-zip-release.mjs'])
}
