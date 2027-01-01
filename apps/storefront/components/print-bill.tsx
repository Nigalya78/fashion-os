"use client";

export const PrintBill = () => (
  <button type="button" onClick={() => window.print()} className="py-2 text-sm font-semibold underline underline-offset-4 print:hidden">Print or save the bill</button>
);
