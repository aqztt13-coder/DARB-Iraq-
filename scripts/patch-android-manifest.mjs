import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const manifestPath = resolve(
  'android',
  'app',
  'src',
  'main',
  'AndroidManifest.xml',
);

let manifest = await readFile(manifestPath, 'utf8');

const permissions = [
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_FINE_LOCATION',
];

for (const permission of permissions) {
  const permissionTag = `<uses-permission android:name="${permission}" />`;

  if (manifest.includes(permission)) {
    continue;
  }

  if (!/<manifest\\b[^>]*>/.test(manifest)) {
    throw new Error('AndroidManifest.xml does not contain a valid <manifest> root.');
  }

  manifest = manifest.replace(
    /(<manifest\\b[^>]*>)/,
    `$1\\n    ${permissionTag}`,
  );
}

await writeFile(manifestPath, manifest, 'utf8');
console.log('Android location permissions are present.');
