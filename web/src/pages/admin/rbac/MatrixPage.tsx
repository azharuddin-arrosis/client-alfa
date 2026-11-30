import { Fragment, useCallback, useEffect, useState } from 'react'
import { roleLabels } from '../../../lib/mock'
import { rbac } from '../../../lib/rbac'
import type { RbacMatrix } from '../../../lib/rbac'
import type { Role } from '../../../lib/types'
import { RbacTabs } from './RbacTabs'
import './rbac.css'

const roleLabel = (name: string) => roleLabels[name as Role] ?? name.replace(/_/g, ' ')

export function MatrixPage() {
  const [matrix, setMatrix] = useState<RbacMatrix | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await rbac.matrix()
      setMatrix(response.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat matriks.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const roles = matrix?.roles ?? []
  const groups = matrix?.permissions ?? []

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Matriks role &amp; permission</h1>
          <p>Peta izin seluruh role. Hanya baca — ubah lewat halaman Role &amp; permission.</p>
        </div>
      </div>

      <RbacTabs />

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section className="card" style={{ padding: 0 }}>
        {loading ? (
          <p style={{ padding: 24, color: 'var(--muted)' }}>Memuat matriks…</p>
        ) : roles.length === 0 ? (
          <p style={{ padding: 24, color: 'var(--muted)' }}>Belum ada role.</p>
        ) : (
          <div className="rbac-matrix-wrap">
            <table className="rbac-matrix">
              <thead>
                <tr>
                  <th className="rbac-sticky-col">Permission</th>
                  {roles.map((role) => (
                    <th key={role.id} title={role.is_default ? 'Role bawaan' : 'Role custom'}>
                      {roleLabel(role.name)}
                      {!role.is_default && <span aria-hidden="true"> *</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => (
                  <Fragment key={group.key}>
                    <tr className="rbac-group-row">
                      <td colSpan={roles.length + 1}>{group.label}</td>
                    </tr>
                    {group.permissions.map((permission) => (
                      <tr key={permission}>
                        <td className="rbac-sticky-col">
                          <code>{permission}</code>
                        </td>
                        {roles.map((role) => (
                          <td key={`${role.id}-${permission}`}>
                            {role.permissions.includes(permission) ? (
                              <span className="rbac-check" aria-label="diizinkan">
                                ✓
                              </span>
                            ) : (
                              <span className="rbac-dash" aria-label="tidak diizinkan">
                                ·
                              </span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="rbac-legend">
        <span className="rbac-legend-item">
          <span className="rbac-check">✓</span> diizinkan
        </span>
        <span className="rbac-legend-item">
          <span className="rbac-dash">·</span> tidak diizinkan
        </span>
        <span className="rbac-legend-item">* role custom</span>
      </div>
    </>
  )
}
