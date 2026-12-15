import React, { useState } from 'react';

// An <img> that removes itself when the image fails to load (or has no src).
const ImageWithErrorHandling = ({ src, alt, className, onClick, onError, ...props }) => {
  const [imageError, setImageError] = useState(false);

  const handleError = () => {
    setImageError(true);
    if (onError) onError();
  };

  if (imageError || !src) {
    return null;
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onClick={onClick}
      onError={handleError}
      style={{ display: imageError ? 'none' : 'block' }}
      {...props}
    />
  );
};

export default ImageWithErrorHandling;
