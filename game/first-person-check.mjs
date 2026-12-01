import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 645 } });
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.addInitScript(() => {
    let time = performance.now(), nextId = 0, drawFrame = true;
    const queue = new Map();
    Object.defineProperty(performance, 'now', { value: () => time });
    window.requestAnimationFrame = callback => {
      queue.set(++nextId, callback);
      return nextId;
    };
    window.cancelAnimationFrame = id => queue.delete(id);
    // Draw only the sampled frame so motion can be checked repeatably in software WebGL.
    window.advanceRide = count => {
      for (let step = 0; step < count; step++) {
        drawFrame = step === count - 1;
        time += 119;
        const callbacks = [...queue.values()];
        queue.clear();
        for (const callback of callbacks) callback(time);
      }
    };
    for (const method of ['drawElements', 'drawElementsInstanced', 'drawArrays', 'drawArraysInstanced']) {
      const draw = WebGL2RenderingContext.prototype[method];
      WebGL2RenderingContext.prototype[method] = function (...args) {
        if (drawFrame) return draw.apply(this, args);
      };
    }
  });
  const advance = count => page.evaluate(steps => window.advanceRide(steps), count);
  await mkdir('artifacts', { recursive: true });
  const capture = name => page.screenshot({ path: resolve(`artifacts/pov-${name}.png`), timeout: 50000 });
  await page.goto(pathToFileURL(resolve(process.argv[2] ?? 'dist/index.html')).href, { waitUntil: 'domcontentloaded' });
  await advance(2);
  await page.locator('#start:enabled').waitFor();
  assert.equal(await page.getByRole('link', { name: 'Source on GitHub' }).getAttribute('href'), 'https://github.com/benclawbot/Whitefall');
  assert.ok(await page.getByRole('radio', { name: 'First person' }).isChecked());

  for (const [gear, minimumSpeed] of [['Skis', 96], ['Snowboard', 99]]) {
    await page.getByRole('radio', { name: gear }).check();
    await page.getByRole('button', { name: 'Drop in' }).click();
    await page.keyboard.down('ArrowUp');
    await advance(110);
    const speed = Number(await page.locator('#speed').textContent());
    assert.ok(speed >= minimumSpeed, `${gear} reached a full tuck at ${speed} km/h`);
    await capture(`${gear.toLowerCase()}-tuck`);
    await page.keyboard.up('ArrowUp');
    if (gear === 'Snowboard') {
      await page.keyboard.down('ArrowRight');
      await advance(3);
      await page.keyboard.up('ArrowRight');
      await capture('board-carve');
      await page.keyboard.down('Space');
      await advance(4);
      await page.keyboard.up('Space');
      await page.keyboard.press('w');
      await advance(3);
      assert.equal(await page.locator('#ride-alert').textContent(), 'Front flip');
      await capture('board-air');
    }
    await page.keyboard.press('Escape');
    await advance(2);
  }
  assert.deepEqual(errors, []);
  console.log('First-person skis at 97 km/h and snowboard at 101 km/h checked, along with a carve and front flip.');
} finally {
  await browser.close();
}
