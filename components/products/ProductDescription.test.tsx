// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { htmlToText } from '@/lib/html-to-text';
import { ProductDescription } from './ProductDescription';

afterEach(cleanup);

describe('product description', () => {
  it('renders rich text as markup and drops scripts', () => {
    const { container } = render(
      <ProductDescription html="<p>Warm <strong>wool</strong></p><script>alert(1)</script>" />,
    );

    expect(container.querySelector('strong')?.textContent).toBe('wool');
    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).toBe('Warm wool');
  });

  it('gives the meta description plain text', () => {
    expect(htmlToText('<p>Salt &amp; <em>pepper</em></p><ul><li>mill</li></ul>')).toBe(
      'Salt & pepper mill',
    );
  });
});
