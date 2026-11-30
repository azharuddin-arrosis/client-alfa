import type { Role, User } from './types'

export const ADMIN_ROLES: Role[] = [
  'owner',
  'area_manager',
  'branch_manager',
  'finance',
  'purchasing',
  'gudang',
]

export const POS_ROLES: Role[] = ['kasir', 'waiter']

export function homeFor(user: User): string {
  if (user.roles.some((role) => ADMIN_ROLES.includes(role))) return '/admin'
  return '/pos'
}
