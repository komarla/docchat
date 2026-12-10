import { test, expect, type Page, type Browser } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';

const SHOTS = process.env.SHOTS_DIR ?? '/tmp/docchat-shots';
fs.mkdirSync(SHOTS, { recursive: true });
const shot = async (p: Page, name: string) => {
  await p.addStyleTag({ content: 'nextjs-portal { display: none !important; }' }); // hide the dev-only Next.js badge
  await p.waitForTimeout(450); // let enter animations finish
  await p.screenshot({ path: path.join(SHOTS, name + '.png') });
};
const email = `e2e${Date.now()}@test.dev`;
const PASSWORD = 'correct-horse-battery';

async function signup(page: Page, mail: string) {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(mail);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).last().click();
  await expect(page.getByRole('heading', { name: 'Ask your documents anything' })).toBeVisible();
}
async function upload(page: Page, name: string, content: string | Buffer, mimeType = 'text/plain') {
  await page.getByTestId('file-input').setInputFiles({ name, mimeType, buffer: Buffer.isBuffer(content) ? content : Buffer.from(content) });
}
async function ask(page: Page, q: string) {
  await page.getByLabel('Ask about your documents').fill(q);
  await page.keyboard.press('Enter');
}

test.describe.serial('DocChat end to end', () => {
  let page: Page;
  test.beforeAll(async ({ browser }) => { page = await browser.newPage(); });
  test.afterAll(async () => { await page.close(); });

  test('landing page and validation', async () => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible();
    await shot(page, '01-auth');
    await page.getByLabel('Email', { exact: true }).fill('not-an-email');
    await page.getByLabel('Password', { exact: true }).fill('short');
    await page.getByRole('button', { name: 'Create account' }).last().click();
    await expect(page.locator('form [role=alert]')).toBeVisible();
    await page.getByRole('tab', { name: 'Sign in' }).click();
    await page.getByLabel('Email', { exact: true }).fill('nobody@test.dev');
    await page.getByLabel('Password', { exact: true }).fill('wrong-password-123');
    await page.getByRole('button', { name: 'Sign in' }).last().click();
    await expect(page.locator('form [role=alert]')).toContainText('Invalid credentials');
  });

  test('sign up shows the empty state with an upload prompt', async () => {
    await signup(page, email);
    await expect(page.getByText('Start by uploading a file')).toBeVisible();
    await shot(page, '02-empty');
  });

  test('upload a PDF, it becomes ready, suggestions appear', async () => {
    await upload(page, 'pricing.pdf', fs.readFileSync(path.join(__dirname, 'fixtures/pricing.pdf')), 'application/pdf');
    await expect(page.getByText('Ready', { exact: true }).first()).toBeVisible({ timeout: 120_000 });
    await expect(page.getByRole('button', { name: 'Summarise my documents' })).toBeVisible();
    await shot(page, '03-ready');
  });

  test('cited answer from the table, source panel highlights the quote', async () => {
    await ask(page, 'How much is the Pro plan per seat and how many seats does it include?');
    await expect(page.getByText('Searching your documents…')).toBeVisible();
    await expect(page.getByRole('button', { name: /Open source 1/ }).first()).toBeVisible({ timeout: 90_000 });
    const answer = page.locator('p', { hasText: '$29' }).first();
    await expect(answer).toContainText('5');
    await page.getByRole('button', { name: /Open source/ }).first().click();
    await expect(page.getByRole('complementary', { name: 'Source' })).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Source' }).locator('mark')).toBeVisible();
    await shot(page, '04-answer-source');
    await page.getByRole('button', { name: 'Close source' }).click();
    await expect(page.getByRole('complementary', { name: 'Source' })).toBeHidden();
  });

  test('out-of-scope question is refused', async () => {
    await ask(page, 'Who won the 2018 World Cup?');
    await expect(page.getByText("I couldn't find that in your documents.").last()).toBeVisible({ timeout: 90_000 });
    await shot(page, '05-refusal');
  });

  test('a new version replaces the old one in answers', async () => {
    await upload(page, 'policy.txt', 'Refund window: customers have 14 days to request a refund.');
    await expect(page.getByText('policy.txt', { exact: true })).toBeVisible();
    await expect(page.getByText('Ready', { exact: true })).toHaveCount(2, { timeout: 120_000 });
    await upload(page, 'policy.txt', 'Refund window: customers have 30 days to request a refund.');
    await expect(page.getByText('2 versions')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('Ready', { exact: true })).toHaveCount(2, { timeout: 120_000 });
    await page.getByText('2 versions').click();
    await expect(page.getByText('superseded')).toBeVisible();
    await page.getByRole('button', { name: 'New chat' }).click();
    await ask(page, 'What is the refund window in days?');
    await expect(page.getByRole('button', { name: /Open source 1/ }).first()).toBeVisible({ timeout: 90_000 });
    const body = await page.locator('main, body').innerText();
    expect(body).toContain('30');
    expect(body).not.toMatch(/14 days/);
    await shot(page, '06-versions');
  });

  test('another user sees none of it', async ({ browser }: { browser: Browser }) => {
    const ctx = await browser.newContext();
    const other = await ctx.newPage();
    await signup(other, `other${Date.now()}@test.dev`);
    await expect(other.getByText('No documents yet.')).toBeVisible();
    await ask(other, 'How much is the Pro plan per seat?');
    await expect(other.getByText("I couldn't find that in your documents.").last()).toBeVisible({ timeout: 90_000 });
    await ctx.close();
  });

  test('deleting a document removes it and its answers', async () => {
    await page.getByRole('button', { name: 'Delete pricing.pdf' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await shot(page, '07-confirm-delete');
    await page.getByRole('button', { name: 'Delete permanently' }).click();
    await expect(page.getByText('pricing.pdf', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'New chat' }).click();
    await ask(page, 'How much is the Pro plan per seat?');
    await expect(page.getByText("I couldn't find that in your documents.").last()).toBeVisible({ timeout: 90_000 });
  });

  test('mobile layout', async ({ browser }: { browser: Browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2 });
    const m = await ctx.newPage();
    await m.goto('/');
    await m.getByRole('tab', { name: 'Sign in' }).click();
    await m.getByLabel('Email', { exact: true }).fill(email);
    await m.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await m.getByRole('button', { name: 'Sign in' }).last().click();
    await expect(m.getByRole('heading', { name: 'Ask your documents anything' })).toBeVisible();
    await shot(m, '08-mobile-chat');
    await m.getByRole('button', { name: 'Library' }).click();
    await expect(m.getByText('policy.txt', { exact: true })).toBeVisible();
    await m.waitForTimeout(500);
    await shot(m, '09-mobile-library');
    await ctx.close();
  });

  test('sign out returns to the auth screen', async () => {
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible();
  });
});
