function animateWhenVisible({
  threshold = 0.1,
  staggerDelay = 100,
  staggerDelaySlow = 250,
  targetSelector = '.awv-animate',
  animationClass = 'awv-visible',
  staggerClass = 'awv-stagger',
  staggerSlowClass = 'awv-stagger-slow',
  staggerContainerSelector = '.awv-stagger-container',
  onVisible = null,
  observeMutations = false,
  animateOnScrollDownOnly = false,
} = {}) {
  // Map target elements to their insertion order
  const elementIndex = new Map();
  let orderCounter = 0;

  // Track number of staggered elements per container to calculate delays
  const staggeredCountByContainer = new Map();

  // Track scroll direction for the optional down-only mode.
  let lastScrollY = window.scrollY;

  // Get the nearest container for staggering, or fallback to common parent elements
  const getStaggerContainer = (el) =>
    el.closest(staggerContainerSelector) ||
    el.closest('section') ||
    el.closest('nav') ||
    document.body;

  function isStaggered(el) {
    return (
      el.classList.contains(staggerClass) ||
      el.classList.contains(staggerSlowClass)
    );
  }

  function countVisibleStaggeredTargets(container) {
    let count = 0;
    const targets = [...container.querySelectorAll(targetSelector)];
    if (container.matches(targetSelector)) targets.push(container);
    for (const el of targets) {
      if (
        el.classList.contains(animationClass) &&
        isStaggered(el) &&
        getStaggerContainer(el) === container
      ) {
        count++;
      }
    }
    return count;
  }

  // Animate element immediately
  function animateImmediate(el) {
    el.classList.add(animationClass);
    onVisible?.(el);
    observer.unobserve(el);
  }

  // Animate element with staggered delay
  function animateWithStagger(el, container) {
    const count =
      staggeredCountByContainer.get(container) ??
      countVisibleStaggeredTargets(container);
    const step = el.classList.contains(staggerSlowClass)
      ? staggerDelaySlow
      : staggerDelay;
    const delay = `${count * step}ms`;
    const previousDelay = el.style.getPropertyValue('transition-delay');
    const previousPriority = el.style.getPropertyPriority('transition-delay');
    el.style.transitionDelay = delay;
    el.classList.add(animationClass);

    function restoreDelay(event) {
      if (event && (event.target !== el || event.pseudoElement)) return;
      el.removeEventListener('transitionend', restoreDelay);
      el.removeEventListener('transitioncancel', restoreDelay);
      if (
        el.style.transitionDelay === delay &&
        !el.style.getPropertyPriority('transition-delay')
      ) {
        el.style.setProperty('transition-delay', previousDelay, previousPriority);
      }
    }

    el.addEventListener('transitionend', restoreDelay);
    el.addEventListener('transitioncancel', restoreDelay);
    if (typeof el.getAnimations === 'function') {
      requestAnimationFrame(() => {
        const hasTransition = el.getAnimations().some(
          (animation) => 'transitionProperty' in animation
        );
        if (!hasTransition) restoreDelay();
      });
    }

    staggeredCountByContainer.set(container, count + 1);
    onVisible?.(el);
    observer.unobserve(el);
  }

  // IntersectionObserver callback
  function handleIntersect(entries) {
    const currentScrollY = window.scrollY;
    const scrollingDown = currentScrollY > lastScrollY;
    lastScrollY = currentScrollY;
    if (animateOnScrollDownOnly && !scrollingDown) return;

    entries
      .filter((e) => e.isIntersecting) // Only handle visible elements
      .sort((a, b) => elementIndex.get(a.target) - elementIndex.get(b.target)) // Maintain insertion order
      .forEach((entry) => {
        const el = entry.target;
        if (!isStaggered(el)) return animateImmediate(el);

        const container = getStaggerContainer(el);
        animateWithStagger(el, container);
      });
  }

  // Create observer
  const observer = new IntersectionObserver(handleIntersect, {
    threshold,
  });

  // Observe elements and assign order index
  function observeElements(els) {
    for (const el of els) {
      if (el.classList.contains(animationClass)) continue;
      if (!elementIndex.has(el)) elementIndex.set(el, orderCounter++);
      observer.observe(el);
    }
  }

  // Start observing initial elements
  observeElements(document.querySelectorAll(targetSelector));

  // Optionally observe dynamically added elements
  let mutationObserver;
  if (observeMutations) {
    mutationObserver = new MutationObserver((mutations) => {
      const newElements = new Set();
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== 1) continue; // Only element nodes
          if (node.matches(targetSelector)) newElements.add(node);
          node
            .querySelectorAll(targetSelector)
            .forEach((child) => newElements.add(child));
        }
      }
      if (newElements.size) observeElements([...newElements]);
    });
    mutationObserver.observe(document.body, { childList: true, subtree: true });
  }

  // Return API to destroy observers or refresh element list
  return {
    destroy: () => {
      observer.disconnect();
      mutationObserver?.disconnect();
    },
    refresh: () => {
      staggeredCountByContainer.clear();
      observeElements(document.querySelectorAll(targetSelector));
      mutationObserver?.observe(document.body, { childList: true, subtree: true });
    },
  };
}

export { animateWhenVisible as default };
