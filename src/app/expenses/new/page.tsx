"use client";

import { useRouter } from "next/navigation";
import { NewExpenseForm } from "@/components/NewExpenseForm";
import { setFlash } from "@/lib/undo";

// The "+" button opens the add-expense sheet instead; this page is what you
// get when /expenses/new is opened directly (a bookmark, a new tab).
export default function NewExpensePage() {
  const router = useRouter();

  return (
    <main className="flex-1 p-4">
      <header className="mb-4 flex items-center justify-between pt-2">
        <h1 className="text-2xl font-semibold">New expense</h1>
        <button className="btn-ghost" onClick={() => router.back()}>
          Cancel
        </button>
      </header>

      <NewExpenseForm
        onSaved={(expense) => {
          setFlash({
            message: "✓ Expense added.",
            undo: { kind: "expense-added", expenseId: expense.id },
          });
          router.push("/");
        }}
        onCancel={() => router.back()}
      />
    </main>
  );
}
