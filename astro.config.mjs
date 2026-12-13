import { defineConfig } from 'astro/config';

// GitHub Pages: the site is served from https://csubj.github.io/calculators/
// If you move to a custom domain or rename the repo, change `base` here.
export default defineConfig({
  site: 'https://csubj.github.io',
  base: '/calculators',
});