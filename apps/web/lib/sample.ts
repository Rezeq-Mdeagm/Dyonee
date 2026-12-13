// Sample data for the dashboard until the database is connected.
export const sampleCustomers = [
  { name: "Yousef Haddad", phone: "050-123-4567", balance: 124000, due: "2026-12-07", status: "overdue" },
  { name: "Rana Khoury", phone: "052-987-1122", balance: 110500, due: "2026-11-15", status: "overdue" },
  { name: "Noa Levi", phone: "054-555-0199", balance: 68000, due: "2026-12-14", status: "soon" },
  { name: "Khaled Mansour", phone: "053-440-7781", balance: 41500, due: "2026-12-18", status: "ok" },
] as const;
