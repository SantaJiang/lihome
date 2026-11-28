import type { GamepadSettings, WalkGamepadState } from '../../shared/types'

const DEADZONE = 0.18

// Remove drift radially, preserving direction and the full useful stick range.
function stick(x: number, y: number): [number, number] {
  const magnitude = Math.hypot(x, y)
  if (magnitude <= DEADZONE) return [0, 0]
  const scale = ((Math.min(magnitude, 1) - DEADZONE) / (1 - DEADZONE)) / magnitude
  return [x * scale, y * scale]
}

export function browserWalkGamepad(pad: Gamepad): WalkGamepadState {
  // The standard mapping is positional. Switch A is on the right, B is at the bottom.
  const nintendo = /nintendo|057e|switch|joy[ -]?con/i.test(pad.id)
  const pressed = (index: number) => pad.buttons[index]?.pressed === true
  return {
    id: `browser:${pad.index}:${pad.id}`,
    nintendo,
    axes: [pad.axes[0], pad.axes[1], pad.axes[2], pad.axes[3]],
    interact: pressed(nintendo ? 1 : 0),
    exit: pressed(nintendo ? 0 : 1),
    fullscreen: pressed(9),
    run: pressed(7) || pressed(10),
    dpadX: Number(pressed(15)) - Number(pressed(14)),
    dpadY: Number(pressed(12)) - Number(pressed(13))
  }
}

export function walkGamepad(pad: WalkGamepadState, settings: GamepadSettings) {
  const [moveX, moveY] = stick(pad.axes[0], pad.axes[1])
  const [lookX, lookY] = stick(pad.axes[2], pad.axes[3])
  const usingStick = moveX !== 0 || moveY !== 0
  const forward = usingStick ? -moveY : pad.dpadY
  return {
    strafe: usingStick ? moveX : pad.dpadX,
    forward: forward * (settings.invertZ ? -1 : 1),
    yaw: -lookX,
    pitch: lookY * (settings.invertY ? 1 : -1),
    run: pad.run
  }
}
