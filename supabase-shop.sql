-- Formula Fable: Excel Templates Shop, Real-Money Orders, Entitlements & Private Storage
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New Query -> Run:
-- https://supabase.com/dashboard/project/tcxnzzggcytocposhvje/sql/new

-- ============================================================================
-- 1. PRIVATE STORAGE BUCKET FOR PAID .XLSX TEMPLATES (NEVER PUBLIC)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('paid-templates', 'paid-templates', false)
on conflict (id) do update set public = false;


-- ============================================================================
-- 2. PRODUCTS, ORDERS & ENTITLEMENTS TABLES
-- ============================================================================
create table if not exists public.shop_products (
  sku text primary key,
  kind text not null check (kind in ('vault', 'pack', 'single')),
  category text not null check (category in ('vault', 'free', 'managers', 'business', 'personal')),
  title text not null,
  tagline text not null default '',
  description text not null default '',
  price_cents integer not null default 0 check (price_cents >= 0),
  compare_at_cents integer check (compare_at_cents is null or compare_at_cents >= 0),
  badge text,
  tabs jsonb not null default '[]'::jsonb,
  formulas jsonb not null default '[]'::jsonb,
  included_skus jsonb not null default '[]'::jsonb,
  public_url text,
  storage_path text,
  checkout_url text,
  is_free boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  updated_at timestamptz not null default now()
);

create table if not exists public.shop_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  email text not null default '',
  product_sku text not null references public.shop_products(sku) on delete restrict,
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'usd',
  provider text not null default 'stripe',
  provider_session_id text unique,
  status text not null default 'pending' check (status in ('pending', 'paid', 'refunded', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists shop_orders_user_idx on public.shop_orders (user_id, created_at desc);
create index if not exists shop_orders_status_idx on public.shop_orders (status, created_at desc);

create table if not exists public.shop_entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_sku text not null references public.shop_products(sku) on delete cascade,
  order_id uuid references public.shop_orders(id) on delete set null,
  granted_by uuid references auth.users(id) on delete set null,
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, product_sku)
);

create index if not exists shop_entitlements_user_idx on public.shop_entitlements (user_id, product_sku);


-- ============================================================================
-- 3. SEED CATALOG (2 FREE LEAD MAGNETS + 1 COMPLETE VAULT + 3 PACKS + 16 PRO)
-- ============================================================================
insert into public.shop_products (
  sku, kind, category, title, tagline, description, price_cents, compare_at_cents,
  badge, tabs, formulas, included_skus, public_url, storage_path, is_free, sort_order
)
values
(
  'vault-all-18', 'vault', 'vault',
  'The Ultimate Formula Fable Vault (All 18 Templates)',
  'Every Business, Manager, Finance & Niche Excel workbook in one lifetime bundle.',
  'Unlock all 16 Pro templates + 2 Free essentials—complete with step-by-step How to Use guides, automated dashboards, and built-in Practice sandboxes.',
  2999, 8884, 'BEST VALUE · SAVE 66%',
  '["All 18 Excel Workbooks (.xlsx)","Step-by-Step How-to-Use Guides","Built-In Practice Tabs","Lifetime Updates"]'::jsonb,
  '["SUMIFS","INDEX","NETWORKDAYS","DATEDIF","RANK","COUNTIFS","AVERAGEIFS","IFERROR"]'::jsonb,
  '["pack-manager-command","pack-business-engine","pack-wealth-life","project-tracker-gantt","okr-kpi-tracker","one-on-one-tracker","leave-holiday-tracker","break-even-calculator","employee-attendance-payroll","business-sales-tracker","inventory-reorder-tracker","invoice-generator","freelancer-income-tax","recipe-cost-calculator","rental-property-tracker","net-worth-tracker","savings-goal-tracker","event-budget-planner","gpa-calculator","monthly-budget-planner","debt-payoff-planner"]'::jsonb,
  null, null, false, 1
),
(
  'pack-manager-command', 'pack', 'managers',
  'Lead & Manager Command Pack (5 Pro Workbooks)',
  'Run projects, OKRs, 1-on-1s, PTO calendars & unit break-even models effortlessly.',
  'Five battle-tested Excel templates engineered for team leads, PMs, and department managers—save 46% compared to buying individually.',
  1499, 2795, 'SAVE 46% · 5 SHEETS',
  '["Gantt Roadmap","OKR/KPI Scorecard","1-on-1 Coaching","Leave & Holidays","Break-Even Model"]'::jsonb,
  '["NETWORKDAYS","AVERAGEIFS","COUNTIFS","MAXIFS","SUMIFS","INDEX"]'::jsonb,
  '["project-tracker-gantt","okr-kpi-tracker","one-on-one-tracker","leave-holiday-tracker","break-even-calculator"]'::jsonb,
  null, null, false, 10
),
(
  'pack-business-engine', 'pack', 'business',
  'Small Business & Commerce Engine Pack (6 Pro Workbooks)',
  'Payroll, sales KPIs, smart inventory alerts, invoicing, freelancer taxes & menu costing.',
  'Everything a founder, shop owner, agency, or solo operator needs to control cashflow, staff attendance, inventory reorders, and margins—save 49%.',
  1799, 3494, 'MOST POPULAR · SAVE 49%',
  '["Attendance & Payroll","Sales Tracker","Inventory Reorder","Invoice Generator","Freelancer Tax","Recipe Costing"]'::jsonb,
  '["SUMIFS","NETWORKDAYS","RANK","EDATE","COUNTIFS","INDEX","ROUND"]'::jsonb,
  '["employee-attendance-payroll","business-sales-tracker","inventory-reorder-tracker","invoice-generator","freelancer-income-tax","recipe-cost-calculator"]'::jsonb,
  null, null, false, 11
),
(
  'pack-wealth-life', 'pack', 'personal',
  'Wealth, Property & Life Starter Pack (5 Pro + 2 Free)',
  'Master net worth, rental ROI, savings goals, events & student GPA in one suite.',
  'Take full control of personal wealth, real-estate cashflow, big events, and academics—save 50% vs single sheets plus both Free planners included.',
  1299, 2595, 'SAVE 50% · 7 SHEETS',
  '["Rental ROI","Annual Net Worth","Savings Accelerator","Event Budget","GPA Planner","+ 2 Free Planners"]'::jsonb,
  '["DATEDIF","SUMIFS","COUNTIF","INDEX","IFERROR","ROUNDUP"]'::jsonb,
  '["rental-property-tracker","net-worth-tracker","savings-goal-tracker","event-budget-planner","gpa-calculator","monthly-budget-planner","debt-payoff-planner"]'::jsonb,
  null, null, false, 12
),
(
  'monthly-budget-planner', 'single', 'free',
  'Monthly Budget Planner',
  'Track income, spending categories & budget variance automatically.',
  'Zero-setup personal monthly budget sheet with planned vs. actual variance alerts, category rollups, How-to-Use guide, and Practice tab.',
  0, 499, 'FREE DOWNLOAD',
  '["How to Use","Budget","Practice"]'::jsonb,
  '["SUMIFS","COUNTIF","IFERROR","MAX"]'::jsonb,
  '["monthly-budget-planner"]'::jsonb,
  './public/templates/Monthly_Budget_Planner.xlsx', null, true, 20
),
(
  'debt-payoff-planner', 'single', 'free',
  'Debt Payoff Planner',
  'Compare payoff timelines, extra payments & interest savings.',
  'Clear balances systematically with dynamic payoff month estimates, minimum-vs-extra payment tracking, How-to-Use guide, and Practice tab.',
  0, 499, 'FREE DOWNLOAD',
  '["How to Use","Debts","Practice"]'::jsonb,
  '["SUM","ROUNDUP","INDEX","IFERROR","MAX"]'::jsonb,
  '["debt-payoff-planner"]'::jsonb,
  './public/templates/Debt_Payoff_Planner.xlsx', null, true, 21
),
(
  'project-tracker-gantt', 'single', 'managers',
  'Project & Gantt Roadmap Tracker',
  'Visual weekly Gantt bars, owner assignments, milestones & status rollups.',
  'Plan sprints or launches with automated timeline highlighting, completion percentages, overdue flags, and an executive Summary tab.',
  599, 999, 'MANAGERS PICK',
  '["How to Use","Tracker","Summary","Practice"]'::jsonb,
  '["IF","SUM","Dynamic Week Grid"]'::jsonb,
  '["project-tracker-gantt"]'::jsonb,
  null, 'Project_Tracker_Gantt.xlsx', false, 30
),
(
  'okr-kpi-tracker', 'single', 'managers',
  'OKR & KPI Executive Scorecard',
  'Align objectives, quarterly key results & department KPI attainment.',
  'Score team objectives automatically using weighted AVERAGEIFS rollups, traffic-light statuses, and executive progress summaries.',
  599, 999, null,
  '["How to Use","OKRs","Summary","Practice"]'::jsonb,
  '["AVERAGEIFS","COUNTIF","INDEX","IFERROR"]'::jsonb,
  '["okr-kpi-tracker"]'::jsonb,
  null, 'OKR_KPI_Tracker.xlsx', false, 31
),
(
  'one-on-one-tracker', 'single', 'managers',
  '1-on-1 Coaching & Action Tracker',
  'Structured meeting logs, follow-up action items & team pulse summaries.',
  'Never drop a direct report action item—links Team roster, Meeting notes, open Actions, MAXIFS last-check-in dates, and Summary stats across 6 tabs.',
  499, 899, null,
  '["How to Use","Team","Meetings","Actions","Summary","Practice"]'::jsonb,
  '["COUNTIFS","MAXIFS","AVERAGE","IF"]'::jsonb,
  '["one-on-one-tracker"]'::jsonb,
  null, 'One_on_One_Meeting_Tracker.xlsx', false, 32
),
(
  'leave-holiday-tracker', 'single', 'managers',
  'Team Leave & Holiday Calendar',
  'Working-day PTO deduction, public holidays & live team leave balances.',
  'Automatically excludes weekends and company holidays using NETWORKDAYS across Employees, Holidays, Requests, and live Balances tabs.',
  599, 999, null,
  '["How to Use","Employees","Holidays","Requests","Balances","Practice"]'::jsonb,
  '["NETWORKDAYS","SUMIFS","COUNTIF","INDEX"]'::jsonb,
  '["leave-holiday-tracker"]'::jsonb,
  null, 'Leave_Holiday_Tracker.xlsx', false, 33
),
(
  'break-even-calculator', 'single', 'managers',
  'Pricing & Break-Even Profit Model',
  'Fixed vs. variable costs, unit contribution & sensitivity scenarios.',
  'Model exact units and revenue required to hit profitability, test pricing changes cleanly, and visualize volume-profit curves.',
  499, 799, null,
  '["How to Use","Break-even","Practice"]'::jsonb,
  '["IFERROR","SUM","Sensitivity Table"]'::jsonb,
  '["break-even-calculator"]'::jsonb,
  null, 'Break_Even_Calculator.xlsx', false, 34
),
(
  'employee-attendance-payroll', 'single', 'business',
  'Employee Attendance & Payroll Suite',
  '6-tab payroll, overtime, daily timesheets & attendance deduction system.',
  'Complete SMB HR & payroll workbook linking configurable Settings, Employee master rates, daily Timesheets, and automated Payroll calculations.',
  699, 1299, 'PRO SUITE',
  '["How to Use","Settings","Employees","Timesheet","Payroll","Practice"]'::jsonb,
  '["NETWORKDAYS","SUMIFS","COUNTIFS","INDEX"]'::jsonb,
  '["employee-attendance-payroll"]'::jsonb,
  null, 'Employee_Attendance_Payroll.xlsx', false, 40
),
(
  'business-sales-tracker', 'single', 'business',
  'Business Sales & KPI Dashboard',
  'Monthly revenue trends, top-product rankings & rep performance summaries.',
  'Turn raw orders in Sales Data into executive monthly rollups, RANK leaderboards, and growth comparisons.',
  599, 999, 'BESTSELLER',
  '["How to Use","Sales Data","Summary","Practice"]'::jsonb,
  '["SUMIFS","RANK","EDATE","COUNTIFS","AVERAGE"]'::jsonb,
  '["business-sales-tracker"]'::jsonb,
  null, 'Business_Sales_Tracker_Template.xlsx', false, 41
),
(
  'inventory-reorder-tracker', 'single', 'business',
  'Inventory & Smart Reorder Alert System',
  'Stock levels, supplier directory, par thresholds & reorder triggers.',
  'Stop stockouts before they happen—links Suppliers and Inventory with automatic low-stock flags and reorder valuation summaries.',
  599, 999, null,
  '["How to Use","Suppliers","Inventory","Summary","Practice"]'::jsonb,
  '["COUNTIFS","SUMIFS","INDEX","IF"]'::jsonb,
  '["inventory-reorder-tracker"]'::jsonb,
  null, 'Inventory_Reorder_Tracker.xlsx', false, 42
),
(
  'invoice-generator', 'single', 'business',
  'Client Invoice & Billing Generator',
  'Auto-filled client lookup, tax/discount math & clean printable layout.',
  'Pick a client from your Clients sheet and auto-populate billing info, due dates, line totals, discounts, and tax with ROUND + INDEX.',
  499, 899, null,
  '["How to Use","Invoice","Clients","Practice"]'::jsonb,
  '["INDEX","ROUND","SUM","IFERROR"]'::jsonb,
  '["invoice-generator"]'::jsonb,
  null, 'Invoice_Generator.xlsx', false, 43
),
(
  'freelancer-income-tax', 'single', 'business',
  'Freelancer Income, Expense & Tax Estimator',
  'Client invoices, deductible expenses & quarterly tax reserve summary.',
  'Built for solo creators, consultants, and contractors—separates Income, deductible Expenses, net profit, and estimated quarterly tax obligations.',
  599, 999, null,
  '["How to Use","Income","Expenses","Summary","Practice"]'::jsonb,
  '["SUMIFS","SUM","MAX","INDEX","IF"]'::jsonb,
  '["freelancer-income-tax"]'::jsonb,
  null, 'Freelancer_Income_Tax_Tracker.xlsx', false, 44
),
(
  'recipe-cost-calculator', 'single', 'business',
  'Kitchen & Cafe Recipe Cost Calculator',
  'Ingredient unit costs, plate cost per serving & menu profit margins.',
  'Essential for bakeries, cafes, food trucks, and restaurants—links Ingredient prices to Recipes and Menu pricing to protect gross margin.',
  499, 899, 'NICHE PRO',
  '["How to Use","Ingredients","Recipes","Menu","Practice"]'::jsonb,
  '["SUMIFS","COUNTIF","INDEX","IF"]'::jsonb,
  '["recipe-cost-calculator"]'::jsonb,
  null, 'Recipe_Cost_Calculator.xlsx', false, 45
),
(
  'rental-property-tracker', 'single', 'personal',
  'Rental Property Cashflow & ROI Tracker',
  'Multi-unit rent rolls, lease dates, expenses & net operating income.',
  'Manage landlords'' Properties, tenant lease durations (DATEDIF), rent Income, maintenance Expenses, and per-property yield in one 6-tab workbook.',
  699, 1299, 'INVESTOR PRO',
  '["How to Use","Properties","Income","Expenses","Summary","Practice"]'::jsonb,
  '["DATEDIF","SUMIFS","INDEX","IFERROR"]'::jsonb,
  '["rental-property-tracker"]'::jsonb,
  null, 'Rental_Property_Tracker.xlsx', false, 50
),
(
  'net-worth-tracker', 'single', 'personal',
  'Annual Net Worth & Assets Dashboard',
  '12-month asset, investment & liability tracking with delta summaries.',
  'Watch total assets minus liabilities grow month over month across cash, investments, property, and loans with executive visual summaries.',
  599, 999, null,
  '["How to Use","Net Worth","Summary","Practice"]'::jsonb,
  '["SUM","Monthly Delta Formulas"]'::jsonb,
  '["net-worth-tracker"]'::jsonb,
  null, 'Net_Worth_Tracker.xlsx', false, 51
),
(
  'savings-goal-tracker', 'single', 'personal',
  'Multi-Goal Savings Accelerator',
  'Track multiple savings buckets, deposits & remaining target amounts.',
  'Organize emergency funds, travel, or house down payments with contribution logs and automatic completion % via SUMIFS + INDEX.',
  499, 799, null,
  '["How to Use","Goals","Contributions","Practice"]'::jsonb,
  '["SUMIFS","COUNTIF","INDEX","IFERROR"]'::jsonb,
  '["savings-goal-tracker"]'::jsonb,
  null, 'Savings_Goal_Tracker.xlsx', false, 52
),
(
  'event-budget-planner', 'single', 'personal',
  'Event & Wedding Budget Control Sheet',
  'Vendor quotes vs. deposits paid, remaining balances & budget alerts.',
  'Keep weddings, conferences, or parties strictly on budget with line-item estimates, actuals, remaining vendor balances, and overrun flags.',
  499, 799, null,
  '["How to Use","Event","Practice"]'::jsonb,
  '["SUM","INDEX","IFERROR","IF"]'::jsonb,
  '["event-budget-planner"]'::jsonb,
  null, 'Event_Budget_Planner.xlsx', false, 53
),
(
  'gpa-calculator', 'single', 'personal',
  'Student GPA & Semester Weighted Planner',
  'Custom grading scales, credit weighting & cumulative GPA forecasting.',
  'Plan target grades across semesters with configurable letter-to-point Scale lookup, weighted course credits, and term GPA summaries.',
  299, 599, 'STUDENT DEAL',
  '["How to Use","Scale","Courses","GPA","Practice"]'::jsonb,
  '["SUMIFS","COUNTIF","INDEX","IFERROR"]'::jsonb,
  '["gpa-calculator"]'::jsonb,
  null, 'GPA_Calculator.xlsx', false, 54
)
on conflict (sku) do nothing;

update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-templates-vault'
where sku = 'vault-all-18' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/manager-excel-pack'
where sku = 'pack-manager-command' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/business-excel-pack'
where sku = 'pack-business-engine' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/wealth-life-excel-pack'
where sku = 'pack-wealth-life' and coalesce(checkout_url, '') = '';

update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-project-tracker-gantt'
where sku = 'project-tracker-gantt' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-okr-kpi-tracker'
where sku = 'okr-kpi-tracker' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-one-on-one-tracker'
where sku = 'one-on-one-tracker' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-leave-holiday-tracker'
where sku = 'leave-holiday-tracker' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-break-even-calculator'
where sku = 'break-even-calculator' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-employee-attendance-payroll'
where sku = 'employee-attendance-payroll' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-business-sales-tracker'
where sku = 'business-sales-tracker' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-inventory-reorder-tracker'
where sku = 'inventory-reorder-tracker' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-invoice-generator'
where sku = 'invoice-generator' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-freelancer-income-tax'
where sku = 'freelancer-income-tax' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-recipe-cost-calculator'
where sku = 'recipe-cost-calculator' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-rental-property-tracker'
where sku = 'rental-property-tracker' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-net-worth-tracker'
where sku = 'net-worth-tracker' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-savings-goal-tracker'
where sku = 'savings-goal-tracker' and coalesce(checkout_url, '') = '';
update public.shop_products set checkout_url = 'https://formulafable.itch.io/excel-event-budget-planner'
where sku = 'event-budget-planner' and coalesce(checkout_url, '') = '';


-- ============================================================================
-- 4. ROW LEVEL SECURITY
-- ============================================================================
alter table public.shop_products enable row level security;
alter table public.shop_orders enable row level security;
alter table public.shop_entitlements enable row level security;

drop policy if exists "Everyone can read active shop products" on public.shop_products;
create policy "Everyone can read active shop products"
  on public.shop_products
  for select
  to anon, authenticated
  using (is_active = true);

drop policy if exists "Admins can read all shop products" on public.shop_products;
create policy "Admins can read all shop products"
  on public.shop_products
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Only admins can insert shop products" on public.shop_products;
create policy "Only admins can insert shop products"
  on public.shop_products
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Only admins can update shop products" on public.shop_products;
create policy "Only admins can update shop products"
  on public.shop_products
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke delete on public.shop_products from anon, authenticated;

drop policy if exists "Users can read own shop orders" on public.shop_orders;
create policy "Users can read own shop orders"
  on public.shop_orders
  for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Users can read own shop entitlements" on public.shop_entitlements;
create policy "Users can read own shop entitlements"
  on public.shop_entitlements
  for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());


-- ============================================================================
-- 5. SHOP RPC FUNCTIONS (PLAYER ENTITLEMENTS + ADMIN PRICING & FULFILLMENT)
-- ============================================================================
create or replace function public.get_my_shop_entitlements()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_direct text[] := '{}';
  v_expanded text[] := '{}';
begin
  if v_uid is null then
    return jsonb_build_object('ok', true, 'owned_skus', '[]'::jsonb);
  end if;

  select coalesce(array_agg(distinct product_sku), '{}') into v_direct
  from public.shop_entitlements
  where user_id = v_uid;

  -- Expand any owned vault/pack into its constituent SKUs cleanly
  select coalesce(array_agg(distinct sub.sku_item), '{}') into v_expanded
  from (
    select unnest(v_direct) as sku_item
    union
    select jsonb_array_elements_text(p.included_skus) as sku_item
    from public.shop_products p
    where p.sku = any(v_direct)
      and jsonb_typeof(p.included_skus) = 'array'
  ) sub;

  return jsonb_build_object(
    'ok', true,
    'owned_skus', to_jsonb(coalesce(v_expanded, '{}'))
  );
end;
$$;

create or replace function public.admin_list_shop_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_products jsonb := '[]'::jsonb;
  v_orders jsonb := '[]'::jsonb;
  v_entitlements jsonb := '[]'::jsonb;
  v_revenue bigint := 0;
  v_paid_count integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required.';
  end if;

  select coalesce(jsonb_agg(row_to_json(p) order by p.sort_order asc), '[]'::jsonb)
    into v_products
  from public.shop_products p;

  select
    coalesce(sum(amount_cents) filter (where status = 'paid'), 0),
    count(*) filter (where status = 'paid')::integer
    into v_revenue, v_paid_count
  from public.shop_orders;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', o.id,
        'user_id', o.user_id,
        'email', o.email,
        'username', pr.username,
        'product_sku', o.product_sku,
        'amount_cents', o.amount_cents,
        'currency', o.currency,
        'provider', o.provider,
        'status', o.status,
        'created_at', o.created_at
      )
      order by o.created_at desc
    ),
    '[]'::jsonb
  )
  into v_orders
  from (select * from public.shop_orders order by created_at desc limit 80) o
  left join public.profiles pr on pr.id = o.user_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', e.id,
        'user_id', e.user_id,
        'username', pr.username,
        'product_sku', e.product_sku,
        'note', e.note,
        'created_at', e.created_at
      )
      order by e.created_at desc
    ),
    '[]'::jsonb
  )
  into v_entitlements
  from (select * from public.shop_entitlements order by created_at desc limit 80) e
  left join public.profiles pr on pr.id = e.user_id;

  return jsonb_build_object(
    'ok', true,
    'products', v_products,
    'orders', v_orders,
    'entitlements', v_entitlements,
    'metrics', jsonb_build_object(
      'total_revenue_cents', v_revenue,
      'paid_orders_count', v_paid_count
    )
  );
end;
$$;

create or replace function public.admin_update_shop_product(
  p_sku text,
  p_price_cents integer,
  p_compare_at_cents integer default null,
  p_badge text default null,
  p_checkout_url text default null,
  p_is_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text := nullif(trim(coalesce(p_checkout_url, '')), '');
  v_row public.shop_products%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required.';
  end if;

  if v_url is not null and v_url !~* '^https://[^/\s]+' then
    return jsonb_build_object('ok', false, 'message', 'Checkout URL must start with https://');
  end if;

  update public.shop_products
  set price_cents = greatest(0, coalesce(p_price_cents, price_cents)),
      compare_at_cents = case when p_compare_at_cents is null then null else greatest(0, p_compare_at_cents) end,
      badge = nullif(trim(coalesce(p_badge, '')), ''),
      checkout_url = v_url,
      is_active = coalesce(p_is_active, true),
      updated_at = now()
  where sku = p_sku
  returning * into v_row;

  if not found then
    return jsonb_build_object('ok', false, 'message', 'Product SKU not found.');
  end if;

  return jsonb_build_object('ok', true, 'product', row_to_json(v_row));
end;
$$;

create or replace function public.admin_grant_shop_entitlement(
  p_target_user_id uuid,
  p_product_sku text,
  p_note text default 'Granted by Admin'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_prod public.shop_products%rowtype;
  v_child text;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required.';
  end if;

  if p_target_user_id is null then
    return jsonb_build_object('ok', false, 'message', 'Target user is required.');
  end if;

  select * into v_prod from public.shop_products where sku = p_product_sku;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Product SKU not found.');
  end if;

  insert into public.shop_entitlements (user_id, product_sku, granted_by, note)
  values (p_target_user_id, v_prod.sku, v_admin_id, left(coalesce(p_note, 'Granted by Admin'), 200))
  on conflict (user_id, product_sku) do nothing;

  if jsonb_typeof(v_prod.included_skus) = 'array' then
    for v_child in select jsonb_array_elements_text(v_prod.included_skus) loop
      insert into public.shop_entitlements (user_id, product_sku, granted_by, note)
      values (p_target_user_id, v_child, v_admin_id, left(coalesce(p_note, 'Included via ' || v_prod.sku), 200))
      on conflict (user_id, product_sku) do nothing;
    end loop;
  end if;

  -- Send an automatic notification if notification helper is installed
  if exists (
    select 1 from pg_proc where proname = '_insert_system_notification' and pronamespace = 'public'::regnamespace
  ) then
    perform public._insert_system_notification(
      p_target_user_id,
      'offer',
      'Excel Template Unlocked!',
      left(v_prod.title || ' is now unlocked on your account and ready to download.', 500),
      'high',
      'open_screen',
      'Download Now',
      'shop',
      null,
      jsonb_build_object('source', 'shop_unlock', 'sku', v_prod.sku)
    );
  end if;

  return jsonb_build_object('ok', true, 'sku', v_prod.sku);
end;
$$;

grant execute on function public.get_my_shop_entitlements() to authenticated;
grant execute on function public.admin_list_shop_data() to authenticated;
grant execute on function public.admin_update_shop_product(text, integer, integer, text, text, boolean) to authenticated;
grant execute on function public.admin_grant_shop_entitlement(uuid, text, text) to authenticated;
