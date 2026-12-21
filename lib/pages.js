// Builds the public page and the private staff page from files on disk.
// The staff dashboard markup lives in /private (outside the static root) and is only
// ever returned by the server to a signed-in session.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');

// Public page with search-engine tags added. Verification token and canonical URL come from the environment,
// so nothing in the repository (or in this page) reveals the private staff address.
function publicHtml(origin = '') {
  const token = (process.env.GOOGLE_SITE_VERIFICATION || '').trim();
  const tags = [];
  if (/^[A-Za-z0-9_-]{20,100}$/.test(token)) tags.push('<meta name="google-site-verification" content="' + token + '" />');
  if (origin) {
    const desc = 'Browse available dogs, learn about their care needs, submit a rehoming application, and track your application with Personal Paws Rehoming.';
    tags.push(
      '<link rel="canonical" href="' + origin + '/" />',
      '<meta property="og:type" content="website" /><meta property="og:site_name" content="Personal Paws Rehoming" />',
      '<meta property="og:title" content="Personal Paws Rehoming — Find a Dog a Forever Home" /><meta property="og:description" content="' + desc + '" />',
      '<meta property="og:url" content="' + origin + '/" /><meta property="og:image" content="' + origin + '/assets/brand-logo.png" />',
      '<meta name="twitter:card" content="summary" />',
      '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'Organization', name: 'Personal Paws Rehoming', url: origin + '/', logo: origin + '/assets/brand-logo.png', email: 'support@duchshundrehomind.com', telephone: '+13476875891', contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: 'support@duchshundrehomind.com', telephone: '+13476875891' } }).replace(/</g, '\\u003c') + '</script>'
    );
  }
  return read('public', 'index.html').replace('</head>', tags.join('\n  ') + '\n</head>');
}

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
