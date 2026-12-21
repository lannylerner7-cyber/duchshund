// Builds the public page and the private staff page from files on disk.
// The staff dashboard markup lives in /private (outside the static root) and is only
// ever returned by the server to a signed-in session.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');

function publicHtml() { return read('public', 'index.html'); }

function staffHtml(portal) {
  let html = read('public', 'index.html');
  html = html
    .replace('<body>', '<body data-staff="1">')
    .replace('  </main>', read('private', 'staff-view.html') + '  </main>')
    .replace('  <div id="toast"', read('private', 'staff-modals.html') + '  <div id="toast"')
    .replace('<head>', '<head><base href="/"><link rel="apple-touch-icon" href="/assets/apple-touch-icon.png"><meta name="robots" content="noindex,nofollow"><link rel="manifest" href="' + portal + '/manifest.webmanifest">');
  return html;
}
const fill = (text, portal) => text.split('__PORTAL__').join(portal);
const loginHtml = portal => fill(read('private', 'staff-login.html'), portal);
const manifestJson = portal => fill(read('private', 'staff-manifest.webmanifest'), portal);
const workerJs = portal => fill(read('private', 'staff-sw.js'), portal);

module.exports = { publicHtml, staffHtml, loginHtml, manifestJson, workerJs };
