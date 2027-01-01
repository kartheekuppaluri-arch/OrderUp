import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AppRoutes, DemoKitchen } from './App';
import { useKitchenStore } from '@/store/useKitchenStore';

// The kitchen is downloaded separately; have it here before each test looks at it
beforeAll(() => DemoKitchen.preload());

function renderAt(initialRoute: string) {
  return render(
    <MotionConfig reducedMotion="always">
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppRoutes />
      </MemoryRouter>
    </MotionConfig>,
  );
}

describe('ORDER UP Phase 1 & Phase 2 Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useKitchenStore.getState().resetDemoData();
  });

  it('renders the landing page with hero headline, CTA, and interactive preview', () => {
    renderAt('/');

    expect(screen.getByText('Your club.')).toBeInTheDocument();
    expect(screen.getByText('Zero missed orders.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enter the Kitchen/i })).toBeInTheDocument();
    expect(screen.getByText('Bring every order into one kitchen.')).toBeInTheDocument();
  });

  it('advances an order ticket in the interactive landing preview', () => {
    renderAt('/');

    const startButtons = screen.getAllByRole('button', { name: /Start cooking/i });
    const initialCount = startButtons.length;
    expect(initialCount).toBeGreaterThan(0);

    fireEvent.click(startButtons[0]);

    const updatedButtons = screen.getAllByRole('button', { name: /Start cooking/i });
    expect(updatedButtons.length).toBe(initialCount - 1);
  });

  it('renders the /app shell with VIT Tech Collective workspace and all 6 navigation routes', () => {
    renderAt('/app');

    expect(screen.getAllByText('VIT Tech Collective').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kitchen' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Crew' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kitchen Intelligence' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Message Decoder' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument();
  });

  it('renders Kitchen Intelligence and Message Decoder with live approval flow', () => {
    renderAt('/app/intelligence');
    expect(screen.getByText('Kitchen Rush Score')).toBeInTheDocument();
    expect(screen.getByText('Workspace Analytics')).toBeInTheDocument();

    renderAt('/app/decoder');
    fireEvent.click(screen.getByRole('button', { name: /Load example/i }));
    fireEvent.click(screen.getByRole('button', { name: /Analyse Messages/i }));

    const createBtn = screen.getByRole('button', { name: /Create selected orders/i });
    const countBefore = useKitchenStore.getState().orders.length;
    fireEvent.click(createBtn);

    const countAfter = useKitchenStore.getState().orders.length;
    expect(countAfter).toBeGreaterThan(countBefore);
  });

  it('creates an order on the Kitchen page and updates the board', () => {
    renderAt('/app/kitchen');

    fireEvent.click(screen.getByRole('button', { name: /New Order/i }));
    fireEvent.change(screen.getByLabelText(/Order Title/i), {
      target: { value: 'Verify stage audio cables' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create Order/i }));

    expect(screen.getByText('Verify stage audio cables')).toBeInTheDocument();
    expect(
      useKitchenStore.getState().orders.some((o) => o.title === 'Verify stage audio cables'),
    ).toBe(true);
  });

  it('filters orders on the Kitchen page and moves an order to Served', () => {
    renderAt('/app/kitchen');

    const searchInput = screen.getByPlaceholderText(/Search title, #ORD/i);
    fireEvent.change(searchInput, { target: { value: 'ORD-101' } });
    expect(screen.getByText('Confirm auditorium booking & AV rig')).toBeInTheDocument();
    expect(screen.queryByText('Publish registration form')).not.toBeInTheDocument();

    const statusSelect = screen.getByLabelText(/Change status for Confirm auditorium booking/i);
    fireEvent.change(statusSelect, { target: { value: 'served' } });

    const updated = useKitchenStore.getState().orders.find((o) => o.ticketNumber === 'ORD-101');
    expect(updated?.status).toBe('served');
  });

  it('adds a crew member via ghost card and safely removes a member via overflow menu', () => {
    renderAt('/app/crew');

    // Summary strip shows live counts
    expect(screen.getByText('05 CREW')).toBeInTheDocument();

    // Skill tag +N overflow chip (demo crew have 5 skills, max 3 shown + "+2")
    expect(screen.getAllByText('+2').length).toBeGreaterThan(0);

    // Ghost card opens Add Crew Member modal
    fireEvent.click(screen.getByRole('button', { name: /\+ ADD CHEF/i }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Full Name/i), { target: { value: 'Neha Verma' } });
    fireEvent.change(within(dialog).getByLabelText(/Role/i), { target: { value: 'Hospitality Lead' } });
    fireEvent.change(within(dialog).getByLabelText(/Specialty/i), { target: { value: 'Speaker Care' } });
    fireEvent.change(within(dialog).getByLabelText(/Skills/i), { target: { value: 'Hospitality, Travel' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Add Chef/i }));

    expect(screen.getByText('Neha Verma')).toBeInTheDocument();
    expect(screen.getByText('06 CREW')).toBeInTheDocument();

    // Remove via three-dot overflow menu
    const orderCountBefore = useKitchenStore.getState().orders.length;
    fireEvent.click(screen.getByRole('button', { name: /Actions for Meera Rao/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Delete member/i }));
    fireEvent.click(screen.getByRole('button', { name: /Remove Chef/i }));

    expect(screen.queryByText('Meera Rao')).not.toBeInTheDocument();
    expect(useKitchenStore.getState().orders.length).toBe(orderCountBefore);
  });

  it('supports Crew search, OVERDUE/AVAILABLE quick filters, and sorting', () => {
    renderAt('/app/crew');

    // Search by skill
    const searchInput = screen.getByPlaceholderText(/Search name, role, or skill/i);
    fireEvent.change(searchInput, { target: { value: 'Figma' } });
    expect(screen.getByText('Meera Rao')).toBeInTheDocument();
    expect(screen.queryByText('Karthik Menon')).not.toBeInTheDocument();

    // Clear and filter by OVERDUE
    fireEvent.click(screen.getByRole('button', { name: /Clear/i }));
    fireEvent.click(screen.getByRole('button', { name: 'OVERDUE' }));
    expect(screen.getByText('Karthik Menon')).toBeInTheDocument();
    expect(screen.queryByText('Meera Rao')).not.toBeInTheDocument();

    // Filter by AVAILABLE (includes IDLE Ananya Iyer)
    fireEvent.click(screen.getByRole('button', { name: 'AVAILABLE' }));
    expect(screen.getByText('Ananya Iyer')).toBeInTheDocument();
    expect(screen.getByText('IDLE')).toBeInTheDocument();

    // Sort by highest workload first
    fireEvent.click(screen.getByRole('button', { name: 'ALL' }));
    fireEvent.change(screen.getByLabelText(/Sort crew members/i), {
      target: { value: 'workload-desc' },
    });
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings[0]).toBe('Rahul Sharma');
  });

  it("renders The 86'd Board, Grease-Pencil LATE stamp on overdue orders, and Z-Report modal on Kitchen", () => {
    renderAt('/app/kitchen');

    expect(screen.getByText("The 86'd Board")).toBeInTheDocument();
    // The demo opens with one blocked order; clearing it empties the board
    expect(screen.getByText('1 Blocked')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Unblock/i }));
    expect(screen.getByText(/Kitchen is clear/i)).toBeInTheDocument();
    // Overdue demo orders show the LATE grease-pencil stamp
    expect(screen.getAllByLabelText('Overdue order').length).toBeGreaterThan(0);

    // Open Z-Report modal
    fireEvent.click(screen.getByRole('button', { name: /Z-Report/i }));
    expect(screen.getByText('End-of-Shift Z-Report')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Copy for Chat/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Print Report/i })).toBeInTheDocument();
  });

  it('keeps an unmatched decoder draft without a project until the user picks one', () => {
    renderAt('/app/decoder');
    fireEvent.change(screen.getByLabelText('Group chat messages'), {
      target: { value: 'Meera: Rahul please buy and send the snacks by Friday' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Analyse Messages/i }));
    expect(screen.getByLabelText('Project')).toHaveValue('');
    expect(screen.getByLabelText('Chef')).toHaveDisplayValue('Rahul Sharma');

    const countBefore = useKitchenStore.getState().orders.length;
    const approve = screen.getByRole('button', { name: /Create selected orders/i });
    fireEvent.click(approve);
    expect(screen.getByText('Please select a project.')).toBeInTheDocument();
    expect(useKitchenStore.getState().orders).toHaveLength(countBefore);

    fireEvent.change(screen.getByLabelText('Project'), { target: { value: 'proj-recruitment' } });
    fireEvent.click(approve);
    const { orders } = useKitchenStore.getState();
    expect(orders).toHaveLength(countBefore + 1);
    expect(orders.some((o) => /snacks/.test(o.title) && o.projectId === 'proj-recruitment')).toBe(
      true,
    );
  });

  it('includes custom templates in the exported file', async () => {
    const custom = useKitchenStore
      .getState()
      .createTemplateFromProject('proj-techfest', 'Fest Playbook', 'Yearly checklist');
    let exported: Blob | undefined;
    URL.createObjectURL = (blob) => {
      exported = blob as Blob;
      return 'blob:test';
    };
    URL.revokeObjectURL = () => {};
    renderAt('/app/settings');
    fireEvent.click(screen.getByRole('button', { name: /Export/i }));

    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(exported!);
    });
    expect(JSON.parse(text).data.templates).toContainEqual(custom);
  });

  it('tells the user about a damaged save and only discards it after confirmation', () => {
    useKitchenStore.setState({
      recovery: {
        outcome: 'partial',
        issues: ['Order "ORD-102" could not be read and was left out.'],
        copies: ['{damaged'],
        preserved: true,
      },
    });
    renderAt('/app');
    expect(screen.getByRole('alert')).toHaveTextContent('ORD-102');

    fireEvent.click(screen.getByRole('button', { name: 'Discard original' }));
    expect(useKitchenStore.getState().recovery).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Discard Original' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(useKitchenStore.getState().recovery).toBeNull();
  });
});
