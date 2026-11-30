// #109 iPad "Add to Home Screen" = full screen: the GitHub Pages wrapper (site/) has a web app manifest (standalone, white,
// icons 180 / 192 / 512 from icon.svg), the Apple tags, viewport-fit=cover, and the app frame inside the safe areas.
const fs = require('fs'), path = require('path');
const SITE = path.join(__dirname, '..', 'site');
let F = 0, P = 0; const check = (c, m) => { if (c) { P++; console.log('  ✓ ' + m); } else { F++; console.log('  ✗ FAIL: ' + m); } };
const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
let man = {}; try { man = JSON.parse(fs.readFileSync(path.join(SITE, 'manifest.webmanifest'), 'utf8')); } catch (e) {}
const pngSize = f => { const b = fs.readFileSync(path.join(SITE, f)); return b.readUInt32BE(16) + 'x' + b.readUInt32BE(20); };
console.log('[manifest]');
check(man.name === 'SAT Math Lib' && man.short_name && man.start_url === '.' && man.scope === '.' && man.display === 'standalone', 'name "SAT Math Lib", short_name, start_url ".", scope ".", display standalone');
check(man.background_color === '#ffffff' && man.theme_color === '#ffffff', 'background + theme #ffffff (light)');
const icons = (man.icons || []).filter(i => /png$/.test(i.src));
check(['180x180', '192x192', '512x512'].every(s => icons.some(i => i.sizes === s && fs.existsSync(path.join(SITE, i.src)) && pngSize(i.src) === s)), 'icons 180 / 192 / 512 exist with the right pixel size');
console.log('[wrapper page]');
check(/<link rel="manifest" href="manifest\.webmanifest">/.test(html), '<link rel="manifest">');
check(/viewport-fit=cover/.test(html) && /apple-mobile-web-app-capable" content="yes"/.test(html) && /apple-mobile-web-app-status-bar-style" content="default"/.test(html) && /apple-touch-icon" href="icon-180\.png"/.test(html), 'viewport-fit=cover, apple-mobile-web-app-capable, status bar "default" (light), apple-touch-icon');
check(/#app \{[^}]*top: env\(safe-area-inset-top/.test(html) && /bottom: env\(safe-area-inset-bottom/.test(html) && /html, body \{[^}]*background: #ffffff/.test(html), 'the app frame sits inside the safe areas; the page behind is white (no dark bars)');
check((html.match(/APP_URL = '/g) || []).length === 1 && /f\.src = APP_URL/.test(html), 'still one app link, loaded full screen in the frame');
console.log('\n' + P + ' passed, ' + F + ' failed');
process.exit(F ? 1 : 0);
