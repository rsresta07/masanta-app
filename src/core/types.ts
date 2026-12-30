/** The shapes used across the app. Field names match the web app and its JSON backup. */

export type Bucket = "Fundamentals" | "Fun Bucket" | "Future You";
/** Lent and borrowed entries carry the person in `name`; below 0 they are money given back. */
export type EntryKind = "expense" | "income" | "transfer" | "lent" | "borrowed";

export interface IncomeItem {
  source: string;
  amount: number;
}
export interface CategoryExpense {
  category: string;
  bucket: string;
  amount: number;
}
export interface AccountBalance {
  account: string;
  amount: number;
  currency: string;
  /** Kept apart from money to spend, by the person's choice. */
  savings?: boolean;
  /** Left out of the row on Home, by the person's choice. It still counts. */
  hidden?: boolean;
  /** What it held when the month began, if that is not what the month before ended with. */
  start_amount?: number | null;
  /** Goal money that is really in this account, on top of `amount`. Only for the current month. */
  in_goals?: number;
}

/** One month: the "sheet" every total is read from. */
export interface BudgetMonth {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  starting_balance: number;
  total_net_income: number;
  budget: number;
  goal_fundamentals_pct: number;
  goal_fun_pct: number;
  goal_future_pct: number;
  incomes: IncomeItem[];
  expenses: CategoryExpense[];
  accounts: AccountBalance[];
  days: number;
  days_left: number;
  is_current: boolean;
  closing_balance: number;
  /** Lent minus borrowed this month: left the cash, but is not spending. */
  lent: number;
  /** NPR in savings accounts at the start and now; part of the two balances above. Use `lib/money.ts`. */
  set_aside_start: number;
  set_aside: number;
}

export interface EntryInput {
  kind: EntryKind;
  category: string;
  name: string;
  amount: number;
  date: string;
  /** HH:MM on that day; missing or empty when not known. */
  time?: string;
  account: string;
  to_account: string;
  bucket: string;
  note: string;
  /** A goal that pays for this, or that an income goes to. */
  goal?: string;
}
export interface Entry extends EntryInput {
  id: number;
  /** Counted in its month. Older imported rows can be listed without being counted. */
  linked: boolean;
  /** The part of a loan that has not come back; 0 for everything else. */
  still_open: number;
}

export interface CategoryLook {
  id: number;
  name: string;
  icon: string;
  color: string;
  bucket: string;
  uses: number;
}

export interface CategoryPrediction {
  category: string;
  bucket: string;
  predicted_amount: number;
  average_amount: number;
  last_month_amount: number;
  trend: "up" | "down" | "stable";
  low: number;
  high: number;
  confidence: "high" | "medium" | "low";
  method: string;
  seasonal_factor: number;
  known_bill: boolean;
  planned: number;
  months: number;
}
export interface HistoryPoint {
  month: string;
  spent: number;
  saved: number;
  income: number;
  predicted: number | null;
}
export interface BudgetPrediction {
  next_month: string;
  predicted_total_expense: number;
  average_monthly_expense: number;
  average_monthly_income: number;
  recommended_budget: number;
  category_predictions: CategoryPrediction[];
  predicted_savings: number;
  months_analyzed: number;
  predicted_income: number;
  income_steady: boolean;
  low_total_expense: number;
  high_total_expense: number;
  accuracy_pct: number | null;
  shortfall: number;
  history: HistoryPoint[];
  festival: string;
  festival_extra: number;
  festival_left_out: number;
  planned_total: number;
}

export interface CategoryOutlook {
  category: string;
  bucket: string;
  spent: number;
  usual: number;
  projected: number;
}
export interface Outlook {
  month: string;
  days: number;
  days_elapsed: number;
  days_left: number;
  spent: number;
  saved: number;
  income: number;
  income_to_come: number;
  budget: number;
  projected: number;
  low: number;
  high: number;
  projected_left: number;
  safe_to_spend: number;
  safe_per_day: number;
  kept_back: number;
  planned: number;
  status: "good" | "tight" | "over" | "unknown";
  limit: number;
  categories: CategoryOutlook[];
  festival: string;
}

export interface PlannedCost {
  id: number;
  name: string;
  category: string;
  bucket: string;
  amount: number;
  month: string;
  month_start: string;
  overdue: boolean;
}

export type Frequency = "weekly" | "monthly" | "quarterly" | "yearly" | "custom";
export type RepeatUnit = "day" | "week" | "month" | "year";
/** Every 2 weeks, every 45 days. */
export interface Custom {
  every: number;
  unit: RepeatUnit;
}
export interface RecurringItem {
  id: number;
  kind: "expense" | "income";
  name: string;
  bucket: string;
  amount: number;
  frequency: Frequency;
  /** Weekday (0 = Sunday) when weekly, otherwise the day of the month. */
  due_day: number;
  /** Month (1 = Baisakh, or January) a quarterly or yearly item first falls due. */
  due_month: number;
  /** Only when custom: every 2 "week", counted from `starts_on` (YYYY-MM-DD), its first due day. */
  every?: number;
  unit?: RepeatUnit | "";
  starts_on?: string;
  /** Only for an entry that repeats: what each new entry gets, and the day the last one was added for. */
  category?: string;
  account?: string;
  note?: string;
  last_day?: string;
}
/** What one person still owes, or is still owed. */
export interface Loan {
  kind: "lent" | "borrowed";
  person: string;
  amount: number;
  since: string;
}

export interface Goal {
  name: string;
  target_amount: number;
  collected_total: number;
  type: string;
  remarks: string;
  target_date: string;
  monthly_pace: number;
  pace_months: number;
  /** Which accounts hold it, in NPR. The rest is not known. */
  places: { account: string; amount: number }[];
  /** Accounts its money was put in from, or the income that went straight in; "" when not known. */
  sources: { account: string; amount: number }[];
}
export interface Allowance {
  category: string;
  amount: number;
  rollover: boolean;
  carry_in: number;
  spent: number;
  available: number;
  remaining: number;
}
export interface Insights {
  month: string;
  anomalies: { category: string; bucket: string; current: number; average: number; pct_over: number }[];
  pace: { projected: number; average: number; pct_over: number } | null;
  history_months: number;
}
export interface Debt {
  id: number;
  name: string;
  balance: number;
  apr: number;
  min_payment: number;
}
export interface TagEntry {
  id: number;
  tag: string;
  amount: number;
  category: string;
  note: string;
  date: string;
}

/** Everything Home and Budget need, computed in one go. */
export interface Workspace {
  /** Newest first. */
  months: BudgetMonth[];
  prediction: BudgetPrediction;
  outlook: Outlook | null;
  rates: Record<string, number>;
  looks: CategoryLook[];
  planned: PlannedCost[];
}

export function pickCurrentMonth(months: BudgetMonth[]): BudgetMonth | undefined {
  return months.find((m) => m.is_current) ?? months[0];
}
