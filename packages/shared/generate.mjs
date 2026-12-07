import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const yamlPath = path.join(__dirname, 'constants.yaml');
const outDir = path.join(__dirname, 'generated');
const tsOutPath = path.join(outDir, 'constants.ts');
const cjsOutPath = path.join(outDir, 'index.cjs');
const isCheckMode = process.argv.includes('--check');

const raw = fs.readFileSync(yamlPath, 'utf8');
const parsed = parse(raw);
const serialized = JSON.stringify(parsed, null, 2);

const expectedTs =
  `// AUTO-GENERATED from packages/shared/constants.yaml — do not edit manually.\n` +
  `export const SHARED_CONSTANTS = ${serialized} as const;\n`;

const expectedCjs =
  `// AUTO-GENERATED from packages/shared/constants.yaml — do not edit manually.\n` +
  `const SHARED_CONSTANTS = ${serialized};\n` +
  `function buildApiPath(template, params) {\n` +
  `  return template.replace(/:([a-zA-Z0-9_]+)/g, (_m, key) => {\n` +
  `    const value = params[key];\n` +
  `    if (value === undefined || value === null) {\n` +
  `      throw new Error(\`Missing required path parameter "\${key}" for template "\${template}"\`);\n` +
  `    }\n` +
  `    return encodeURIComponent(String(value));\n` +
  `  });\n` +
  `}\n` +
  `module.exports = {\n` +
  `  ROLES: SHARED_CONSTANTS.roles,\n` +
  `  REGISTRABLE_ROLES: SHARED_CONSTANTS.registrable_roles,\n` +
  `  FRONTEND_ROUTES: SHARED_CONSTANTS.frontend_routes,\n` +
  `  API_ENDPOINTS: SHARED_CONSTANTS.api_endpoints,\n` +
  `  buildApiPath,\n` +
  `};\n`;

if (isCheckMode) {
  const actualTs = fs.existsSync(tsOutPath) ? fs.readFileSync(tsOutPath, 'utf8') : null;
  const actualCjs = fs.existsSync(cjsOutPath) ? fs.readFileSync(cjsOutPath, 'utf8') : null;

  if (actualTs !== expectedTs || actualCjs !== expectedCjs) {
    console.error(
      '[shared] ERROR: packages/shared/generated/* is out of sync with constants.yaml.\n' +
        'Run: cd packages/shared && npm run generate',
    );
    process.exit(1);
  }

  console.log('[shared] OK: generated constants match constants.yaml');
  process.exit(0);
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(tsOutPath, expectedTs, 'utf8');
fs.writeFileSync(cjsOutPath, expectedCjs, 'utf8');

console.log('[shared] Generated generated/constants.ts and generated/index.cjs from constants.yaml');
