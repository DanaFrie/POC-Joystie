import type { SnakeCell, SnakeDir, SnakeRole } from '@/lib/game/snake/engine';

/**
 * Both phones share one court. Up on either pad is up on both screens.
 * Each player only steers their own snake.
 */
export function screenDirToWorld(_role: SnakeRole, dir: SnakeDir): SnakeDir {
  return dir;
}

export function viewCell(_role: SnakeRole, cell: SnakeCell): SnakeCell {
  return cell;
}

const AHEAD: Record<SnakeDir, SnakeCell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/** The next cell, one step along `dir`. Both courts use the same axes. */
export function viewAhead(role: SnakeRole, cell: SnakeCell, dir: SnakeDir): SnakeCell {
  const step = AHEAD[dir];
  const next = { x: cell.x + step.x, y: cell.y + step.y };
  return viewCell(role, next);
}
