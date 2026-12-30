import { build, context } from 'esbuild';

const options = {
  entryPoints: { app: 'src/main.jsx', background: 'src/background.js' },
  bundle: true,
  outdir: 'dist',
  format: 'iife',
  loader: { '.jsx': 'jsx' },
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  minify: true,
  logLevel: 'info'
};

if (process.argv.includes('--watch')) {
  const ctx = await context(options);
  await ctx.watch();
  console.log('watching src/ ...');
} else {
  await build(options);
}
