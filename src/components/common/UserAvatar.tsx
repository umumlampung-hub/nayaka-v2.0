import React, { useEffect, useMemo, useState } from 'react';
import { getImageCandidateUrls } from '../../utils/imageUtils';

interface UserAvatarProps {
  src?: string;
  name: string;
  initialsText?: string;
  className?: string;
  fallbackClassName?: string;
}

function getInitials(name: string): string {
  const clean = String(name ?? '').trim();
  if (!clean) return 'NY';
  return clean.slice(0, 2).toUpperCase();
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  name,
  initialsText,
  className = 'h-9 w-9 shrink-0 rounded-full object-cover',
  fallbackClassName = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#183D6B] font-display text-xs font-bold text-[#D9AA43]',
}) => {
  const candidates = useMemo(() => getImageCandidateUrls(src), [src]);
  const [attemptIdx, setAttemptIdx] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setAttemptIdx(0);
    setFailed(false);
  }, [src]);

  const currentSrc = candidates[attemptIdx];

  if (!currentSrc || failed) {
    return (
      <div className={fallbackClassName} aria-label={name}>
        {initialsText ?? getInitials(name)}
      </div>
    );
  }

  return (
    <img
      src={currentSrc}
      alt={name}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => {
        if (attemptIdx + 1 < candidates.length) {
          setAttemptIdx((i) => i + 1);
        } else {
          setFailed(true);
        }
      }}
    />
  );
};
