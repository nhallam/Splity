export type User = {
  id: string;
  name: string;
  createdAt: string;
};

export type Household = {
  id: string;
  name: string;
  createdAt: string;
  users: Pick<User, "id" | "name">[];
};

export type Category = {
  id: string;
  name: string;
  icon: string | null;
};

export type ExpenseShare = {
  id: string;
  expenseId: string;
  userId: string;
  amount: number;
  user?: User;
};

export type Expense = {
  id: string;
  amount: number;
  currency: string;
  payerId: string;
  categoryId: string | null;
  recurringExpenseId: string | null;
  note: string | null;
  receiptUrl: string | null;
  date: string;
  createdAt: string;
  createdById: string | null;
  settledAt: string | null;
  payer?: User;
  category?: Category | null;
  shares?: ExpenseShare[];
};

export type RecurringExpense = {
  id: string;
  name: string;
  kind: "fixed" | "variable";
  defaultCents: number;
  currency: string;
  categoryId: string | null;
  defaultPayerId: string | null;
  dueDay: number | null;
  sharesBp: Record<string, number>;
  sortOrder: number;
  archived: boolean;
  createdAt: string;
  category?: Category | null;
};

export type Settlement = {
  id: string;
  fromId: string;
  toId: string;
  amount: number;
  currency: string;
  date: string;
  note: string | null;
  createdAt: string;
  settledAt: string | null;
  from?: User;
  to?: User;
};

export type NetBalance = {
  userId: string;
  name: string;
  net: number;
};

export type SimplifiedTransfer = {
  from: string;
  fromName: string;
  to: string;
  toName: string;
  amount: number;
};
