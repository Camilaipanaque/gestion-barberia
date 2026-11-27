// Run from apps/web. Uses the system curl; no dependencies or API keys required.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const directory = path.resolve(__dirname, '../public/services');
const { photos } = JSON.parse(fs.readFileSync(path.join(directory, 'credits.json'), 'utf8'));
for (const photo of photos) {
  if (!/^[a-z-]+\.jpg$/.test(photo.file) || !/^\d+$/.test(photo.id)) throw new Error('Invalid asset name');
  const destination = path.join(directory, photo.file);
  if (fs.existsSync(destination)) { console.log(`Already present: ${photo.file}`); continue; }
  execFileSync('curl.exe', ['--silent', '--show-error', '--fail', '--location', '--max-time', '45',
    `https://images.pexels.com/photos/${photo.id}/pexels-photo-${photo.id}.jpeg?auto=compress&cs=tinysrgb&w=900`,
    '--output', destination], { stdio: 'inherit' });
  const header = fs.readFileSync(destination).subarray(0, 3);
  if (header[0] !== 255 || header[1] !== 216 || header[2] !== 255) throw new Error(`Invalid JPEG: ${photo.file}`);
  console.log(`Downloaded: ${photo.file}`);
}
