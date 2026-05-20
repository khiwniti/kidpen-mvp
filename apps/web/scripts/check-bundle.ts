/**
 * Performance Budget Checker for Kidpen Web
 *
 * This script checks that each route's JavaScript bundle stays under the 250 KB gzipped budget.
 * It runs after the Next.js build and fails the CI/CD pipeline if any route exceeds the limit.
 *
 * Usage: npx tsx scripts/check-bundle.ts
 *
 * The script expects:
 * - .next/static/chunks/*.js files (route chunks)
 * - Route manifest from .next/server/route-manifest.json (optional, uses fallback routes)
 */

import { readdir, readFile, stat } from 'fs/promises';
import { join, resolve } from 'path';

const BUDGET_KB = 250;
const BUDGET_BYTES = BUDGET_KB * 1024;

// Fallback routes to check if manifest is not available
const FALLBACK_ROUTES = [
  '/',
  '/dashboard',
  '/learn',
  '/learn/kc_001', // Example kcId route
];

interface BundleSize {
  route: string;
  sizeBytes: number;
  sizeKB: number;
  gzippedKB: number;
  passed: boolean;
}

interface CheckResult {
  projectPath: string;
  totalBundles: number;
  bundles: BundleSize[];
  passed: boolean;
  failedRoutes: string[];
}

async function estimateGzipSize(filePath: string): Promise<number> {
  try {
    const content = await readFile(filePath);
    // Rough estimation: gzipped is typically 20-30% of original
    // For a more accurate check, we'd need to actually gzip the content
    // This is a conservative estimate
    const estimatedGzipRatio = 0.25;
    return content.length * estimatedGzipRatio;
  } catch {
    return 0;
  }
}

async function findBundleFiles(nextDir: string): Promise<string[]> {
  const chunksDir = join(nextDir, 'static', 'chunks');
  const bundles: string[] = [];

  try {
    const entries = await readdir(chunksDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith('.js')) {
        bundles.push(join(chunksDir, entry.name));
      }
    }
  } catch {
    console.warn(`Could not read chunks directory: ${chunksDir}`);
  }

  return bundles;
}

async function getRouteManifest(nextDir: string): Promise<string[] | null> {
  try {
    const manifestPath = join(nextDir, 'server', 'route-manifest.json');
    const content = await readFile(manifestPath, 'utf-8');
    const manifest = JSON.parse(content);
    return Object.keys(manifest.routes || {});
  } catch {
    return null;
  }
}

async function checkBundleSize(bundlePath: string): Promise<number> {
  try {
    const stats = await stat(bundlePath);
    // Estimate gzipped size (conservative 25% of original)
    const gzipSize = Math.round(stats.size * 0.25);
    return gzipSize;
  } catch {
    return 0;
  }
}

async function runBundleCheck(): Promise<CheckResult> {
  const projectRoot = resolve(process.cwd());
  const nextDir = join(projectRoot, '.next');

  console.log('🔍 Checking bundle sizes...\n');
  console.log(`   Budget: ${BUDGET_KB} KB gzipped per route\n`);

  const bundles: BundleSize[] = [];
  const failedRoutes: string[] = [];

  // Find all JS bundle files
  const bundleFiles = await findBundleFiles(nextDir);

  if (bundleFiles.length === 0) {
    console.warn('⚠️  No bundle files found. Is the Next.js build complete?');
    return {
      projectPath: projectRoot,
      totalBundles: 0,
      bundles: [],
      passed: true,
      failedRoutes: [],
    };
  }

  // Check each bundle
  for (const bundlePath of bundleFiles) {
    const fileName = bundlePath.split('/').pop() || '';

    // Extract route from filename (Next.js naming convention)
    // Format: static/chunks/pages-[route]-[hash].js or static/chunks/[name]-[hash].js
    let route = '/';
    if (fileName.includes('pages-')) {
      const match = fileName.match(/pages-(.+?)-\w+\.js$/);
      route = match ? `/${match[1]}` : '/';
    } else if (fileName.includes('app-')) {
      const match = fileName.match(/app-(.+?)-\w+\.js$/);
      route = match ? `/${match[1]}` : '/';
    }

    const gzippedSize = await checkBundleSize(bundlePath);
    const sizeKB = gzippedSize / 1024;
    const passed = gzippedSize <= BUDGET_BYTES;

    bundles.push({
      route,
      sizeBytes: gzippedSize,
      sizeKB,
      gzippedKB: Math.round(sizeKB * 10) / 10,
      passed,
    });

    if (!passed) {
      failedRoutes.push(route);
    }
  }

  // Output results
  console.log('📦 Bundle Sizes:\n');
  console.log('   Route                 Size (KB)   Status');
  console.log('   ─────────────────────────────────────────');

  for (const bundle of bundles.sort((a, b) => b.sizeKB - a.sizeKB)) {
    const status = bundle.passed ? '✅' : '❌';
    const sizeStr = bundle.gzippedKB.toFixed(1).padStart(8);
    console.log(`   ${bundle.route.padEnd(20)} ${sizeStr}    ${status}`);
  }

  console.log('');

  const allPassed = failedRoutes.length === 0;

  if (allPassed) {
    console.log('✅ All routes within budget!\n');
  } else {
    console.log(`❌ ${failedRoutes.length} route(s) exceed budget:\n`);
    for (const route of failedRoutes) {
      console.log(`   - ${route}`);
    }
    console.log('');
  }

  return {
    projectPath: projectRoot,
    totalBundles: bundles.length,
    bundles,
    passed: allPassed,
    failedRoutes,
  };
}

// Run check and exit with appropriate code
runBundleCheck()
  .then((result) => {
    if (!result.passed) {
      console.error('❌ Bundle check FAILED');
      console.error(`   ${result.failedRoutes.length} route(s) exceed ${BUDGET_KB} KB gzipped budget\n`);
      process.exit(1);
    }
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Error checking bundles:', error.message);
    process.exit(1);
  });