// When you open the site with Live Server (port 5500), the API lives on port 3000.
// When the site is served by our server (or hosted online), the API is on the same address.
const onLocalStaticServer =
    ['localhost', '127.0.0.1'].includes(location.hostname) && location.port !== '3000';

export const API_BASE = onLocalStaticServer ? 'http://localhost:3000' : '';
export const MAX_CHARS = 500;

// Optional: real recordings instead of the built-in generated sounds.
// Put the files in public/sounds/ and write their paths here, for example 'sounds/owl.mp3'
export const SOUND_FILES = { night: null, day: null };