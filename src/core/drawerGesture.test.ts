import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRAWER_OPEN_THRESHOLD_PX,
  clampHandleTopPercent,
  computeDragTranslateX,
  computeOpenProgress,
  computePanelWidth,
  getClosedTranslateX,
  shouldDrawerSnapOpen,
} from './drawerGesture';

test('computePanelWidth respects 88vw and max 400px cap', () => {
  assert.equal(computePanelWidth(390), 343);
  assert.equal(computePanelWidth(1440), 400);
});

test('1:1 drag from closed clamps cleanly on right edge', () => {
  const panelWidth = 360;
  const closedX = getClosedTranslateX(panelWidth, 'right');

  assert.equal(
    computeDragTranslateX({ isOpenAtStart: false, deltaX: 0, panelWidth, side: 'right' }),
    closedX
  );
  assert.equal(
    computeDragTranslateX({ isOpenAtStart: false, deltaX: -120, panelWidth, side: 'right' }),
    closedX - 120
  );
  assert.equal(
    computeDragTranslateX({ isOpenAtStart: false, deltaX: -1000, panelWidth, side: 'right' }),
    0
  );
  assert.equal(
    computeDragTranslateX({ isOpenAtStart: false, deltaX: 50, panelWidth, side: 'right' }),
    closedX
  );
});

test('1:1 drag from closed clamps cleanly on left edge', () => {
  const panelWidth = 360;
  const closedX = getClosedTranslateX(panelWidth, 'left');
  assert.ok(closedX < 0);

  assert.equal(
    computeDragTranslateX({ isOpenAtStart: false, deltaX: 0, panelWidth, side: 'left' }),
    closedX
  );
  assert.equal(
    computeDragTranslateX({ isOpenAtStart: false, deltaX: 120, panelWidth, side: 'left' }),
    closedX + 120
  );
  assert.equal(
    computeDragTranslateX({ isOpenAtStart: false, deltaX: 1000, panelWidth, side: 'left' }),
    0
  );
  assert.equal(
    computeDragTranslateX({ isOpenAtStart: false, deltaX: -50, panelWidth, side: 'left' }),
    closedX
  );
});

test('80px snap threshold works for both right and left edges', () => {
  assert.equal(
    shouldDrawerSnapOpen({
      isOpenAtStart: false,
      deltaX: -(DRAWER_OPEN_THRESHOLD_PX + 1),
      isTapOnHandle: false,
      side: 'right',
    }),
    true
  );
  assert.equal(
    shouldDrawerSnapOpen({
      isOpenAtStart: false,
      deltaX: -DRAWER_OPEN_THRESHOLD_PX,
      isTapOnHandle: false,
      side: 'right',
    }),
    false
  );
  assert.equal(
    shouldDrawerSnapOpen({
      isOpenAtStart: false,
      deltaX: DRAWER_OPEN_THRESHOLD_PX + 1,
      isTapOnHandle: false,
      side: 'left',
    }),
    true
  );
  assert.equal(
    shouldDrawerSnapOpen({
      isOpenAtStart: false,
      deltaX: DRAWER_OPEN_THRESHOLD_PX,
      isTapOnHandle: false,
      side: 'left',
    }),
    false
  );
});

test('single tap on handle opens closed drawer on either side', () => {
  assert.equal(
    shouldDrawerSnapOpen({
      isOpenAtStart: false,
      deltaX: -2,
      isTapOnHandle: true,
      side: 'right',
    }),
    true
  );
  assert.equal(
    shouldDrawerSnapOpen({
      isOpenAtStart: false,
      deltaX: 3,
      isTapOnHandle: true,
      side: 'left',
    }),
    true
  );
});

test('dragging open drawer toward its edge beyond 80px closes it', () => {
  assert.equal(
    shouldDrawerSnapOpen({
      isOpenAtStart: true,
      deltaX: 85,
      isTapOnHandle: false,
      side: 'right',
    }),
    false
  );
  assert.equal(
    shouldDrawerSnapOpen({
      isOpenAtStart: true,
      deltaX: -85,
      isTapOnHandle: false,
      side: 'left',
    }),
    false
  );
  assert.equal(
    shouldDrawerSnapOpen({
      isOpenAtStart: true,
      deltaX: -40,
      isTapOnHandle: false,
      side: 'left',
    }),
    true
  );
});

test('open progress normalizes between 0 and 1 for both sides', () => {
  const panelWidth = 360;
  for (const side of ['right', 'left'] as const) {
    const closedX = getClosedTranslateX(panelWidth, side);
    assert.equal(computeOpenProgress(closedX, panelWidth, side), 0);
    assert.equal(computeOpenProgress(0, panelWidth, side), 1);
    assert.ok(computeOpenProgress(closedX / 2, panelWidth, side) > 0.49);
  }
});

test('clampHandleTopPercent keeps handle in safe vertical mobile bounds', () => {
  assert.equal(clampHandleTopPercent(5), 18);
  assert.equal(clampHandleTopPercent(50), 50);
  assert.equal(clampHandleTopPercent(95), 82);
  assert.equal(clampHandleTopPercent(Number.NaN), 50);
});
