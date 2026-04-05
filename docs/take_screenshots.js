import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, 'screenshots');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.setViewportSize({ width: 1440, height: 900 });

async function shot(file) {
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(OUT, file), fullPage: false });
  console.log(`  -> ${file}`);
}

// Predict Demo (default tab)
console.log('Predict Demo');
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await shot('predict-demo.png');

// Model Info tab
console.log('Model Info');
await page.click('button:has-text("Model Info")');
await shot('model-info.png');

// Batch Jobs tab
console.log('Batch Jobs');
await page.click('button:has-text("Batch Jobs")');
await shot('batch-jobs.png');

// Architecture page
console.log('Architecture');
await page.goto('http://localhost:5173/architecture', { waitUntil: 'networkidle' });
await shot('architecture.png');

// Workflow page
console.log('Workflow');
await page.goto('http://localhost:5173/workflow', { waitUntil: 'networkidle' });
await shot('workflow.png');

// Demo Playbook page
console.log('Demo Playbook');
await page.goto('http://localhost:5173/demo', { waitUntil: 'networkidle' });
await shot('demo-playbook.png');

// Registry page
console.log('Registry');
await page.goto('http://localhost:5173/settings', { waitUntil: 'networkidle' });
await shot('registry.png');

await browser.close();
console.log('Done.');

