import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import animateWhenVisible from '../../src/index.js';

class MockIntersectionObserver {
  static instances = [];

  constructor(callback) {
    this.callback = callback;
    this.observed = new Set();
    this.observe = vi.fn((element) => this.observed.add(element));
    this.unobserve = vi.fn((element) => this.observed.delete(element));
    this.disconnect = vi.fn();
    MockIntersectionObserver.instances.push(this);
  }
  trigger(entries) {
    this.callback(entries);
  }
}

class MockMutationObserver {
  static instances = [];

  constructor(callback) {
    this.callback = callback;
    MockMutationObserver.instances.push(this);
  }

  observe = vi.fn();
  disconnect = vi.fn();
  trigger(mutations) {
    this.callback(mutations);
  }
}

const entry = (target, isIntersecting = true) => ({ target, isIntersecting });
const observer = () => MockIntersectionObserver.instances.at(-1);

beforeEach(() => {
  document.body.innerHTML = '';
  MockIntersectionObserver.instances = [];
  MockMutationObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
  vi.stubGlobal('MutationObserver', MockMutationObserver);
  Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
});

afterEach(() => vi.unstubAllGlobals());

describe('animateWhenVisible', () => {
  it('adds the animation class and reports visible elements', () => {
    document.body.innerHTML = '<div id="target" class="awv-animate"></div>';
    const onVisible = vi.fn();
    animateWhenVisible({ onVisible });
    const target = document.getElementById('target');
    observer().trigger([entry(target)]);
    expect(target.classList.contains('awv-visible')).toBe(true);
    expect(onVisible).toHaveBeenCalledWith(target);
    expect(observer().unobserve).toHaveBeenCalledWith(target);
  });

  it('uses DOM order and increasing delays for simultaneous staggered entries', () => {
    document.body.innerHTML = `<div class="awv-stagger-container">
      <div id="first" class="awv-animate awv-stagger"></div>
      <div id="second" class="awv-animate awv-stagger"></div>
    </div>`;
    animateWhenVisible({ staggerDelay: 125 });
    const first = document.getElementById('first');
    const second = document.getElementById('second');
    observer().trigger([entry(second), entry(first)]);
    expect(first.style.transitionDelay).toBe('0ms');
    expect(second.style.transitionDelay).toBe('125ms');
  });

  it('observes a dynamically inserted target and its matching descendants', () => {
    animateWhenVisible({ observeMutations: true });
    const dynamic = document.createElement('div');
    dynamic.className = 'awv-animate';
    dynamic.innerHTML = '<div class="awv-animate"></div>';
    const child = dynamic.firstElementChild;
    document.body.append(dynamic);
    MockMutationObserver.instances[0].trigger([{ addedNodes: [dynamic] }]);
    expect(observer().observed.has(dynamic)).toBe(true);
    expect(observer().observed.has(child)).toBe(true);
    observer().trigger([entry(dynamic), entry(child)]);
    expect(dynamic.classList.contains('awv-visible')).toBe(true);
    expect(child.classList.contains('awv-visible')).toBe(true);
  });

  it('preserves the opt-in downward scroll restriction', () => {
    document.body.innerHTML = '<div id="target" class="awv-animate"></div>';
    const onVisible = vi.fn();
    window.scrollY = 100;
    animateWhenVisible({ animateOnScrollDownOnly: true, onVisible });
    const target = document.getElementById('target');

    window.scrollY = 50;
    observer().trigger([entry(target)]);
    expect(onVisible).not.toHaveBeenCalled();

    window.scrollY = 100;
    observer().trigger([entry(target)]);
    expect(onVisible).toHaveBeenCalledWith(target);
  });

  it('does not observe an element again after refresh', () => {
    document.body.innerHTML = '<div id="target" class="awv-animate"></div>';
    const onVisible = vi.fn();
    const animator = animateWhenVisible({ onVisible });
    const target = document.getElementById('target');
    observer().trigger([entry(target)]);
    animator.refresh();
    expect(observer().observed.has(target)).toBe(false);
    expect(onVisible).toHaveBeenCalledTimes(1);
  });

  it('disconnects both observers on destroy', () => {
    document.body.innerHTML = '<div class="awv-animate"></div>';
    const animator = animateWhenVisible({ observeMutations: true });
    animator.destroy();
    expect(observer().disconnect).toHaveBeenCalledOnce();
    expect(MockMutationObserver.instances[0].disconnect).toHaveBeenCalledOnce();
  });

  it('resumes mutation observation after destroy and refresh', () => {
    const animator = animateWhenVisible({ observeMutations: true });
    const mutationObserver = MockMutationObserver.instances[0];
    animator.destroy();
    animator.refresh();
    expect(mutationObserver.observe).toHaveBeenCalledTimes(2);
    expect(mutationObserver.observe).toHaveBeenLastCalledWith(document.body, {
      childList: true,
      subtree: true,
    });
  });
});
