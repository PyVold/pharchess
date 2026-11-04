import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({root,plugins:[react()],css:{postcss:{plugins:[]}},publicDir:path.resolve(root,'../public'),resolve:{dedupe:['react','react-dom'],alias:Object.fromEntries(['react','react-dom','chess.js','lucide-react'].map(name=>[name,path.resolve(root,'node_modules',name)]))},build:{outDir:'dist',emptyOutDir:true},server:{fs:{allow:[path.resolve(root,'..')]}}});
