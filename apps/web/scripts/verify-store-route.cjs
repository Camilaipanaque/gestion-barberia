// Read-only browser check for the public store route and product API.
const { chromium } = require('../../../e2e/node_modules/@playwright/test');

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:5173/');
    const storeLink = page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Tienda' });
    if (await storeLink.getAttribute('href') !== '/tienda') throw new Error('El enlace Tienda no apunta a /tienda.');

    const catalogResponsePromise = page.waitForResponse((response) => response.url().endsWith('/api/publico/productos'));
    await storeLink.click();
    await page.waitForURL('**/tienda');
    await page.getByRole('heading', { name: 'Tienda de productos' }).waitFor();
    const catalogResponse = await catalogResponsePromise;
    const products = await catalogResponse.json();
    if (!catalogResponse.ok() || !Array.isArray(products)) throw new Error('La API pública de productos no respondió con una lista.');
    if (await page.locator('nav[aria-label="Navegación principal"] a[aria-current="page"]').getAttribute('href') !== '/tienda') {
      throw new Error('El menú no marca Tienda como la sección actual.');
    }
    console.log(JSON.stringify({ route: 'PASS', menuLink: 'PASS', publicApiStatus: catalogResponse.status(), productCount: products.length }));
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(JSON.stringify({ verification: 'FAIL', message: error.message }));
  process.exitCode = 1;
});
