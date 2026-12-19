// Plain stylesheet imports (e.g. `import "./globals.css"` in the root layout).
// Next.js handles the CSS; this tells TypeScript the import is valid, which newer
// versions require for side-effect imports (error TS2882).
declare module "*.css";
