'use strict';
const fs = require('node:fs');
const path = require('node:path');
const src = path.resolve(__dirname, '../src');
const dist = path.resolve(__dirname, '../dist');
fs.mkdirSync(dist, { recursive: true });
for (const file of ['server.js', 'index.html']) fs.copyFileSync(path.join(src, file), path.join(dist, file));
console.log('Build completed: dist/');
