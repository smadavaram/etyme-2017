import { mayChangeBenchPay, type BenchPayReader } from '@/lib/bench-holiday-switch'

/**
 * The one way from the Bench page to the firm's bench policy (owner via
 * Pax, 2026-12-01): bench pay, holiday pay on the bench and check-ins are
 * fixed policy, set once, and live in Settings beside payroll rhythm. The
 * Bench page keeps operations and draws this one link, only for the seats
 * that may change the policy: the same gate the bench pay routes stand
 * behind (`mayChangeBenchPay`: the owner, an admin, finance).
 */
export const BENCH_POLICY_HREF = '/dashboard/settings/bench-pay'
export const BENCH_POLICY_LABEL = 'Bench policy'

export function benchPolicyLink(reader: BenchPayReader): { href: string; label: string } | null {
  return mayChangeBenchPay(reader).ok ? { href: BENCH_POLICY_HREF, label: BENCH_POLICY_LABEL } : null
}
