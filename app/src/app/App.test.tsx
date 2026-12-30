import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getServerInfo, getStatistics, listMyPolls, listPublicPolls } from '../api/client';
import * as i18n from '../i18n/i18n';
import { loadMessages } from '../i18n/i18n';
import { applyPreferences, loadPreferences } from '../preferences/preferences';
import App from './App';

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  listMyPolls: vi.fn(),
  listPublicPolls: vi.fn(),
  getServerInfo: vi.fn(),
  getStatistics: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(listMyPolls).mockResolvedValue([]);
  vi.mocked(listPublicPolls).mockResolvedValue([]);
  vi.mocked(getServerInfo).mockReturnValue(new Promise(() => {})); // the form keeps its assumptions
});

afterEach(() => {
  localStorage.clear();
  applyPreferences(loadPreferences());
  window.history.pushState({}, '', '/');
});

function openAt(path: string) {
  window.history.pushState({}, '', path);
  render(<App />);
}

describe('the app', () => {
  it('opens on the home page, with no way back from there', async () => {
    openAt('/');

    expect(await screen.findByRole('heading', { name: 'SUPER VOTE' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Home' })).not.toBeInTheDocument();
  });

  it('leads back home from anywhere else', async () => {
    openAt('/new');

    expect(screen.getByRole('heading', { name: 'Decide together' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Home' }));

    expect(await screen.findByRole('heading', { name: 'SUPER VOTE' })).toBeInTheDocument();
  });

  it('shows the statistics from every page, once their page has loaded', async () => {
    vi.mocked(getStatistics).mockResolvedValue({
      asOf: '2026-10-12T14:00:00Z', polls: 3, openPolls: 1, ballots: 7, voters: 4, places: [], regions: [], days: [],
    });
    openAt('/new');

    await userEvent.click(screen.getByRole('link', { name: 'Statistics' }));

    expect(await screen.findByRole('heading', { name: 'super-vote around the world' })).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: /World map/ })).toBeInTheDocument();
  });

  it('says how results are decided, and cites the research, from every page', async () => {
    openAt('/new');

    await userEvent.click(screen.getByRole('link', { name: 'About and the science behind it' }));

    expect(await screen.findByRole('heading', { name: 'About super-vote' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'A theory of measuring, electing, and ranking' }))
      .toHaveAttribute('href', 'https://doi.org/10.1073/pnas.0702634104');
    expect(screen.getAllByRole('link', { name: /source code/i })[0])
      .toHaveAttribute('href', 'https://github.com/jeanbottein/super-vote');
  });

  it('says what is kept, who sees what, and what super-vote is not for, from every page', async () => {
    openAt('/new');

    // The form says it too, beside the warning that super-vote is not for official votes.
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Privacy and limits' })).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Privacy and limits' }));

    expect(await screen.findByRole('heading', { name: 'Privacy and limits', level: 1 })).toBeInTheDocument();
    for (const heading of ['What it is for', 'What is kept, and for how long', 'Who sees what', 'Limits to know']) {
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    }
    expect(screen.getByText(/until it is deleted, 30 days after it was created at the latest/)).toBeInTheDocument();
  });

  it('says who publishes and hosts super-vote, and where to report a poll, from every page', async () => {
    openAt('/new');

    await userEvent.click(screen.getByRole('link', { name: 'Legal notice' }));

    expect(await screen.findByRole('heading', { name: 'Legal notice', level: 1 })).toBeInTheDocument();
    for (const heading of ['Publisher', 'Host', 'Reporting a poll']) {
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    }
    expect(screen.getByText(/OVH Hosting Inc\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'write to us on GitHub' }))
      .toHaveAttribute('href', 'https://github.com/jeanbottein/super-vote/issues');
  });

  it('says when there is nothing at an address', () => {
    openAt('/nowhere');

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the home page' })).toHaveAttribute('href', '/');
  });
});

describe('the settings', () => {
  it('change how the app looks and votes, at once', async () => {
    openAt('/');

    await userEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const settings = screen.getByRole('dialog', { name: 'Settings' });
    await userEvent.click(within(settings).getByRole('radio', { name: 'Dark' }));
    await userEvent.click(within(settings).getByRole('radio', { name: 'Shades of grey' }));
    await userEvent.click(within(settings).getByRole('radio', { name: 'Envelope' }));

    expect(document.documentElement.dataset.appearance).toBe('dark');
    expect(document.body.dataset.colorblind).toBe('true');
    expect(within(settings).getByText('Fill in your ballot, then submit it in one go.')).toBeInTheDocument();
    expect(loadPreferences()).toMatchObject({ appearance: 'dark', colorblind: true, submission: 'envelope' });
  });

  it('close with their button, and with a tap beside them', async () => {
    openAt('/');

    await userEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Settings' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const settings = screen.getByRole('dialog', { name: 'Settings' });
    fireEvent.click(within(settings).getByRole('group', { name: 'Appearance' }));
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument(); // a tap inside keeps them
    fireEvent.click(settings); // the backdrop is part of the dialog element itself

    expect(screen.queryByRole('dialog', { name: 'Settings' })).not.toBeInTheDocument();
  });
});

describe('the language', () => {
  it("is the device's until one is chosen, in Settings, where each is named in its own words", async () => {
    openAt('/');
    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.dir).toBe('ltr');

    await userEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const picker = within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('combobox', { name: 'Language' });
    expect(within(picker).getByRole('option', { name: 'Français' })).toHaveAttribute('lang', 'fr');
    await userEvent.selectOptions(picker, 'fr');

    expect(await screen.findByRole('dialog', { name: 'Réglages' })).toBeInTheDocument();
    expect(screen.getByText('Les maths disent que c’est plus juste.')).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement.lang).toBe('fr'));
    expect(loadPreferences().language).toBe('fr');
  });

  it('can be switched back from the foot of every page', async () => {
    localStorage.setItem('super-vote.preferences', JSON.stringify({ language: 'fr' }));
    await loadMessages('fr');
    openAt('/new');
    expect(screen.getByRole('heading', { name: 'Décider ensemble' })).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Langue' }), 'en');

    expect(await screen.findByRole('heading', { name: 'Decide together' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Language' })).toHaveDisplayValue('English');
  });

  it('lays the page out right to left in Arabic', async () => {
    openAt('/');

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'ar');

    expect(await screen.findByText('الرياضيات تقول إن هذا أعدل.')).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement.lang).toBe('ar'));
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('says the page is in English while the language wanted is on its way, then switches to it', async () => {
    localStorage.setItem('super-vote.preferences', JSON.stringify({ language: 'it' })); // as another tab would
    openAt('/');
    expect(screen.getByText('Maths says it’s fairer.')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');

    expect(await screen.findByText('La matematica dice che è più giusto.')).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement.lang).toBe('it'));
  });

  it('takes the last language chosen, whichever arrives first, and shows it while it comes', async () => {
    openAt('/');
    const arrivals = new Map<string, () => void>();
    vi.spyOn(i18n, 'loadMessages').mockImplementation(
      (language) => new Promise((resolve) => arrivals.set(language, () => resolve())),
    );
    const picker = () => screen.getByRole('combobox', { name: 'Language' });

    await userEvent.selectOptions(picker(), 'de');
    await userEvent.selectOptions(picker(), 'es');
    expect(picker()).toHaveDisplayValue('Español');

    await act(async () => arrivals.get('es')!());
    await act(async () => arrivals.get('de')!());
    expect(loadPreferences().language).toBe('es');
  });

  it('stays as it is when the language cannot be fetched', async () => {
    openAt('/');
    const fetching = vi.spyOn(i18n, 'loadMessages').mockRejectedValueOnce(new Error('offline'));

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'de');

    expect(fetching).toHaveBeenCalled();
    expect(screen.getByRole('combobox', { name: 'Language' })).toHaveDisplayValue('English');
    expect(loadPreferences().language).toBeNull();
  });
});
