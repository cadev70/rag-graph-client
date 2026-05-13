import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ThinkingIndicator } from '../ThinkingIndicator'

describe('ThinkingIndicator', () => {
  it('renders nothing when thinkingDetail is null', () => {
    const { container } = render(
      <ThinkingIndicator
        status="thinking"
        thinkingStep="reasoning"
        thinkingDetail={null}
        retryCount={0}
      />,
    )
    expect(container.firstChild).toBeNull()
  })

  it('renders nothing for idle, done, and error statuses', () => {
    for (const status of ['idle', 'done', 'error'] as const) {
      const { container } = render(
        <ThinkingIndicator
          status={status}
          thinkingStep="retrieving"
          thinkingDetail="Searching docs"
          retryCount={0}
        />,
      )
      expect(container.firstChild).toBeNull()
    }
  })

  it('renders retry message for retrying status regardless of thinkingStep', () => {
    render(
      <ThinkingIndicator
        status="retrying"
        thinkingStep="reasoning"
        thinkingDetail="Deciding"
        retryCount={2}
      />,
    )
    expect(screen.getByText(/retrying \(2\/3\)/i)).toBeInTheDocument()
  })

  it('renders Brain icon for reasoning step', () => {
    render(
      <ThinkingIndicator
        status="thinking"
        thinkingStep="reasoning"
        thinkingDetail="Deciding next action"
        retryCount={0}
      />,
    )
    expect(screen.getByText('Deciding next action')).toBeInTheDocument()
    // Brain icon renders as an SVG; verify the spinner fallback is NOT used
    // by asserting no animate-spin class is present on the icon
    const svgs = document.querySelectorAll('svg')
    expect(svgs.length).toBeGreaterThan(0)
    // The Brain icon should not have animate-spin (that's the fallback)
    const spinners = document.querySelectorAll('svg.animate-spin')
    expect(spinners).toHaveLength(0)
  })

  it('renders Search icon for retrieving step', () => {
    render(
      <ThinkingIndicator
        status="thinking"
        thinkingStep="retrieving"
        thinkingDetail="Searching documents"
        retryCount={0}
      />,
    )
    expect(screen.getByText('Searching documents')).toBeInTheDocument()
    const spinners = document.querySelectorAll('svg.animate-spin')
    expect(spinners).toHaveLength(0)
  })

  it('renders spinner fallback and detail text for unknown step', () => {
    render(
      <ThinkingIndicator
        status="thinking"
        thinkingStep="routing"
        thinkingDetail="Routing query"
        retryCount={0}
      />,
    )
    expect(screen.getByText('Routing query')).toBeInTheDocument()
    const spinners = document.querySelectorAll('svg.animate-spin')
    expect(spinners).toHaveLength(1)
  })

  it('renders spinner fallback when thinkingStep is null', () => {
    render(
      <ThinkingIndicator
        status="thinking"
        thinkingStep={null}
        thinkingDetail="Working…"
        retryCount={0}
      />,
    )
    expect(screen.getByText('Working…')).toBeInTheDocument()
    const spinners = document.querySelectorAll('svg.animate-spin')
    expect(spinners).toHaveLength(1)
  })
})
