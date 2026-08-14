import { useState } from 'react'
import { IconLogout, IconUser } from '@tabler/icons-react'
import { Sheet } from '@/components/Sheet'
import { useAuth } from '@/auth/AuthProvider'

export function AccountButton() {
  const { user, signOut } = useAuth()
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        className="iconbtn"
        style={{ boxShadow: 'none', background: 'var(--card)', border: '1px solid var(--line)' }}
        aria-label="Account"
        onClick={() => setOpen(true)}
      >
        <IconUser size={15} stroke={1.9} />
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Account"
        subtitle={user?.email ?? undefined}
      >
        <button type="button" className="btn btn--ghost" onClick={() => void signOut()}>
          <IconLogout size={15} stroke={1.9} /> Sign out
        </button>
      </Sheet>
    </>
  )
}
