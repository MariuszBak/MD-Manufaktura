// Konfiguracja electron-builder. Wersja pochodzi z version.js.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const shown = fs.readFileSync(path.join(__dirname, '..', 'version.js'), 'utf8').match(/APP_VERSION = '([\d.]+)'/)[1];
module.exports = {
  appId: 'pl.mdmanufaktura.app',
  productName: 'MD Manufaktura',
  // Format wersji pakietu nie dopuszcza zera na początku, więc 27.01.30 staje się tu 27.1.30. W aplikacji zostaje 27.01.30.
  extraMetadata: { version: shown.split('.').map(Number).join('.') },
  directories: { output: 'dist', buildResources: 'desktop' },
  files: ['index.html', '*.js', 'styles.css', 'icon.svg', 'lang/**', 'vendor/**', 'desktop/main.js', 'desktop/preload.js', 'desktop/icon.png'],
  artifactName: `MD-Manufaktura-${shown}-\${os}-\${arch}.\${ext}`,
  electronLanguages: ['pl', 'en-US'],
  fileAssociations: [{ ext: ['md', 'markdown'], name: 'Markdown', description: 'Dokument Markdown', mimeType: 'text/markdown', role: 'Editor' }],
  win: { target: [{ target: 'nsis', arch: ['x64'] }, { target: 'portable', arch: ['x64'] }], icon: 'desktop/icon.png' },
  nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, installerLanguages: ['pl_PL'], language: '1045' },
  portable: { artifactName: `MD-Manufaktura-${shown}-portable.\${ext}` },
  mac: { target: [{ target: 'dmg', arch: ['arm64', 'x64'] }], icon: 'desktop/icon.png', category: 'public.app-category.productivity', identity: '-', hardenedRuntime: false },
  linux: { target: ['AppImage', 'deb'], icon: 'desktop/icon.png', category: 'Office', maintainer: 'Mariusz Bak' },
};
