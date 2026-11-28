import { describe, expect, it } from 'vitest'
import { emptyShell } from '../../src/shared/project'
import { generateRooms, refreshSavedRoomOutlines, roomBounds } from '../../src/renderer/core/rooms'
import { addWall, placeOpening, removeOpening } from '../../src/renderer/core/shell-edit'
import { pointInPolygon, polygonArea } from '../../src/renderer/core/wall-geometry'
import { makeBlankProject } from '../../src/renderer/projects/factory'

function rect(){
  const s = emptyShell({ x: -4000, y: -3000, w: 8000, h: 6000 })
  const top = addWall(s, [-3000, -2000], [3000, -2000], { thickness: 120 })
  const right = addWall(s, [3000, -2000], [3000, 2000], { thickness: 120 })
  const bottom = addWall(s, [3000, 2000], [-3000, 2000], { thickness: 120 })
  const left = addWall(s, [-3000, 2000], [-3000, -2000], { thickness: 120 })
  return { s, top: top!, right: right!, bottom: bottom!, left: left! }
}

describe('automatic room detection', () => {
  it('finds a closed rectangle and preserves names on regeneration', () => {
    const { s } = rect()
    const first = generateRooms(s, [], {}, { cell: 50 })
    expect(first.rooms).toHaveLength(1)
    const area = polygonArea(first.rooms[0].poly) / 1e6
    expect(area).toBeGreaterThan(18)
    expect(area).toBeLessThan(24)
    expect(first.rooms[0].at).toBeTruthy()
    first.states[first.rooms[0].id].name = '客厅'
    const second = generateRooms(s, first.rooms, first.states, { cell: 50 })
    expect(second.rooms).toHaveLength(1)
    expect(second.rooms[0].id).toBe(first.rooms[0].id)
    expect(second.states[second.rooms[0].id].name).toBe('客厅')
  })

  it('treats doors as room boundaries but passages as open', () => {
    const { s, top } = rect()
    const divider = addWall(s, [0, -2000], [0, 2000], { thickness: 120 })!
    const door = placeOpening(s, divider.id, 'door', .5, 900).opening!
    let res = generateRooms(s, [], {}, { cell: 50 })
    expect(res.rooms).toHaveLength(2)
    removeOpening(s, door.id)
    placeOpening(s, divider.id, 'passage', .5, 900)
    res = generateRooms(s, [], {}, { cell: 50 })
    expect(res.rooms).toHaveLength(1)
    expect(top.id).toBeTruthy()
  })

  it('repairs a saved rounded gap beyond a thick partition cap and preserves the room identity', () => {
    const project = makeBlankProject('Partition')
    const level = project.levels[0]
    const { s } = rect()
    level.shell = s
    addWall(s, [-3000, 0], [0, 0], { thickness:720 })
    s.rooms = [{
      id:'saved-room', name:'客厅', mat:'walnut', auto:true,
      poly:[[-2940,-1940],[2940,-1940],[2940,1940],[-2940,1940],[-2940,360],
        [0,360],[360,0],[0,-360],[-2940,-360]]
    }]
    level.plan.rooms['saved-room'] = {name:'客厅',mat:'walnut'}
    expect(pointInPolygon([150,0],s.rooms[0].poly)).toBe(false)
    refreshSavedRoomOutlines(project)
    expect(s.rooms).toHaveLength(1)
    expect(s.rooms[0]).toMatchObject({id:'saved-room',name:'客厅',mat:'walnut'})
    expect(level.plan.rooms['saved-room']).toEqual({name:'客厅',mat:'walnut'})
    expect(pointInPolygon([150,0],s.rooms[0].poly)).toBe(true)
    expect(pointInPolygon([-150,0],s.rooms[0].poly)).toBe(false)
  })

  it('handles diagonal and curved walls', () => {
    const s = emptyShell({ x: -4000, y: -3000, w: 8000, h: 6000 })
    addWall(s, [-3000, -2000], [3000, -2000], { thickness: 120 })
    addWall(s, [3000, -2000], [2000, 2000], { thickness: 120 })
    addWall(s, [2000, 2000], [-3000, 2000], { thickness: 120 })
    addWall(s, [-3000, 2000], [-3000, -2000], { thickness: 120 })
    let res = generateRooms(s, [], {}, { cell: 50 })
    expect(res.rooms).toHaveLength(1)
    expect(polygonArea(res.rooms[0].poly)).toBeGreaterThan(10e6)

    const arc = emptyShell({ x: -4000, y: -3000, w: 8000, h: 6000 })
    addWall(arc, [-3000, -2000], [3000, -2000], { thickness: 120, arcSagitta: 500 })
    addWall(arc, [3000, -2000], [3000, 2000], { thickness: 120 })
    addWall(arc, [3000, 2000], [-3000, 2000], { thickness: 120 })
    addWall(arc, [-3000, 2000], [-3000, -2000], { thickness: 120 })
    res = generateRooms(arc, [], {}, { cell: 50 })
    expect(res.rooms).toHaveLength(1)
    expect(polygonArea(res.rooms[0].poly)).toBeGreaterThan(10e6)
  })

  it('expands bounds around walls', () => {
    const { s } = rect()
    const b = roomBounds(s)
    expect(b.x).toBeLessThan(-3000)
    expect(b.w).toBeGreaterThan(6000)
  })
})
