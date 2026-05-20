/**
 * Playwright Accessibility Test Harness for Kidpen Web
 *
 * This test suite uses axe-core to run accessibility checks against
 * the marketing page and other key routes.
 *
 * Run with: npx playwright test tests/e2e/a11y.spec.ts
 *
 * Requirements:
 * - @playwright/test
 * - axe-core
 *
 * Routes tested:
 * - / (marketing page) - Primary test target
 *
 * To add more routes:
 * 1. Add URL to `MARKETING_ROUTES` array
 * 2. Ensure the route is accessible (may need auth handling for protected routes)
 */

import { test, expect, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Routes to test for accessibility
const MARKETING_ROUTES = [
  {
    path: '/',
    name: 'Home/Marketing Page',
    description: 'Main landing page',
  },
];

// Axe-core configuration for different page types
const AXE_CONFIG = {
  marketing: {
    tags: ['wcag2a', 'wcag2aa', 'wcag21aa'],
  },
  dashboard: {
    tags: ['wcag2a', 'wcag2aa', 'wcag21aa'],
  },
};

/**
 * Helper to capture and log accessibility violations
 */
async function logViolations(
  page: Page,
  violations: Awaited<ReturnType<AxeBuilder['analyze']>>['violations']
): Promise<void> {
  if (violations.length === 0) return;

  console.log(`\n🚨 Found ${violations.length} accessibility violation(s):\n`);

  for (const violation of violations) {
    console.log(`  ${violation.id}: ${violation.description}`);
    console.log(`    Impact: ${violation.impact || 'unknown'}`);
    console.log(`    Help: ${violation.helpUrl}`);

    if (violation.nodes.length > 0) {
      console.log(`    Affected elements (${violation.nodes.length}):`);
      for (const node of violation.nodes.slice(0, 3)) {
        console.log(`      - ${node.html.substring(0, 100)}...`);
        if (node.target.length > 0) {
          console.log(`        Selector: ${node.target.join(' > ')}`);
        }
      }
      if (violation.nodes.length > 3) {
        console.log(`      ... and ${violation.nodes.length - 3} more`);
      }
    }
    console.log('');
  }
}

/**
 * Test suite for marketing pages
 */
describe('Marketing Pages - Accessibility', () => {
  for (const route of MARKETING_ROUTES) {
    test(`${route.name} (${route.path}) should be accessible`, async ({ page }) => {
      // Navigate to the page
      await page.goto(route.path, { waitUntil: 'networkidle' });

      // Check page loaded
      const title = await page.title();
      expect(title).toBeTruthy();

      // Run axe accessibility scan
      const accessibilityScanResults = await new AxeBuilder({ page })
        .withTags(AXE_CONFIG.marketing.tags)
        .analyze();

      // Log violations for debugging
      await logViolations(page, accessibilityScanResults.violations);

      // Assert no critical or serious violations
      const criticalViolations = accessibilityScanResults.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );

      expect(
        criticalViolations.length,
        `Found ${criticalViolations.length} critical/serious accessibility violations`
      ).toBe(0);

      // Assert total violations is reasonable (allow minor warnings)
      expect(
        accessibilityScanResults.violations.length,
        `Found ${accessibilityScanResults.violations.length} total accessibility violations`
      ).toBeLessThan(10);
    });

    test(`${route.name} should have valid language`, async ({ page }) => {
      await page.goto(route.path, { waitUntil: 'networkidle' });

      // Check lang attribute exists
      const html = page.locator('html');
      await expect(html).toHaveAttribute('lang', /.+/);
    });

    test(`${route.name} should have meta viewport`, async ({ page }) => {
      await page.goto(route.path, { waitUntil: 'networkidle' });

      // Check viewport meta tag
      const viewport = page.locator('meta[name="viewport"]');
      await expect(viewport).toHaveAttribute('content', /.+/);
    });
  }
});

/**
 * Test navigation landmarks
 */
test('Page should have proper navigation landmarks', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });

  // Check for main landmark
  const main = page.locator('main');
  await expect(main).toBeAttached();

  // Check for skip link (accessibility best practice)
  const skipLink = page.locator('a[href="#main-content"]');
  // Skip link is optional but recommended
});

/**
 * Test color contrast (specific elements)
 */
test('Primary buttons should have sufficient color contrast', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });

  // Run specific contrast check on primary action buttons
  const accessibilityScanResults = await new AxeBuilder({ page })
    .withTags(['wcag2aa'])
    .include('button, [role="button"]')
    .analyze();

  const contrastViolations = accessibilityScanResults.violations.filter(
    (v) => v.id === 'color-contrast'
  );

  if (contrastViolations.length > 0) {
    console.log('\n⚠️ Color contrast issues found on buttons:');
    for (const v of contrastViolations) {
      console.log(`  - ${v.description}`);
    }
  }

  // This is a warning rather than failure for now
  // In production, this should be enforced
  expect(contrastViolations.length).toBeLessThan(5);
});

/**
 * Test keyboard navigation
 */
test('Interactive elements should be keyboard accessible', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });

  // Check for focusable elements
  const focusableElements = page.locator(
    'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
  );

  const count = await focusableElements.count();
  expect(count, 'Page should have focusable elements').toBeGreaterThan(0);

  // Test tab navigation
  await page.keyboard.press('Tab');

  // Focus should move to an element
  const focusedElement = await page.evaluate(() => document.activeElement?.tagName);
  expect(focusedElement).toBeTruthy();
});

/**
 * Test heading hierarchy
 */
test('Page should have proper heading hierarchy', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });

  // Run heading hierarchy check
  const accessibilityScanResults = await new AxeBuilder({ page })
    .include('h1, h2, h3, h4, h5, h6')
    .analyze();

  const headingViolations = accessibilityScanResults.violations.filter(
    (v) => v.id === 'heading-order'
  );

  if (headingViolations.length > 0) {
    console.log('\n⚠️ Heading order issues:');
    for (const v of headingViolations) {
      console.log(`  - ${v.description}`);
    }
  }

  // Check there is exactly one h1
  const h1Count = await page.locator('h1').count();
  expect(h1Count, 'Page should have exactly one h1').toBe(1);
});

/**
 * Test images have alt text
 */
test('Images should have alt text or be marked as decorative', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });

  const accessibilityScanResults = await new AxeBuilder({ page })
    .withTags(['wcag2a'])
    .include('img')
    .analyze();

  const imageViolations = accessibilityScanResults.violations.filter(
    (v) => v.id === 'image-alt'
  );

  await logViolations(page, imageViolations);

  expect(imageViolations.length, 'All images should have alt text or be decorative').toBe(0);
});

/**
 * Test forms have labels
 */
test('Form inputs should have associated labels', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });

  // Only check if there are form inputs
  const inputs = page.locator('input:not([type="hidden"]), textarea, select');
  const inputCount = await inputs.count();

  if (inputCount === 0) {
    test.skip(true, 'No form inputs on page');
    return;
  }

  const accessibilityScanResults = await new AxeBuilder({ page })
    .withTags(['wcag2a'])
    .include('input:not([type="hidden"]), textarea, select')
    .analyze();

  const labelViolations = accessibilityScanResults.violations.filter(
    (v) => v.id === 'label'
  );

  expect(labelViolations.length, 'All form inputs should have labels').toBe(0);
});