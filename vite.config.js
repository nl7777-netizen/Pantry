import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// On GitHub Actions the GITHUB_PAGES env flag + GITHUB_REPOSITORY give us the
// site base path (https://<user>.github.io/<repo>/). Locally we use '/'.
const repo = process.env.GITHUB_REPOSITORY
const base =
  process.env.GITHUB_PAGES === 'true' && repo
    ? `/${repo.split('/')[1]}/`
    : '/'

export default defineConfig({
  base,
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1500,
  },
})
