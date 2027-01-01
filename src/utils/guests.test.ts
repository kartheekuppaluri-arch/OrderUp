import { expect, it } from 'vitest';
import { encode } from 'uqr';
import jsQR from 'jsqr';
import { guestSheet, newSecret, ticketIn, type GuestBook } from './guests';

it('makes secrets that the server accepts and nobody can guess', () => {
  const made = new Set(Array.from({ length: 200 }, newSecret));
  expect(made.size).toBe(200);
  for (const one of made) expect(one).toMatch(/^[A-Za-z0-9_-]{40}$/);
});

it('sends only what can be a ticket, never other codes people hold up', () => {
  expect(ticketIn(' AbCdEfGhIjKlMnOpQrStUv_- ')).toBe('AbCdEfGhIjKlMnOpQrStUv_-');
  for (const other of ['', 'https://example.test/ticket#abc', 'upi://pay?pa=someone@bank', 'AbCdEfGhIjKlMnOpQrStUv_-x']) expect(ticketIn(other)).toBeNull();
});

it('draws codes that a reader reads back', () => {
  for (let round = 0; round < 20; round += 1) {
    const text = newSecret().slice(0, 24);
    const { data, size } = encode(text, { ecc: 'M', border: 4 });
    const side = size * 4;
    const pixels = new Uint8ClampedArray(side * side * 4);
    for (let y = 0; y < side; y += 1) for (let x = 0; x < side; x += 1) pixels.fill(data[y >> 2][x >> 2] ? 0 : 255, (y * side + x) * 4, (y * side + x) * 4 + 3);
    expect(jsQR(pixels, side, side)?.data).toBe(text);
  }
});

it('makes a spreadsheet that cannot run anything a guest typed', () => {
  const book: GuestBook = { cancelled: 0, passes: [], guests: [{ id: 'a', number: 1, name: '=HYPERLINK("x")', email: 'a@example.test', answers: { food: 'Veg, please' }, state: 'going', signed_up_at: '', in_at: null }] };
  const lines = guestSheet(book, [{ id: 'food', label: 'Food', kind: 'text' }]).replace('\uFEFF', '').trim().split('\r\n');
  expect(lines[0]).toBe('Number,Name,Email,Place,Came,Food');
  expect(lines[1]).not.toMatch(/,"?=/);
  expect(lines[1]).toContain('"Veg, please"');
});
