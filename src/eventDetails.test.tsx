import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { readFileSync } from 'node:fs';
import { AppRoutes, DemoKitchen } from './App';
import { useHolidayStore } from '@/store/useHolidayStore';
import { useKitchenStore } from '@/store/useKitchenStore';
import { clearWeatherCache } from '@/services/weatherService';
import { addDaysToIsoDate } from '@/utils/dateUtils';

// The kitchen is downloaded separately; have it here before each test looks at it
beforeAll(() => DemoKitchen.preload());

const kitchen = () => useKitchenStore.getState();
const techfest = () => kitchen().projects[0];

function openApp(route: string) {
  return render(
    <MotionConfig reducedMotion="always">
      <MemoryRouter initialEntries={[route]}>
        <AppRoutes />
      </MemoryRouter>
    </MotionConfig>,
  );
}
function openEvent(tab?: string) {
  openApp('/app');
  fireEvent.click(screen.getByRole('button', { name: /^Date for TechFest '26/ }));
  const dialog = screen.getByRole('dialog');
  if (tab) fireEvent.click(within(dialog).getByRole('tab', { name: tab }));
  return within(dialog);
}
function replyWith(routes: Record<string, () => Response>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const match = Object.keys(routes).find((part) => String(input).includes(part));
    if (!match) throw new TypeError('offline');
    return routes[match]();
  });
}
const json = (body: unknown) => new Response(JSON.stringify(body));
const png = () => new Response(new Blob(['x'], { type: 'image/png' }), { headers: { 'Content-Type': 'image/png' } });
const reads = (data: string) => () => json([{ symbol: [{ data }] }]);

beforeEach(() => {
  window.localStorage.clear();
  clearWeatherCache();
  useHolidayStore.setState({ results: {}, loading: {} });
  kitchen().resetDemoData();
  URL.createObjectURL = vi.fn(() => 'blob:qr');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Event details', () => {
  it('shows the schedule, says when holidays are missing, and moves between tabs by keyboard', async () => {
    replyWith({ 'free/holidays?': () => new Response('{}', { status: 400 }) });
    const dialog = openEvent();
    expect(dialog.getByText('Mid-semester exams', { selector: 'li span' })).toBeInTheDocument();
    expect(await dialog.findByText(/no public holidays on file/)).toBeInTheDocument();
    fireEvent.keyDown(dialog.getByRole('tab', { name: 'Schedule' }), { key: 'ArrowRight' });
    expect(dialog.getByRole('tab', { name: 'Calendar' })).toHaveAttribute('aria-selected', 'true');
    const link = dialog.getByRole('link', { name: 'Add event day in Google' });
    expect(link).toHaveAttribute('href', expect.stringContaining('calendar.google.com/calendar/render'));
    expect(dialog.queryByRole('button', { name: /Connect Google/ })).not.toBeInTheDocument();
    fireEvent.keyDown(dialog.getByRole('tab', { name: 'Calendar' }), { key: 'ArrowRight' });
    expect(dialog.getByRole('tab', { name: 'Venue' })).toHaveAttribute('aria-selected', 'true');
  });

  it('searches only on request, pins the venue, and feeds its coordinates to the weather', async () => {
    const day = addDaysToIsoDate(14);
    const spy = replyWith({
      'nominatim': () => json([{ lat: '12.97', lon: '79.16', name: 'VIT', display_name: 'VIT, Vellore, India', osm_type: 'way', osm_id: 5 }]),
      'api.open-meteo.com': () => json({ daily: { time: [day], weather_code: [0], temperature_2m_max: [31], temperature_2m_min: [21], precipitation_probability_max: [5] } }),
    });
    const searches = () => spy.mock.calls.filter(([url]) => String(url).includes('nominatim'));
    const dialog = openEvent('Venue');
    fireEvent.change(dialog.getByLabelText('Find the venue'), { target: { value: 'VIT Vellore' } });
    expect(searches()).toHaveLength(0);
    fireEvent.click(dialog.getByRole('button', { name: 'Search' }));
    fireEvent.click(await dialog.findByRole('button', { name: /VIT, Vellore, India/ }, { timeout: 3000 }));

    expect(techfest()).toMatchObject({ latitude: 12.97, longitude: 79.16, venue: { name: 'VIT', osmId: 5 } });
    expect(techfest().location).toBe('Main Auditorium & Courtyard');
    expect(dialog.getByTitle('Map of VIT')).toBeInTheDocument();
    expect(dialog.getByRole('link', { name: 'OpenStreetMap contributors' })).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
    expect(await dialog.findByText('Clear sky')).toBeInTheDocument();
    const weatherCall = spy.mock.calls.map(([url]) => String(url)).filter((url) => url.includes('open-meteo')).pop();
    expect(weatherCall).toContain('latitude=12.97&longitude=79.16');

    fireEvent.click(dialog.getByRole('button', { name: 'Remove' }));
    expect(techfest().venue).toBeUndefined();
  });

  it('explains when no venue is found', async () => {
    replyWith({ nominatim: () => json([]) });
    const dialog = openEvent('Venue');
    fireEvent.change(dialog.getByLabelText('Find the venue'), { target: { value: 'zzz nowhere' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Search' }));
    expect(await dialog.findByText(/No place found/, undefined, { timeout: 3000 })).toBeInTheDocument();
  });

  it('goes from registration link to a tested, printable code without retyping', async () => {
    replyWith({ 'create-qr-code': png, 'read-qr-code': reads('https://forms.gle/abc') });
    const print = vi.fn();
    vi.stubGlobal('print', print);
    const dialog = openEvent('Registration');
    fireEvent.click(dialog.getByRole('button', { name: 'Generate QR Code' }));
    expect(dialog.getByRole('alert')).toHaveTextContent('Add the registration link first.');

    fireEvent.change(dialog.getByLabelText('Registration link'), { target: { value: 'forms.gle/abc' } });
    fireEvent.change(dialog.getByLabelText(/Instructions/), { target: { value: 'Bring your ID.' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Generate QR Code' }));
    expect(techfest().registration).toEqual({ url: 'https://forms.gle/abc', instructions: 'Bring your ID.' });

    const qr = within(screen.getByRole('dialog', { name: 'QR Code' }));
    expect(await qr.findByText(/Scan test passed/)).toBeInTheDocument();
    const sheet = document.querySelector('.print-sheet') as HTMLElement;
    for (const text of ["TechFest '26", 'Scan to register', 'Bring your ID.', 'https://forms.gle/abc']) {
      expect(within(sheet).getByText(text)).toBeInTheDocument();
    }
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('techfest-26-qr.png');
    });
    fireEvent.click(qr.getByRole('button', { name: 'PNG' }));
    expect(click).toHaveBeenCalledOnce();
    fireEvent.click(qr.getByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalledOnce();

    // An outdated code can no longer be printed or saved
    fireEvent.change(qr.getByLabelText('Link or text'), { target: { value: 'https://other.com' } });
    expect(qr.queryByRole('button', { name: 'Print' })).not.toBeInTheDocument();
    expect(qr.getByRole('button', { name: 'Update QR Code' })).toBeInTheDocument();
  });

  it('recovers from a failed service and from a picture that will not load', async () => {
    replyWith({});
    openApp('/app/settings');
    fireEvent.click(screen.getByRole('button', { name: 'Make a QR Code' }));
    const qr = within(screen.getByRole('dialog', { name: 'QR Code' }));
    fireEvent.change(qr.getByLabelText('Link or text'), { target: { value: 'Gate 2' } });
    fireEvent.click(qr.getByRole('button', { name: 'Generate QR Code' }));
    expect(await qr.findByText(/could not be reached/)).toBeInTheDocument();
    replyWith({ 'create-qr-code': png, 'read-qr-code': reads('Gate 2') });
    fireEvent.click(qr.getByRole('button', { name: 'Generate QR Code' }));
    fireEvent.error(await qr.findByRole('img', { name: 'QR code for Gate 2' }));
    expect(qr.getByText(/could not be shown/)).toBeInTheDocument();
    expect(qr.queryByRole('button', { name: 'Print' })).not.toBeInTheDocument();
  });

  it('prints only the open sheet', () => {
    const css = readFileSync('src/index.css', 'utf8');
    expect(css).toContain('body:has(.print-sheet)');
    expect(css).not.toContain('z-report-printable');
  });
});

describe('holiday warnings around the app', () => {
  const holiday = (date: string) => ({ holidays: [{ date, name: { en: 'Founders Day' } }] });
  const COUNTRIES = {
    countries: [
      { code: 'IN', name: 'India', regions: [{ code: 'IN-KA', name: 'Karnataka' }, { code: 'IN-TN', name: 'Tamil Nadu' }] },
      { code: 'SG', name: 'Singapore', regions: [] },
    ],
  };

  it('adds a closed date in Settings and warns on the board and in Kitchen Intelligence', async () => {
    replyWith({ 'free/holidays?': () => new Response('{}', { status: 400 }) });
    const view = openApp('/app/settings');
    expect(await screen.findByText(/has nothing for India/)).toBeInTheDocument();
    const form = within(screen.getByRole('form', { name: 'Add closed dates' }));
    fireEvent.click(form.getByRole('button', { name: 'Add dates' }));
    expect(form.getAllByRole('alert')).toHaveLength(2);
    fireEvent.change(form.getByLabelText('Name'), { target: { value: 'Campus shut' } });
    fireEvent.change(form.getByLabelText('First day'), { target: { value: addDaysToIsoDate(2) } });
    fireEvent.click(form.getByRole('button', { name: 'Add dates' }));
    expect(screen.getByText('Campus shut')).toBeInTheDocument();
    view.unmount();

    const dueDates = kitchen().orders.map((o) => o.dueDate);
    const board = openApp('/app/kitchen');
    expect(screen.getAllByText('Falls on Campus shut:').length).toBeGreaterThan(0);
    board.unmount();
    openApp('/app/intelligence');
    expect(screen.getByText(/falls? on a holiday or closed date/)).toBeInTheDocument();
    expect(kitchen().orders.map((o) => o.dueDate)).toEqual(dueDates);
  });

  it('uses real holidays for the chosen country and marks the event date', async () => {
    const spy = replyWith({ 'country=SG': () => json(holiday(techfest().deadline)) });
    kitchen().setHolidayPlace('SG');
    openApp('/app');
    expect((await screen.findAllByText(/On Founders Day/)).length).toBeGreaterThan(0);
    await waitFor(() => expect(spy.mock.calls.some(([url]) => String(url).includes('country=SG'))).toBe(true));
  });

  it('keeps working, with a retry, when the holiday service is down', async () => {
    replyWith({});
    openApp('/app/settings');
    expect(await screen.findByText(/could not be loaded/)).toBeInTheDocument();
    replyWith({ 'free/holidays?': () => json(holiday(addDaysToIsoDate(1))) });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/Next public holiday: Founders Day/)).toBeInTheDocument();
  });

  it('lets the club choose its country and state, and credits the source', async () => {
    const spy = replyWith({ 'holidays/countries': () => json(COUNTRIES), 'free/holidays?': () => json(holiday(addDaysToIsoDate(1))) });
    openApp('/app/settings');
    fireEvent.change(await screen.findByLabelText('State or region'), { target: { value: 'IN-KA' } });
    expect(kitchen().workspace.holidayRegion).toBe('IN-KA');
    await waitFor(() => expect(spy.mock.calls.some(([url]) => String(url).includes('region=IN-KA'))).toBe(true));
    expect(await screen.findByRole('link', { name: /TurnShift/ })).toHaveAttribute('href', 'https://turnshift.app/tools/holidays');
    fireEvent.change(screen.getByLabelText('Public holidays for'), { target: { value: 'SG' } });
    expect(kitchen().workspace).toMatchObject({ holidayCountry: 'SG', holidayRegion: undefined });
    expect(screen.queryByLabelText('State or region')).not.toBeInTheDocument();
  });

  it('says plainly when Google is not set up', () => {
    replyWith({});
    openApp('/app/settings');
    expect(screen.getByText('Not set up')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Connect Google Calendar' })).not.toBeInTheDocument();
    expect(document.querySelector('script[src*="accounts.google.com"]')).toBeNull();
  });
});

describe('finding the event tools', () => {
  it('puts the next event on Overview, each fact with a way into its tab', () => {
    replyWith({});
    openApp('/app');
    const desk = within(screen.getByRole('region', { name: /^Next up/ }));
    for (const [button, tab] of [
      ['Check holidays', 'Schedule'],
      ['Add to calendar', 'Calendar'],
      ['Find the venue', 'Venue'],
      ['Add sign-up link', 'Registration'],
    ]) {
      fireEvent.click(desk.getByRole('button', { name: button }));
      const dialog = within(screen.getByRole('dialog'));
      expect(dialog.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
      fireEvent.click(dialog.getByRole('button', { name: /close/i }));
    }
  });

  it('opens the right tab from a project card, the board and the landing page', async () => {
    replyWith({});
    let view = openApp('/app');
    fireEvent.click(screen.getByRole('button', { name: /^Sign-up for TechFest '26/ }));
    expect(screen.getByRole('tab', { name: 'Registration' })).toHaveAttribute('aria-selected', 'true');
    view.unmount();

    kitchen().setSelectedProjectId(techfest().id);
    view = openApp('/app/kitchen');
    fireEvent.click(screen.getByRole('button', { name: 'Event details' }));
    expect(within(screen.getByRole('dialog')).getByText("TechFest '26")).toBeInTheDocument();
    view.unmount();

    openApp('/');
    fireEvent.click(screen.getByRole('link', { name: 'Find a venue in the demo' }));
    expect(await screen.findByRole('tab', { name: 'Venue' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('landing page event showcase', () => {
  it('checks a chosen day with the real schedule rules, without using the network', () => {
    const spy = replyWith({});
    openApp('/');
    const days = within(screen.getByRole('group', { name: 'Choose a day for the sample event' }));
    expect(screen.getByText('23 January is clear.')).toBeInTheDocument();
    fireEvent.click(days.getByRole('button', { name: '15 January, Pongal' }));
    expect(screen.getByText(/15 January is Pongal\./)).toBeInTheDocument();
    fireEvent.click(days.getByRole('button', { name: '20 January, Exam week' }));
    expect(screen.getByText(/20 January is Exam week\./)).toBeInTheDocument();
    expect(days.getByRole('button', { name: '4 January' })).toBeDisabled();
    expect(spy).not.toHaveBeenCalled();
  });

  it('credits the map, calls its forecast an example, and links every section it names', () => {
    openApp('/');
    expect(screen.getAllByRole('link', { name: /OpenStreetMap contributors/ })[0]).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
    expect(screen.getByText(/^Example forecast/)).toBeInTheDocument();
    for (const link of document.querySelectorAll('a[href^="#"]')) {
      expect(document.querySelector(link.getAttribute('href')!)).not.toBeNull();
    }
  });
});
