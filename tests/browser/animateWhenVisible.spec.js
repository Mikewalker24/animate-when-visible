import { expect, test } from '@playwright/test';

test('animates targets and applies stagger delays in a real viewport', async ({ page }) => {
  await page.goto('/tests/browser/fixture.html');
  await page.locator('#one').scrollIntoViewIfNeeded();
  await expect(page.locator('#one')).toHaveClass(/awv-visible/);
  await page.locator('#two').scrollIntoViewIfNeeded();
  await expect(page.locator('#two')).toHaveClass(/awv-visible/);
  await expect(page.locator('#three')).toHaveClass(/awv-visible/);
  await expect(page.locator('#three')).toHaveCSS('transition-delay', '0.075s');
});

test('counts eligible targets in the same group and restores inline delays', async ({ page }) => {
  await page.goto('/tests/browser/fixture.html');
  await page.evaluate(async () => {
    window.animator.destroy();
    document.body.innerHTML = `
      <style>
        .fade { opacity: 0; transition: opacity 200ms linear; }
        .fade.awv-visible { opacity: 1; }
      </style>
      <section class="awv-stagger-container" id="group">
        <div id="plain" class="awv-animate">Plain reveal</div>
        <div class="awv-stagger-container">
          <div class="awv-animate awv-stagger awv-visible">Nested reveal</div>
        </div>
        <div class="awv-stagger awv-visible">Outside the target selector</div>
        <div id="first" class="awv-animate awv-stagger fade" style="transition-delay: 2s !important"><span>First</span></div>
        <div id="second" class="awv-animate awv-stagger fade">Second</div>
      </section>`;
    const { default: animateWhenVisible } = await import('/src/index.js');
    window.delays = {};
    window.checkedDescendantEvent = false;
    window.animator = animateWhenVisible({
      onVisible(el) {
        window.delays[el.id] = el.style.transitionDelay;
        if (el.id === 'first') {
          el.firstElementChild.dispatchEvent(new Event('transitionend', { bubbles: true }));
          window.checkedDescendantEvent = el.style.transitionDelay === '0ms';
        }
      },
    });
  });
  await expect.poll(() => page.evaluate(() => window.delays)).toEqual({
    plain: '',
    first: '0ms',
    second: '100ms',
  });
  expect(await page.evaluate(() => window.checkedDescendantEvent)).toBe(true);
  await expect.poll(() =>
    page.locator('#first').evaluate((el) => ({
      delay: el.style.transitionDelay,
      priority: el.style.getPropertyPriority('transition-delay'),
    }))
  ).toEqual({ delay: '2s', priority: 'important' });
  await expect.poll(() =>
    page.locator('#second').evaluate((el) => el.style.transitionDelay)
  ).toBe('');

  await page.evaluate(() => {
    document.querySelector('#group').insertAdjacentHTML(
      'beforeend',
      '<div id="third" class="awv-animate awv-stagger-slow">Third</div>'
    );
    window.animator.refresh();
  });
  await expect.poll(() => page.evaluate(() => window.delays.third)).toBe('500ms');
  await expect.poll(() =>
    page.locator('#third').evaluate((el) => el.style.transitionDelay)
  ).toBe('');
});

test('the example adds a row from the keyboard and respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/example/index.html');
  await expect(page.locator('.item').first()).toHaveCSS('transition-property', 'none');

  await page.getByRole('button', { name: 'Add New Row' }).press('Enter');
  const items = page.locator('#new-items-container .small-item');
  await expect(items).toHaveCount(5);
  await items.last().scrollIntoViewIfNeeded();
  await expect(items.last()).toHaveClass(/awv-visible/);
  await expect(items.last()).toHaveCSS('transition-property', 'none');
});
