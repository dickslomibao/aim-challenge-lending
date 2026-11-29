"use client"

/**
 * The Recharts parts used with the shadcn chart (`chart.tsx`), re-exported so apps depend on
 * packages/ui, not on Recharts directly. Add a part here when a new chart needs it.
 */
export {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts"
