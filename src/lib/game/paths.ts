/** RTDB paths — single place for game tree layout */

export const GAME_ROOMS_PATH = 'gameRooms';

/** One redeem snake match per parent Auth uid. */
export const SNAKE_ROOMS_PATH = 'snakeRooms';

export function gameRoomPath(roomId: string): string {
  return `${GAME_ROOMS_PATH}/${roomId}`;
}

export function snakeRoomPath(parentId: string): string {
  // Lives under gameRooms so the rules already deployed on intgr allow the signed-in parent and child.
  return `${GAME_ROOMS_PATH}/snake-${parentId}`;
}
