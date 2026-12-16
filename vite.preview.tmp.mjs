import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ plugins:[react()], server:{port:5199,strictPort:true,fs:{allow:['/']},hmr:{overlay:false}},
 resolve:{alias:[{find:/^.*\/services\/authService(\.js)?$/,replacement:'/tmp/preview/mockAuth.js'},{find:/^.*\/services\/mapService(\.js)?$/,replacement:'/tmp/preview/mockMap.js'}]}});
