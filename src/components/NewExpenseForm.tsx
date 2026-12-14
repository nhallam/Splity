"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { ExpenseForm } from "./ExpenseForm";
import type { Category, Expense, User } from "@/types";

type Props = {
  onSaved: (expense: Expense) => void;
  onCancel?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  autoFocus?: boolean;
  actionsClassName?: string;
  className?: string;
};

/**
 * A blank expense form with everything it needs loaded: housemates,
 * categories and the household's default split. Shared by the add-expense
 * sheet and the full /expenses/new page.
 */
export function NewExpenseForm(props: Props) {
  const [data, setData] = useState<{
    users: User[];
    categories: Category[];
    defaultWeights: Record<string, number>;
  } | null>(null);

  useEffect(() => {
    let cancel = false;
    Promise.all([
      api.get<User[]>("/api/users"),
      api.get<Category[]>("/api/categories"),
      api
        .get<{ weights: Record<string, number> }>("/api/split-default")
        .then((r) => r.weights)
        .catch(() => ({})),
    ])
      .then(([users, categories, defaultWeights]) => {
        if (!cancel) setData({ users, categories, defaultWeights });
      })
      .catch(() => {
        if (!cancel) setData({ users: [], categories: [], defaultWeights: {} });
      });
    return () => {
      cancel = true;
    };
  }, []);

  if (!data) return <p className="py-6 text-neutral-500">Loading…</p>;

  return (
    <ExpenseForm
      users={data.users}
      categories={data.categories}
      defaultWeights={data.defaultWeights}
      {...props}
    />
  );
}
