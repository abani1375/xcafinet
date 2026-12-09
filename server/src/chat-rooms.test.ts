import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Prisma } from '@prisma/client'
import { colleagueTeamRoomKey, ensureStaffChatRooms } from './chat-rooms.js'

test('staff rooms stay fixed and include newly registered operators', async () => {
  const staff = [
    { id: 'admin-1', role: 'ADMIN' },
    { id: 'operator-1', role: 'OPERATOR' },
  ]
  const rooms = new Map<string, { id: string; type: string; operatorId?: string }>()
  const members = new Set<string>()
  const prisma = {
    user: { findMany: async () => staff },
    conversation: {
      findMany: async () => [...rooms.values()].map(({ id }) => ({ id })),
      upsert: async ({ where, create, update }: {
        where: { systemKey: string }
        create: { type: string; operatorId?: string; participants: { create: Array<{ userId: string }> } }
        update: { status?: string; operatorId?: string }
      }) => {
        let room = rooms.get(where.systemKey)
        if (!room) {
          room = { id: `room-${rooms.size + 1}`, type: create.type, operatorId: create.operatorId }
          rooms.set(where.systemKey, room)
          create.participants.create.forEach(({ userId }) => members.add(`${room!.id}:${userId}`))
        } else {
          Object.assign(room, update)
        }
        return { id: room.id }
      },
    },
    conversationParticipant: {
      deleteMany: async () => ({ count: 0 }),
      createMany: async ({ data }: { data: Array<{ conversationId: string; userId: string }> }) => {
        data.forEach(({ conversationId, userId }) => members.add(`${conversationId}:${userId}`))
        return { count: data.length }
      },
    },
  } as unknown as Prisma.TransactionClient

  await ensureStaffChatRooms(prisma)
  const teamRoom = rooms.get(colleagueTeamRoomKey)
  const firstManagerRoom = rooms.get('staff:manager:operator-1')
  assert.ok(teamRoom)
  assert.ok(firstManagerRoom)
  assert.ok(members.has(`${teamRoom.id}:operator-1`))
  assert.ok(members.has(`${firstManagerRoom.id}:operator-1`))
  assert.ok(members.has(`${firstManagerRoom.id}:admin-1`))

  staff.push({ id: 'operator-2', role: 'OPERATOR' })
  await ensureStaffChatRooms(prisma)

  const secondManagerRoom = rooms.get('staff:manager:operator-2')
  assert.ok(secondManagerRoom)
  assert.equal(rooms.get(colleagueTeamRoomKey)?.id, teamRoom.id)
  assert.ok(members.has(`${teamRoom.id}:operator-2`))
  assert.ok(members.has(`${secondManagerRoom.id}:operator-2`))
  assert.ok(members.has(`${secondManagerRoom.id}:admin-1`))
})
