// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InstallCard } from './InstallCard.tsx'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'

function pretendToBe(userAgent: string) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('install card', () => {
  it('gives iPhone users written directions', () => {
    pretendToBe(IPHONE)
    render(<InstallCard onInstall={null} />)
    expect(screen.getByText(/Add to Home Screen/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Install' })).toBeNull()
  })

  it('gives an install button where the browser offers one', () => {
    const install = vi.fn()
    render(<InstallCard onInstall={install} />)
    fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    expect(install).toHaveBeenCalled()
  })

  it('shows nothing on a computer with no install offer', () => {
    render(<InstallCard onInstall={null} />)
    expect(screen.queryByLabelText('Install the app')).toBeNull()
  })

  it('stays away once the app is opened from the home screen', () => {
    pretendToBe(IPHONE)
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    render(<InstallCard onInstall={null} />)
    expect(screen.queryByLabelText('Install the app')).toBeNull()
  })

  it('remembers "Not now"', () => {
    pretendToBe(IPHONE)
    render(<InstallCard onInstall={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(screen.queryByLabelText('Install the app')).toBeNull()

    cleanup()
    render(<InstallCard onInstall={null} />)
    expect(screen.queryByLabelText('Install the app')).toBeNull()
  })
})
