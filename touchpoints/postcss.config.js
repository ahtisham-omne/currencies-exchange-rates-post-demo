/* No PostCSS for a touchpoint that has no config of its own (RMA, Sales Orders): they
   run Tailwind 4 through its Vite plugin. Vite stops looking for a config at the
   touchpoint's folder, but on Windows it compares that folder in / and \ form, never
   matches, and walks up to the shell's Tailwind 3 config, which fails their CSS
   ("`@layer base` is used but no matching `@tailwind base`"). This file ends the walk
   here. A touchpoint with its own config finds that first, and the shell never looks
   in this folder. */
export default { plugins: {} };
