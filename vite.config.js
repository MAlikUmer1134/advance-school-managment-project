import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
const proxy = { '/api': 'http://localhost:5000', '/uploads': 'http://localhost:5000' }
export default defineConfig({ plugins: [react()], server: { port: 5173, strictPort: true, proxy }, preview: { proxy } })
