import { useLayoutEffect } from 'react';

const IGNORED_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'file',
  'color',
  'range',
  'button',
  'submit',
  'reset',
  'hidden',
  'image',
  'password',
]);

function applyNoAutocompleteToElement(el: Element): void {
  if (el.closest('[data-allow-autocomplete="true"]')) return;

  const tag = el.tagName;
  if (tag === 'FORM') {
    if (el.getAttribute('autocomplete') !== 'off') {
      el.setAttribute('autocomplete', 'off');
    }
    return;
  }

  if (tag === 'INPUT') {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    if (IGNORED_INPUT_TYPES.has(type)) return;
  } else if (tag !== 'TEXTAREA') {
    return;
  }

  if (el.getAttribute('autocomplete') !== 'off') {
    el.setAttribute('autocomplete', 'off');
  }
  if (el.getAttribute('aria-autocomplete') !== 'none') {
    el.setAttribute('aria-autocomplete', 'none');
  }
  if (el.getAttribute('data-form-type') !== 'other') {
    el.setAttribute('data-form-type', 'other');
  }
  if (el.getAttribute('data-lpignore') !== 'true') {
    el.setAttribute('data-lpignore', 'true');
  }
  if (el.getAttribute('data-1p-ignore') !== 'true') {
    el.setAttribute('data-1p-ignore', 'true');
  }
  if (el.getAttribute('data-bwignore') !== 'true') {
    el.setAttribute('data-bwignore', 'true');
  }
}

function scanSubtree(root: ParentNode): void {
  if (root instanceof Element) {
    applyNoAutocompleteToElement(root);
  }
  const nodes = root.querySelectorAll('form, input, textarea');
  for (let i = 0; i < nodes.length; i += 1) {
    applyNoAutocompleteToElement(nodes[i]);
  }
}

export function useDisableBrowserAutocomplete(enabled: boolean): void {
  useLayoutEffect(() => {
    if (!enabled || typeof document === 'undefined' || !document.body) return;

    scanSubtree(document.body);

    const observer = new MutationObserver((mutations) => {
      for (let i = 0; i < mutations.length; i += 1) {
        const added = mutations[i].addedNodes;
        for (let j = 0; j < added.length; j += 1) {
          const node = added[j];
          if (node.nodeType === Node.ELEMENT_NODE) {
            scanSubtree(node as Element);
          }
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (target instanceof Element) {
        applyNoAutocompleteToElement(target);
      }
    };

    document.addEventListener('focusin', handleFocusIn, true);

    return () => {
      observer.disconnect();
      document.removeEventListener('focusin', handleFocusIn, true);
    };
  }, [enabled]);
}
