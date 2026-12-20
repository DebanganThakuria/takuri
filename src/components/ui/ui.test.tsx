import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from '../ErrorBoundary'
import { ConfirmHost, confirmAction, useMenu, type MenuItem } from '.'

describe('confirmAction', () => {
  it('resolves true when the writer confirms', async () => {
    render(<ConfirmHost />)
    let answer: Promise<boolean>
    act(
      () =>
        void (answer = confirmAction('Delete “Ashfall”?', {
          message: 'It goes for good.',
          confirmLabel: 'Delete chapter',
        })),
    )
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Delete “Ashfall”?')
    await userEvent.click(screen.getByRole('button', { name: 'Delete chapter' }))
    await expect(answer!).resolves.toBe(true)
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  })

  it('resolves false on Escape and on Cancel', async () => {
    render(<ConfirmHost />)
    let first: Promise<boolean>
    act(() => void (first = confirmAction('Delete it?')))
    await screen.findByRole('alertdialog')
    await userEvent.keyboard('{Escape}')
    await expect(first!).resolves.toBe(false)

    let second: Promise<boolean>
    act(() => void (second = confirmAction('Delete it?')))
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await expect(second!).resolves.toBe(false)
  })
})

function MenuHarness({ items }: { items: MenuItem[] }) {
  const menu = useMenu()
  return (
    <>
      <button onClick={(e) => menu.openAt(e.currentTarget, items)}>Open</button>
      {menu.node}
    </>
  )
}

describe('useMenu', () => {
  it('runs the chosen item and closes', async () => {
    const run = vi.fn()
    render(<MenuHarness items={[{ label: 'Rename', run }]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }))
    expect(run).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('shows a disabled item with its reason and does not run it', async () => {
    const run = vi.fn()
    render(<MenuHarness items={[{ label: 'Delete board', run, disabled: 'A story needs at least one board' }]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    const item = await screen.findByRole('menuitem', { name: 'Delete board' })
    expect(item).toBeDisabled()
    expect(item).toHaveAttribute('title', 'A story needs at least one board')
    await userEvent.click(item, { pointerEventsCheck: 0 })
    expect(run).not.toHaveBeenCalled()
  })
})

function Boom(): never {
  throw new Error('kaboom')
}

describe('ErrorBoundary', () => {
  it('shows the recovery screen, then a fresh try on the next screen', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { rerender, container } = render(
      <ErrorBoundary resetKey="board">
        <Boom />
      </ErrorBoundary>,
    )
    expect(container.querySelector('.oops')).not.toBeNull()
    rerender(
      <ErrorBoundary resetKey="write">
        <p>Writing again</p>
      </ErrorBoundary>,
    )
    expect(screen.getByText('Writing again')).toBeInTheDocument()
  })
})
