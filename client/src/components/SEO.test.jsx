import { render } from '@testing-library/react';
import { SEO } from './SEO';

describe('SEO', () => {
  it('falls back to the logo when the image is null', () => {
    // A story with no cover image, by an author with no avatar, passes image={null}.
    expect(() => render(<SEO title="Story" url="/stories/1" image={null} />)).not.toThrow();
    expect(document.querySelector('meta[property="og:image"]').getAttribute('content')).toMatch(/\/og-image\.png$/);
  });
});
