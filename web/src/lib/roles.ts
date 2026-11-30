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
export const KDS_ROLES: Role[] = ['kitchen', 'branch_manager', 'area_manager', 'owner']
export const FLOOR_ROLES: Role[] = ['owner', 'area_manager', 'branch_manager', 'kasir', 'waiter']

export function homeFor(user: User): string {
  if (user.roles.some((role) => ADMIN_ROLES.includes(role))) return '/admin'
  return '/pos'
}
