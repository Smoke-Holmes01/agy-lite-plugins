'use strict';

import fsAtomic from '../utils/fs-atomic.cjs';

export const {
  serializeJsonForEval,
  formatJsonArgForEval,
  assertNotSymlinkSync,
  writeFileAtomicSync,
  assertNotSymlinkAsync,
  writeFileAtomicAsync,
  isPathWithinRoot,
  hasSymlinkSegment,
  canonicalRealpathSync,
  matchesDarwinSystemRootTarget,
  isDarwinSystemRootSymlink,
} = fsAtomic;
