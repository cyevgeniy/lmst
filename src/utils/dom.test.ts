import { beforeEach, describe, expect, it } from 'vitest'
import { h } from './dom.ts'

beforeEach(() => {
  document.body.replaceChildren()
})

describe('h', () => {
  it('supports a single parameter', () => {
    let el = h('div')

    expect(el.tagName).toBe('DIV')
  })

  it('supports a single string className', () => {
    let el = h('div', { className: 'test-class' })

    expect(el.classList.contains('test-class')).toBe(true)
  })

  it('supports an array of classes', () => {
    let classes = ['class1', 'class2']
    let el = h('div', { className: classes })

    expect([...el.classList]).toEqual(classes)
  })

  it('supports attributes', () => {
    let el = h('img', { attrs: { src: 'img.png' } })

    expect(el.getAttribute('src')).toBe('img.png')
  })

  it('supports child nodes', () => {
    let child1 = h('div', { className: 'child1' })
    let child2 = h('div', { className: 'child2' })

    let el = h('div', null, [child1, child2])

    expect(el.children.length).toBe(2)
    expect(el.children[0]).toBe(child1)
    expect(el.children[1]).toBe(child2)
  })

  it('supports event handlers', () => {
    let v = 0
    function inc() {
      v += 1
    }

    let el = h('div', { onClick: inc })
    el.click()

    expect(v).toBe(1)
  })
})
