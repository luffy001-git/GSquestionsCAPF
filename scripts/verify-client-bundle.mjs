import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist');

if (!fs.existsSync(distDir)) {
  console.error('dist/ directory not found. Run "npm run build" first.');
  process.exit(1);
}

const FORBIDDEN_SECRET_PATTERNS = [
  { name: 'OpenAI/Anthropic-style secret key', regex: /\bsk-[A-Za-z0-9_-]{20,}\b/g },
  { name: 'GitHub personal access token', regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
  { name: 'AWS access key ID', regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'Private key block', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: 'Server-only Gemini env reference', regex: /\bGEMINI_API_KEY\b/g },
  { name: 'Service account private key field', regex: /"private_key"\s*:\s*"-----BEGIN/g },
];

const PUBLIC_GOOGLE_KEY_REGEX = /\bAIza[0-9A-Za-z_-]{30,}\b/g;

function walk(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(fullPath));
    } else if (/\.(js|mjs|cjs|css|html|json|map)$/i.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

const files = walk(distDir);
const forbiddenFindings = [];
const publicFirebaseKeys = new Set();

for (const file of files) {
  const rel = path.relative(process.cwd(), file);
  const content = fs.readFileSync(file, 'utf8');

  for (const rule of FORBIDDEN_SECRET_PATTERNS) {
    const matches = content.match(rule.regex);
    if (matches && matches.length > 0) {
      forbiddenFindings.push({ file: rel, rule: rule.name, count: matches.length });
    }
  }

  const googleKeys = content.match(PUBLIC_GOOGLE_KEY_REGEX);
  if (googleKeys) {
    for (const k of googleKeys) {
      publicFirebaseKeys.add(`${rel} (${k.slice(0, 10)}...)`);
    }
  }
}

console.log(`Scanned ${files.length} built client files in dist/.`);

if (forbiddenFindings.length > 0) {
  console.error('FAIL: Private secret patterns detected in client bundle:');
  for (const f of forbiddenFindings) {
    console.error(`  - ${f.file}: ${f.rule} (${f.count} match(es))`);
  }
  process.exit(1);
}

console.log('PASS: Zero private secrets, private keys, or server-only env vars found in dist/.');

if (publicFirebaseKeys.size > 0) {
  console.log(
    'INFO: Public Firebase Web API key identifier(s) detected in client bundle (expected for Firebase Web SDK):'
  );
  for (const item of publicFirebaseKeys) {
    console.log(`  - ${item}`);
  }
  console.log(
    '      Ensure this key is rotated if exposed and restricted by HTTP referrer + API allowlist in Google Cloud Console.'
  );
}
