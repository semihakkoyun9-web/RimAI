export type EdgeSide = 'left' | 'right';

export const DRAWER_OPEN_THRESHOLD_PX = 80;
export const TAP_MAX_MOVEMENT_PX = 8;
export const DRAWER_EDGE_MARGIN_PX = 8;
export const HANDLE_MIN_TOP_PERCENT = 18;
export const HANDLE_MAX_TOP_PERCENT = 82;

/**
 * Computes the drawer panel width matching `w-[88vw] max-w-[400px]`.
 */
export function computePanelWidth(viewportWidth: number): number {
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    return 360;
  }
  return Math.min(Math.round(viewportWidth * 0.88), 400);
}

/**
 * Closed resting translateX value so the panel is completely off-screen
 * to the right (positive) or left (negative).
 */
export function getClosedTranslateX(panelWidth: number, side: EdgeSide = 'right'): number {
  const distance = panelWidth + DRAWER_EDGE_MARGIN_PX + 24;
  return side === 'left' ? -distance : distance;
}

/**
 * Computes live 1:1 translateX during a horizontal drag gesture.
 * deltaX = currentClientX - startClientX.
 * - Right edge: clamped in [0, closedX] (negative deltaX opens)
 * - Left edge: clamped in [closedX, 0] (positive deltaX opens)
 */
export function computeDragTranslateX(params: {
  isOpenAtStart: boolean;
  deltaX: number;
  panelWidth: number;
  side?: EdgeSide;
}): number {
  const side = params.side ?? 'right';
  const closedX = getClosedTranslateX(params.panelWidth, side);
  const base = params.isOpenAtStart ? 0 : closedX;
  const raw = base + params.deltaX;

  if (side === 'left') {
    return Math.max(closedX, Math.min(0, raw));
  }
  return Math.max(0, Math.min(closedX, raw));
}

/**
 * Determines whether the drawer should snap open or closed upon pointer release.
 * - Right edge: opens if dragged left > 80px (deltaX < -80), closes if dragged right > 80px.
 * - Left edge: opens if dragged right > 80px (deltaX > 80), closes if dragged left > 80px.
 * - Quick tap on handle (|deltaX| <= 8) always opens a closed drawer.
 */
export function shouldDrawerSnapOpen(params: {
  isOpenAtStart: boolean;
  deltaX: number;
  isTapOnHandle: boolean;
  side?: EdgeSide;
}): boolean {
  const { isOpenAtStart, deltaX, isTapOnHandle } = params;
  const side = params.side ?? 'right';

  if (!isOpenAtStart) {
    if (isTapOnHandle && Math.abs(deltaX) <= TAP_MAX_MOVEMENT_PX) {
      return true;
    }
    return side === 'left'
      ? deltaX > DRAWER_OPEN_THRESHOLD_PX
      : deltaX < -DRAWER_OPEN_THRESHOLD_PX;
  }

  return side === 'left'
    ? deltaX >= -DRAWER_OPEN_THRESHOLD_PX
    : deltaX <= DRAWER_OPEN_THRESHOLD_PX;
}

/**
 * Computes normalized open progress [0..1] for backdrop opacity and parallax depth.
 */
export function computeOpenProgress(
  translateX: number,
  panelWidth: number,
  side: EdgeSide = 'right'
): number {
  const absClosed = Math.abs(getClosedTranslateX(panelWidth, side));
  if (absClosed <= 0) return 0;
  const ratio = 1 - Math.abs(translateX) / absClosed;
  return Math.max(0, Math.min(1, ratio));
}

/**
 * Clamps vertical edge-handle position percentage so it stays reachable and clear
 * of mobile status bars and bottom home indicators.
 */
export function clampHandleTopPercent(percent: number): number {
  if (!Number.isFinite(percent)) return 50;
  return Math.max(HANDLE_MIN_TOP_PERCENT, Math.min(HANDLE_MAX_TOP_PERCENT, Math.round(percent)));
}
