import { describe, expect, it } from 'vitest'
import type { Point } from '../../src/shared/project'
import { addWall, placeOpening } from '../../src/renderer/core/shell-edit'
import { walkStart } from '../../src/renderer/core/walk-start'
import { makeBlankProject } from '../../src/renderer/projects/factory'

function customFloor(){
  const floor = makeBlankProject('Custom').levels[0]
  const poly: Point[] = [[52000,-4800],[56200,-4800],[56200,-1000],[52000,-1000]]
  floor.shell.rooms.push({ id:'room',name:'Room',poly,mat:'wood' })
  return floor
}

describe('walk start', () => {
  it('starts inside the entrance and looks along its inward normal', () => {
    const floor = customFloor()
    const wall = addWall(floor.shell,[52000,-4800],[52000,-1000],{thickness:240})!
    placeOpening(floor.shell,wall.id,'door',.5,900,{entry:true})
    const {position,target} = walkStart(floor,() => false)
    expect(position).toEqual([52560,-2900])
    expect(target).toEqual([53210,-2900])
  })

  it('looks into the offset room when there is no entrance and skips a floor opening', () => {
    const floor = customFloor()
    const {position,target} = walkStart(floor,() => false,[[52100,-4400,52800,-3800]])
    expect(target).toEqual([54100,-2900])
    expect(position).not.toEqual([52630,-4230])
    expect(position[0]).toBeGreaterThan(52000)
    expect(position[1]).toBeGreaterThan(-4800)
  })

  it('faces the model when the shell has walls but no enclosed rooms', () => {
    const floor = customFloor()
    floor.shell.rooms = []
    addWall(floor.shell,[52000,-4800],[56200,-4800])
    const {position,target} = walkStart(floor,() => false)
    expect(target).toEqual([54100,-4800])
    expect(position[0]).toBe(target[0])
    expect(position[1]).toBeGreaterThan(target[1])
  })
})
