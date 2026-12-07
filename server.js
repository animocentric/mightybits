// Hosting entry file (e.g. Hostinger Node.js app). Starts the compiled API, which runs the shop's DB
// migrations on boot and serves the built storefront from frontend/dist. Run `npm run build` first.
import('./backend/dist/server.js').catch((err) => {
  console.error('Failed to start MightyBits store:', err);
  process.exit(1);
});
