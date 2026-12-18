import { describe, expect, it } from 'vitest'
import { describeGalleryLayoutIssue, evaluateGalleryLayout } from './gallery-layout'

describe('evaluateGalleryLayout', () => {
  it.each([3, 6, 9, 12])('acepta %s imágenes activas', (activeCount) => {
    const evaluation = evaluateGalleryLayout({ activeCount, totalCount: activeCount })
    expect(evaluation.isValid).toBe(true)
    expect(evaluation.issue).toBeNull()
    expect(evaluation.completeRows).toBe(activeCount / 3)
    expect(evaluation.missingToCompleteRow).toBe(0)
  })

  it('rechaza 0 activas por debajo del mínimo', () => {
    const evaluation = evaluateGalleryLayout({ activeCount: 0, totalCount: 0 })
    expect(evaluation.isValid).toBe(false)
    expect(evaluation.issue).toBe('below-minimum')
  })

  it('rechaza 7 activas por fila incompleta e informa faltantes y sobrantes', () => {
    const evaluation = evaluateGalleryLayout({ activeCount: 7, totalCount: 7 })
    expect(evaluation.isValid).toBe(false)
    expect(evaluation.issue).toBe('incomplete-row')
    expect(evaluation.completeRows).toBe(2)
    expect(evaluation.missingToCompleteRow).toBe(2)
    expect(evaluation.extraOverCompleteRow).toBe(1)
  })

  it('rechaza 13 activas por superar el máximo', () => {
    const evaluation = evaluateGalleryLayout({ activeCount: 13, totalCount: 13 })
    expect(evaluation.isValid).toBe(false)
    expect(evaluation.issue).toBe('above-active-maximum')
    expect(evaluation.remainingActiveSlots).toBe(0)
  })

  it('cuenta las pausadas aparte y no afectan la validez', () => {
    const evaluation = evaluateGalleryLayout({ activeCount: 9, totalCount: 11 })
    expect(evaluation.isValid).toBe(true)
    expect(evaluation.pausedCount).toBe(2)
  })

  it('acepta un total de 18 y rechaza 19', () => {
    expect(evaluateGalleryLayout({ activeCount: 9, totalCount: 18 }).isValid).toBe(true)

    const overTotal = evaluateGalleryLayout({ activeCount: 9, totalCount: 19 })
    expect(overTotal.isValid).toBe(false)
    expect(overTotal.issue).toBe('above-total-maximum')
    expect(overTotal.remainingTotalSlots).toBe(0)
  })

  it('el cupo para agregar es el mínimo entre cupo de activas y cupo total', () => {
    expect(evaluateGalleryLayout({ activeCount: 6, totalCount: 6 }).addableCount).toBe(6)
    expect(evaluateGalleryLayout({ activeCount: 9, totalCount: 16 }).addableCount).toBe(2)
    expect(evaluateGalleryLayout({ activeCount: 12, totalCount: 12 }).addableCount).toBe(0)
    expect(evaluateGalleryLayout({ activeCount: 12, totalCount: 12 }).canAddMore).toBe(false)
    expect(evaluateGalleryLayout({ activeCount: 3, totalCount: 18 }).canAddMore).toBe(false)
  })
})

describe('describeGalleryLayoutIssue', () => {
  it('devuelve null si la grilla es válida', () => {
    const counts = { activeCount: 9, totalCount: 9 }
    expect(describeGalleryLayoutIssue(evaluateGalleryLayout(counts), counts)).toBeNull()
  })

  it('explica cómo completar la fila', () => {
    const counts = { activeCount: 7, totalCount: 7 }
    expect(describeGalleryLayoutIssue(evaluateGalleryLayout(counts), counts)).toBe(
      '7 imágenes activas · agregá 2 más o quitá/pausá 1 para completar la fila'
    )
  })

  it('informa el máximo de activas', () => {
    const counts = { activeCount: 13, totalCount: 13 }
    expect(describeGalleryLayoutIssue(evaluateGalleryLayout(counts), counts)).toContain(
      'máximo de 12 imágenes activas'
    )
  })

  it('informa el mínimo y el tope total', () => {
    const below = { activeCount: 0, totalCount: 0 }
    expect(describeGalleryLayoutIssue(evaluateGalleryLayout(below), below)).toContain('al menos 3')

    const over = { activeCount: 9, totalCount: 19 }
    expect(describeGalleryLayoutIssue(evaluateGalleryLayout(over), over)).toContain(
      'máximo es de 18'
    )
  })
})
