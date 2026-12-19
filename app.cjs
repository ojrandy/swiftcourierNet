// Startup file for cPanel's Node.js app (CloudLinux "Setup Node.js App", run by Phusion Passenger).
// Passenger loads the startup file with require(), but the built server is an ES module
// ("type": "module"), so this CommonJS file loads it with a dynamic import instead.
// Run `npm install` (which builds dist/ and dist-server/) before starting.
import('./dist-server/server/index.js').catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
