import React, { Suspense, useEffect, useRef, useState } from 'react';

/**
 * Renders its children only once its box is within 300 px of the screen, so a
 * lazily loaded globe (and d3-geo and the outlines) downloads only when it is
 * about to be seen. `fallback` holds the space while the code loads.
 */
const WhenNearScreen = ({ className, fallback = null, children }) => {
  const box = useRef(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver !== 'function');

  useEffect(() => {
    if (near || !box.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setNear(true);
    }, { rootMargin: '300px' });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [near]);

  return (
    <div ref={box} className={className}>
      {near ? <Suspense fallback={fallback}>{children}</Suspense> : fallback}
    </div>
  );
};

export default WhenNearScreen;
